import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { MailModule } from './mail/mail.module';
import { HealthController } from './health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { StaffModule } from './staff/staff.module';

@Module({
  imports: [PrismaModule, MailModule, AuthModule, StaffModule],
  controllers: [HealthController],
})
export class AppModule {}
