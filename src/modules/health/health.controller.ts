import { Controller, Get, HttpStatus } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';

import { BusinessException } from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { Public } from '../../common/http/public.decorator.js';
import type { HealthResult } from './health.service.js';
import { HealthService } from './health.service.js';

/**
 * 探活接口：给运维 / App 联调判断「服务是否连通、数据库是否可用」。
 * 正常返回 200 + `{status:'ok'}`；数据库不可用时 503 + 500100（信封格式一致）。
 */
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  async check(): Promise<HealthResult> {
    const result = await this.health.check();

    if (result.db === 'down') {
      throw new BusinessException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCode.INTERNAL,
        'Database unavailable',
        result,
      );
    }

    return result;
  }
}
