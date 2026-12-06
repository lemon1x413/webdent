import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { setupApp } from '../src/setup';

describe('rate limits on sign-in', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const email = `throttle-${Date.now()}@test.webdent`;
  const password = 'long-enough';
  const login = (ip: string, pwd: string, to = email) =>
    request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ email: to, password: pwd });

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

  it('stops guessing one account after 5 tries but not other IPs or accounts', async () => {
    for (let i = 0; i < 5; i++) await login('203.0.113.1', 'wrong-password').expect(401);
    await login('203.0.113.1', password).expect(429);
    await login('203.0.113.1', 'wrong-password', `other-${email}`).expect(401);
    await login('203.0.113.2', password).expect(200);
  });

  it('limits all requests from one IP to 30 a minute', async () => {
    for (let i = 0; i < 30; i++) {
      await login('203.0.113.3', 'wrong-password', `user${i}@test.webdent`).expect(401);
    }
    await login('203.0.113.3', 'wrong-password', 'user30@test.webdent').expect(429);
  });
});
