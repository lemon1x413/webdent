import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { setupApp } from '../src/setup';

export const PASSWORD = 'long-enough';

export async function createTestApp() {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  setupApp(app);
  await app.init();
  return app;
}

/** The `session=...` pair from a login response, ready for a Cookie header. */
export const cookieOf = (res: request.Response) => String(res.headers['set-cookie']).split(';')[0];

export async function login(app: INestApplication, email: string, password = PASSWORD) {
  const res = await request(app.getHttpServer())
    .post('/api/auth/login')
    .send({ email, password })
    .expect(200);
  return cookieOf(res);
}

/** Registers a new clinic with a unique owner email and signs the owner in. */
export async function registerClinic(app: INestApplication, name: string) {
  const email = `${name.toLowerCase()}-${crypto.randomUUID()}@test.webdent`;
  const res = await request(app.getHttpServer())
    .post('/api/auth/register')
    .send({ clinicName: name, fullName: `${name} Owner`, email, password: PASSWORD })
    .expect(201);
  return { clinicId: res.body.clinicId as string, email, cookie: await login(app, email) };
}

export async function deleteClinics(app: INestApplication, ...clinicIds: string[]) {
  await app.get(PrismaService).clinic.deleteMany({ where: { id: { in: clinicIds } } });
}
