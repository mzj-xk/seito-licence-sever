import { Injectable, Logger } from '@nestjs/common';
import {
  BusinessException,
  ClientNotFoundException,
  JobNotFoundException,
  JobNotOpenException,
  JobStateInvalidException,
  SessionInvalidException,
  StaffNotFoundException,
} from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import {
  HKT_OFFSET,
  hktTodayKey,
  hktWallClock,
  legacyDate,
  legacyDateKey,
  legacyIso,
} from '../../common/legacy-time.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { GeofenceService } from '../geofence/geofence.service.js';

/**
 * 旧库工单状态（`li_job_order.status`），对应桌面端 Job Status 下拉：
 * - `O` = Open 开放
 * - `S` = Schedule 已排期
 * - `F` = Following 跟进中
 * - `C` = Closed 已关闭
 */
const LEGACY_STATUS: Record<string, string> = {
  OPEN: 'O',
  SCHEDULE: 'S',
  FOLLOWING: 'F',
  CLOSED: 'C',
};

const API_STATUS: Record<string, JobStatus> = {
  O: 'OPEN',
  S: 'SCHEDULE',
  F: 'FOLLOWING',
  C: 'CLOSED',
};

export type JobStatus =
  'OPEN' | 'SCHEDULE' | 'FOLLOWING' | 'CLOSED' | 'UNKNOWN';

export type JobCategory =
  'urgent' | 'booked_today' | 'no_ma' | 'booked_future' | 'normal';

/** 负责人进度（App P05）：存储用大写，API 输出 camelCase */
export type JobStaffStatus = 'PENDING' | 'EN_ROUTE' | 'ON_SITE';

export type MyStatus =
  'pending' | 'enRoute' | 'onSite' | 'repairing' | 'awaitingSign' | 'completed';

const MY_STATUS: Record<string, MyStatus> = {
  PENDING: 'pending',
  EN_ROUTE: 'enRoute',
  ON_SITE: 'onSite',
  REPAIRING: 'repairing',
  AWAITING_SIGN: 'awaitingSign',
  COMPLETED: 'completed',
};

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
  address1: string | null;
  address2: string | null;
  address3: string | null;
  contact: string | null;
  tel: string | null;
  /** 门店坐标（GCJ-02 / WGS84，见 coordSystem）；没有坐标时为 null */
  lat: number | null;
  lng: number | null;
  /** 门店坐标的坐标系；与 staff-status 请求的 coordSystem 对齐，没有坐标时为 null */
  coordSystem: 'GCJ02' | 'WGS84' | null;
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
  /** 旧库 action_type：ON / PH / RM / IH / TR / CL / VD */
  actionType: string | null;
  status: JobStatus;
  myStatus: MyStatus;
  priority: 'NORMAL' | 'URGENT';
  category: JobCategory;
  shop: JobShopRef;
  client: JobClientRef;
  assignee: JobStaffRef;
  problem: string | null;
  createdAt: string | null;
  /** 旧库没有 updated_at；暂用 create_time */
  updatedAt: string | null;
  /** 关单时间（li_job_order.closed_on），用于「今天已完成」 */
  closedOn: string | null;
  expectedArriveAt: string | null;
  bookingStartInMin: number | null;
  distanceHintM: number | null;
  maintenanceType: string | null;
  maintenanceNote: string | null;
  maintenanceAt: string | null;
  /** 建单人（li_job_order.create_staff） */
  createdById: string | null;
  createdByName: string | null;
  /** 负责人进度时间（新表 li_app_job_staff_status） */
  departedAt: string | null;
  arrivedAt: string | null;
  arrivedLat: number | null;
  arrivedLng: number | null;
}

export interface ListJobsQuery {
  status?: string;
  limit?: number;
}

/** 全部工单（Web 调试端专用）：不按工号/类型过滤，支持状态与分页 */
export interface ListAllJobsQuery {
  status?: string;
  limit?: number;
  offset?: number;
}

export interface JobPage {
  jobs: JobListItem[];
  total: number;
  limit: number;
  offset: number;
}

/** 维修草稿（`li_app_job_draft`）；payload 结构由客户端定义 */
export interface JobDraft {
  jobNumber: string;
  staffCode: string;
  payload: unknown;
  updatedAt: string;
}

/** 草稿上限 512KB：防止把大对象塞进 jsonb */
const DRAFT_MAX_BYTES = 512 * 1024;

