import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { setupApp } from '../src/setup';

describe('POST /api/auth/register', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const email = `owner-${Date.now()}@test.webdent`;
  const body = { clinicName: 'Smile', fullName: 'Owner', email, password: 'long-enough' };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    const owner = await prisma.user.findUnique({ where: { email } });
    if (owner) await prisma.clinic.delete({ where: { id: owner.clinicId } });
    await app.close();
  });

  it('creates the clinic with an owner whose password is hashed', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ ...body, role: 'ADMIN' })
      .expect(201);
    const owner = await prisma.user.findUniqueOrThrow({ where: { id: res.body.userId } });
    expect(owner).toMatchObject({ clinicId: res.body.clinicId, role: 'OWNER', email });
    expect(owner.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it('rejects the same email in another letter case', () =>
    request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ ...body, email: email.toUpperCase() })
      .expect(409));

  it('rejects a short password', () =>
    request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ ...body, password: 'short' })
      .expect(400));
});
