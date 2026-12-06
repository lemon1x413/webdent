import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { setupApp } from '../src/setup';

describe('POST /api/auth/password', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const email = `password-${Date.now()}@test.webdent`;
  const password = 'long-enough';

  const cookieOf = (res: request.Response) => String(res.headers['set-cookie']).split(';')[0];
  const login = (pwd: string) =>
    request(app.getHttpServer()).post('/api/auth/login').send({ email, password: pwd });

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

  it('rejects a wrong current password', async () => {
    const cookie = cookieOf(await login(password));
    await request(app.getHttpServer())
      .post('/api/auth/password')
      .set('Cookie', cookie)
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
