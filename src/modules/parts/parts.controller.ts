import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CreatePartDto } from './dto/create-part.dto.js';
import { ListPartsQueryDto } from './dto/list-parts-query.dto.js';
import { UpdatePartDto } from './dto/update-part.dto.js';
import type { PartSummary } from './part-mapper.js';
import { PartsService } from './parts.service.js';

@Controller('parts')
export class PartsController {
  constructor(private readonly parts: PartsService) {}

  @Get()
  list(@Query() query: ListPartsQueryDto): Promise<{ parts: PartSummary[] }> {
    return this.parts.list(query);
  }

  @Get(':code')
  detail(@Param('code') code: string): Promise<PartSummary> {
    return this.parts.get(code);
  }

  @Get(':code/models')
  models(@Param('code') code: string): Promise<{
    models: Array<{ code: string; nameZh: string; nameEn: string | null }>;
  }> {
    return this.parts.listModelsOfPart(code);
  }

  @Post()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreatePartDto): Promise<PartSummary> {
    return this.parts.create(dto);
  }

  @Patch(':code')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  update(
    @Param('code') code: string,
    @Body() dto: UpdatePartDto,
  ): Promise<PartSummary> {
    return this.parts.update(code, dto);
  }

  @Delete(':code')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  remove(
    @Param('code') code: string,
  ): Promise<{ code: string; deleted: true }> {
    return this.parts.remove(code);
  }
}
