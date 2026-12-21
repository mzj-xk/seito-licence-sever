import { Module } from '@nestjs/common';
import { HardwareController, ShopsController } from './hardware.controller.js';
import { HardwareService } from './hardware.service.js';

@Module({
  controllers: [ShopsController, HardwareController],
  providers: [HardwareService],
})
export class HardwareModule {}
