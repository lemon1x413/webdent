import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { cookieOf, createTestApp, deleteClinics, registerClinic } from './helpers';

describe('POST /api/auth/password', () => {
  let app: INestApplication;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  const email = `password-${Date.now()}@test.webdent`;
  const password = 'long-enough';

  const login = (pwd: string) =>
    request(app.getHttpServer()).post('/api/auth/login').send({ email, password: pwd });

  beforeAll(async () => {
    app = await createTestApp();
    clinic = await registerClinic(app, 'Smile', email);
  });

  afterAll(async () => {
    await deleteClinics(app, clinic.clinicId);
    await app.close();
  });

  it('rejects a wrong current password', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/password')
      .set('Cookie', clinic.cookie)
      .send({ currentPassword: 'wrong-password', newPassword: 'new-password' })
      .expect(403);
  });

  it('keeps this session, signs out the others and accepts only the new password', async () => {
    const http = app.getHttpServer();
    const thisDevice = cookieOf(await login(password));
    const otherDevice = cookieOf(await login(password));

    const res = await request(http)
      .post('/api/auth/password')
      .set('Cookie', thisDevice)
      .send({ currentPassword: password, newPassword: 'new-password' })
      .expect(204);

    await request(http).get('/api/auth/me').set('Cookie', cookieOf(res)).expect(200);
    await request(http).get('/api/auth/me').set('Cookie', thisDevice).expect(401);
    await request(http).get('/api/auth/me').set('Cookie', otherDevice).expect(401);
    await login(password).expect(401);
    await login('new-password').expect(200);
  });
});
