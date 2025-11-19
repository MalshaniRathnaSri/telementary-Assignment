import { Controller, Get, Inject } from '@nestjs/common';
import { Redis } from 'ioredis';

@Controller('health')
export class HealthController {
  constructor(@Inject('REDIS') private readonly redis: Redis) {}

  @Get()
  async health() {
    const redisHealthy = await this.redis.ping()
      .then(() => true)
      .catch(() => false);

    return {
      redis: redisHealthy,
      mongo: 'see application logs for Mongoose connection state',
    };
  }
}
