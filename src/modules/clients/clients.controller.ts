import { Controller, Get, Param, Query } from '@nestjs/common';
import { ClientsService } from './clients.service.js';
import type { ClientDetail, ClientSummary } from './clients.service.js';
import type { ShopSummary } from '../hardware/hardware.service.js';

@Controller('clients')
export class ClientsController {
  constructor(private readonly clients: ClientsService) {}

  /** 客户列表（客户与门店页、建单选择用） */
  @Get()
  list(@Query('kw') kw?: string): Promise<{ clients: ClientSummary[] }> {
    return this.clients.list(kw);
  }

  /** 客户名下门店 */
  @Get(':clientCode/shops')
  shops(
    @Param('clientCode') clientCode: string,
  ): Promise<{ shops: ShopSummary[] }> {
    return this.clients.shops(clientCode);
  }

  /** 客户资料 */
  @Get(':clientCode')
  detail(@Param('clientCode') clientCode: string): Promise<ClientDetail> {
    return this.clients.detail(clientCode);
  }
}
