import { Module } from '@nestjs/common';
import {
  HardwareController,
  RecordsController,
  ShopsController,
} from './hardware.controller.js';
import { HardwareService } from './hardware.service.js';

@Module({
  controllers: [ShopsController, HardwareController, RecordsController],
  providers: [HardwareService],
})
export class HardwareModule {}
