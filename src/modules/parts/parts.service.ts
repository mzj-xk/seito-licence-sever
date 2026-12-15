import { Injectable } from '@nestjs/common';
import {
  BusinessException,
  PartNotFoundException,
} from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { PartStatus } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { CreatePartDto } from './dto/create-part.dto.js';
import type {
  ListPartsQueryDto,
  PartSort,
} from './dto/list-parts-query.dto.js';
import type { UpdatePartDto } from './dto/update-part.dto.js';
import { toPartSummary, type PartSummary } from './part-mapper.js';

const MODEL_LINKS_INCLUDE = { models: { select: { modelCode: true } } };

@Injectable()
export class PartsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListPartsQueryDto): Promise<{ parts: PartSummary[] }> {
    const parts = await this.prisma.part.findMany({
      where: {
        deletedAt: null,
        ...(query.status ? { status: query.status } : {}),
        ...(query.modelCode
          ? { models: { some: { modelCode: query.modelCode } } }
          : {}),
        ...(query.kw
          ? {
              OR: [
                { code: { contains: query.kw, mode: 'insensitive' as const } },
                {
                  nameZh: { contains: query.kw, mode: 'insensitive' as const },
                },
                {
                  nameEn: { contains: query.kw, mode: 'insensitive' as const },
                },
              ],
            }
          : {}),
      },
      include: MODEL_LINKS_INCLUDE,
      orderBy: this.orderBy(query.sort),
      take: 200,
    });

    return { parts: parts.map(toPartSummary) };
  }

  async get(code: string): Promise<PartSummary> {
    const part = await this.prisma.part.findFirst({
      where: { code, deletedAt: null },
      include: MODEL_LINKS_INCLUDE,
    });

    if (!part) {
      throw new PartNotFoundException(code);
    }

    return toPartSummary(part);
  }

  async create(dto: CreatePartDto): Promise<PartSummary> {
    const existing = await this.prisma.part.findUnique({
      where: { code: dto.code },
      select: { code: true },
    });

    if (existing) {
      throw new BusinessException(
        409,
        ErrorCode.PART_CODE_CONFLICT,
        `Part ${dto.code} already exists`,
      );
    }

    await this.assertModelsExist(dto.modelCodes);

    const part = await this.prisma.part.create({
      data: {
        code: dto.code,
        nameZh: dto.nameZh,
        nameEn: dto.nameEn ?? null,
        stock: dto.stock ?? 0,
        minStock: dto.minStock ?? 0,
        maxStock: dto.maxStock ?? null,
        price: dto.price,
        cost: dto.cost ?? null,
        maxDiscount: dto.maxDiscount ?? null,
        currency: dto.currency ?? 'HKD',
        iconUrl: dto.iconUrl ?? null,
        status: dto.status ?? PartStatus.ACTIVE,
        models: {
          create: (dto.modelCodes ?? []).map((modelCode) => ({ modelCode })),
        },
      },
      include: MODEL_LINKS_INCLUDE,
    });

    return toPartSummary(part);
  }

  async update(code: string, dto: UpdatePartDto): Promise<PartSummary> {
    const existing = await this.prisma.part.findFirst({
      where: { code, deletedAt: null },
      select: { code: true },
    });

    if (!existing) {
      throw new PartNotFoundException(code);
    }

    await this.assertModelsExist(dto.modelCodes);

    const part = await this.prisma.$transaction(async (tx) => {
      if (dto.modelCodes) {
        await tx.partModel.deleteMany({ where: { partCode: code } });
        await tx.partModel.createMany({
          data: dto.modelCodes.map((modelCode) => ({
            partCode: code,
            modelCode,
          })),
        });
      }

      return tx.part.update({
        where: { code },
        data: {
          ...(dto.nameZh === undefined ? {} : { nameZh: dto.nameZh }),
          ...(dto.nameEn === undefined ? {} : { nameEn: dto.nameEn }),
          ...(dto.stock === undefined ? {} : { stock: dto.stock }),
          ...(dto.minStock === undefined ? {} : { minStock: dto.minStock }),
          ...(dto.maxStock === undefined ? {} : { maxStock: dto.maxStock }),
          ...(dto.price === undefined ? {} : { price: dto.price }),
          ...(dto.cost === undefined ? {} : { cost: dto.cost }),
          ...(dto.maxDiscount === undefined
            ? {}
            : { maxDiscount: dto.maxDiscount }),
          ...(dto.currency === undefined ? {} : { currency: dto.currency }),
          ...(dto.iconUrl === undefined ? {} : { iconUrl: dto.iconUrl }),
          ...(dto.status === undefined
            ? {}
            : {
                status: dto.status,
                discontinueAt:
                  dto.status === PartStatus.DISCONTINUED ? new Date() : null,
              }),
        },
        include: MODEL_LINKS_INCLUDE,
      });
    });

    return toPartSummary(part);
  }

  /** 软删除：保留数据，查询默认过滤 */
  async remove(code: string): Promise<{ code: string; deleted: true }> {
    const existing = await this.prisma.part.findFirst({
      where: { code, deletedAt: null },
      select: { code: true },
    });

    if (!existing) {
      throw new PartNotFoundException(code);
    }

    await this.prisma.part.update({
      where: { code },
      data: { deletedAt: new Date(), status: PartStatus.DISCONTINUED },
    });

    return { code, deleted: true };
  }

  async listModelsOfPart(code: string): Promise<{
    models: Array<{ code: string; nameZh: string; nameEn: string | null }>;
  }> {
    await this.get(code);

    const links = await this.prisma.partModel.findMany({
      where: { partCode: code },
      include: { model: true },
      orderBy: { modelCode: 'asc' },
    });

    return {
      models: links.map((link) => ({
        code: link.model.code,
        nameZh: link.model.nameZh,
        nameEn: link.model.nameEn,
      })),
    };
  }

  private orderBy(sort: PartSort | undefined) {
    return sort === 'min_stock_desc'
      ? [{ minStock: 'desc' as const }, { code: 'asc' as const }]
      : [{ code: 'asc' as const }];
  }

  private async assertModelsExist(modelCodes?: string[]): Promise<void> {
    if (!modelCodes || modelCodes.length === 0) {
      return;
    }

    const found = await this.prisma.model.findMany({
      where: { code: { in: modelCodes } },
      select: { code: true },
    });
    const foundCodes = new Set(found.map((model) => model.code));
    const missing = modelCodes.filter((code) => !foundCodes.has(code));

    if (missing.length > 0) {
      throw new BusinessException(
        404,
        ErrorCode.MODEL_NOT_FOUND,
        `Model ${missing.join(', ')} not found`,
      );
    }
  }
}
