import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

import type { RequestWithTrace } from '../../common/http/request-with-trace.js';
import { SyncBatchDto } from './dto/sync-batch.dto.js';
import { SyncService } from './sync.service.js';

@Controller('sync')
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  /** outbox 批量补传：逐条独立成败，响应始终 200 */
  @Post('batch')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  batch(@Body() dto: SyncBatchDto, @Req() req: RequestWithTrace) {
    return this.sync.batch(dto, req.traceId);
  }
}
