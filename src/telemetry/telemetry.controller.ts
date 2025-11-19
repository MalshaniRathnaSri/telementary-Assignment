import { Body, Controller, Get, HttpException, HttpStatus, Param, Post, Query, Logger, UseGuards } from '@nestjs/common';
import { TelemetryService } from './telemetry.service';
import { TelemetryDto } from './dto/telemetry.dto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Request } from 'express';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';

// Simple ingest guard (Bearer token)
@Injectable()
class IngestAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<Request>();
    const token = process.env.INGEST_TOKEN;
    if (!token) return true;
    const auth = req.headers['authorization'];
    if (!auth) return false;
    const parts = (auth as string).split(' ');
    return parts.length === 2 && parts[0] === 'Bearer' && parts[1] === token;
  }
}

@Controller('telemetry')
export class TelemetryController {
  private readonly logger = new Logger(TelemetryController.name);
  constructor(private readonly svc: TelemetryService) {}

  @Post()
  @UseGuards(IngestAuthGuard)
  async ingest(@Body() payload: any) {
    // Accept single object or array
    try {
      // Basic size guard
      const raw = JSON.stringify(payload);
      if (raw.length > 100 * 1024) {
        throw new HttpException('Payload too large', HttpStatus.PAYLOAD_TOO_LARGE);
      }

      const items = Array.isArray(payload) ? payload : [payload];

      // Validate each item against DTO
      for (const it of items) {
        const dto = plainToInstance(TelemetryDto, it);
        const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
        if (errors.length > 0) {
          this.logger.debug('Validation errors on ingest');
          throw new HttpException({ message: 'Validation failed', details: errors }, HttpStatus.BAD_REQUEST);
        }
      }

      const res = await this.svc.ingestMany(items);
      return { ingested: res.length };
    } catch (err) {
      this.logger.warn('Ingest failed');
      if (err instanceof HttpException) throw err;
      throw new HttpException('Internal ingest error', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @Get('/devices/:deviceId/latest')
  async getLatest(@Param('deviceId') deviceId: string) {
    const cached = await this.svc.getLatestFromCache(deviceId);
    if (cached) return cached;
    const mongo = await this.svc.getLatestFromMongo(deviceId);
    if (!mongo) throw new HttpException('Not found', HttpStatus.NOT_FOUND);
    return mongo;
  }

  @Get('/sites/:siteId/summary')
  async siteSummary(@Param('siteId') siteId: string, @Query('from') from: string, @Query('to') to: string) {
    const f = new Date(from);
    const t = new Date(to);
    if (isNaN(f.getTime()) || isNaN(t.getTime())) throw new HttpException('Invalid dates', HttpStatus.BAD_REQUEST);
    return this.svc.siteSummary(siteId, f, t);
  }
}
