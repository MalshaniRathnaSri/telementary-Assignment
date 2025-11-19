import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { TelemetryDto } from '../src/telemetry/dto/telemetry.dto';

describe('TelemetryDto validation', () => {
  it('rejects missing required fields', async () => {
    const plain = { deviceId: 'd1' }; // missing siteId, ts, metrics
    const dto = plainToInstance(TelemetryDto, plain);
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('accepts valid payload', async () => {
    const plain = {
      deviceId: 'd1',
      siteId: 's1',
      ts: '2025-09-01T10:00:00.000Z',
      metrics: { temperature: 20, humidity: 40 },
    };
    const dto = plainToInstance(TelemetryDto, plain);
    const errors = await validate(dto);
    expect(errors.length).toBe(0);
  });
});
