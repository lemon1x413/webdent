import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthModule } from './auth/auth.module';
import { BillingModule } from './billing/billing.module';
import { ImagesModule } from './images/images.module';
import { MailModule } from './mail/mail.module';
import { HealthController } from './health.controller';
import { PatientsModule } from './patients/patients.module';
import { PrismaModule } from './prisma/prisma.module';
import { SchedulingModule } from './scheduling/scheduling.module';
import { StaffModule } from './staff/staff.module';
import { VisitsModule } from './visits/visits.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    PrismaModule,
    MailModule,
    AuthModule,
    StaffModule,
    PatientsModule,
    SchedulingModule,
    VisitsModule,
    ImagesModule,
    BillingModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
