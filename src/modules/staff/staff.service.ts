import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface StaffSummary {
  staffId: string;
  name: string;
  nameEn: string | null;
  /** mn_staff.short_name，旧系统简称 */
  shortName: string | null;
  initials: string;
  /** mn_staff.status：R / N 为在职，其他值旧系统另有含义 */
  status: string | null;
}

interface StaffRow {
  code: string;
  name1: string | null;
  name2: string | null;
  short_name: string | null;
  status: string | null;
}

function deriveInitials(name: string, nameEn: string | null): string {
  if (nameEn) {
    const parts = nameEn.split(/\s+/).filter(Boolean);

    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
  }

  return name[0] ?? '';
}

function toSummary(row: StaffRow): StaffSummary {
  const staffId = row.code.trim();
  const name = row.name1?.trim() ?? staffId;
  const nameEn = row.name2?.trim() || null;

  return {
    staffId,
    name,
    nameEn,
    shortName: row.short_name?.trim() || null,
    initials: deriveInitials(name, nameEn),
    status: row.status?.trim() || null,
  };
}

@Injectable()
export class StaffService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    kw?: string,
    limit = 500,
  ): Promise<{ staff: StaffSummary[] }> {
    const keyword = kw?.trim();
    const conditions: Prisma.Sql[] = [Prisma.sql`1 = 1`];

    if (keyword) {
      const like = `%${keyword}%`;
      conditions.push(
        Prisma.sql`(code ILIKE ${like} OR name1 ILIKE ${like} OR name2 ILIKE ${like} OR short_name ILIKE ${like})`,
      );
    }

    const rows = await this.prisma.$queryRaw<StaffRow[]>(Prisma.sql`
      SELECT btrim(code) AS code, name1, name2, short_name, status
      FROM mn_staff
      WHERE ${Prisma.join(conditions, ' AND ')}
      ORDER BY code
      LIMIT ${Math.min(Math.max(limit, 1), 2000)}
    `);

    return { staff: rows.map(toSummary) };
  }
}
