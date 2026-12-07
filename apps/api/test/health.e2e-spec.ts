import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers';

describe('GET /api/health', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(() => app.close());

  it('reports that the API is up', () =>
    request(app.getHttpServer()).get('/api/health').expect(200, { status: 'ok' }));
});
