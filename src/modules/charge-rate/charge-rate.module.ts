import { Module } from '@nestjs/common';
import { ChargeRateController } from './charge-rate.controller.js';
import { ChargeRateService } from './charge-rate.service.js';

@Module({
  controllers: [ChargeRateController],
  providers: [ChargeRateService],
})
export class ChargeRateModule {}
