import { Injectable } from '@nestjs/common';
import {
  JobNotFoundException,
  SessionInvalidException,
} from '../../common/http/business.exception.js';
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

export interface JobStaffRef {
  staffId: string;
  name: string;
  nameEn: string | null;
  position: string | null;
  initials: string;
}

export interface JobShopRef {
  shopCode: string;
  name: string;
  address: string | null;
  contact: string | null;
  tel: string | null;
}

export interface JobClientRef {
  clientCode: string;
  name: string;
}

export interface JobListItem {
  /** 旧库只有 job_number；jobId 与 jobNo 相同 */
  jobId: string;
  jobNo: string;
  jobType: string | null;
  status: JobStatus;
  myStatus: 'pending' | 'completed';
  priority: 'NORMAL' | 'URGENT';
  category: JobCategory;
  shop: JobShopRef;
  client: JobClientRef;
  assignee: JobStaffRef;
  problem: string | null;
  createdAt: string | null;
  /** 旧库没有 updated_at；暂用 create_time */
  updatedAt: string | null;
  expectedArriveAt: string | null;
  bookingStartInMin: number | null;
  distanceHintM: number | null;
  maintenanceType: string | null;
  maintenanceNote: string | null;
  maintenanceAt: string | null;
  /** 建单人（li_job_order.create_staff） */
  createdById: string | null;
  createdByName: string | null;
}

export interface ListJobsQuery {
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
  shop_address: string | null;
  shop_contact: string | null;
  shop_tel: string | null;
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

function deriveInitials(name: string | null, nameEn: string | null): string {
  const en = nameEn?.trim();

  if (en) {
    const parts = en.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
  }

  return name?.trim()[0] ?? '';
}

function bookingStartInMin(
  expectedArriveAt: Date | null,
  now: Date,
): number | null {
  if (!expectedArriveAt) {
    return null;
  }

  const minutes = Math.ceil(
    (expectedArriveAt.getTime() - now.getTime()) / 60_000,
  );

  return minutes > 0 && minutes <= 60 ? minutes : null;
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
   * - 只返回当前登录工号的单（`act_staff` = token 里的 staffId）
   * - 默认开放单（`status='O'`），不按日期过滤
   * - `li_client.status` 含义未知（N/C/U），暂不过滤，全部门店都返回
   */
  async list(
    query: ListJobsQuery,
    currentStaffId?: string,
  ): Promise<{ jobs: JobListItem[]; total: number }> {
    const staffId = currentStaffId?.trim();

    if (!staffId) {
      throw new SessionInvalidException();
    }
    const apiStatus = query.status?.trim().toUpperCase() || 'OPEN';
    const legacyStatus = LEGACY_STATUS[apiStatus] ?? 'O';
    const limit = Math.min(Math.max(query.limit ?? 100, 1), 200);

    // TODO: 现场支援暂时按 job_type='SC' 过滤，待业务确认全部现场类型后调整
    const conditions: Prisma.Sql[] = [
      Prisma.sql`j.status = ${legacyStatus}`,
      Prisma.sql`j.job_type = 'SC'`,
      Prisma.sql`btrim(j.act_staff) = ${staffId}`,
    ];

    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<JobRow[]>(Prisma.sql`
      SELECT
        j.job_number, j.job_type, j.status, j.act_staff, j.create_staff, j.client_code,
        j.problem, j.urgent, j.arr_est_time, j.call_time, j.create_time,
        c.name1 AS client_name1, c.name2 AS client_name2,
        c.address1 AS shop_address, j.contact AS shop_contact,
        COALESCE(j.tel, c.tel) AS shop_tel,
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
    `),
      this.prisma.$queryRaw<{ count: number }[]>(Prisma.sql`
        SELECT count(*)::int AS count
        FROM li_job_order j
        WHERE ${Prisma.join(conditions, ' AND ')}
      `),
    ]);

    const now = new Date();

    return {
      jobs: rows.map((row) => this.toListItem(row, now)),
      total: totals[0]?.count ?? 0,
    };
  }


  /** 工单详情（只读）：按 job_number 查一条 */
  async detail(jobNumber: string): Promise<JobListItem> {
    const rows = await this.prisma.$queryRaw<JobRow[]>(Prisma.sql`
      SELECT
        j.job_number, j.job_type, j.status, j.act_staff, j.create_staff,
        j.client_code, j.problem, j.urgent, j.arr_est_time, j.call_time,
        j.create_time, j.contact, j.tel,
        c.name1 AS client_name1, c.name2 AS client_name2,
        c.address1 AS shop_address, j.contact AS shop_contact,
        COALESCE(j.tel, c.tel) AS shop_tel,
        c.type AS client_type, c.office_code,
        oc.name1 AS office_name1, oc.name2 AS office_name2,
        s.name1 AS staff_name1, s.name2 AS staff_name2,
        cs.name1 AS creator_name1, cs.name2 AS creator_name2
      FROM li_job_order j
      LEFT JOIN li_client c ON c.code = j.client_code
      LEFT JOIN li_client oc ON oc.code = c.office_code
      LEFT JOIN mn_staff s ON s.code = j.act_staff
      LEFT JOIN mn_staff cs ON cs.code = j.create_staff
      WHERE btrim(j.job_number) = ${jobNumber.trim()}
      LIMIT 1
    `);

    const row = rows[0];

    if (!row) {
      throw new JobNotFoundException(jobNumber);
    }

    return this.toListItem(row, new Date());
  }

  private toListItem(row: JobRow, now: Date): JobListItem {
    const jobNo = row.job_number.trim();
    const isShop = row.client_type?.trim() === 'S';

    return {
      jobId: jobNo,
      jobNo,
      jobType: row.job_type?.trim() ?? null,
      status: API_STATUS[row.status?.trim() ?? ''] ?? 'UNKNOWN',
      myStatus: row.status?.trim() === 'O' ? 'pending' : 'completed',
      priority: row.urgent ? 'URGENT' : 'NORMAL',
      category: toCategory(row, now),
      shop: {
        shopCode: isShop ? (row.client_code?.trim() ?? '') : '',
        name: isShop
          ? (row.client_name1?.trim() ?? '')
          : (row.office_name1?.trim() ?? row.client_name1?.trim() ?? ''),
        address: row.shop_address?.trim() || null,
        contact: row.shop_contact?.trim() || null,
        tel: row.shop_tel?.trim() || null,
      },
      client: {
        clientCode: isShop
          ? (row.office_code?.trim() ?? '')
          : (row.client_code?.trim() ?? ''),
        name: isShop
          ? (row.office_name1?.trim() ?? '')
          : (row.client_name1?.trim() ?? ''),
      },
      assignee: {
        staffId: row.act_staff?.trim() ?? '',
        name: row.staff_name1?.trim() ?? '',
        nameEn: row.staff_name2?.trim() || null,
        position: null,
        initials: deriveInitials(row.staff_name1, row.staff_name2),
      },
      // 旧库没有 updated_at；先用 create_time 兜底
      updatedAt: toIso(row.create_time),
      bookingStartInMin: bookingStartInMin(row.arr_est_time, now),
      distanceHintM: null,
      maintenanceType: null,
      maintenanceNote: null,
      maintenanceAt: null,
      problem: row.problem?.trim() ?? null,
      createdAt: toIso(row.create_time),
      expectedArriveAt: toIso(row.arr_est_time),
      createdById: row.create_staff?.trim() || null,
      createdByName: row.creator_name1?.trim() ?? null,
    };
  }
}
