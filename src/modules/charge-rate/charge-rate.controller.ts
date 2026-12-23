import { Controller, Get } from '@nestjs/common';
import { ChargeRateService } from './charge-rate.service.js';
import type { ChargeRateSummary } from './charge-rate.service.js';

/**
 * 按次收费价目（`li_app_per_call_charge_rate`）。
 * ⚠️ 仅供 Web 端查看参考，不参与任何业务逻辑：App 录入 SR 特别费用时
 * 金额由人工输入，服务端不会拿本表校验或自动带出。
 */
@Controller('charge-rates')
export class ChargeRateController {
  constructor(private readonly chargeRates: ChargeRateService) {}

  /** 按次收费（Per Call）价目，现行版本；只读，仅 Web 参考用 */
  @Get()
  async list(): Promise<{ rates: ChargeRateSummary[] }> {
    return { rates: await this.chargeRates.listCurrent() };
  }
}