/** 新建工单入参（Web 调试端专用） */
export interface CreateJobInput {
  /** 门店编号（`type='S'`）或客户编号（`type='C'`） */
  clientCode: string;
  problem: string;
  /** 旧库 job_type，默认 `SC`（现场支援） */
  jobType?: string;
  /** 旧库 action_type，默认 `ON`（上门） */
  actionType?: string;
  urgent?: boolean;
  expectedArriveAt?: string | null;
  /** 负责人；不传则默认当前登录工号 */
  assigneeId?: string;
  contact?: string | null;
  tel?: string | null;
}

/** 修改工单内容入参（Web 调试端专用）：只传要改的字段，`null` 表示清空 */
export interface UpdateJobInput {
  clientCode?: string;
  jobType?: string;
  actionType?: string;
  contact?: string | null;
  tel?: string | null;
  problem?: string;
  urgent?: boolean;
  expectedArriveAt?: string | null;
}

interface JobRow {
  job_number: string;
  st_status: string | null;
  st_departed_at: Date | null;
  st_arrived_at: Date | null;
  st_arrived_lat: number | null;
  st_arrived_lng: number | null;
  shop_lat: number | null;
  shop_lng: number | null;
  shop_coord_system: string | null;
  job_type: string | null;
  action_type: string | null;
  status: string | null;
  act_staff: string | null;
  create_staff: string | null;
  client_code: string | null;
  problem: string | null;
  urgent: boolean | null;
  arr_est_time: Date | null;
  call_time: Date | null;
  create_time: Date | null;
  closed_on: Date | null;
  client_name1: string | null;
  client_name2: string | null;
  shop_address: string | null;
  shop_address2: string | null;
  shop_address3: string | null;
  shop_contact: string | null;
  shop_tel: string | null;
  client_type: string | null;
  /** 保养合同到期日（YYYY-MM-DD，date 列由 SQL 格式化，避免时区偏移） */
  client_warranty_end: string | null;
  /** li_client.warranty_type：SH / PC / NS */
  client_warranty_type: string | null;
  /** 宽限期天数（li_grace_period.grace_day，按 warranty_grace_period_code 关联） */
  client_grace_days: number | null;
  /** 最新一条停服务记录是否未结束（未结束 = 停服务中） */
  client_stop_service_open: boolean | null;
  office_code: string | null;
  office_name1: string | null;
  office_name2: string | null;
  staff_name1: string | null;
  staff_name2: string | null;
  creator_name1: string | null;
  creator_name2: string | null;
}

const JOB_SELECT = Prisma.sql`
  j.job_number, j.job_type, j.action_type, j.status, j.act_staff,
  j.create_staff, j.client_code,
  j.problem, j.urgent, j.arr_est_time, j.call_time, j.create_time, j.closed_on,
  c.name1 AS client_name1, c.name2 AS client_name2,
  c.address1 AS shop_address, c.address2 AS shop_address2,
  c.address3 AS shop_address3, j.contact AS shop_contact,
  COALESCE(j.tel, c.tel) AS shop_tel,
  c.type AS client_type, c.office_code,
  -- 保养状态（no_ma 判定，见 hasMaintenance 注释）：
  -- date 列用 to_char 出字符串，避免 node-pg 按服务器本地时区解析成午夜后再转 ISO 少一天
  to_char(c.warranty_end_date, 'YYYY-MM-DD') AS client_warranty_end,
  btrim(c.warranty_type) AS client_warranty_type,
  -- 宽限期天数；li_grace_period 缺行时为 null，按 0 天处理
  gp.grace_day AS client_grace_days,
  -- 最新停服务记录：true = 停服务中；历史表为空时为 null
  stop.is_open AS client_stop_service_open,
  oc.name1 AS office_name1, oc.name2 AS office_name2,
  s.name1 AS staff_name1, s.name2 AS staff_name2,
  cs.name1 AS creator_name1, cs.name2 AS creator_name2,
  st."status" AS st_status, st."departedAt" AS st_departed_at,
  st."arrivedAt" AS st_arrived_at, st."arrivedLat" AS st_arrived_lat,
  st."arrivedLng" AS st_arrived_lng,
  sl."lat" AS shop_lat, sl."lng" AS shop_lng,
  sl."coordSystem" AS shop_coord_system
`;

