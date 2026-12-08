import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators';
import type { SessionPayload } from '../auth/session';
import { VisitsService } from './visits.service';

@Controller('patients')
export class PatientHistoryController {
  constructor(private readonly visits: VisitsService) {}

  @Get(':id/history')
  history(@CurrentUser() session: SessionPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.visits.history(session.clinicId, id);
  }
}
