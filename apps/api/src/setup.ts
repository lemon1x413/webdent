import { INestApplication, ValidationPipe } from '@nestjs/common';

// Shared by main.ts and e2e tests so tests run against the same configuration as production.
export function setupApp(app: INestApplication) {
  app.setGlobalPrefix('api');
  // whitelist drops unknown fields, so a client cannot pass its own clinicId or role.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
}
