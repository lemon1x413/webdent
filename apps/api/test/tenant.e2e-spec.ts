import { PrismaService } from '../src/prisma/prisma.service';

// Runs against the real database: each test run creates its own clinics and deletes them afterwards.
describe('PrismaService.forClinic', () => {
  const prisma = new PrismaService();
  let clinicA: string;
  let clinicB: string;
  let patientA: string;

  beforeAll(async () => {
    clinicA = (await prisma.clinic.create({ data: { name: 'Clinic A' } })).id;
    clinicB = (await prisma.clinic.create({ data: { name: 'Clinic B' } })).id;
    const patient = await prisma
      .forClinic(clinicA)
      .patient.create({
        data: { fullName: 'Patient A', phone: '+380000000001', clinicId: clinicA },
      });
    patientA = patient.id;
  });

  afterAll(async () => {
    await prisma.clinic.deleteMany({ where: { id: { in: [clinicA, clinicB] } } });
    await prisma.$disconnect();
  });

  it('ignores a clinicId passed in data', async () => {
    const row = await prisma
      .forClinic(clinicA)
      .patient.create({ data: { fullName: 'X', phone: '+380000000002', clinicId: clinicB } });
    expect(row.clinicId).toBe(clinicA);
  });

  it('hides rows of another clinic from reads and counts', async () => {
    const b = prisma.forClinic(clinicB);
    expect(await b.patient.findUnique({ where: { id: patientA } })).toBeNull();
    expect(await b.patient.findMany()).toHaveLength(0);
    expect(await b.patient.count()).toBe(0);
  });

  it('does not let another clinic update or delete the row', async () => {
    const b = prisma.forClinic(clinicB);
    await expect(
      b.patient.update({ where: { id: patientA }, data: { fullName: 'Hacked' } }),
    ).rejects.toMatchObject({ code: 'P2025' });
    expect((await b.patient.deleteMany({ where: { id: patientA } })).count).toBe(0);
    const row = await prisma.patient.findUniqueOrThrow({ where: { id: patientA } });
    expect(row.fullName).toBe('Patient A');
  });
});
