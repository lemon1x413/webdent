import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { setupApp } from '../src/setup';

describe('POST /api/auth/login and /logout', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const email = `login-${Date.now()}@test.webdent`;
  const password = 'long-enough';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ clinicName: 'Smile', fullName: 'Owner', email, password })
      .expect(201);
  });

  afterAll(async () => {
    const owner = await prisma.user.findUnique({ where: { email } });
    if (owner) await prisma.clinic.delete({ where: { id: owner.clinicId } });
    await app.close();
  });

  it('sets an httpOnly session cookie with the user, clinic, role and token version', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: email.toUpperCase(), password })
      .expect(200);
    expect(res.body).toMatchObject({ role: 'OWNER', fullName: 'Owner' });

    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/^session=.+; Max-Age=28800; .*HttpOnly; Secure; SameSite=Lax/);
    const token = cookie.slice('session='.length, cookie.indexOf(';'));
    expect(app.get(JwtService).verify(token)).toMatchObject({
      sub: res.body.id,
      clinicId: res.body.clinicId,
      role: 'OWNER',
      tv: 0,
    });
  });

  it.each([
    ['a wrong password', { email, password: 'wrong-password' }],
    ['an unknown email', { email: `nobody-${email}`, password }],
  ])('rejects %s with the same 401', (_, body) =>
    request(app.getHttpServer())
      .post('/api/auth/login')
      .send(body)
      .expect(401)
      .expect((res) => expect(res.headers['set-cookie']).toBeUndefined()),
  );

  it('clears the cookie on logout', async () => {
    const res = await request(app.getHttpServer()).post('/api/auth/logout').expect(204);
    expect(String(res.headers['set-cookie'])).toMatch(/^session=; .*Expires=Thu, 01 Jan 1970/);
  });
});