const JOB_JOINS = Prisma.sql`
  FROM li_job_order j
  LEFT JOIN li_client c ON c.code = j.client_code
  LEFT JOIN li_client oc ON oc.code = c.office_code
  LEFT JOIN mn_staff s ON s.code = j.act_staff
  LEFT JOIN mn_staff cs ON cs.code = j.create_staff
  LEFT JOIN li_app_job_staff_status st
    ON btrim(st."jobNumber") = btrim(j.job_number)
  LEFT JOIN li_app_shop_location sl
    ON btrim(sl."shopCode") = btrim(j.client_code)
  -- 保养宽限期：warranty_grace_period_code（A/B/C/D）→ li_grace_period.grace_day
  LEFT JOIN li_grace_period gp ON gp.code = c.warranty_grace_period_code
  -- 停服务历史：取该客户最新一条；stop_service_end 为空 = 停服务中
  LEFT JOIN LATERAL (
    SELECT (h.stop_service_end IS NULL) AS is_open
    FROM li_client_stop_service_hist h
    WHERE h.client_code = c.code
    ORDER BY h.stop_service_start DESC NULLS LAST
    LIMIT 1
  ) stop ON true
`;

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
    (legacyDate(expectedArriveAt).getTime() - now.getTime()) / 60_000,
  );

  return minutes > 0 && minutes <= 60 ? minutes : null;
}

/**
 * 客户保养状态（PRD §3.1 蓝色「沒有保養客戶」）→ `category = 'no_ma'`。
 *
 * 判定规则（任一条件成立 = 没有保养）：
 * 1. 停服务中：`li_client_stop_service_hist` 最新一条 `stop_service_end` 为空
 * 2. 合同类型不是 SH：`li_client.warranty_type`（⚠️ 见下）
 * 3. 到期日为空，或 `warranty_end_date + 宽限期天数 < 今天`（HKT）
 *
 * ⚠️ 待桌面端确认的假设（排查 no_ma 不对时先看这里）：
 * - `li_client.warranty_type` 的 `SH` / `PC` / `NS` 含义尚未由桌面端确认。
 *   当前假设：`SH` = 保养合同（有保养）；`PC` = 按次收费、`NS` = 不服务（都算没有保养）。
 *   如果确认结果不同，只改 `MAINTENANCE_WARRANTY_TYPES` 这一个集合即可。
 * - 宽限期：`warranty_grace_period_code`（A/B/C/D）→ `li_grace_period.grace_day`。
 *   本地库 `li_grace_period` 是空表，取不到时按 0 天处理；
 *   生产库这张表有数据时宽限期会自动生效，不需要改代码。
 * - 停服务：本地库 `li_client_stop_service_hist` 也是空表；
 *   生产环境需要确认「未结束的停服务」是否存在、是否真的应按 no_ma 处理。
 *
 * 数据来源注意：
 * - `warranty_end_date` 是 `date` 列，SQL 里用 `to_char(..., 'YYYY-MM-DD')` 取字符串；
 *   不能直接读成 Date——node-pg 按服务器本地时区解析成午夜，在 UTC+8 机器上再
 *   `toISOString()` 会少一天（和 `timestamp` 列的处理不同）。
 * - 「今天」用 `hktTodayKey(now)`（香港日期），和 `booked_today` 同一口径。
 * - 本地数据观察：所有客户的 `warranty_end_date` 都是空或已过期，
 *   所以本地大多数开放单都会是 no_ma；生产环境如不是这样，先核对这份数据。
 */
const MAINTENANCE_WARRANTY_TYPES = new Set(['SH']);

