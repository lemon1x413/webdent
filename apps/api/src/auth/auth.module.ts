import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { requiredEnv } from '../env';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SESSION_TTL_SECONDS } from './session';

@Module({
  imports: [
    JwtModule.register({
      secret: requiredEnv('JWT_SECRET'),
      signOptions: { expiresIn: SESSION_TTL_SECONDS },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService],
})
export class AuthModule {}
