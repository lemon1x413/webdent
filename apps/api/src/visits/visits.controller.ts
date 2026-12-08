import { Body, Controller, Post } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators';
import type { SessionPayload } from '../auth/session';
import { StartVisitDto } from './dto/visit.dto';
import { VisitsService } from './visits.service';

@Roles(['DOCTOR'])
@Controller('visits')
export class VisitsController {
  constructor(private readonly visits: VisitsService) {}

  @Post()
  start(@CurrentUser() session: SessionPayload, @Body() dto: StartVisitDto) {
    return this.visits.start(session, dto.appointmentId);
  }
}
