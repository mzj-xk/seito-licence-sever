import { Controller, Get, Param, Query } from '@nestjs/common';
import type { ClientHardware } from '../hardware/hardware.service.js';
import { HardwareService } from '../hardware/hardware.service.js';
import { ListClientHardwareQueryDto } from '../hardware/dto/list-client-hardware-query.dto.js';
import type { ClientDetail, ClientSummary } from './clients.service.js';
import { ClientsService } from './clients.service.js';
import { ClientsQueryDto } from './dto/clients-query.dto.js';

@Controller('clients')
export class ClientsController {
  constructor(
    private readonly clients: ClientsService,
    private readonly hardware: HardwareService,
  ) {}

  @Get()
  list(@Query() query: ClientsQueryDto): Promise<{ clients: ClientSummary[] }> {
    return this.clients.list(query.kw);
  }

  /** 客户资料页：基本資料 + 保養 + 遠程支援 */
  @Get(':clientCode')
  detail(@Param('clientCode') clientCode: string): Promise<ClientDetail> {
    return this.clients.get(clientCode);
  }

  /** PRD P07：客户名下已登记硬件（分类、保养范围、型号、SN） */
  @Get(':clientCode/hardware')
  listHardware(
    @Param('clientCode') clientCode: string,
    @Query() query: ListClientHardwareQueryDto,
  ): Promise<ClientHardware> {
    return this.hardware.listByClient(clientCode, query.limit);
  }
}
