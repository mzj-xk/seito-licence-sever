import { Controller, Get, Param, Query } from '@nestjs/common';
import { ListPartsQueryDto } from '../parts/dto/list-parts-query.dto.js';
import type { PartSummary } from '../parts/part-mapper.js';
import type { ModelSummary } from './models.service.js';
import { ModelsService } from './models.service.js';

@Controller('models')
export class ModelsController {
  constructor(private readonly models: ModelsService) {}

  @Get()
  list(): Promise<{ models: ModelSummary[] }> {
    return this.models.list();
  }

  @Get(':modelCode/parts')
  parts(
    @Param('modelCode') modelCode: string,
    @Query() query: ListPartsQueryDto,
  ): Promise<{ parts: PartSummary[] }> {
    return this.models.listParts(modelCode, query);
  }
}
