import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators';
import type { SessionPayload } from '../auth/session';
import { SaveVisitDto, StartVisitDto } from './dto/visit.dto';
import { VisitsService } from './visits.service';

@Roles(['DOCTOR'])
@Controller('visits')
export class VisitsController {
  constructor(private readonly visits: VisitsService) {}

  @Post()
  start(@CurrentUser() session: SessionPayload, @Body() dto: StartVisitDto) {
    return this.visits.start(session, dto.appointmentId);
  }

  @Roles(['OWNER', 'ADMIN', 'DOCTOR'])
  @Get(':id')
  get(@CurrentUser() session: SessionPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.visits.get(session.clinicId, id);
  }

  @Put(':id')
  save(
    @CurrentUser() session: SessionPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveVisitDto,
  ) {
    return this.visits.save(session, id, dto);
  }

  @HttpCode(200)
  @Post(':id/complete')
  complete(@CurrentUser() session: SessionPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.visits.complete(session, id);
  }
}
