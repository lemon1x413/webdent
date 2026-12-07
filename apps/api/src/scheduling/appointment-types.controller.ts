import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators';
import type { SessionPayload } from '../auth/session';
import { AppointmentTypesService } from './appointment-types.service';
import { CreateAppointmentTypeDto, UpdateAppointmentTypeDto } from './dto/appointment-type.dto';

/** Every role reads the list; the owner keeps it, like the price list (UC-11). */
@Controller('appointment-types')
export class AppointmentTypesController {
  constructor(private readonly types: AppointmentTypesService) {}

  @Get()
  list(@CurrentUser() session: SessionPayload) {
    return this.types.list(session.clinicId);
  }

  @Roles(['OWNER'])
  @Post()
  create(@CurrentUser() session: SessionPayload, @Body() dto: CreateAppointmentTypeDto) {
    return this.types.create(session.clinicId, dto);
  }

  @Roles(['OWNER'])
  @Patch(':id')
  update(
    @CurrentUser() session: SessionPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAppointmentTypeDto,
  ) {
    return this.types.update(session.clinicId, id, dto);
  }
}
