import type { Part } from '../../generated/prisma/client.js';

export type PartWithModels = Part & {
  models: Array<{ modelCode: string }>;
};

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
  status: string;
  modelCodes: string[];
}

export function toPartSummary(part: PartWithModels): PartSummary {
  return {
    code: part.code,
    nameZh: part.nameZh,
    nameEn: part.nameEn,
    stock: part.stock,
    minStock: part.minStock,
    maxStock: part.maxStock,
    price: Number(part.price),
    cost: part.cost === null ? null : Number(part.cost),
    maxDiscount: part.maxDiscount === null ? null : Number(part.maxDiscount),
    currency: part.currency,
    iconUrl: part.iconUrl,
    status: part.status,
    modelCodes: part.models.map((link) => link.modelCode),
  };
}
