import { Body, Controller, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

import { BusinessException } from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { SyncBatchDto } from './dto/sync-batch.dto.js';

/**
 * @deprecated 批量补传已由 `PATCH /api/jobs/{jobId}/staff-status` 取代。
 *
 * 保留路由只为让旧客户端拿到明确错误（501），不再执行任何写操作。
 * 离线 outbox 若日后重启，应在 `/jobs/{jobId}/staff-status` 之上加幂等键，
 * 而不是复活这个「同步」前缀。
 */
@Controller('sync')
export class SyncController {
  /** 已停用：固定返回 501，不写库、不发事件 */
  @Post('batch')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  batch(@Body() _dto: SyncBatchDto): never {
    throw new BusinessException(
      HttpStatus.NOT_IMPLEMENTED,
      ErrorCode.INTERNAL,
      'Deprecated: use PATCH /api/jobs/{jobId}/staff-status',
    );
  }
}
