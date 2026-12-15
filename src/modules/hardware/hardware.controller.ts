import { Controller, Get, Param } from '@nestjs/common';
import type { HardwareDetail } from './hardware.service.js';
import { HardwareService } from './hardware.service.js';

@Controller('hardware')
export class HardwareController {
  constructor(private readonly hardware: HardwareService) {}

  /** PRD P08：扫 SN 反查设备（型号、归属、门店与客户） */
  @Get('by-sn/:sn')
  bySn(@Param('sn') sn: string): Promise<HardwareDetail> {
    return this.hardware.getBySn(sn);
  }
}
