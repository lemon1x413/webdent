import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators';
import type { SessionPayload } from '../auth/session';
import { AppointmentsService } from './appointments.service';
import {
  CancelAppointmentDto,
  CreateAppointmentDto,
  CreateBreakDto,
  RescheduleAppointmentDto,
  ScheduleQuery,
  SlotsQuery,
} from './dto/appointment.dto';

@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get()
  schedule(@CurrentUser() session: SessionPayload, @Query() query: ScheduleQuery) {
    return this.appointments.schedule(session, query);
  }

  @Roles(['OWNER', 'ADMIN'])
  @Get('slots')
  slots(@CurrentUser() session: SessionPayload, @Query() query: SlotsQuery) {
    return this.appointments.slots(session.clinicId, query);
  }

  @Roles(['OWNER', 'ADMIN'])
  @Post()
  book(@CurrentUser() session: SessionPayload, @Body() dto: CreateAppointmentDto) {
    return this.appointments.book(session.clinicId, dto);
  }

  @Roles(['OWNER', 'ADMIN'])
  @Post('breaks')
  addBreak(@CurrentUser() session: SessionPayload, @Body() dto: CreateBreakDto) {
    return this.appointments.addBreak(session.clinicId, dto);
  }

  @Roles(['OWNER', 'ADMIN'])
  @Patch(':id')
  reschedule(
    @CurrentUser() session: SessionPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RescheduleAppointmentDto,
  ) {
    return this.appointments.reschedule(session.clinicId, id, dto);
  }

  @Roles(['DOCTOR'])
  @HttpCode(200)
  @Post(':id/no-show')
  markNoShow(@CurrentUser() session: SessionPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.appointments.markNoShow(session, id);
  }

  @Roles(['OWNER', 'ADMIN'])
  @HttpCode(200)
  @Post(':id/cancel')
  cancel(
    @CurrentUser() session: SessionPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelAppointmentDto,
  ) {
    return this.appointments.cancel(session.clinicId, id, dto);
  }
}
