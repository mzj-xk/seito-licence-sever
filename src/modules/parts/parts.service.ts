import { Injectable } from '@nestjs/common';
import {
  PartNotFoundException,
} from '../../common/http/business.exception.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export type PartStatus = 'ACTIVE' | 'DISCONTINUED';
export type PartSort = 'code_asc' | 'min_stock_desc';

export interface PartSummary {
  code: string;
  nameZh: string;
  nameEn: string | null;
  stock: number;
  minStock: number;
  maxStock: number | null;
  price: number;
  cost: number | null;
  maxDiscount: number | null;
  currency: string;
  iconUrl: string | null;
  status: PartStatus;
  /** 合用型号数量（列表总是返回） */
  modelCount: number;
  /** 合用型号 code 列表（列表需 includeModelCodes=true，详情总是返回） */
  modelCodes?: string[];
}

export interface ModelSummary {
  code: string;
  nameZh: string;
  nameEn: string | null;
}

export interface ListPartsQuery {
  kw?: string;
  modelCode?: string;
  sort?: PartSort;
  status?: PartStatus;
  limit?: number;
  /** true 时列表额外返回每个零件的 modelCodes（体积较大） */
  includeModelCodes?: boolean;
}

export interface PartRow {
  code: string;
  desc1: string | null;
  desc2: string | null;
  stock: number | null;
  min_stock: number | null;
  max_stock: number | null;
  standard_selling_price: number | null;
  cost: number | null;
  max_discount: number | null;
  discontinue_date: Date | null;
  model_codes?: string[] | string | null;
  model_count?: number | null;
}

interface ModelRow {
  code: string;
  desc1: string | null;
  desc2: string | null;
}

/** 旧库名称常带 `**` 前缀，去掉后再展示 */
function cleanName(value: string | null | undefined): string | null {
  const cleaned = value?.replace(/^\*+\s*/, '').trim();
  return cleaned || null;
}

function toNames(row: { code: string; desc1: string | null; desc2: string | null }): {
  nameZh: string;
  nameEn: string | null;
} {
  const en = cleanName(row.desc1);
  const zh = cleanName(row.desc2) ?? en;

  return { nameZh: zh ?? row.code.trim(), nameEn: en };
}

function toArray(value: string[] | string | null | undefined): string[] {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return [];
  return value
    .replace(/^\{|\}$/g, '')
    .split(',')
    .map((part) => part.replace(/^"|"$/g, '').trim())
    .filter(Boolean);
}

export function toPartSummary(
  row: PartRow,
  options: { modelCodes?: string[]; modelCount?: number } = {},
): PartSummary {
  const names = toNames(row);
  const modelCodes =
    options.modelCodes ?? (row.model_codes !== undefined ? toArray(row.model_codes) : undefined);

  return {
    code: row.code.trim(),
    nameZh: names.nameZh,
    nameEn: names.nameEn,
    stock: row.stock ?? 0,
    minStock: row.min_stock ?? 0,
    maxStock: row.max_stock,
    price: row.standard_selling_price ?? 0,
    cost: row.cost,
    maxDiscount: row.max_discount,
    currency: 'HKD',
    iconUrl: null,
    status: row.discontinue_date ? 'DISCONTINUED' : 'ACTIVE',
    modelCount: options.modelCount ?? modelCodes?.length ?? row.model_count ?? 0,
    ...(modelCodes ? { modelCodes } : {}),
  };
}

function toModel(row: ModelRow): ModelSummary {
  const names = toNames(row);

  return {
    code: row.code.trim(),
    nameZh: names.nameZh,
    nameEn: names.nameEn,
  };
}

@Injectable()
export class PartsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListPartsQuery): Promise<{ parts: PartSummary[]; total: number }> {
    const kw = query.kw?.trim();
    const modelCode = query.modelCode?.trim();
    const limit = Math.min(Math.max(query.limit ?? 200, 1), 500);
    const conditions: Prisma.Sql[] = [Prisma.sql`1 = 1`];

    if (kw) {
      const like = `%${kw}%`;
      conditions.push(
        Prisma.sql`(p.code ILIKE ${like} OR p.desc1 ILIKE ${like} OR p.desc2 ILIKE ${like})`,
      );
    }

