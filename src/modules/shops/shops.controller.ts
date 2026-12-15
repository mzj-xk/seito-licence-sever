import { Controller, Get, Param, Query } from '@nestjs/common';
import { ListShopHardwareQueryDto } from '../hardware/dto/list-shop-hardware-query.dto.js';
import type { ClientHardware } from '../hardware/hardware.service.js';
import { HardwareService } from '../hardware/hardware.service.js';
import type { ShopDetail, ShopSummary } from './shops.service.js';
import { ShopsQueryDto } from './dto/shops-query.dto.js';
import { ShopsService } from './shops.service.js';

@Controller('shops')
export class ShopsController {
  constructor(
    private readonly shops: ShopsService,
    private readonly hardware: HardwareService,
  ) {}

  /** 全部门店（新建工单下拉用） */
  @Get()
  list(@Query() query: ShopsQueryDto): Promise<{ shops: ShopSummary[] }> {
    return this.shops.list(query.kw);
  }

  /** 门店资料：地址、联系人、远程支援 */
  @Get(':shopCode')
  detail(@Param('shopCode') shopCode: string): Promise<ShopDetail> {
    return this.shops.get(shopCode);
  }

  /** PRD P07：门店已登记硬件 */
  @Get(':shopCode/hardware')
  listHardware(
    @Param('shopCode') shopCode: string,
    @Query() query: ListShopHardwareQueryDto,
  ): Promise<ClientHardware> {
    return this.hardware.listByShop(shopCode, query.limit);
  }
}
