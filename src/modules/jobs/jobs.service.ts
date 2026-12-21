import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

/**
 * 旧库工单状态（`li_job_order.status`）：
 * - `O` = open
 * - `C` = closed
 * - `F` = finish（用户确认）
 * 旧库没有「取消」的独立状态，C/F 与 COMPLETED/CANCELLED 的最终映射待业务确认。
 */
const LEGACY_STATUS: Record<string, string> = {
  OPEN: 'O',
  CLOSED: 'C',
  FINISHED: 'F',
};

const API_STATUS: Record<string, JobStatus> = {
  O: 'OPEN',
  C: 'CLOSED',
  F: 'FINISHED',
};

export type JobStatus = 'OPEN' | 'CLOSED' | 'FINISHED' | 'UNKNOWN';

export type JobCategory = 'urgent' | 'booked_today' | 'normal';

export interface JobListItem {
  /** 旧库只有 job_number；jobId 与 jobNo 相同，保留两个字段兼容现有客户端 */
  jobId: string;
  jobNo: string;
  jobType: string | null;
  status: JobStatus;
  legacyStatus: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  /** 建单人（li_job_order.create_staff） */
  createdById: string | null;
  createdByName: string | null;
  /** 门店：job 的 client_code 是 S 开头时才有 */
  shopCode: string | null;
  shopName: string | null;
  clientCode: string | null;
  clientName: string | null;
  problem: string | null;
  urgent: boolean;
  expectedArriveAt: string | null;
  callTime: string | null;
  createdAt: string | null;
  category: JobCategory;
}

export interface ListJobsQuery {
  staffId?: string;
  status?: string;
  limit?: number;
}

interface JobRow {
  job_number: string;
  job_type: string | null;
  status: string | null;
  act_staff: string | null;
  create_staff: string | null;
  client_code: string | null;
  problem: string | null;
  urgent: boolean | null;
  arr_est_time: Date | null;
  call_time: Date | null;
  create_time: Date | null;
  client_name1: string | null;
  client_name2: string | null;
  client_type: string | null;
  office_code: string | null;
  office_name1: string | null;
  office_name2: string | null;
  staff_name1: string | null;
  staff_name2: string | null;
  creator_name1: string | null;
  creator_name2: string | null;
}

const HKT_OFFSET_MS = 8 * 60 * 60 * 1000;

function hktDateKey(date: Date): string {
  return new Date(date.getTime() + HKT_OFFSET_MS).toISOString().slice(0, 10);
}

function toIso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

function toCategory(row: JobRow, now: Date): JobCategory {
  if (row.urgent) {
    return 'urgent';
  }

  if (row.arr_est_time && hktDateKey(row.arr_est_time) === hktDateKey(now)) {
    return 'booked_today';
  }

  // TODO: 旧库客户保养状态（li_client.warranty_* / stop_service）尚未映射，
  // 暂时只区分 urgent / booked_today / normal；no_ma / booked_future 待补。
  return 'normal';
}

@Injectable()
export class JobsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 工单列表（只读）。
   * - 默认只返回开放单（`status='O'`）
   * - `staffId` 过滤 `act_staff`，不传则返回全部
   * - 「今日 Call」不按日期过滤（用户确认：status=O + 当前工号）
   * - `li_client.status` 含义未知（N/C/U），暂不过滤，全部门店都返回
   */
  async list(
    query: ListJobsQuery,
    currentStaffId?: string,
  ): Promise<{ jobs: JobListItem[] }> {
    const staffId = query.staffId?.trim() || currentStaffId || null;
    const apiStatus = query.status?.trim().toUpperCase() || 'OPEN';
    const legacyStatus = LEGACY_STATUS[apiStatus] ?? 'O';
    const limit = Math.min(Math.max(query.limit ?? 100, 1), 200);

    // TODO: 现场支援暂时按 job_type='SC' 过滤，待业务确认全部现场类型后调整
    const conditions: Prisma.Sql[] = [
      Prisma.sql`j.status = ${legacyStatus}`,
      Prisma.sql`j.job_type = 'SC'`,
    ];

    if (staffId) {
      conditions.push(Prisma.sql`btrim(j.act_staff) = ${staffId}`);
    }

    const rows = await this.prisma.$queryRaw<JobRow[]>(Prisma.sql`
      SELECT
        j.job_number, j.job_type, j.status, j.act_staff, j.create_staff, j.client_code,
        j.problem, j.urgent, j.arr_est_time, j.call_time, j.create_time,
        c.name1 AS client_name1, c.name2 AS client_name2,
        c.type AS client_type, c.office_code,
        oc.name1 AS office_name1, oc.name2 AS office_name2,
        s.name1 AS staff_name1, s.name2 AS staff_name2,
        cs.name1 AS creator_name1, cs.name2 AS creator_name2
      FROM li_job_order j
      LEFT JOIN li_client c ON c.code = j.client_code
      LEFT JOIN li_client oc ON oc.code = c.office_code
      LEFT JOIN mn_staff s ON s.code = j.act_staff
      LEFT JOIN mn_staff cs ON cs.code = j.create_staff
      WHERE ${Prisma.join(conditions, ' AND ')}
      ORDER BY j.create_time DESC NULLS LAST
      LIMIT ${limit}
    `);

    const now = new Date();

    return { jobs: rows.map((row) => this.toListItem(row, now)) };
  }

  /** 今日 Call：status=O + act_staff=当前工号（用户确认的口径） */
  async today(
    staffId: string | undefined,
    currentStaffId: string | undefined,
    limit?: number,
  ): Promise<{ jobs: JobListItem[] }> {
    return this.list(
      { staffId: staffId ?? currentStaffId, status: 'OPEN', limit },
      currentStaffId,
    );
  }

  private toListItem(row: JobRow, now: Date): JobListItem {
    const jobNo = row.job_number.trim();
    const isShop = row.client_type?.trim() === 'S';

    return {
      jobId: jobNo,
      jobNo,
      jobType: row.job_type?.trim() ?? null,
      status: API_STATUS[row.status?.trim() ?? ''] ?? 'UNKNOWN',
      legacyStatus: row.status?.trim() ?? null,
      assigneeId: row.act_staff?.trim() || null,
      assigneeName: row.staff_name1?.trim() ?? null,
      createdById: row.create_staff?.trim() || null,
      createdByName: row.creator_name1?.trim() ?? null,
      shopCode: isShop ? (row.client_code?.trim() ?? null) : null,
      shopName: isShop
        ? (row.client_name1?.trim() ?? null)
        : (row.office_name1?.trim() ?? null),
      clientCode: isShop
        ? (row.office_code?.trim() ?? null)
        : (row.client_code?.trim() ?? null),
      clientName: isShop
        ? (row.office_name1?.trim() ?? null)
        : (row.client_name1?.trim() ?? null),
      problem: row.problem?.trim() ?? null,
      urgent: row.urgent === true,
      expectedArriveAt: toIso(row.arr_est_time),
      callTime: toIso(row.call_time),
      createdAt: toIso(row.create_time),
      category: toCategory(row, now),
    };
  }
}
