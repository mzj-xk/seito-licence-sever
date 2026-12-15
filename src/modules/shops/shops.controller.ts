import { Controller, Get, Query } from '@nestjs/common';
import { ShopsQueryDto } from './dto/shops-query.dto.js';
import type { ShopSummary } from './shops.service.js';
import { ShopsService } from './shops.service.js';

@Controller('shops')
export class ShopsController {
  constructor(private readonly shops: ShopsService) {}

  @Get()
  list(@Query() query: ShopsQueryDto): Promise<{ shops: ShopSummary[] }> {
    return this.shops.list(query.kw);
  }
}
