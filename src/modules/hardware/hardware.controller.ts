import { Controller, Get, Param, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { HardwareService } from './hardware.service.js';
import type {
  HardwareDetail,
  ServiceRecordDetail,
  ShopDetail,
  ShopHardware,
  ShopRecordSummary,
  ShopSummary,
} from './hardware.service.js';

class ShopHardwareQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  readonly limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  readonly offset?: number;
}

class ShopRecordsQueryDto {
  /** SR 现场 / RM 遥控；不传返回全部 */
  @IsOptional()
  @IsIn(['SR', 'RM'])
  readonly type?: 'SR' | 'RM';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  readonly limit?: number;
}

@Controller('shops')
export class ShopsController {
  constructor(private readonly hardware: HardwareService) {}

  /** 门店列表（建单/选择用） */
  @Get()
  list(@Query('kw') kw?: string): Promise<{ shops: ShopSummary[] }> {
    return this.hardware.listShops(kw);
  }

  /** 门店已登记设备：可选 limit/offset 分页，total 为设备总数 */
  @Get(':shopCode/hardware')
  listHardware(
    @Param('shopCode') shopCode: string,
    @Query() query: ShopHardwareQueryDto,
  ): Promise<ShopHardware> {
    return this.hardware.listShopHardware(shopCode, {
      limit: query.limit,
      offset: query.offset,
    });
  }

  /** 门店维修记录（PRD §4.5）：默认最近 10 条，可按 SR / RM 过滤 */
  @Get(':shopCode/records')
  records(
    @Param('shopCode') shopCode: string,
    @Query() query: ShopRecordsQueryDto,
  ): Promise<{ records: ShopRecordSummary[] }> {
    return this.hardware.listShopRecords(
      shopCode,
      query.type,
      query.limit ?? 10,
    );
  }

  /** 门店资料 */
  @Get(':shopCode')
  detail(@Param('shopCode') shopCode: string): Promise<ShopDetail> {
    return this.hardware.getShop(shopCode);
  }
}

/** 维修单只读详情（PRD §4.3 / §6.5） */
@Controller('records')
export class RecordsController {
  constructor(private readonly hardware: HardwareService) {}

  @Get(':srNo')
  detail(@Param('srNo') srNo: string): Promise<ServiceRecordDetail> {
    return this.hardware.getRecord(srNo);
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
