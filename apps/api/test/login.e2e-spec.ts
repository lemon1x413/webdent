import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { createTestApp, deleteClinics, registerClinic } from './helpers';

describe('POST /api/auth/login and /logout', () => {
  let app: INestApplication;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  const email = `login-${Date.now()}@test.webdent`;
  const password = 'long-enough';

  beforeAll(async () => {
    app = await createTestApp();
    clinic = await registerClinic(app, 'Smile', email);
  });

  afterAll(async () => {
    await deleteClinics(app, clinic.clinicId);
    await app.close();
  });

  it('sets an httpOnly session cookie with the user, clinic, role and token version', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: email.toUpperCase(), password })
      .expect(200);
    expect(res.body).toMatchObject({ role: 'OWNER', fullName: 'Smile Owner' });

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
