import { INestApplication, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';

// Shared by main.ts and e2e tests so tests run against the same configuration as production.
export function setupApp(app: INestApplication) {
  // The API is reached only through one proxy (nginx, or Next.js in development), so the client IP
  // for rate limits comes from its X-Forwarded-For. Do not expose the API port directly.
  (app as NestExpressApplication).set('trust proxy', 1);
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  // whitelist drops unknown fields, so a client cannot pass its own clinicId or role.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
}
