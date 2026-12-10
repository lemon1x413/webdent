import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, deleteClinics, PASSWORD } from './helpers';

describe('POST /api/auth/register', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const email = `owner-${Date.now()}@test.webdent`;
  const body = { clinicName: 'Smile', fullName: 'Owner', email, password: PASSWORD };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    const owner = await prisma.user.findUnique({ where: { email } });
    if (owner) await deleteClinics(app, owner.clinicId);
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
    const types = await prisma.forClinic(res.body.clinicId).appointmentType.findMany();
    expect(types.map((t) => t.name).sort()).toEqual([
      'Консультація',
      'Лікування',
      'Професійна чистка',
    ]);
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
