import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { SkipThrottle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { CurrentUser, Public } from './decorators';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RequestPasswordResetDto, ResetPasswordDto } from './dto/password-reset.dto';
import { RegisterDto } from './dto/register.dto';
import { LoginAttempts } from './login-attempts';
import { SESSION_COOKIE, type SessionPayload, sessionCookieOptions, setSession } from './session';

@Controller('auth')
export class AuthController {
  private readonly attempts = new LoginAttempts();

  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  @UseGuards(ThrottlerGuard)
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Public()
  @Post('login')
  @UseGuards(ThrottlerGuard)
  // The per-account throttler counts every request; LoginAttempts counts only failures.
  @SkipThrottle({ account: true })
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const key = `${req.ip}:${dto.email.toLowerCase()}`;
    this.attempts.begin(key);
    const { token, user } = await this.auth.login(dto);
    this.attempts.succeed(key);
    setSession(res, token);
    return user;
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions);
  }

  @Post('password')
  @UseGuards(ThrottlerGuard)
  @HttpCode(204)
  async changePassword(
    @CurrentUser() session: SessionPayload,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    setSession(res, await this.auth.changePassword(session.sub, dto));
  }

  @Public()
  @Post('password-reset')
  @UseGuards(ThrottlerGuard)
  @HttpCode(204)
  requestPasswordReset(@Body() dto: RequestPasswordResetDto) {
    return this.auth.requestPasswordReset(dto);
  }

  @Public()
  @Post('password-reset/confirm')
  @UseGuards(ThrottlerGuard)
  @HttpCode(204)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }

  @Get('me')
  me(@CurrentUser() session: SessionPayload) {
    return this.auth.me(session.sub);
  }
}
