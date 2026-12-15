import { Controller, Get, Param, Query } from '@nestjs/common';
import type { ShopSummary } from '../shops/shops.service.js';
import { ShopsService } from '../shops/shops.service.js';
import type { ClientDetail, ClientSummary } from './clients.service.js';
import { ClientsService } from './clients.service.js';
import { ClientsQueryDto } from './dto/clients-query.dto.js';

@Controller('clients')
export class ClientsController {
  constructor(
    private readonly clients: ClientsService,
    private readonly shops: ShopsService,
  ) {}

  @Get()
  list(@Query() query: ClientsQueryDto): Promise<{ clients: ClientSummary[] }> {
    return this.clients.list(query.kw);
  }

  /** 客户资料：合约、账单名、连锁 */
  @Get(':clientCode')
  detail(@Param('clientCode') clientCode: string): Promise<ClientDetail> {
    return this.clients.get(clientCode);
  }

  /** 客户名下门店 */
  @Get(':clientCode/shops')
  listShops(
    @Param('clientCode') clientCode: string,
  ): Promise<{ shops: ShopSummary[] }> {
    return this.shops.listByClient(clientCode);
  }
}
