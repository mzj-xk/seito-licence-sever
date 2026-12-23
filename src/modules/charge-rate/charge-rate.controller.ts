import { Controller, Get } from '@nestjs/common';
import { ChargeRateService } from './charge-rate.service.js';
import type { ChargeRateSummary } from './charge-rate.service.js';

@Controller('charge-rates')
export class ChargeRateController {
  constructor(private readonly chargeRates: ChargeRateService) {}

  /** 按次收费（Per Call）价目，现行版本 */
  @Get()
  async list(): Promise<{ rates: ChargeRateSummary[] }> {
    return { rates: await this.chargeRates.listCurrent() };
  }
}
