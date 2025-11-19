import { Inject, Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Telemetry, TelemetryDocument } from './telemetry.schema';
import { Redis } from 'ioredis';

@Injectable()
export class TelemetryService {
  private readonly logger = new Logger(TelemetryService.name);
  constructor(@InjectModel(Telemetry.name) private telemetryModel: Model<TelemetryDocument>, @Inject('REDIS') private readonly redis: Redis,) {}

  async persist(item: { deviceId: string; siteId: string; ts: string; metrics: any }) {
    const doc = new this.telemetryModel({ deviceId: item.deviceId, siteId: item.siteId, ts: new Date(item.ts), metrics: item.metrics });
    await doc.save();
    const key = `latest:${item.deviceId}`;
    await this.redis.set(key, JSON.stringify(item), 'EX', 60 * 60 * 24); // expire 24h by default
    return doc;
  }

  async postAlert(item: any, reason: string, value: number) {
    try {
      const webhook = process.env.ALERT_WEBHOOK_URL;
      if (!webhook) return;
      const dedupKey = `alert:${item.deviceId}:${reason}`;
      const already = await this.redis.get(dedupKey);
      if (already) {
        this.logger.debug(`Dedup suppressed alert for ${dedupKey}`);
        return;
      }
      await this.redis.set(dedupKey, '1', 'EX', 60); // dedup for 60s
      const payload = {
        deviceId: item.deviceId,
        siteId: item.siteId,
        ts: item.ts,
        reason,
        value,
      };
      await axios.post(webhook, payload, { timeout: 5000 });
      this.logger.log(`Posted alert ${reason} for ${item.deviceId}`);
    } catch (err) {
      this.logger.warn('Alert webhook failed (non-fatal)');
    }
  }

  async ingestMany(items: any[]) {
    const results = [];
    for (const item of items) {
      await this.persist(item);
      const t = item.metrics?.temperature;
      const h = item.metrics?.humidity;
      if (typeof t === 'number' && t > 50) {
        await this.postAlert(item, 'HIGH_TEMPERATURE', t);
      }
      if (typeof h === 'number' && h > 90) {
        await this.postAlert(item, 'HIGH_HUMIDITY', h);
      }
      results.push(item);
    }
    return results;
  }

  async getLatestFromCache(deviceId: string) {
    const key = `latest:${deviceId}`;
    const raw = await this.redis.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  async getLatestFromMongo(deviceId: string) {
    const doc = await this.telemetryModel.findOne({ deviceId }).sort({ ts: -1 }).lean();
    return doc;
  }

  async siteSummary(siteId: string, from: Date, to: Date) {
    const match = { siteId, ts: { $gte: from, $lt: to } };
    const agg = await this.telemetryModel.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          avgTemperature: { $avg: '$metrics.temperature' },
          maxTemperature: { $max: '$metrics.temperature' },
          avgHumidity: { $avg: '$metrics.humidity' },
          maxHumidity: { $max: '$metrics.humidity' },
          uniqueDevices: { $addToSet: '$deviceId' },
        },
      },
      {
        $project: {
          _id: 0,
          count: 1,
          avgTemperature: { $ifNull: ['$avgTemperature', null] },
          maxTemperature: { $ifNull: ['$maxTemperature', null] },
          avgHumidity: { $ifNull: ['$avgHumidity', null] },
          maxHumidity: { $ifNull: ['$maxHumidity', null] },
          uniqueDevices: { $size: '$uniqueDevices' },
        },
      },
    ]);
    if (!agg[0]) {
      return { count: 0, avgTemperature: null, maxTemperature: null, avgHumidity: null, maxHumidity: null, uniqueDevices: 0 };
    }
    return agg[0];
  }
}
