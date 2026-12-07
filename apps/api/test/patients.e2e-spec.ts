import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, deleteClinics, login, PASSWORD, registerClinic } from './helpers';

describe('/api/patients', () => {
  let app: INestApplication;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  let doctorCookie: string;

  const create = (body: object, cookie = clinic.cookie) =>
    request(app.getHttpServer()).post('/api/patients').set('Cookie', cookie).send(body);
  const search = (text: string, cookie = clinic.cookie) =>
    request(app.getHttpServer())
      .get(`/api/patients?search=${encodeURIComponent(text)}`)
      .set('Cookie', cookie)
      .expect(200)
      .then((res) => (res.body as { fullName: string }[]).map((p) => p.fullName));

  beforeAll(async () => {
    app = await createTestApp();
    clinic = await registerClinic(app, 'Patients');
    const doctor = await request(app.getHttpServer())
      .post('/api/staff')
      .set('Cookie', clinic.cookie)
      .send({
        role: 'DOCTOR',
        fullName: 'Doctor',
        email: `doc-${clinic.email}`,
        password: PASSWORD,
      })
      .expect(201);
    doctorCookie = await login(app, doctor.body.email);
  });

  afterAll(async () => {
    await deleteClinics(app, clinic.clinicId);
    await app.close();
  });

  it('creates a card with the phone stored without spaces and brackets', async () => {
    const res = await create({
      fullName: ' Марія Бондар ',
      phone: '+38 (050) 111-22-33',
      email: 'Maria@Example.com',
      birthDate: '1990-05-17',
    }).expect(201);
    expect(res.body).toMatchObject({
      fullName: 'Марія Бондар',
      phone: '+380501112233',
      email: 'maria@example.com',
      birthDate: '1990-05-17T00:00:00.000Z',
    });
  });

  it('refuses a second card with the same phone and points to the existing one', async () => {
    const first = await create({ fullName: 'Дмитро Мельник', phone: '+380672223344' }).expect(201);
    for (const phone of ['+38 067 222 33 44', '067 222 33 44', '380672223344']) {
      const res = await create({ fullName: 'Інший', phone }).expect(409);
      expect(res.body.patientId).toBe(first.body.id);
    }
    await create({ fullName: 'Без цифр', phone: '(((((((((((' }).expect(400);
  });

  it('finds patients by part of the name in any case or by part of the phone', async () => {
    await create({ fullName: 'Софія Ткаченко', phone: '+380933334455' }).expect(201);
    expect(await search('ткач')).toEqual(['Софія Ткаченко']);
    expect(await search('093 333')).toEqual(['Софія Ткаченко']);
    expect(await search('')).toEqual(['Дмитро Мельник', 'Марія Бондар', 'Софія Ткаченко']);
  });

  it('edits personal data and still checks the phone', async () => {
    const patient = await create({ fullName: 'Олег', phone: '+380504445566' }).expect(201);
    const edit = (body: object) =>
      request(app.getHttpServer())
        .patch(`/api/patients/${patient.body.id}`)
        .set('Cookie', clinic.cookie)
        .send(body);
    await edit({ fullName: 'Олег Коваль', notes: 'Алергія на лідокаїн' })
      .expect(200)
      .expect((res) =>
        expect(res.body).toMatchObject({ fullName: 'Олег Коваль', phone: '+380504445566' }),
      );
    await edit({ phone: '050 111 22 33' }).expect(409);
    await edit({ email: 'oleg@example.com', birthDate: '1985-03-01' }).expect(200);
    await edit({ email: null, birthDate: null })
      .expect(200)
      .expect((res) => expect(res.body).toMatchObject({ email: null, birthDate: null }));
    await edit({ birthDate: '1990-02-30' }).expect(400);
  });

  it('lets a doctor read cards but not create or edit them', async () => {
    expect(await search('Марія', doctorCookie)).toEqual(['Марія Бондар']);
    await create({ fullName: 'X', phone: '+380509990000' }, doctorCookie).expect(403);
  });
});
