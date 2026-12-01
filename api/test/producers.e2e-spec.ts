import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as jwt from 'jsonwebtoken';
import { PrismaService } from '../src/prisma/prisma.service';
import { TransactionalEmailService } from '../src/email/transactional-email.service';
import { createTestApp } from './test-app.util';

// DCC Producer Portal, first step: staff add a producer, the producer signs
// in with an email code and fills in the factory profile. Email is mocked.
describe('Producer Portal (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let sendSpy: jest.SpyInstance;
  const sent: { to: string; text: string }[] = [];
  let ipCounter = 100;
  const ip = () => `198.51.100.${(ipCounter += 1) % 250}, 10.0.0.1`;
  // Applications are limited per IP and the audit log keeps them, so each
  // run uses fresh addresses.
  const freshIp = () =>
    `198.18.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}`;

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
    `producer-e2e-${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;

  async function staffCookieFor(roleName: string): Promise<string> {
    const role = await prisma.role.findUniqueOrThrow({
      where: { name: roleName },
    });
    const staff = await prisma.staffUser.create({
      data: { email: uniqueEmail('staff'), name: `Test ${roleName}` },
    });
    await prisma.staffRoleAssignment.create({
      data: { staffUserId: staff.id, roleId: role.id },
    });
    const token = jwt.sign({ sub: staff.id }, process.env.STAFF_JWT_SECRET!, {
      expiresIn: '1h',
    });
    return `clc_staff_session=${token}`;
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
      .post('/producer-catalog')
      .set('Cookie', staffCookie)
      .send({
        email: email.toUpperCase(),
        companyName: 'Test Knit Ltd',
        country: 'Mongolia',
      })
      .expect(201);
    await request(server())
      .post('/auth/producer-email/request')
      .set('X-Forwarded-For', ip())
      .send({ email })
      .expect(202);
    const ok = await request(server())
      .post('/auth/producer-email/verify')
      .send({ email, code: lastCodeFor(email) })
      .expect(200);
    const cookie = (ok.headers['set-cookie'] as unknown as string[])
      .find((c) => c.startsWith('dcc_producer_session='))!
      .split(';')[0];
    return { id: invited.body.id as string, email, cookie };
  }

  it('only Content Manager (or Super Administrator) can add producers', async () => {
    await request(server())
      .post('/producer-catalog')
      .send({ email: uniqueEmail('x'), companyName: 'X' })
      .expect(401);
    await request(server())
      .post('/producer-catalog')
      .set('Cookie', await staffCookieFor('Member Support'))
      .send({ email: uniqueEmail('x'), companyName: 'X' })
      .expect(403);
    const cm = await staffCookieFor('Content Manager');
    const email = uniqueEmail('dup');
    await request(server())
      .post('/producer-catalog')
      .set('Cookie', cm)
      .send({ email, companyName: 'A' })
      .expect(201);
    await request(server())
      .post('/producer-catalog')
      .set('Cookie', cm)
      .send({ email, companyName: 'B' })
      .expect(409);
  });

  it('a producer signs in and fills in the factory profile; staff see it', async () => {
    const cm = await staffCookieFor('Content Manager');
    const p = await inviteAndSignIn(cm, 'profile');

    const me = await request(server())
      .get('/producer-portal/me')
      .set('Cookie', p.cookie)
      .expect(200);
    expect(me.body).toMatchObject({
      email: p.email,
      companyName: 'Test Knit Ltd',
    });

    const updated = await request(server())
      .patch('/producer-portal/me')
      .set('Cookie', p.cookie)
      .send({
        products: 'Knitwear, scarves',
        materials: 'Cashmere, yak',
        minimumOrder: '50 pieces per style',
        leadTime: '6–8 weeks',
        monthlyCapacity: '2,000 pieces',
        city: '  ',
      })
      .expect(200);
    expect(updated.body).toMatchObject({
      products: 'Knitwear, scarves',
      leadTime: '6–8 weeks',
      city: null,
      companyName: 'Test Knit Ltd',
    });

    // A producer can't change their own status.
    await request(server())
      .patch('/producer-portal/me')
      .set('Cookie', p.cookie)
      .send({ status: 'SUSPENDED' })
      .expect(400);

    const list = await request(server())
      .get('/producer-catalog')
      .set('Cookie', cm)
      .expect(200);
    const row = list.body.find((x: { id: string }) => x.id === p.id);
    expect(row).toMatchObject({ materials: 'Cashmere, yak' });
    expect(row.lastSignInAt).toBeTruthy();
  });

  it('keeps producer sessions apart from designer, member and staff sessions', async () => {
    const cm = await staffCookieFor('Content Manager');
    const p = await inviteAndSignIn(cm, 'apart');
    await request(server())
      .get('/producer-portal/me')
      .set('Cookie', cm)
      .expect(401);
    // Same id, signed as a designer or with the member secret: rejected.
    const asDesigner = p.cookie.replace(
      'dcc_producer_session=',
      'dcc_designer_session=',
    );
    await request(server())
      .get('/designer-portal/me')
      .set('Cookie', asDesigner)
      .expect(401);
    const forged = jwt.sign(
      { sub: p.id, typ: 'producer' },
      process.env.JWT_SECRET!,
    );
    await request(server())
      .get('/producer-portal/me')
      .set('Cookie', `dcc_producer_session=${forged}`)
      .expect(401);
  });

  it('a suspended producer is signed out and gets no code', async () => {
    const cm = await staffCookieFor('Content Manager');
    const p = await inviteAndSignIn(cm, 'suspend');
    await request(server())
      .patch(`/producer-catalog/${p.id}`)
      .set('Cookie', cm)
      .send({ status: 'SUSPENDED' })
      .expect(200);
    await request(server())
      .get('/producer-portal/me')
      .set('Cookie', p.cookie)
      .expect(401);
    await prisma.emailLoginCode.deleteMany({ where: { email: p.email } });
    const before = sent.length;
    await request(server())
      .post('/auth/producer-email/request')
      .set('X-Forwarded-For', ip())
      .send({ email: p.email })
      .expect(202);
    expect(sent.length).toBe(before);
  });

  it('Level 1: a factory applies, signs in to follow it, and staff approve it', async () => {
    const email = uniqueEmail('apply');
    const applyIp = freshIp();
    // Consent is required.
    await request(server())
      .post('/producer-application')
      .set('X-Forwarded-For', applyIp)
      .send({ email, companyName: 'Applicant Knit', acceptPrivacy: false })
      .expect(400);
    // A status can't be smuggled in.
    await request(server())
      .post('/producer-application')
      .set('X-Forwarded-For', applyIp)
      .send({
        email,
        companyName: 'Applicant Knit',
        acceptPrivacy: true,
        status: 'ACTIVE',
      })
      .expect(400);
    const applied = await request(server())
      .post('/producer-application')
      .set('X-Forwarded-For', applyIp)
      .send({
        email,
        companyName: 'Applicant Knit',
        products: 'Scarves',
        acceptPrivacy: true,
      })
      .expect(201);
    expect(applied.body).toEqual({ email, status: 'APPLIED' });
    await request(server())
      .post('/producer-application')
      .set('X-Forwarded-For', applyIp)
      .send({ email, companyName: 'Again', acceptPrivacy: true })
      .expect(409);

    // The applicant signs in and updates the application.
    await request(server())
      .post('/auth/producer-email/request')
      .set('X-Forwarded-For', ip())
      .send({ email })
      .expect(202);
    const ok = await request(server())
      .post('/auth/producer-email/verify')
      .send({ email, code: lastCodeFor(email) })
      .expect(200);
    const cookie = (ok.headers['set-cookie'] as unknown as string[])
      .find((c) => c.startsWith('dcc_producer_session='))!
      .split(';')[0];
    const me = await request(server())
      .patch('/producer-portal/me')
      .set('Cookie', cookie)
      .send({ monthlyCapacity: '500 pieces' })
      .expect(200);
    expect(me.body).toMatchObject({
      status: 'APPLIED',
      products: 'Scarves',
      monthlyCapacity: '500 pieces',
    });

    // Staff move it through the steps and approve it.
    const cm = await staffCookieFor('Content Manager');
    for (const status of ['IN_REVIEW', 'MEETING', 'ACTIVE']) {
      await request(server())
        .patch(`/producer-catalog/${me.body.id}`)
        .set('Cookie', cm)
        .send({ status })
        .expect(200);
    }
    const after = await request(server())
      .get('/producer-portal/me')
      .set('Cookie', cookie)
      .expect(200);
    expect(after.body.status).toBe('ACTIVE');
  });

  it('limits applications per connection', async () => {
    const applyIp = freshIp();
    for (let i = 0; i < 5; i += 1) {
      await request(server())
        .post('/producer-application')
        .set('X-Forwarded-For', applyIp)
        .send({
          email: uniqueEmail(`flood${i}`),
          companyName: 'Flood',
          acceptPrivacy: true,
        })
        .expect(201);
    }
    await request(server())
      .post('/producer-application')
      .set('X-Forwarded-For', applyIp)
      .send({
        email: uniqueEmail('flood'),
        companyName: 'Flood',
        acceptPrivacy: true,
      })
      .expect(429);
  });
});
