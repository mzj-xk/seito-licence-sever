import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface ChargeRateSummary {
  id: string;
  region: string;
  currency: string;
  category: string;
  timeBand: string | null;
  area: string | null;
  deviceClass: string | null;
  unit: string;
  amount: number;
  minQty: number | null;
  minAmount: number | null;
  note: string | null;
  /** 生效日，YYYY-MM-DD */
  effectiveFrom: string;
}

/** 香港时间当天 00:00，用于和 date 列比较 */
function todayInHongKong(): Date {
  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong',
  }).format(new Date());

  return new Date(`${ymd}T00:00:00.000Z`);
}

@Injectable()
export class ChargeRateService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 按次收费（Per Call）价目，只返回今天生效的版本：
   * 已关闭的历史价和提前录入的下一版价格都不返回。
   *
   * ⚠️ 纯参考数据，仅供 Web 端查看；不参与任何业务逻辑，
   * 其他模块（如 SR 特别费用）不应调用本服务做金额校验或带出。
   */
  async listCurrent(): Promise<ChargeRateSummary[]> {
    const today = todayInHongKong();

    const rows = await this.prisma.appPerCallChargeRate.findMany({
      where: {
        effectiveFrom: { lte: today },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }],
      },
      orderBy: [
        { category: 'asc' },
        { timeBand: 'asc' },
        { area: 'asc' },
        { deviceClass: 'asc' },
      ],
    });

    return rows.map((row) => ({
      id: row.id.toString(),
      region: row.region,
      currency: row.currency,
      category: row.category,
      timeBand: row.timeBand,
      area: row.area,
      deviceClass: row.deviceClass,
      unit: row.unit,
      amount: Number(row.amount),
      minQty: row.minQty === null ? null : Number(row.minQty),
      minAmount: row.minAmount === null ? null : Number(row.minAmount),
      note: row.note,
      effectiveFrom: row.effectiveFrom.toISOString().slice(0, 10),
    }));
  }
}
