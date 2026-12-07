import { Body, Controller, Get, HttpCode, Post, Res, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { CurrentUser, Roles } from '../auth/decorators';
import { SESSION_COOKIE, type SessionPayload, sessionCookieOptions } from '../auth/session';
import { ClinicService } from './clinic.service';
import { DeleteClinicDto } from './dto/delete-clinic.dto';

@Roles(['OWNER'])
@Controller('clinic')
export class ClinicController {
  constructor(private readonly clinic: ClinicService) {}

  @Get('export')
  async export(@CurrentUser() session: SessionPayload, @Res() res: Response) {
    res.attachment(`webdent-export-${new Date().toISOString().slice(0, 10)}.zip`);
    await this.clinic.export(session.clinicId, res);
  }

  @Post('deletion')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  async scheduleDeletion(
    @CurrentUser() session: SessionPayload,
    @Body() dto: DeleteClinicDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.clinic.scheduleDeletion(session, dto);
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions);
    return result;
  }
}
