import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators';
import type { SessionPayload } from '../auth/session';
import { InvoicesService } from './invoices.service';

@Roles(['OWNER', 'ADMIN'])
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get()
  unpaid(@CurrentUser() session: SessionPayload) {
    return this.invoices.unpaid(session.clinicId);
  }

  @Get(':visitId')
  get(@CurrentUser() session: SessionPayload, @Param('visitId', ParseUUIDPipe) visitId: string) {
    return this.invoices.get(session.clinicId, visitId);
  }
}
