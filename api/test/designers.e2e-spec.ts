import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as jwt from 'jsonwebtoken';
import { join } from 'path';
import { promises as fs } from 'fs';
import { PrismaService } from '../src/prisma/prisma.service';
import { TransactionalEmailService } from '../src/email/transactional-email.service';
import { createTestApp } from './test-app.util';

// DCC Designer Hub, first step: staff invite a designer, the designer signs
// in with an email code, makes and submits designs, staff review them, and
// approved designs appear in the CLC Design Lab. Email sending is mocked.
describe('Designer Hub (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let sendSpy: jest.SpyInstance;
  const sent: { to: string; text: string }[] = [];
  let ipCounter = 0;
  const ip = () => `192.0.2.${(ipCounter += 1) % 250}, 10.0.0.1`;
  // Applications are limited per IP and the audit log keeps them, so each
  // run uses fresh addresses.
  const freshIp = () =>
    `198.19.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}`;
  const image = join(__dirname, 'fixtures', 'test-image.jpg');

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    sendSpy = jest
      .spyOn(app.get(TransactionalEmailService), 'send')
      .mockImplementation(async (email) => {
        sent.push({ to: email.to, text: email.text });
      });
  });

  afterAll(async () => {
    sendSpy.mockRestore();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const uniqueEmail = (tag: string) =>
    `designer-e2e-${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;

  async function staffCookieFor(roleName: string): Promise<string> {
    const role = await prisma.role.findUniqueOrThrow({
      where: { name: roleName },
    });
    const staff = await prisma.staffUser.create({
      data: {
        email: uniqueEmail(`staff-${roleName.replace(/\s+/g, '-')}`),
        name: `Test ${roleName}`,
      },
    });
    await prisma.staffRoleAssignment.create({
      data: { staffUserId: staff.id, roleId: role.id },
    });
    const token = jwt.sign({ sub: staff.id }, process.env.STAFF_JWT_SECRET!, {
      expiresIn: '1h',
    });
    return `clc_staff_session=${token}`;
  }

  async function memberCookie(tier: 'FOUNDING' | 'ANNUAL') {
    const member = await prisma.member.create({
      data: {
        shopifyCustomerId: `designer-e2e-member-${Date.now()}-${Math.random()}`,
        email: uniqueEmail('member'),
        membershipTier: tier,
      },
    });
    const token = jwt.sign({ sub: member.id }, process.env.JWT_SECRET!, {
      expiresIn: '1h',
    });
    return `clc_session=${token}`;
  }

  const lastCodeFor = (email: string) => {
    const m = [...sent]
      .reverse()
      .find((s) => s.to.toLowerCase() === email.toLowerCase());
    return m ? /code is (\d{6})/.exec(m.text)![1] : null;
  };

  async function inviteAndSignIn(staffCookie: string, tag: string) {
    const email = uniqueEmail(tag);
    const invited = await request(server())
      .post('/designer-catalog')
      .set('Cookie', staffCookie)
      .send({
        email: email.toUpperCase(),
        name: `Designer ${tag}`,
        studioName: 'Test Studio',
      })
      .expect(201);
    await request(server())
      .post('/auth/designer-email/request')
      .set('X-Forwarded-For', ip())
      .send({ email })
      .expect(202);
    const ok = await request(server())
      .post('/auth/designer-email/verify')
      .send({ email, code: lastCodeFor(email) })
      .expect(200);
    const cookie = (ok.headers['set-cookie'] as unknown as string[])
      .find((c) => c.startsWith('dcc_designer_session='))!
      .split(';')[0];
    return { id: invited.body.id as string, email, cookie };
  }

  it('only Content Manager (or Super Administrator) can invite designers', async () => {
    await request(server())
      .post('/designer-catalog')
      .send({ email: uniqueEmail('x'), name: 'X' })
      .expect(401);
    await request(server())
      .post('/designer-catalog')
      .set('Cookie', await staffCookieFor('Member Support'))
      .send({ email: uniqueEmail('x'), name: 'X' })
      .expect(403);
    const cm = await staffCookieFor('Content Manager');
    const email = uniqueEmail('dup');
    await request(server())
      .post('/designer-catalog')
      .set('Cookie', cm)
      .send({ email, name: 'A' })
      .expect(201);
    await request(server())
      .post('/designer-catalog')
      .set('Cookie', cm)
      .send({ email, name: 'B' })
      .expect(409);
  });

  it('full journey: draft → images → submit → changes requested → resubmit → approved → in the Design Lab with member feedback', async () => {
    const cm = await staffCookieFor('Content Manager');
    const d = await inviteAndSignIn(cm, 'journey');

    const me = await request(server())
      .get('/designer-portal/me')
      .set('Cookie', d.cookie)
      .expect(200);
    expect(me.body.email).toBe(d.email);

    const created = await request(server())
      .post('/designer-portal/designs')
      .set('Cookie', d.cookie)
      .send({
        title: 'Ribbed Turtleneck',
        description: 'Soft rib.',
        tags: ['Knit', ' Knit ', 'Winter'],
      })
      .expect(201);
    const id = created.body.id as string;
    expect(created.body.reviewStatus).toBe('DRAFT');
    expect(created.body.active).toBe(false);
    expect(created.body.tags).toEqual(['Knit', 'Winter']);

    // Not visible to Club members while a draft.
    const founding = await memberCookie('FOUNDING');
    let lab = await request(server())
      .get('/members/me/designs')
      .set('Cookie', founding)
      .expect(200);
    expect(lab.body.find((x: { id: string }) => x.id === id)).toBeUndefined();

    // A main image is required before submitting.
    await request(server())
      .post(`/designer-portal/designs/${id}/submit`)
      .set('Cookie', d.cookie)
      .expect(400);
    await request(server())
      .post(`/designer-portal/designs/${id}/image/hero`)
      .set('Cookie', d.cookie)
      .attach('file', image)
      .expect(201);
    const submitted = await request(server())
      .post(`/designer-portal/designs/${id}/submit`)
      .set('Cookie', d.cookie)
      .expect(201);
    expect(submitted.body.reviewStatus).toBe('SUBMITTED');

    // Locked while being reviewed.
    await request(server())
      .patch(`/designer-portal/designs/${id}`)
      .set('Cookie', d.cookie)
      .send({ title: 'Changed' })
      .expect(400);

    // Staff ask for changes, the designer edits and resubmits.
    const changes = await request(server())
      .post(`/design-catalog/${id}/review`)
      .set('Cookie', cm)
      .send({ decision: 'REQUEST_CHANGES', note: 'Please add a swatch photo.' })
      .expect(201);
    expect(changes.body.reviewStatus).toBe('CHANGES_REQUESTED');
    await request(server())
      .patch(`/designer-portal/designs/${id}`)
      .set('Cookie', d.cookie)
      .send({ title: 'Ribbed Turtleneck II', tags: ['Knit'] })
      .expect(200);
    await request(server())
      .post(`/designer-portal/designs/${id}/submit`)
      .set('Cookie', d.cookie)
      .expect(201);

    const approved = await request(server())
      .post(`/design-catalog/${id}/review`)
      .set('Cookie', cm)
      .send({ decision: 'APPROVE' })
      .expect(201);
    expect(approved.body.reviewStatus).toBe('APPROVED');
    expect(approved.body.active).toBe(true);
    expect(approved.body.designerName).toBe('Test Studio');

    // Now in the Design Lab; a Founding member votes, the designer sees it.
    lab = await request(server())
      .get('/members/me/designs')
      .set('Cookie', founding)
      .expect(200);
    expect(lab.body.find((x: { id: string }) => x.id === id)?.title).toBe(
      'Ribbed Turtleneck II',
    );
    await request(server())
      .post(`/members/me/designs/${id}/vote`)
      .set('Cookie', founding)
      .expect(201);
    const mine = await request(server())
      .get('/designer-portal/designs')
      .set('Cookie', d.cookie)
      .expect(200);
    expect(mine.body.find((x: { id: string }) => x.id === id)).toMatchObject({
      voteCount: 1,
    });

    // Published designs are locked for the designer.
    await request(server())
      .delete(`/designer-portal/designs/${id}`)
      .set('Cookie', d.cookie)
      .expect(400);

    // Staff list shows counts and the last sign-in.
    const list = await request(server())
      .get('/designer-catalog')
      .set('Cookie', cm)
      .expect(200);
    const row = list.body.find((x: { id: string }) => x.id === d.id);
    expect(row).toMatchObject({ designCount: 1, publishedCount: 1 });
    expect(row.lastSignInAt).toBeTruthy();
  });

  it('keeps designers apart from each other, and from member and staff sessions', async () => {
    const cm = await staffCookieFor('Content Manager');
    const a = await inviteAndSignIn(cm, 'a');
    const b = await inviteAndSignIn(cm, 'b');
    const design = await request(server())
      .post('/designer-portal/designs')
      .set('Cookie', a.cookie)
      .send({ title: 'A only' })
      .expect(201);

    await request(server())
      .patch(`/designer-portal/designs/${design.body.id}`)
      .set('Cookie', b.cookie)
      .send({ title: 'B was here' })
      .expect(404);
    const bList = await request(server())
      .get('/designer-portal/designs')
      .set('Cookie', b.cookie)
      .expect(200);
    expect(bList.body).toHaveLength(0);

    await request(server())
      .get('/designer-portal/me')
      .set('Cookie', await memberCookie('FOUNDING'))
      .expect(401);
    await request(server())
      .get('/designer-portal/me')
      .set('Cookie', cm)
      .expect(401);
    // A member session signed with the member secret isn't a designer session.
    const forged = jwt.sign(
      { sub: a.id, typ: 'designer' },
      process.env.JWT_SECRET!,
    );
    await request(server())
      .get('/designer-portal/me')
      .set('Cookie', `dcc_designer_session=${forged}`)
      .expect(401);
  });

  it('a suspended designer is signed out and gets no code', async () => {
    const cm = await staffCookieFor('Content Manager');
    const d = await inviteAndSignIn(cm, 'suspend');
    await request(server())
      .patch(`/designer-catalog/${d.id}`)
      .set('Cookie', cm)
      .send({ status: 'SUSPENDED' })
      .expect(200);

    await request(server())
      .get('/designer-portal/me')
      .set('Cookie', d.cookie)
      .expect(401);
    await prisma.emailLoginCode.deleteMany({ where: { email: d.email } });
    const before = sent.length;
    await request(server())
      .post('/auth/designer-email/request')
      .set('X-Forwarded-For', ip())
      .send({ email: d.email })
      .expect(202);
    expect(sent.length).toBe(before);
  });

  it('staff can only review submitted designer designs', async () => {
    const cm = await staffCookieFor('Content Manager');
    const staffDesign = await request(server())
      .post('/design-catalog')
      .set('Cookie', cm)
      .send({ title: 'Staff design' })
      .expect(201);
    expect(staffDesign.body.reviewStatus).toBe('APPROVED');
    await request(server())
      .post(`/design-catalog/${staffDesign.body.id}/review`)
      .set('Cookie', cm)
      .send({ decision: 'APPROVE' })
      .expect(400);
  });

  it('Level 1: a designer applies, follows it signed in, and only gets My designs once approved', async () => {
    const email = uniqueEmail('apply');
    const applyIp = freshIp();
    await request(server())
      .post('/designer-application')
      .set('X-Forwarded-For', applyIp)
      .send({ email, name: 'Applicant', acceptPrivacy: false })
      .expect(400);
    await request(server())
      .post('/designer-application')
      .set('X-Forwarded-For', applyIp)
      .send({ email, name: 'Applicant', acceptPrivacy: true, status: 'ACTIVE' })
      .expect(400);
    const applied = await request(server())
      .post('/designer-application')
      .set('X-Forwarded-For', applyIp)
      .send({
        email,
        name: 'Applicant',
        designFocus: 'Knitwear',
        website: 'https://example.com/portfolio',
        acceptPrivacy: true,
      })
      .expect(201);
    expect(applied.body).toEqual({ email, status: 'APPLIED' });
    await request(server())
      .post('/designer-application')
      .set('X-Forwarded-For', applyIp)
      .send({ email, name: 'Again', acceptPrivacy: true })
      .expect(409);

    await request(server())
      .post('/auth/designer-email/request')
      .set('X-Forwarded-For', ip())
      .send({ email })
      .expect(202);
    const ok = await request(server())
      .post('/auth/designer-email/verify')
      .send({ email, code: lastCodeFor(email) })
      .expect(200);
    const cookie = (ok.headers['set-cookie'] as unknown as string[])
      .find((c) => c.startsWith('dcc_designer_session='))!
      .split(';')[0];

    // Level 1: can see and update the application…
    const me = await request(server())
      .patch('/designer-portal/me')
      .set('Cookie', cookie)
      .send({ bio: 'I design knitwear.' })
      .expect(200);
    expect(me.body).toMatchObject({
      status: 'APPLIED',
      designFocus: 'Knitwear',
      bio: 'I design knitwear.',
    });
    // …but not the workspace.
    await request(server())
      .get('/designer-portal/designs')
      .set('Cookie', cookie)
      .expect(403);
    await request(server())
      .post('/designer-portal/designs')
      .set('Cookie', cookie)
      .send({ title: 'Too early' })
      .expect(403);

    const cm = await staffCookieFor('Content Manager');
    for (const status of ['IN_REVIEW', 'AGREEMENT']) {
      await request(server())
        .patch(`/designer-catalog/${me.body.id}`)
        .set('Cookie', cm)
        .send({ status })
        .expect(200);
    }
    await request(server())
      .get('/designer-portal/designs')
      .set('Cookie', cookie)
      .expect(403);
    await request(server())
      .patch(`/designer-catalog/${me.body.id}`)
      .set('Cookie', cm)
      .send({ status: 'ACTIVE' })
      .expect(200);
    await request(server())
      .get('/designer-portal/designs')
      .set('Cookie', cookie)
      .expect(200);

    // Declined: can still sign in to see it, but no workspace.
    await request(server())
      .patch(`/designer-catalog/${me.body.id}`)
      .set('Cookie', cm)
      .send({ status: 'DECLINED' })
      .expect(200);
    await request(server())
      .get('/designer-portal/me')
      .set('Cookie', cookie)
      .expect(200);
    await request(server())
      .get('/designer-portal/designs')
      .set('Cookie', cookie)
      .expect(403);
  });

  it('limits designer applications per connection', async () => {
    const applyIp = freshIp();
    for (let i = 0; i < 5; i += 1) {
      await request(server())
        .post('/designer-application')
        .set('X-Forwarded-For', applyIp)
        .send({
          email: uniqueEmail(`flood${i}`),
          name: 'Flood',
          acceptPrivacy: true,
        })
        .expect(201);
    }
    await request(server())
      .post('/designer-application')
      .set('X-Forwarded-For', applyIp)
      .send({ email: uniqueEmail('flood'), name: 'Flood', acceptPrivacy: true })
      .expect(429);
  });
  it('Give Feedback: Founding only, designer sees it without the member, Admin sees and moderates it, deleted with the member', async () => {
    const cm = await staffCookieFor('Content Manager');
    const designer = await inviteAndSignIn(cm, 'feedback');
    const other = await inviteAndSignIn(cm, 'feedback-other');
    const design = await prisma.design.create({
      data: {
        title: 'Feedback Test Cardigan',
        designerId: designer.id,
        reviewStatus: 'APPROVED',
        active: true,
      },
    });
    const draft = await prisma.design.create({
      data: {
        title: 'Feedback Test Draft',
        designerId: designer.id,
        reviewStatus: 'DRAFT',
        active: false,
      },
    });

    const newMember = async (tier: 'FOUNDING' | 'ANNUAL') => {
      const member = await prisma.member.create({
        data: {
          shopifyCustomerId: `designer-e2e-fb-${Date.now()}-${Math.random()}`,
          email: uniqueEmail('fb-member'),
          firstName: 'Fictional',
          lastName: 'Member',
          membershipTier: tier,
        },
      });
      const token = jwt.sign({ sub: member.id }, process.env.JWT_SECRET!, {
        expiresIn: '1h',
      });
      return { member, cookie: `clc_session=${token}` };
    };
    const founding = await newMember('FOUNDING');
    const founding2 = await newMember('FOUNDING');
    const annual = await newMember('ANNUAL');
    const url = `/members/me/designs/${design.id}/feedback`;

    // Founding only, a visible design only, and real text.
    await request(server()).post(url).send({ body: 'Hi' }).expect(401);
    await request(server())
      .post(url)
      .set('Cookie', annual.cookie)
      .send({ body: 'Lovely colour.' })
      .expect(403);
    await request(server())
      .post(`/members/me/designs/${draft.id}/feedback`)
      .set('Cookie', founding.cookie)
      .send({ body: 'Lovely colour.' })
      .expect(404);
    await request(server())
      .post(url)
      .set('Cookie', founding.cookie)
      .send({ body: '' })
      .expect(400);
    await request(server())
      .post(url)
      .set('Cookie', founding.cookie)
      .send({ body: 'x'.repeat(1001) })
      .expect(400);
    const given = await request(server())
      .post(url)
      .set('Cookie', founding.cookie)
      .send({ body: '  Would love this in a longer length.  ' })
      .expect(201);
    expect(given.body.body).toBe('Would love this in a longer length.');

    // A member sees only their own feedback.
    const mine = await request(server())
      .get('/members/me/designs')
      .set('Cookie', founding.cookie)
      .expect(200);
    const mineCard = mine.body.find((d: { id: string }) => d.id === design.id);
    expect(mineCard.canGiveFeedback).toBe(true);
    expect(mineCard.myFeedback).toHaveLength(1);
    const theirs = await request(server())
      .get('/members/me/designs')
      .set('Cookie', founding2.cookie)
      .expect(200);
    expect(
      theirs.body.find((d: { id: string }) => d.id === design.id).myFeedback,
    ).toHaveLength(0);
    const annualView = await request(server())
      .get('/members/me/designs')
      .set('Cookie', annual.cookie)
      .expect(200);
    expect(
      annualView.body.find((d: { id: string }) => d.id === design.id)
        .canGiveFeedback,
    ).toBe(false);

    // The designer sees the text and date only — nothing about the member.
    const seen = await request(server())
      .get(`/designer-portal/designs/${design.id}/feedback`)
      .set('Cookie', designer.cookie)
      .expect(200);
    expect(seen.body).toHaveLength(1);
    expect(Object.keys(seen.body[0]).sort()).toEqual([
      'body',
      'createdAt',
      'id',
    ]);
    expect(JSON.stringify(seen.body)).not.toContain(founding.member.email);
    const list = await request(server())
      .get('/designer-portal/designs')
      .set('Cookie', designer.cookie)
      .expect(200);
    expect(
      list.body.find((d: { id: string }) => d.id === design.id).feedbackCount,
    ).toBe(1);
    await request(server())
      .get(`/designer-portal/designs/${design.id}/feedback`)
      .set('Cookie', other.cookie)
      .expect(404);

    // DCC Admin (Content Manager) sees who wrote it; other roles can't.
    await request(server())
      .get(`/design-catalog/${design.id}/feedback`)
      .set('Cookie', await staffCookieFor('Event Manager'))
      .expect(403);
    const admin = await request(server())
      .get(`/design-catalog/${design.id}/feedback`)
      .set('Cookie', cm)
      .expect(200);
    expect(admin.body[0].member.email).toBe(founding.member.email);

    // Hiding removes it from the designer's view; showing brings it back.
    const fid = given.body.id as string;
    await request(server())
      .patch(`/design-catalog/feedback/${fid}`)
      .set('Cookie', cm)
      .send({ hidden: true })
      .expect(200);
    const hidden = await request(server())
      .get(`/designer-portal/designs/${design.id}/feedback`)
      .set('Cookie', designer.cookie)
      .expect(200);
    expect(hidden.body).toHaveLength(0);
    await request(server())
      .patch(`/design-catalog/feedback/${fid}`)
      .set('Cookie', cm)
      .send({ hidden: false })
      .expect(200);

    // A member can delete only their own feedback.
    await request(server())
      .delete(`${url}/${fid}`)
      .set('Cookie', founding2.cookie)
      .expect(404);
    await request(server())
      .delete(`${url}/${fid}`)
      .set('Cookie', founding.cookie)
      .expect(200);
    expect(await prisma.designFeedback.count({ where: { id: fid } })).toBe(0);

    // Admin can delete feedback.
    const second = await request(server())
      .post(url)
      .set('Cookie', founding2.cookie)
      .send({ body: 'Beautiful texture.' })
      .expect(201);
    await request(server())
      .delete(`/design-catalog/feedback/${second.body.id}`)
      .set('Cookie', cm)
      .expect(200);

    // Deleting the member deletes their feedback (GDPR).
    await request(server())
      .post(url)
      .set('Cookie', founding2.cookie)
      .send({ body: 'Please make a navy version.' })
      .expect(201);
    await prisma.member.delete({ where: { id: founding2.member.id } });
    expect(
      await prisma.designFeedback.count({
        where: { memberId: founding2.member.id },
      }),
    ).toBe(0);

    // At most 10 per member per day.
    await prisma.designFeedback.createMany({
      data: Array.from({ length: 10 }, (_, i) => ({
        designId: design.id,
        memberId: founding.member.id,
        body: `Fictional feedback ${i}`,
      })),
    });
    await request(server())
      .post(url)
      .set('Cookie', founding.cookie)
      .send({ body: 'One more.' })
      .expect(429);

    await prisma.design.deleteMany({
      where: { id: { in: [design.id, draft.id] } },
    });
    await prisma.member.deleteMany({
      where: { id: { in: [founding.member.id, annual.member.id] } },
    });
  });
  it('Public profile: designer chooses what is shown, nothing goes public until DCC Admin approves, later changes need approval again', async () => {
    const cm = await staffCookieFor('Content Manager');
    const d = await inviteAndSignIn(cm, 'profile');

    // Choose details and a photo; nothing is public yet.
    await request(server())
      .patch('/designer-portal/me')
      .set('Cookie', d.cookie)
      .send({
        bio: 'Fictional knitwear designer.',
        country: 'Norway',
        instagram: '@fictional',
        publicFields: ['bio', 'country', 'photo', 'not-a-field'],
      })
      .expect(400);
    const saved = await request(server())
      .patch('/designer-portal/me')
      .set('Cookie', d.cookie)
      .send({
        bio: 'Fictional knitwear designer.',
        country: 'Norway',
        instagram: '@fictional',
        publicFields: ['photo', 'country', 'bio'],
      })
      .expect(200);
    expect(saved.body.publicFields).toEqual(['photo', 'bio', 'country']);
    await request(server())
      .post('/designer-portal/me/photo')
      .set('Cookie', d.cookie)
      .attach('file', join(__dirname, 'fixtures', 'test-payload.svg'))
      .expect(400);
    const withPhoto = await request(server())
      .post('/designer-portal/me/photo')
      .set('Cookie', d.cookie)
      .attach('file', image)
      .expect(201);
    const photoUrl = withPhoto.body.photoUrl as string;
    expect(photoUrl).toMatch(/^\/uploads\/designers\/.+\.jpg$/);
    expect(withPhoto.body.publicPreview).toEqual({
      name: `Designer profile`,
      photoUrl,
      bio: 'Fictional knitwear designer.',
      country: 'Norway',
    });
    expect(withPhoto.body.publicProfile).toBeNull();

    // Submitting needs Level 2 (an approved designer).
    await prisma.designer.update({
      where: { id: d.id },
      data: { status: 'IN_REVIEW' },
    });
    await request(server())
      .post('/designer-portal/me/public-profile/submit')
      .set('Cookie', d.cookie)
      .expect(403);
    await prisma.designer.update({
      where: { id: d.id },
      data: { status: 'ACTIVE' },
    });
    const submitted = await request(server())
      .post('/designer-portal/me/public-profile/submit')
      .set('Cookie', d.cookie)
      .expect(201);
    expect(submitted.body.profileReviewStatus).toBe('SUBMITTED');
    expect(submitted.body.pendingProfile.email).toBeUndefined();
    expect(submitted.body.pendingProfile.instagram).toBeUndefined();
    expect(submitted.body.publicProfile).toBeNull();

    // Only Content Manager can review, and only a submitted profile.
    await request(server())
      .post(`/designer-catalog/${d.id}/profile-review`)
      .set('Cookie', await staffCookieFor('Event Manager'))
      .send({ decision: 'APPROVE' })
      .expect(403);
    await request(server())
      .post(`/designer-catalog/${d.id}/profile-review`)
      .set('Cookie', cm)
      .send({ decision: 'REQUEST_CHANGES', note: 'Please add a longer bio.' })
      .expect(201);
    await request(server())
      .post(`/designer-catalog/${d.id}/profile-review`)
      .set('Cookie', cm)
      .send({ decision: 'APPROVE' })
      .expect(400);
    let me = await request(server())
      .get('/designer-portal/me')
      .set('Cookie', d.cookie)
      .expect(200);
    expect(me.body.profileReviewStatus).toBe('CHANGES_REQUESTED');
    expect(me.body.profileReviewNote).toBe('Please add a longer bio.');
    expect(me.body.publicProfile).toBeNull();

    await request(server())
      .post('/designer-portal/me/public-profile/submit')
      .set('Cookie', d.cookie)
      .expect(201);
    await request(server())
      .post(`/designer-catalog/${d.id}/profile-review`)
      .set('Cookie', cm)
      .send({ decision: 'APPROVE' })
      .expect(201);
    me = await request(server())
      .get('/designer-portal/me')
      .set('Cookie', d.cookie)
      .expect(200);
    expect(me.body.publicProfile.photoUrl).toBe(photoUrl);
    expect(me.body.hasUnsubmittedChanges).toBe(false);

    // Nothing to resubmit until something changes.
    await request(server())
      .post('/designer-portal/me/public-profile/submit')
      .set('Cookie', d.cookie)
      .expect(400);

    // A later change (new photo, new bio) stays private until approved; the
    // live photo file is kept meanwhile.
    const changed = await request(server())
      .patch('/designer-portal/me')
      .set('Cookie', d.cookie)
      .send({ bio: 'Changed bio.' })
      .expect(200);
    expect(changed.body.hasUnsubmittedChanges).toBe(true);
    const newPhoto = await request(server())
      .post('/designer-portal/me/photo')
      .set('Cookie', d.cookie)
      .attach('file', image)
      .expect(201);
    await expect(
      fs.access(join(process.cwd(), photoUrl.slice(1))),
    ).resolves.toBeUndefined();
    await request(server())
      .post('/designer-portal/me/public-profile/submit')
      .set('Cookie', d.cookie)
      .expect(201);
    me = await request(server())
      .get('/designer-portal/me')
      .set('Cookie', d.cookie)
      .expect(200);
    expect(me.body.publicProfile.bio).toBe('Fictional knitwear designer.');
    expect(me.body.pendingProfile.bio).toBe('Changed bio.');

    // Approval replaces the live version and removes the old photo file.
    await request(server())
      .post(`/designer-catalog/${d.id}/profile-review`)
      .set('Cookie', cm)
      .send({ decision: 'APPROVE' })
      .expect(201);
    me = await request(server())
      .get('/designer-portal/me')
      .set('Cookie', d.cookie)
      .expect(200);
    expect(me.body.publicProfile.bio).toBe('Changed bio.');
    expect(me.body.publicProfile.photoUrl).toBe(newPhoto.body.photoUrl);
    await expect(
      fs.access(join(process.cwd(), photoUrl.slice(1))),
    ).rejects.toThrow();

    // The designer can take the public profile down at any time.
    const withdrawn = await request(server())
      .delete('/designer-portal/me/public-profile')
      .set('Cookie', d.cookie)
      .expect(200);
    expect(withdrawn.body.publicProfile).toBeNull();
    expect(withdrawn.body.profileReviewStatus).toBe('NOT_SUBMITTED');

    const audit = await prisma.auditLog.findMany({
      where: { targetId: d.id, action: { startsWith: 'designer.profile_' } },
      select: { action: true },
    });
    expect(audit.map((a) => a.action)).toEqual(
      expect.arrayContaining([
        'designer.profile_submitted',
        'designer.profile_changes_requested',
        'designer.profile_approved',
        'designer.profile_withdrawn',
      ]),
    );

    await request(server())
      .delete('/designer-portal/me/photo')
      .set('Cookie', d.cookie)
      .expect(200);
  });
  it("Members see only the DCC-approved public profile, linked from the designer's designs", async () => {
    const cm = await staffCookieFor('Content Manager');
    const d = await inviteAndSignIn(cm, 'public-page');
    const design = await prisma.design.create({
      data: {
        title: 'Public Page Test Wrap',
        designerId: d.id,
        reviewStatus: 'APPROVED',
        active: true,
      },
    });
    const founding = await memberCookie('FOUNDING');
    const annual = await memberCookie('ANNUAL');
    const newsletterMember = await prisma.member.create({
      data: {
        shopifyCustomerId: `designer-e2e-nl-${Date.now()}-${Math.random()}`,
        email: uniqueEmail('nl'),
        membershipTier: 'NEWSLETTER',
      },
    });
    const newsletter = `clc_session=${jwt.sign({ sub: newsletterMember.id }, process.env.JWT_SECRET!, { expiresIn: '1h' })}`;
    const card = async (cookie: string) =>
      (
        await request(server())
          .get('/members/me/designs')
          .set('Cookie', cookie)
          .expect(200)
      ).body.find((x: { id: string }) => x.id === design.id);

    // No approved profile yet: no link, no page.
    expect((await card(founding)).designerProfileId).toBeNull();
    await request(server())
      .get(`/members/me/designers/${d.id}`)
      .set('Cookie', founding)
      .expect(404);

    await request(server())
      .patch('/designer-portal/me')
      .set('Cookie', d.cookie)
      .send({
        bio: 'Approved bio.',
        country: 'Norway',
        website: 'private.example.com',
        publicFields: ['bio'],
      })
      .expect(200);
    await request(server())
      .post('/designer-portal/me/public-profile/submit')
      .set('Cookie', d.cookie)
      .expect(201);
    // Submitted but not approved: still nothing public.
    await request(server())
      .get(`/members/me/designers/${d.id}`)
      .set('Cookie', founding)
      .expect(404);
    await request(server())
      .post(`/designer-catalog/${d.id}/profile-review`)
      .set('Cookie', cm)
      .send({ decision: 'APPROVE' })
      .expect(201);

    expect((await card(founding)).designerProfileId).toBe(d.id);
    const page = await request(server())
      .get(`/members/me/designers/${d.id}`)
      .set('Cookie', annual)
      .expect(200);
    expect(page.body.profile).toEqual({
      name: 'Designer public-page',
      bio: 'Approved bio.',
    });
    expect(page.body.designs.map((x: { id: string }) => x.id)).toEqual([
      design.id,
    ]);
    expect(JSON.stringify(page.body)).not.toContain(d.email);
    expect(JSON.stringify(page.body)).not.toContain('private.example.com');

    // A later private edit doesn't change the public page.
    await request(server())
      .patch('/designer-portal/me')
      .set('Cookie', d.cookie)
      .send({ bio: 'Unapproved edit.' })
      .expect(200);
    const again = await request(server())
      .get(`/members/me/designers/${d.id}`)
      .set('Cookie', founding)
      .expect(200);
    expect(again.body.profile.bio).toBe('Approved bio.');

    // Not for tiers without the Design Lab.
    await request(server())
      .get(`/members/me/designers/${d.id}`)
      .set('Cookie', newsletter)
      .expect(403);

    // A suspended designer's profile disappears.
    await prisma.designer.update({
      where: { id: d.id },
      data: { status: 'SUSPENDED' },
    });
    await request(server())
      .get(`/members/me/designers/${d.id}`)
      .set('Cookie', founding)
      .expect(404);
    expect((await card(founding)).designerProfileId).toBeNull();

    await prisma.design.delete({ where: { id: design.id } });
    await prisma.member.delete({ where: { id: newsletterMember.id } });
  });
});
