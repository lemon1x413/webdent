import { INestApplication } from '@nestjs/common';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import request from 'supertest';
import { clinicUploadsDir, imagePath } from '../src/common/uploads';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, deleteClinics, login, PASSWORD, PNG, registerClinic } from './helpers';

describe('images: upload to a visit and open by id', () => {
  let app: INestApplication;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  const doctors: { id: string; cookie: string }[] = [];
  let visitId: string;
  let imageId: string;

  const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  const upload = (file: Buffer | null, cookie = doctors[0].cookie, id = visitId) => {
    const req = request(app.getHttpServer())
      .post(`/api/visits/${id}/images`)
      .set('Cookie', cookie)
      .field('comment', ' Before treatment ');
    return file ? req.attach('file', file, { filename: 'x.png', contentType: 'image/png' }) : req;
  };

  beforeAll(async () => {
    app = await createTestApp();
    clinic = await registerClinic(app, 'Images');
    for (const name of ['Doctor 1', 'Doctor 2']) {
      const email = `${crypto.randomUUID()}@test.webdent`;
      const res = await request(app.getHttpServer())
        .post('/api/staff')
        .set('Cookie', clinic.cookie)
        .send({ role: 'DOCTOR', fullName: name, email, password: PASSWORD })
        .expect(201);
      doctors.push({ id: res.body.id, cookie: await login(app, email) });
    }
    const { clinicId } = clinic;
    const db = app.get(PrismaService).forClinic(clinicId);
    const patient = await db.patient.create({
      data: { clinicId, fullName: 'Patient', phone: '+380501112233' },
    });
    const appointment = await db.appointment.create({
      data: {
        clinicId,
        patientId: patient.id,
        doctorId: doctors[0].id,
        startsAt: new Date('2026-12-01T08:00Z'),
        endsAt: new Date('2026-12-01T08:30Z'),
      },
    });
    visitId = (await db.visit.create({ data: { clinicId, appointmentId: appointment.id } })).id;
  });

  afterAll(async () => {
    rmSync(clinicUploadsDir(clinic.clinicId), { recursive: true, force: true });
    await deleteClinics(app, clinic.clinicId);
    await app.close();
  });

  it('stores a PNG or a JPEG with its comment, typed by its bytes', async () => {
    const png = await upload(PNG).expect(201);
    imageId = png.body.id;
    expect(png.body).toMatchObject({
      visitId,
      mimeType: 'image/png',
      size: PNG.length,
      comment: 'Before treatment',
      uploadedById: doctors[0].id,
    });
    expect(readFileSync(imagePath(clinic.clinicId, png.body.id))).toEqual(PNG);

    // Sent as image/png, but the bytes say JPEG.
    expect((await upload(JPEG).expect(201)).body.mimeType).toBe('image/jpeg');
  });

  it('rejects a missing file, a file that is not an image and a file over 20 MB', async () => {
    await upload(null).expect(400);
    await upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')).expect(400);
    const tooBig = Buffer.alloc(20 * 1024 * 1024 + 1);
    PNG.copy(tooBig);
    await upload(tooBig).expect(413);
    expect(await app.get(PrismaService).image.count({ where: { visitId } })).toBe(2);
  });

  it('removes the file when the database cannot commit the row', async () => {
    const prisma = app.get(PrismaService);
    const forClinic = prisma.forClinic.bind(prisma);
    jest.spyOn(prisma, 'forClinic').mockImplementationOnce((clinicId: string) => {
      const db = forClinic(clinicId);
      return {
        visit: db.visit,
        // Runs the real work, then fails before the commit.
        $transaction: (work: (tx: unknown) => Promise<unknown>) =>
          db.$transaction(async (tx) => {
            await work(tx);
            throw new Error('commit failed');
          }),
      } as unknown as ReturnType<typeof forClinic>;
    });
    const files = () => readdirSync(clinicUploadsDir(clinic.clinicId)).length;
    const before = files();
    await upload(PNG).expect(500);
    expect(files()).toBe(before);
    expect(await prisma.image.count({ where: { visitId } })).toBe(2);
  });

  it('takes images only from the doctor of the visit', async () => {
    await upload(PNG, doctors[1].cookie).expect(403);
    await upload(PNG, clinic.cookie).expect(403);
    await upload(PNG, doctors[0].cookie, crypto.randomUUID()).expect(404);
  });

  it('serves the image to every staff member with its type, outside shared caches', async () => {
    const open = (cookie?: string, id = imageId) => {
      const req = request(app.getHttpServer())
        .get(`/api/images/${id}`)
        .buffer(true)
        .parse((res, cb) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });
      return cookie ? req.set('Cookie', cookie) : req;
    };
    for (const cookie of [doctors[1].cookie, clinic.cookie]) {
      const res = await open(cookie).expect(200);
      expect(res.body).toEqual(PNG);
      expect(res.headers).toMatchObject({
        'content-type': 'image/png',
        'cache-control': 'private, no-store',
        'x-content-type-options': 'nosniff',
      });
    }
    await open().expect(401);
    await open(clinic.cookie, crypto.randomUUID()).expect(404);

    rmSync(imagePath(clinic.clinicId, imageId));
    await open(clinic.cookie).expect(404);
  });
});
