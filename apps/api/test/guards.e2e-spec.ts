import { Controller, Get, INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { Roles } from '../src/auth/decorators';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, deleteClinics, registerClinic } from './helpers';

@Controller('test-owner-only')
class OwnerOnlyController {
  @Roles(['OWNER'])
  @Get()
  get() {
    return 'ok';
  }
}

describe('global JWT and role guards', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  let email: string;
  let ownerCookie: string;

  const sessionCookie = (payload: object) => `session=${app.get(JwtService).sign(payload)}`;

  beforeAll(async () => {
    app = await createTestApp([OwnerOnlyController]);
    prisma = app.get(PrismaService);
    clinic = await registerClinic(app, 'Guards');
    ({ email, cookie: ownerCookie } = clinic);
  });

  afterAll(async () => {
    await deleteClinics(app, clinic.clinicId);
    await app.close();
  });

  it('closes routes without @Public to guests', () =>
    request(app.getHttpServer()).get('/api/auth/me').expect(401));

  it('rejects a token signed with another secret', () =>
    request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', `session=${new JwtService({ secret: 'other' }).sign({ sub: 'x' })}`)
      .expect(401));

  it('returns the signed-in user', () =>
    request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', ownerCookie)
      .expect(200)
      .expect((res) =>
        expect(res.body).toMatchObject({
          role: 'OWNER',
          fullName: 'Guards Owner',
          clinicName: 'Guards',
        }),
      ));

  it('lets only the listed roles through @Roles', async () => {
    const http = app.getHttpServer();
    const owner = await prisma.user.findUniqueOrThrow({ where: { email } });
    const doctor = await prisma.user.create({
      data: {
        clinicId: owner.clinicId,
        role: 'DOCTOR',
        email: `doctor-${email}`,
        passwordHash: 'unused',
        fullName: 'Doctor',
      },
    });
    await request(http).get('/api/test-owner-only').set('Cookie', ownerCookie).expect(200);
    await request(http)
      .get('/api/test-owner-only')
      .set(
        'Cookie',
        sessionCookie({ sub: doctor.id, clinicId: doctor.clinicId, role: 'DOCTOR', tv: 0 }),
      )
      .expect(403);
  });

  it('revokes old tokens when tokenVersion grows', async () => {
    await prisma.user.update({ where: { email }, data: { tokenVersion: { increment: 1 } } });
    await request(app.getHttpServer()).get('/api/auth/me').set('Cookie', ownerCookie).expect(401);
    await prisma.user.update({ where: { email }, data: { tokenVersion: { decrement: 1 } } });
  });

  it('rejects the token of a removed user', async () => {
    await prisma.user.update({ where: { email }, data: { deletedAt: new Date() } });
    await request(app.getHttpServer()).get('/api/auth/me').set('Cookie', ownerCookie).expect(401);
    await prisma.user.update({ where: { email }, data: { deletedAt: null } });
  });
});