    if (modelCode) {
      conditions.push(
        Prisma.sql`EXISTS (
          SELECT 1 FROM li_part_item pi
          WHERE pi.part_code = p.code AND pi.model_code = ${modelCode}
        )`,
      );
    }

    if (query.status === 'ACTIVE') {
      conditions.push(Prisma.sql`p.discontinue_date IS NULL`);
    } else if (query.status === 'DISCONTINUED') {
      conditions.push(Prisma.sql`p.discontinue_date IS NOT NULL`);
    }

    const where = Prisma.join(conditions, ' AND ');
    const order =
      query.sort === 'code_asc'
        ? Prisma.sql`p.code ASC`
        : Prisma.sql`p.min_stock DESC, p.code ASC`;

    const modelCodesSelect = query.includeModelCodes
      ? Prisma.sql`, (
          SELECT array_agg(pi.model_code ORDER BY pi.model_code)
          FROM li_part_item pi
          WHERE pi.part_code = p.code
        ) AS model_codes`
      : Prisma.sql``;

    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<PartRow[]>(Prisma.sql`
        SELECT p.code, p.desc1, p.desc2, p.stock, p.min_stock, p.max_stock,
               p.standard_selling_price, p.cost, p.max_discount, p.discontinue_date,
               (
                 SELECT count(*)::int FROM li_part_item pi
                 WHERE pi.part_code = p.code
               ) AS model_count
               ${modelCodesSelect}
        FROM li_part p
        WHERE ${where}
        ORDER BY ${order}
        LIMIT ${limit}
      `),
      this.prisma.$queryRaw<{ count: number }[]>(Prisma.sql`
        SELECT count(*)::int AS count FROM li_part p WHERE ${where}
      `),
    ]);

    return {
      parts: rows.map((row) => toPartSummary(row)),
      total: totals[0]?.count ?? 0,
    };
  }

  async detail(code: string): Promise<PartSummary> {
    const trimmed = code.trim();
    const rows = await this.prisma.$queryRaw<PartRow[]>(Prisma.sql`
      SELECT p.code, p.desc1, p.desc2, p.stock, p.min_stock, p.max_stock,
             p.standard_selling_price, p.cost, p.max_discount, p.discontinue_date
      FROM li_part p
      WHERE btrim(p.code) = ${trimmed}
      LIMIT 1
    `);

    const row = rows[0];

    if (!row) {
      throw new PartNotFoundException(trimmed);
    }

    const modelCodes = await this.prisma.$queryRaw<{ model_code: string }[]>(Prisma.sql`
      SELECT model_code FROM li_part_item
      WHERE btrim(part_code) = ${trimmed}
      ORDER BY model_code
    `);

    const codes = modelCodes.map((item) => item.model_code.trim());

    return toPartSummary(row, { modelCodes: codes, modelCount: codes.length });
  }

  async modelsOfPart(code: string): Promise<{ models: ModelSummary[] }> {
    const rows = await this.prisma.$queryRaw<ModelRow[]>(Prisma.sql`
      SELECT m.code, m.desc1, m.desc2
      FROM li_part_item pi
      JOIN li_model m ON m.code = pi.model_code
      WHERE btrim(pi.part_code) = ${code.trim()}
      ORDER BY m.code
    `);

    return { models: rows.map(toModel) };
  }

  async listModels(kw?: string, limit = 2000): Promise<{ models: ModelSummary[] }> {
    const keyword = kw?.trim();
    const where = keyword
      ? Prisma.sql`WHERE code ILIKE ${`%${keyword}%`} OR desc1 ILIKE ${`%${keyword}%`} OR desc2 ILIKE ${`%${keyword}%`}`
      : Prisma.sql``;

    const rows = await this.prisma.$queryRaw<ModelRow[]>(Prisma.sql`
      SELECT code, desc1, desc2 FROM li_model
      ${where}
      ORDER BY code
      LIMIT ${Math.min(Math.max(limit, 1), 2000)}
    `);

    return { models: rows.map(toModel) };
  }
}
