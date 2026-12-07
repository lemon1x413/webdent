import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators';
import type { SessionPayload } from '../auth/session';
import { AppointmentsService } from './appointments.service';
import { ScheduleQuery } from './dto/appointment.dto';

@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get()
  schedule(@CurrentUser() session: SessionPayload, @Query() query: ScheduleQuery) {
    return this.appointments.schedule(session, query);
  }
}
