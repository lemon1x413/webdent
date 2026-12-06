import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { requiredEnv } from '../env';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtGuard, RolesGuard } from './guards';
import { SESSION_TTL_SECONDS } from './session';

@Module({
  imports: [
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
