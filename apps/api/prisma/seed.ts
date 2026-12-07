import '../src/common/env';
import { hashPassword } from '../src/auth/password';
import { addDays, CLINIC_TIME_ZONE, clinicTime, weekdayOf } from '../src/common/clinic-time';
import { PrismaService } from '../src/prisma/prisma.service';

// Demo data for local development only. Every staff account uses this password.
const PASSWORD = 'demo-password';
const OWNER_EMAIL = 'owner@demo.webdent';

async function main() {
  const prisma = new PrismaService();
  // Re-running the seed replaces the demo clinic; the cascade removes all its rows.
  const old = await prisma.user.findUnique({ where: { email: OWNER_EMAIL } });
  if (old) await prisma.clinic.delete({ where: { id: old.clinicId } });

  const passwordHash = await hashPassword(PASSWORD);
  const { id: clinicId } = await prisma.clinic.create({ data: { name: 'Demo Dental' } });
  const db = prisma.forClinic(clinicId);

  await db.user.createMany({
    data: [
      { clinicId, role: 'OWNER', email: OWNER_EMAIL, passwordHash, fullName: 'Олена Власенко' },
      {
        clinicId,
        role: 'ADMIN',
        email: 'admin@demo.webdent',
        passwordHash,
        fullName: 'Ірина Коваль',
      },
    ],
  });
  const doctor = await db.user.create({
    data: {
      clinicId,
      role: 'DOCTOR',
      email: 'doctor@demo.webdent',
      passwordHash,
      fullName: 'Андрій Шевчук',
    },
  });
  await db.service.createMany({
    data: [
      { clinicId, name: 'Консультація', price: 400 },
      { clinicId, name: 'Професійна чистка', price: 1500 },
      { clinicId, name: 'Пломба світлова', price: 1800 },
      { clinicId, name: 'Видалення зуба', price: 1200 },
      { clinicId, name: 'Прицільний рентген', price: 300 },
    ],
  });
  const patients = await db.patient.createManyAndReturn({
    data: [
      { clinicId, fullName: 'Марія Бондар', phone: '+380501112233' },
      { clinicId, fullName: 'Дмитро Мельник', phone: '+380672223344' },
      { clinicId, fullName: 'Софія Ткаченко', phone: '+380933334455' },
    ],
  });

  const [consultation, treatment] = await db.appointmentType.createManyAndReturn({
    data: [
      { clinicId, name: 'Консультація', durationMinutes: 30 },
      { clinicId, name: 'Лікування', durationMinutes: 60 },
      { clinicId, name: 'Професійна чистка', durationMinutes: 45 },
    ],
  });
  // Monday to Friday, 09:00-18:00.
  await db.doctorSchedule.createMany({
    data: [1, 2, 3, 4, 5].map((weekday) => ({
      clinicId,
      doctorId: doctor.id,
      weekday,
      startMinute: 9 * 60,
      endMinute: 18 * 60,
    })),
  });

  // The next working day in Kyiv: three visits from 10:00 and a lunch break at 13:00.
  const todayInKyiv = new Intl.DateTimeFormat('en-CA', { timeZone: CLINIC_TIME_ZONE }).format(
    new Date(),
  );
  let day = addDays(todayInKyiv, 1);
  while (weekdayOf(day) > 5) day = addDays(day, 1);
  const at = (hour: number, minute = 0) => clinicTime(day, hour * 60 + minute);
  const types = [consultation, treatment, consultation];
  await db.appointment.createMany({
    data: [
      ...patients.map((p, i) => ({
        clinicId,
        patientId: p.id,
        typeId: types[i].id,
        doctorId: doctor.id,
        startsAt: at(10 + i),
        endsAt: at(10 + i, types[i].durationMinutes),
      })),
      {
        clinicId,
        kind: 'BREAK' as const,
        doctorId: doctor.id,
        startsAt: at(13),
        endsAt: at(14),
        note: 'Обід',
      },
    ],
  });

  await prisma.$disconnect();
  console.log(`Seeded clinic ${clinicId}. Log in as ${OWNER_EMAIL} / ${PASSWORD}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
