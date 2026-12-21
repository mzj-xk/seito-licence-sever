import { Controller, Get, Param } from '@nestjs/common';
import { HardwareService } from './hardware.service.js';
import type {
  HardwareDetail,
  ShopDetail,
  ShopHardware,
} from './hardware.service.js';

@Controller('shops')
export class ShopsController {
  constructor(private readonly hardware: HardwareService) {}

  /** 门店已登记设备 */
  @Get(':shopCode/hardware')
  listHardware(@Param('shopCode') shopCode: string): Promise<ShopHardware> {
    return this.hardware.listShopHardware(shopCode);
  }

  /** 门店资料 */
  @Get(':shopCode')
  detail(@Param('shopCode') shopCode: string): Promise<ShopDetail> {
    return this.hardware.getShop(shopCode);
  }
}

@Controller('hardware')
export class HardwareController {
  constructor(private readonly hardware: HardwareService) {}

  /** 扫 SN 反查设备 + 最近 5 次维修记录 */
  @Get('by-sn/:sn')
  bySn(@Param('sn') sn: string): Promise<HardwareDetail> {
    return this.hardware.getBySn(sn);
  }
}
