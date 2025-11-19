import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { ConfigModule } from '@nestjs/config';

describe('Telemetry E2E (requires Mongo & Redis)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  }, 20000);

  afterAll(async () => {
    await app.close();
  });

  it('happy path ingest and latest', async () => {
    const payload = {
      deviceId: 'e2e-dev-1',
      siteId: 'e2e-site-a',
      ts: '2025-09-01T10:00:30.000Z',
      metrics: { temperature: 51.2, humidity: 55 },
    };

    // POST telemetry
    const res = await request(app.getHttpServer())
      .post('/api/v1/telemetry')
      .send(payload)
      .set('Content-Type', 'application/json');

    // ✅ Fix: do not use || with expect (returns void)
    expect([200, 201]).toContain(res.status);

    // GET latest telemetry
    const latest = await request(app.getHttpServer())
      .get(`/api/v1/devices/${payload.deviceId}/latest`);

    expect([200, 201]).toContain(latest.status);
    expect(latest.body.deviceId).toBe(payload.deviceId);
    expect(latest.body.siteId).toBe(payload.siteId);
    expect(latest.body.metrics.temperature).toBe(payload.metrics.temperature);
    expect(latest.body.metrics.humidity).toBe(payload.metrics.humidity);
  }, 20000);
});
