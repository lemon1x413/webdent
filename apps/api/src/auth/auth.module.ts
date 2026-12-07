import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { requiredEnv } from '../common/env';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtGuard, RolesGuard } from './guards';
import { SESSION_TTL_SECONDS } from './session';

@Module({
  imports: [
    // Applied only to the sign-in, registration and password routes (see AuthController).
    // shortcut: counters live in process memory, fine for one API instance; move to Redis when scaling out.
    ThrottlerModule.forRoot([
      // Staff of a clinic often share one public IP, so the per-IP limit is generous.
      { name: 'ip', ttl: 60_000, limit: 30 },
      // Guessing one account's password: 5 tries per 15 minutes from one IP.
      // Keyed by IP too, so nobody can lock a doctor out by failing logins on purpose.
      {
        name: 'account',
        ttl: 15 * 60_000,
        limit: 5,
        getTracker: (req: { ip?: string; body?: { email?: unknown }; user?: { sub: string } }) =>
          `${req.ip}:${String(req.user?.sub ?? req.body?.email ?? '').toLowerCase()}`,
      },
    ]),
    JwtModule.register({
      secret: requiredEnv('JWT_SECRET'),
      signOptions: { expiresIn: SESSION_TTL_SECONDS },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    // Order matters: JwtGuard sets req.user, RolesGuard reads it.
    { provide: APP_GUARD, useClass: JwtGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AuthModule {}
