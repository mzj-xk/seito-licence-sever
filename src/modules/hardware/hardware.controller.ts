import { Controller, Get, Param, Query } from '@nestjs/common';
import { IsIn, IsOptional, Matches } from 'class-validator';
import { HardwareService } from './hardware.service.js';
import type {
  HardwareDetail,
  ShopDetail,
  ShopHardware,
  ShopSummary,
} from './hardware.service.js';

@Controller('shops')
export class ShopsController {
  constructor(private readonly hardware: HardwareService) {}

  /** 门店列表（建单/选择用） */
  @Get()
  list(@Query('kw') kw?: string): Promise<{ shops: ShopSummary[] }> {
    return this.hardware.listShops(kw);
  }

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

class HardwareDetailQueryDto {
  /** `all` 返回全部维修记录；不传默认 5 条 */
  @IsOptional()
  @Matches(/^(all|[1-9]\d{0,2})$/)
  readonly limit?: string;

  /** true 时额外返回该设备型号的合用零件 */
  @IsOptional()
  @IsIn(['true', 'false'])
  readonly includeParts?: string;
}

@Controller('hardware')
export class HardwareController {
  constructor(private readonly hardware: HardwareService) {}

  /** 扫 SN 反查设备：默认最近 5 条记录，`limit=all` 返回全部 */
  @Get(':sn')
  detail(
    @Param('sn') sn: string,
    @Query() query: HardwareDetailQueryDto,
  ): Promise<HardwareDetail> {
    const limit =
      query.limit === 'all'
        ? undefined
        : query.limit
          ? Math.min(Number(query.limit), 500)
          : 5;

    return this.hardware.getBySn(sn, {
      limit,
      includeParts: query.includeParts === 'true',
    });
  }
}
