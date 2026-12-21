import { Controller, Get, Param, Query } from '@nestjs/common';
import { ListModelPartsQueryDto, ListPartsQueryDto } from './dto/parts-query.dto.js';
import { PartsService } from './parts.service.js';
import type { ModelSummary, PartSummary } from './parts.service.js';

@Controller('parts')
export class PartsController {
  constructor(private readonly parts: PartsService) {}

  /** 零件列表：支持关键词 / 型号 / 排序 / 状态 */
  @Get()
  list(
    @Query() query: ListPartsQueryDto,
  ): Promise<{ parts: PartSummary[]; total: number }> {
    return this.parts.list(query);
  }

  /** 零件适用型号 */
  @Get(':code/models')
  models(@Param('code') code: string): Promise<{ models: ModelSummary[] }> {
    return this.parts.modelsOfPart(code);
  }

  /** 零件详情 */
  @Get(':code')
  detail(@Param('code') code: string): Promise<PartSummary> {
    return this.parts.detail(code);
  }
}

@Controller('models')
export class ModelsController {
  constructor(private readonly parts: PartsService) {}

  /** 型号列表（零件筛选下拉用） */
  @Get()
  list(): Promise<{ models: ModelSummary[] }> {
    return this.parts.listModels();
  }

  /** 某型号的合用零件 */
  @Get(':modelCode/parts')
  partsOfModel(
    @Param('modelCode') modelCode: string,
    @Query() query: ListModelPartsQueryDto,
  ): Promise<{ parts: PartSummary[]; total: number }> {
    return this.parts.list({
      kw: query.kw,
      sort: query.sort,
      modelCode,
    });
  }
}
