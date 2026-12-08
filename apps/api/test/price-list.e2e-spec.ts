import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, deleteClinics, login, PASSWORD, registerClinic } from './helpers';

describe('/api/price-list', () => {
  let app: INestApplication;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  let doctorCookie: string;

  const http = () => request(app.getHttpServer());
  const add = (body: object, cookie = clinic.cookie) =>
    http().post('/api/price-list').set('Cookie', cookie).send(body);
  const list = (query = {}, cookie = clinic.cookie) =>
    http().get('/api/price-list').query(query).set('Cookie', cookie).expect(200);
  const remove = (id: string) =>
    http().delete(`/api/price-list/${id}`).set('Cookie', clinic.cookie);

  beforeAll(async () => {
    app = await createTestApp();
    clinic = await registerClinic(app, 'Prices');
    const email = `doc-${clinic.email}`;
    await http()
      .post('/api/staff')
      .set('Cookie', clinic.cookie)
      .send({ role: 'DOCTOR', fullName: 'Doctor', email, password: PASSWORD })
      .expect(201);
    doctorCookie = await login(app, email);
  });

  afterAll(async () => {
    await deleteClinics(app, clinic.clinicId);
    await app.close();
  });

  it('lets the owner add and edit services, and every role read and search them', async () => {
    const filling = await add({
      name: ' Пломба світлова ',
      price: 1800.5,
      description: ' Фотополімер ',
    }).expect(201);
    expect(filling.body).toMatchObject({
      name: 'Пломба світлова',
      price: '1800.5',
      description: 'Фотополімер',
      hidden: false,
    });
    await add({ name: 'Консультація', price: 400 }).expect(201);

    await http()
      .patch(`/api/price-list/${filling.body.id}`)
      .set('Cookie', clinic.cookie)
      .send({ price: 1900, description: null })
      .expect(200);
    const res = await list({ search: 'ПЛОМБ' }, doctorCookie);
    expect(res.body).toEqual([
      expect.objectContaining({ name: 'Пломба світлова', price: '1900', description: null }),
    ]);
  });

  it('accepts only positive prices with at most two decimals', async () => {
    for (const price of [0, -5, 10.555, '100', 100_000_000]) {
      await add({ name: 'Bad', price }).expect(400);
    }
    await add({ name: '  ', price: 100 }).expect(400);
  });

  it('keeps the price list to the owner', async () => {
    await add({ name: 'By doctor', price: 100 }, doctorCookie).expect(403);
  });

  it('deletes an unused service and hides a used one, keeping its bills', async () => {
    const unused = await add({ name: 'Unused', price: 100 }).expect(201);
    await remove(unused.body.id).expect(204);

    const used = await add({ name: 'Used', price: 300 }).expect(201);
    const { clinicId } = clinic;
    const db = app.get(PrismaService).forClinic(clinicId);
    const owner = await db.user.findFirstOrThrow({ where: { role: 'OWNER' } });
    const patient = await db.patient.create({
      data: { clinicId, fullName: 'Patient', phone: '+380501112233' },
    });
    const appointment = await db.appointment.create({
      data: {
        clinicId,
        patientId: patient.id,
        doctorId: owner.id,
        startsAt: new Date('2026-12-01T08:00Z'),
        endsAt: new Date('2026-12-01T08:30Z'),
      },
    });
    await db.visit.create({
      data: {
        clinicId,
        appointmentId: appointment.id,
        services: { create: { serviceId: used.body.id, name: 'Used', price: 300 } },
      },
    });
    await remove(used.body.id).expect(204);

    // A doctor adds the service right after the usage count said 0: it is hidden, not a 500.
    await request(app.getHttpServer())
      .patch(`/api/price-list/${used.body.id}`)
      .set('Cookie', clinic.cookie)
      .send({ hidden: false })
      .expect(200);
    const prisma = app.get(PrismaService);
    const forClinic = prisma.forClinic.bind(prisma);
    jest.spyOn(prisma, 'forClinic').mockImplementationOnce((id: string) => {
      const real = forClinic(id);
      return {
        service: real.service,
        visitService: { count: () => Promise.resolve(0) },
      } as unknown as ReturnType<typeof forClinic>;
    });
    await remove(used.body.id).expect(204);

    const names = (await list()).body.map((s: { name: string; hidden: boolean }) => [
      s.name,
      s.hidden,
    ]);
    expect(names).toContainEqual(['Used', true]);
    expect(names).not.toContainEqual(['Unused', false]);
    await remove(crypto.randomUUID()).expect(404);
  });
});
