import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../generated/prisma/client';

/** Models whose rows belong to one clinic and carry a clinicId column. */
const CLINIC_MODELS = new Set<Prisma.ModelName>([
  'User',
  'Patient',
  'Appointment',
  'AppointmentType',
  'DoctorSchedule',
  'Visit',
  'Service',
  'Image',
  'Payment',
]);

type Args = { where?: object; data?: object | object[]; create?: object };

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  }

  /**
   * A client that limits every query on clinic models to one clinic: clinicId is added to `where`
   * of reads, updates, deletes and counts, and to `data` of creates. Rows of other clinics behave
   * as if they did not exist.
   *
   * Services must pass related ids as plain columns (patientId, doctorId) and load the related
   * row through this client first: ids inside `data` are not checked here.
   */
  forClinic(clinicId: string) {
    return this.$extends({
      query: {
        $allModels: {
          $allOperations({ model, operation, args, query }) {
            if (!CLINIC_MODELS.has(model)) return query(args);
            const a = args as Args;
            if (operation === 'create') {
              a.data = { ...a.data, clinicId };
            } else if (operation === 'createMany' || operation === 'createManyAndReturn') {
              a.data = [a.data ?? []].flat().map((row) => ({ ...row, clinicId }));
            } else if (operation === 'upsert') {
              a.where = { ...a.where, clinicId };
              a.create = { ...a.create, clinicId };
            } else {
              a.where = { ...a.where, clinicId };
            }
            return query(a);
          },
        },
      },
    });
  }

  onModuleDestroy() {
    return this.$disconnect();
  }
}

export type ClinicDb = ReturnType<PrismaService['forClinic']>;
