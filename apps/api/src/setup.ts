import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';

// Shared by main.ts and e2e tests so tests run against the same configuration as production.
export function setupApp(app: INestApplication) {
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  // whitelist drops unknown fields, so a client cannot pass its own clinicId or role.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
}
