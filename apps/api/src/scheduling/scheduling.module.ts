import { Module } from '@nestjs/common';
import { AppointmentTypesController } from './appointment-types.controller';
import { AppointmentTypesService } from './appointment-types.service';
import { AppointmentsController } from './appointments.controller';
import { AppointmentsService } from './appointments.service';

@Module({
  controllers: [AppointmentTypesController, AppointmentsController],
  providers: [AppointmentTypesService, AppointmentsService],
})
export class SchedulingModule {}
