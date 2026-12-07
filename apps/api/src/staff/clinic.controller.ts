import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser, Roles } from '../auth/decorators';
import type { SessionPayload } from '../auth/session';
import { ClinicService } from './clinic.service';

@Roles(['OWNER'])
@Controller('clinic')
export class ClinicController {
  constructor(private readonly clinic: ClinicService) {}

  @Get('export')
  async export(@CurrentUser() session: SessionPayload, @Res() res: Response) {
    res.attachment(`webdent-export-${new Date().toISOString().slice(0, 10)}.zip`);
    await this.clinic.export(session.clinicId, res);
  }
}
