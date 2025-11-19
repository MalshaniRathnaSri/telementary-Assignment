import { Global, Module } from '@nestjs/common';
import Redis from 'ioredis';

@Global()
@Module({
  providers: [
    {
      provide: 'REDIS',
      useFactory: () => {
        const url = process.env.REDIS_URL || 'redis://localhost:6379';
        // small timeout to fail fast if misconfigured
        return new Redis(url, { connectTimeout: 5000, maxRetriesPerRequest: 1 });
      },
    },
  ],
  exports: ['REDIS'],
})
export class RedisModule {}
