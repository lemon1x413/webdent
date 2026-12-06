import { INestApplication } from '@nestjs/common';

// Shared by main.ts and e2e tests so tests run against the same configuration as production.
export function setupApp(app: INestApplication) {
  app.setGlobalPrefix('api');
}