/** 客户是否在保养期内：未停服务、合同类型有效、到期日 + 宽限期 ≥ 今天（HKT） */
function hasMaintenance(row: JobRow, today: string): boolean {
  if (row.client_stop_service_open === true) {
    return false;
  }

  if (
    !row.client_warranty_type ||
    !MAINTENANCE_WARRANTY_TYPES.has(row.client_warranty_type)
  ) {
    return false;
  }

  if (!row.client_warranty_end) {
    return false;
  }

  const end = new Date(`${row.client_warranty_end}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + (row.client_grace_days ?? 0));

  return end.toISOString().slice(0, 10) >= today;
}

function toCategory(row: JobRow, now: Date): JobCategory {
  if (row.urgent) {
    return 'urgent';
  }

  const today = hktTodayKey(now);
  const bookingDate = row.arr_est_time ? legacyDateKey(row.arr_est_time) : null;

  if (bookingDate === today) {
    return 'booked_today';
  }

  if (!hasMaintenance(row, today)) {
    return 'no_ma';
  }

  if (bookingDate && bookingDate > today) {
    return 'booked_future';
  }

  return 'normal';
}

@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly geofence: GeofenceService,
  ) {}

  /**
   * 工单列表（只读）。
   * - 只返回当前登录工号的单（`act_staff` = token 里的 staffId）
   * - 只返回现场工单（`action_type='ON'`，On Site）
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

    // App 只显示现场工单：action_type = 'ON'（On Site）
    const conditions: Prisma.Sql[] = [
      Prisma.sql`j.status = ${legacyStatus}`,
      Prisma.sql`j.action_type = 'ON'`,
      Prisma.sql`btrim(j.act_staff) = ${staffId}`,
    ];

    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<JobRow[]>(Prisma.sql`
      SELECT ${JOB_SELECT}
      ${JOB_JOINS}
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

  /**
   * 全部工单（**仅供 Web 调试端测试**）：不按工号、不按类型过滤，
   * 支持状态筛选与 limit/offset 分页。
   */
  async listAll(query: ListAllJobsQuery): Promise<JobPage> {
    const apiStatus = query.status?.trim().toUpperCase();
    const legacyStatus = apiStatus ? LEGACY_STATUS[apiStatus] : undefined;
    const limit = Math.min(Math.max(query.limit ?? 50, 1), 200);
    const offset = Math.max(query.offset ?? 0, 0);
    const conditions: Prisma.Sql[] = [];

    if (legacyStatus) {
      conditions.push(Prisma.sql`j.status = ${legacyStatus}`);
    }

    const where = conditions.length
      ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
      : Prisma.sql``;

    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<JobRow[]>(Prisma.sql`
        SELECT ${JOB_SELECT}
        ${JOB_JOINS}
        ${where}
        ORDER BY j.create_time DESC NULLS LAST
        LIMIT ${limit} OFFSET ${offset}
      `),
      this.prisma.$queryRaw<{ count: number }[]>(Prisma.sql`
        SELECT count(*)::int AS count FROM li_job_order j ${where}
      `),
    ]);

    const now = new Date();

    return {
      jobs: rows.map((row) => this.toListItem(row, now)),
      total: totals[0]?.count ?? 0,
      limit,
      offset,
    };
  }

  /** 工单详情（只读）：按 job_number 查一条 */
  async detail(jobNumber: string): Promise<JobListItem> {
    const rows = await this.prisma.$queryRaw<JobRow[]>(Prisma.sql`
      SELECT ${JOB_SELECT}
      ${JOB_JOINS}
      WHERE btrim(j.job_number) = ${jobNumber.trim()}
      LIMIT 1
    `);

    const row = rows[0];

    if (!row) {
      throw new JobNotFoundException(jobNumber);
    }

    return this.toListItem(row, new Date());
  }

  /**
   * 新建工单（**仅 Web 调试端调用**，App 不得调用）。
   * 直接写旧库 `li_job_order`，不新增表、不改旧表结构。
   * 工单号沿用旧系统格式 `YYMM-#####`（当月最大序号 +1），用 advisory lock 串行化。
   */
  async create(
    input: CreateJobInput,
    currentStaffId?: string,
  ): Promise<JobListItem> {
    const staffId = currentStaffId?.trim();

    if (!staffId) {
      throw new SessionInvalidException();
    }

    const clientCode = input.clientCode.trim();
    const clients = await this.prisma.$queryRaw<
      { code: string; type: string | null }[]
    >(Prisma.sql`
      SELECT btrim(code) AS code, type FROM li_client
      WHERE btrim(code) = ${clientCode}
      LIMIT 1
    `);

    if (!clients[0]) {
      throw new ClientNotFoundException(clientCode);
    }

    const assigneeId = input.assigneeId?.trim() || staffId;
    await this.assertStaff(assigneeId);

    const expectedArriveAt = input.expectedArriveAt
      ? hktWallClock(new Date(input.expectedArriveAt))
      : null;

    const jobNumber = await this.prisma.$transaction(async (tx) => {
      const prefix = this.jobNumberPrefix();
      const lockKey = `li_job_order:${prefix}`;

      // 旧系统没有工单号序列表，用当月最大号 +1；锁只在本后端进程间生效
      await tx.$executeRaw(Prisma.sql`
        SELECT pg_advisory_xact_lock(hashtext(${lockKey}))
      `);

      const next = await tx.$queryRaw<{ next: number }[]>(Prisma.sql`
        SELECT COALESCE(max(right(btrim(job_number), 5)::int), 0) + 1 AS next
        FROM li_job_order
        WHERE job_number LIKE ${`${prefix}-%`}
      `);
      const seq = String(next[0]?.next ?? 1).padStart(5, '0');
      const number = `${prefix}-${seq}`;

      await tx.$executeRaw(Prisma.sql`
        INSERT INTO li_job_order (
          job_number, create_staff, create_time, last_modify_by, job_type,
          client_code, contact, tel, problem, action_type, act_staff,
          arr_est_time, status, urgent, call_time
        ) VALUES (
          ${number}, ${staffId}, timezone('Asia/Hong_Kong', now()),
          ${staffId}, ${input.jobType?.trim() || 'SC'},
          ${clientCode}, ${input.contact?.trim() || null},
          ${input.tel?.trim() || null}, ${input.problem.trim()},
          ${input.actionType?.trim() || 'ON'}, ${assigneeId},
          ${expectedArriveAt}, 'O', ${input.urgent === true},
          timezone('Asia/Hong_Kong', now())
        )
      `);

      return number;
    });

    this.logger.log(
      `job.create ${jobNumber} staff=${staffId} client=${clientCode}`,
    );

    return this.detail(jobNumber);
  }

  /**
   * 改派负责人（**仅 Web 调试端调用**，App 不得调用）。
   * 只更新 `act_staff` / `last_modify_by`，不写历史表。
   */
  async reassign(
    jobNumber: string,
    assigneeId: string,
    currentStaffId?: string,
  ): Promise<JobListItem> {
    const staffId = currentStaffId?.trim();
    const number = jobNumber.trim();
    const target = assigneeId.trim();

    if (!staffId) {
      throw new SessionInvalidException();
    }

    await this.assertJob(number);
    await this.assertStaff(target);

    await this.prisma.$executeRaw(Prisma.sql`
      UPDATE li_job_order
      SET act_staff = ${target},
          last_modify_by = ${staffId}
      WHERE btrim(job_number) = ${number}
    `);

    this.logger.log(`job.reassign ${number} → ${target} by ${staffId}`);

    return this.detail(number);
  }

  /**
   * 修改工单内容（**仅 Web 调试端调用**，App 不得调用）。
   * 模仿桌面端编辑：只更新传入的字段，`null` 表示清空联系方式 / 预约时间。
   * 负责人请用 `reassign`，状态请用 `changeStatus`。
   */
  async update(
    jobNumber: string,
    input: UpdateJobInput,
    currentStaffId?: string,
  ): Promise<JobListItem> {
    const staffId = currentStaffId?.trim();
    const number = jobNumber.trim();

    if (!staffId) {
      throw new SessionInvalidException();
    }

    await this.assertJob(number);

    if (input.clientCode !== undefined) {
      const clientCode = input.clientCode.trim();
      const clients = await this.prisma.$queryRaw<
        { code: string }[]
      >(Prisma.sql`
        SELECT btrim(code) AS code FROM li_client
        WHERE btrim(code) = ${clientCode}
        LIMIT 1
      `);

      if (!clients[0]) {
        throw new ClientNotFoundException(clientCode);
      }
    }

    const sets: Prisma.Sql[] = [];

    if (input.clientCode !== undefined) {
      sets.push(Prisma.sql`client_code = ${input.clientCode.trim()}`);
    }

    if (input.jobType !== undefined) {
      sets.push(Prisma.sql`job_type = ${input.jobType.trim()}`);
    }

    if (input.actionType !== undefined) {
      sets.push(Prisma.sql`action_type = ${input.actionType.trim()}`);
    }

    if (input.contact !== undefined) {
      sets.push(
        input.contact === null
          ? Prisma.sql`contact = NULL`
          : Prisma.sql`contact = ${input.contact.trim()}`,
      );
    }

    if (input.tel !== undefined) {
      sets.push(
        input.tel === null
          ? Prisma.sql`tel = NULL`
          : Prisma.sql`tel = ${input.tel.trim()}`,
      );
    }

    if (input.problem !== undefined) {
      sets.push(Prisma.sql`problem = ${input.problem.trim()}`);
    }

    if (input.urgent !== undefined) {
      sets.push(Prisma.sql`urgent = ${input.urgent}`);
    }

    if (input.expectedArriveAt !== undefined) {
      sets.push(
        input.expectedArriveAt === null
          ? Prisma.sql`arr_est_time = NULL`
          : Prisma.sql`arr_est_time = ${hktWallClock(new Date(input.expectedArriveAt))}`,
      );
    }

    sets.push(Prisma.sql`last_modify_by = ${staffId}`);

    await this.prisma.$executeRaw(Prisma.sql`
      UPDATE li_job_order
      SET ${Prisma.join(sets, ', ')}
      WHERE btrim(job_number) = ${number}
    `);

    this.logger.log(
      `job.update ${number} fields=${Object.keys(input).join(',')} by ${staffId}`,
    );

    return this.detail(number);
  }

  /**
   * 更新负责人进度（App P05「我現在過去 / 到場確認」，Web 调试也可用）。
   * 状态存在新表 `li_app_job_staff_status`，不改旧表。
   * 迁移规则与 backup 一致：PENDING↔EN_ROUTE↔ON_SITE，目标与当前相同视为幂等。
   *
   * 到場（`EN_ROUTE → ON_SITE`）强制校验地理围栏：
   * - 缺少 lat/lng → 400 + 400100
   * - 距门店 > `GEOFENCE_RADIUS_M` → 403 + 403101
   * - 门店无法定位（无坐标 / 无地址 / geocode 失败）→ fail-open，记 warn 后放行
   *
   * `clientTs` 为兼容字段，当前忽略。
   */
  async updateStaffStatus(
    jobNumber: string,
    input: { status: JobStaffStatus; lat?: number; lng?: number },
    currentStaffId?: string,
  ): Promise<JobListItem> {
    const staffId = currentStaffId?.trim();
    const number = jobNumber.trim();

    if (!staffId) {
      throw new SessionInvalidException();
    }

    const jobs = await this.prisma.$queryRaw<
      {
        job_number: string;
        status: string | null;
        client_code: string | null;
      }[]
    >(Prisma.sql`
      SELECT btrim(job_number) AS job_number, status,
             btrim(client_code) AS client_code
      FROM li_job_order
      WHERE btrim(job_number) = ${number}
      LIMIT 1
    `);
    const job = jobs[0];

    if (!job) {
      throw new JobNotFoundException(number);
    }

    // 只有 open（旧库 `O`）的工单允许改负责人进度
    if (job.status?.trim() !== 'O') {
      throw new JobNotOpenException(number, job.status?.trim() ?? null);
    }

    const current = await this.prisma.appJobStaffStatus.findUnique({
      where: { jobNumber: number },
    });
    const from = current?.status ?? 'PENDING';
    const to = input.status;

    if (from === to) {
      return this.detail(number);
    }

    const now = new Date();
    const data: {
      staffCode: string;
      status: string;
      departedAt: Date | null;
      arrivedAt: Date | null;
      arrivedLat: number | null;
      arrivedLng: number | null;
    } = {
      staffCode: staffId,
      status: to,
      departedAt: current?.departedAt ?? null,
      arrivedAt: current?.arrivedAt ?? null,
      arrivedLat: current?.arrivedLat ?? null,
      arrivedLng: current?.arrivedLng ?? null,
    };

    if (from === 'EN_ROUTE' && to === 'ON_SITE') {
      await this.geofence.assertArrival(number, job.client_code ?? '', input);
    }

    switch (`${from}->${to}`) {
      case 'PENDING->EN_ROUTE':
        data.departedAt = now;
        data.arrivedAt = null;
        data.arrivedLat = null;
        data.arrivedLng = null;
        break;
      case 'EN_ROUTE->ON_SITE':
        data.arrivedAt = now;
        data.arrivedLat = input.lat ?? null;
        data.arrivedLng = input.lng ?? null;
        break;
      case 'ON_SITE->EN_ROUTE':
        data.arrivedAt = null;
        data.arrivedLat = null;
        data.arrivedLng = null;
        break;
      case 'EN_ROUTE->PENDING':
        data.departedAt = null;
        break;
      default:
        throw new JobStateInvalidException(from, to);
    }

    await this.prisma.appJobStaffStatus.upsert({
      where: { jobNumber: number },
      create: { jobNumber: number, ...data },
      update: data,
    });

    return this.detail(number);
  }

  /**
   * 维修草稿（整单）：App 维修过程中「儲存」的内容，断点续修用。
   * payload 结构由客户端定义，服务端不解析；上限 512KB。
   * `record.submit` 成功或「取消維修」后删除。
   */
  async getDraft(jobNumber: string): Promise<JobDraft | null> {
    const number = jobNumber.trim();
    await this.assertJobOpen(number);

    const draft = await this.prisma.appJobDraft.findUnique({
      where: { jobNumber: number },
    });

    return draft
      ? {
          jobNumber: draft.jobNumber.trim(),
          staffCode: draft.staffCode.trim(),
          payload: draft.payload,
          updatedAt: draft.updatedAt.toISOString(),
        }
      : null;
  }

  /** 保存/覆盖维修草稿（同一个工单只有一份，整包覆盖） */
  async saveDraft(
    jobNumber: string,
    payload: Record<string, unknown>,
    currentStaffId?: string,
  ): Promise<JobDraft> {
    const staffId = currentStaffId?.trim();
    const number = jobNumber.trim();

    if (!staffId) {
      throw new SessionInvalidException();
    }

    await this.assertJobOpen(number);

    const size = Buffer.byteLength(JSON.stringify(payload), 'utf8');

    if (size > DRAFT_MAX_BYTES) {
      throw new BusinessException(
        400,
        ErrorCode.VALIDATION_FAILED,
        `draft payload too large (${size} bytes, max ${DRAFT_MAX_BYTES})`,
      );
    }

    const row = await this.prisma.appJobDraft.upsert({
      where: { jobNumber: number },
      create: {
        jobNumber: number,
        staffCode: staffId,
        payload: payload as Prisma.InputJsonValue,
      },
      update: {
        staffCode: staffId,
        payload: payload as Prisma.InputJsonValue,
      },
    });

    this.logger.log(`draft.save ${number} staff=${staffId} bytes=${size}`);

    return {
      jobNumber: row.jobNumber.trim(),
      staffCode: row.staffCode.trim(),
      payload: row.payload,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /** 删除草稿（取消維修 / 提交成功后清理）；没有草稿时 deleted=false */
  async deleteDraft(jobNumber: string): Promise<{ deleted: boolean }> {
    const result = await this.prisma.appJobDraft.deleteMany({
      where: { jobNumber: jobNumber.trim() },
    });

    this.logger.log(
      `draft.delete ${jobNumber.trim()} deleted=${result.count > 0}`,
    );

    return { deleted: result.count > 0 };
  }

  /**
   * 修改工单状态（**仅 Web 调试端调用**，App 不得调用）。
   * `OPEN` → `O`、`CLOSED` → `C`、`FINISHED` → `F`；关闭/完成时写 `closed_by` / `closed_on`。
   */
  async changeStatus(
    jobNumber: string,
    status: 'OPEN' | 'SCHEDULE' | 'FOLLOWING' | 'CLOSED',
    currentStaffId?: string,
  ): Promise<JobListItem> {
    const staffId = currentStaffId?.trim();
    const number = jobNumber.trim();

    if (!staffId) {
      throw new SessionInvalidException();
    }

    await this.assertJob(number);

    const legacyStatus = LEGACY_STATUS[status];

    if (legacyStatus === 'C') {
      await this.prisma.$executeRaw(Prisma.sql`
        UPDATE li_job_order
        SET status = 'C',
            closed_by = ${staffId},
            closed_on = timezone('Asia/Hong_Kong', now()),
            last_modify_by = ${staffId}
        WHERE btrim(job_number) = ${number}
      `);
    } else {
      await this.prisma.$executeRaw(Prisma.sql`
        UPDATE li_job_order
        SET status = ${legacyStatus},
            closed_by = NULL,
            closed_on = NULL,
            last_modify_by = ${staffId}
        WHERE btrim(job_number) = ${number}
      `);

      if (legacyStatus === 'O') {
        // 重开时负责人进度回到 PENDING（与 backup 一致）
        await this.prisma.appJobStaffStatus.updateMany({
          where: { jobNumber: number },
          data: {
            status: 'PENDING',
            departedAt: null,
            arrivedAt: null,
            arrivedLat: null,
            arrivedLng: null,
          },
        });
      }
    }

    this.logger.log(`job.status ${number} → ${status} by ${staffId}`);

    return this.detail(number);
  }

  private jobNumberPrefix(now: Date = new Date()): string {
    const hkt = new Date(now.getTime() + HKT_OFFSET);
    return `${String(hkt.getUTCFullYear()).slice(2)}${String(hkt.getUTCMonth() + 1).padStart(2, '0')}`;
  }

  private async assertJob(jobNumber: string): Promise<void> {
    const rows = await this.prisma.$queryRaw<
      { job_number: string }[]
    >(Prisma.sql`
      SELECT btrim(job_number) AS job_number FROM li_job_order
      WHERE btrim(job_number) = ${jobNumber}
      LIMIT 1
    `);

    if (!rows[0]) {
      throw new JobNotFoundException(jobNumber);
    }
  }

  /** 工单必须存在且为 open（旧库 `O`）——维修草稿只在进行中的工单上有效 */
  private async assertJobOpen(jobNumber: string): Promise<void> {
    const rows = await this.prisma.$queryRaw<{ status: string | null }[]>(
      Prisma.sql`
      SELECT status FROM li_job_order
      WHERE btrim(job_number) = ${jobNumber}
      LIMIT 1
    `,
    );
    const row = rows[0];

    if (!row) {
      throw new JobNotFoundException(jobNumber);
    }

    if (row.status?.trim() !== 'O') {
      throw new JobNotOpenException(jobNumber, row.status?.trim() ?? null);
    }
  }

  private async assertStaff(staffId: string): Promise<void> {
    const rows = await this.prisma.$queryRaw<{ code: string }[]>(Prisma.sql`
      SELECT btrim(code) AS code FROM mn_staff
      WHERE btrim(code) = ${staffId}
      LIMIT 1
    `);

    if (!rows[0]) {
      throw new StaffNotFoundException(staffId);
    }
  }

  private toListItem(row: JobRow, now: Date): JobListItem {
    const jobNo = row.job_number.trim();
    const isShop = row.client_type?.trim() === 'S';

    return {
      jobId: jobNo,
      jobNo,
      jobType: row.job_type?.trim() ?? null,
      actionType: row.action_type?.trim() ?? null,
      status: API_STATUS[row.status?.trim() ?? ''] ?? 'UNKNOWN',
      myStatus: this.myStatusOf(row),
      priority: row.urgent ? 'URGENT' : 'NORMAL',
      category: toCategory(row, now),
      shop: {
        shopCode: isShop ? (row.client_code?.trim() ?? '') : '',
        name: isShop
          ? (row.client_name1?.trim() ?? '')
          : (row.office_name1?.trim() ?? row.client_name1?.trim() ?? ''),
        address1: row.shop_address?.trim() || null,
        address2: row.shop_address2?.trim() || null,
        address3: row.shop_address3?.trim() || null,
        contact: row.shop_contact?.trim() || null,
        tel: row.shop_tel?.trim() || null,
        lat: isShop ? (row.shop_lat ?? null) : null,
        lng: isShop ? (row.shop_lng ?? null) : null,
        coordSystem: isShop
          ? row.shop_coord_system === 'WGS84'
            ? 'WGS84'
            : row.shop_coord_system
              ? 'GCJ02'
              : null
          : null,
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
      updatedAt: legacyIso(row.create_time),
      closedOn: legacyIso(row.closed_on),
      bookingStartInMin: bookingStartInMin(row.arr_est_time, now),
      distanceHintM: null,
      maintenanceType: null,
      maintenanceNote: null,
      maintenanceAt: null,
      problem: row.problem?.trim() ?? null,
      createdAt: legacyIso(row.create_time),
      expectedArriveAt: legacyIso(row.arr_est_time),
      createdById: row.create_staff?.trim() || null,
      createdByName: row.creator_name1?.trim() ?? null,
      departedAt: row.st_departed_at?.toISOString() ?? null,
      arrivedAt: row.st_arrived_at?.toISOString() ?? null,
      arrivedLat: row.st_arrived_lat ?? null,
      arrivedLng: row.st_arrived_lng ?? null,
    };
  }

  /** 负责人进度：只有已关闭（C）视为 completed，其余看新表，缺省 pending */
  private myStatusOf(row: JobRow): MyStatus {
    if (row.status?.trim() === 'C') {
      return 'completed';
    }

    return MY_STATUS[row.st_status?.trim() ?? 'PENDING'] ?? 'pending';
  }
}
