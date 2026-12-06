import { Controller, Get, INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { Roles } from '../src/auth/decorators';
import { PrismaService } from '../src/prisma/prisma.service';
import { setupApp } from '../src/setup';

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
  const email = `guards-${Date.now()}@test.webdent`;
  let ownerCookie: string;

  const sessionCookie = (payload: object) => `session=${app.get(JwtService).sign(payload)}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [OwnerOnlyController],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    const http = app.getHttpServer();
    const password = 'long-enough';
    await request(http)
      .post('/api/auth/register')
      .send({ clinicName: 'Smile', fullName: 'Owner', email, password })
      .expect(201);
    const login = await request(http).post('/api/auth/login').send({ email, password });
    ownerCookie = String(login.headers['set-cookie']).split(';')[0];
  });

  afterAll(async () => {
    const owner = await prisma.user.findUnique({ where: { email } });
    if (owner) await prisma.clinic.delete({ where: { id: owner.clinicId } });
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
      .expect((res) => expect(res.body).toMatchObject({ role: 'OWNER', fullName: 'Owner' })));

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
