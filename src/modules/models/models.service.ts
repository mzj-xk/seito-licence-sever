import { Injectable } from '@nestjs/common';
import { ModelNotFoundException } from '../../common/http/business.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ListPartsQueryDto } from '../parts/dto/list-parts-query.dto.js';
import type { PartSummary } from '../parts/part-mapper.js';
import { PartsService } from '../parts/parts.service.js';

export interface ModelSummary {
  code: string;
  nameZh: string;
  nameEn: string | null;
  brand: string | null;
}

@Injectable()
export class ModelsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly parts: PartsService,
  ) {}

  async list(): Promise<{ models: ModelSummary[] }> {
    const models = await this.prisma.model.findMany({
      orderBy: { code: 'asc' },
      take: 200,
    });

    return {
      models: models.map((model) => ({
        code: model.code,
        nameZh: model.nameZh,
        nameEn: model.nameEn,
        brand: model.brand,
      })),
    };
  }

  /** PRD §4.4：某个型号的合用零件，支持中/英名筛选与最少存量降序 */
  async listParts(
    modelCode: string,
    query: ListPartsQueryDto,
  ): Promise<{ parts: PartSummary[] }> {
    const model = await this.prisma.model.findUnique({
      where: { code: modelCode },
      select: { code: true },
    });

    if (!model) {
      throw new ModelNotFoundException(modelCode);
    }

    return this.parts.list({
      kw: query.kw,
      sort: query.sort,
      status: query.status,
      modelCode,
    });
  }
}
