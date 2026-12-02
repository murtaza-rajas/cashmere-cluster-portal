import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as jwt from 'jsonwebtoken';
import { join } from 'path';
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
});
