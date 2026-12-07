import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators';
import type { SessionPayload } from '../auth/session';
import { CreatePatientDto, SearchPatientsQuery, UpdatePatientDto } from './dto/patient.dto';
import { PatientsService } from './patients.service';

/** Every role reads patient cards (UC-09); administrators and the owner keep them (UC-05). */
@Controller('patients')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Get()
  search(@CurrentUser() session: SessionPayload, @Query() query: SearchPatientsQuery) {
    return this.patients.search(session.clinicId, query);
  }

  @Get(':id')
  get(@CurrentUser() session: SessionPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.patients.get(session.clinicId, id);
  }

  @Roles(['OWNER', 'ADMIN'])
  @Post()
  create(@CurrentUser() session: SessionPayload, @Body() dto: CreatePatientDto) {
    return this.patients.create(session.clinicId, dto);
  }

  @Roles(['OWNER', 'ADMIN'])
  @Patch(':id')
  update(
    @CurrentUser() session: SessionPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePatientDto,
  ) {
    return this.patients.update(session.clinicId, id, dto);
  }
}
