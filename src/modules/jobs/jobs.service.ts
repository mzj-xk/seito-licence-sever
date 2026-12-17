import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BusinessException,
  JobNotFoundException,
  ShopNotFoundException,
  StaffNotFoundException,
} from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import {
  JobPriority,
  JobStatus,
  JobType,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { CreateJobDto } from './dto/create-job.dto.js';
import type { UpdateJobDto } from './dto/update-job.dto.js';
import type { UpdateStaffStatusDto } from './dto/update-staff-status.dto.js';
import type { ListHistoryJobsQueryDto } from './dto/list-history-jobs-query.dto.js';
import type { ListJobsQueryDto } from './dto/list-jobs-query.dto.js';
import { toJobDetail, type JobDetail } from './job-detail.js';
import type { Prisma, StaffJobStatus } from '../../generated/prisma/client.js';
import { JobEventType, buildJobCloudEvent } from './job-events.js';
import { hktDayStart, hktYearMonth } from './job-category.js';
import { canTransition } from './job-status.js';
import { isWithinGeofence } from '../sync/geofence.js';
import { JobsRealtime } from './jobs-realtime.js';

@Injectable()
export class JobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: JobsRealtime,
    private readonly config: ConfigService,
  ) {}

  async create(dto: CreateJobDto, traceId: string): Promise<JobDetail> {
    const shop = await this.prisma.shop.findUnique({
      where: { shopCode: dto.shopCode },
    });
    if (!shop) {
      throw new ShopNotFoundException(dto.shopCode);
    }

    const assignee = await this.prisma.staff.findUnique({
      where: { staffId: dto.assigneeId },
    });
    if (!assignee) {
      throw new StaffNotFoundException(dto.assigneeId);
    }

    const now = new Date();
    const sequence = await this.nextJobSequence();
    const { year, month } = hktYearMonth(now);
    const jobId = `J${year}-${String(sequence).padStart(4, '0')}`;
    const jobNo = `${String(year % 100).padStart(2, '0')}${String(month).padStart(2, '0')}-${String(sequence).padStart(5, '0')}`;

    const job = await this.prisma.job.create({
      data: {
        jobId,
        jobNo,
        type: dto.type ?? JobType.FIELD_SUPPORT,
        priority: dto.priority ?? JobPriority.NORMAL,
        problem: dto.problem,
        maintenanceType: dto.maintenanceType ?? null,
        maintenanceNote: dto.maintenanceNote ?? null,
        maintenanceAt: dto.maintenanceAt ? new Date(dto.maintenanceAt) : null,
        expectedArriveAt: dto.expectedArriveAt
          ? new Date(dto.expectedArriveAt)
          : null,
        assigneeId: assignee.staffId,
        shopCode: shop.shopCode,
      },
      include: { shop: { include: { client: true } }, assignee: true },
    });

    const detail = toJobDetail(job, now);

    this.realtime.emitJobEvent(
      buildJobCloudEvent({
        type: JobEventType.Created,
        jobId: detail.jobId,
        jobNo: detail.jobNo,
        assigneeId: detail.assignee.staffId,
        category: detail.category,
        traceId,
      }),
    );

    return detail;
  }

  /**
   * 管理端通用列表（Web 用）。
   *
   * - 默认 `status=OPEN`：重新打开的单状态也是 OPEN，所以自然包含在内
   * - `today=true` 按 HKT 当天创建过滤，时区统一在服务端算
   * - 不传 `type` 时不限制类型（App 用的 `/jobs/today` 仍固定 FIELD_SUPPORT）
   * - `kw` 匹配工单号 / 报修问题 / 店铺名
   */
  async list(
    query: ListJobsQueryDto,
  ): Promise<{ jobs: JobDetail[]; total: number }> {
    const status = query.status ?? JobStatus.OPEN;
    const kw = query.kw?.trim();

    const where: Prisma.JobWhereInput = {
      status,
      ...(query.type ? { type: query.type } : {}),
      ...(query.today ? { createdAt: { gte: hktDayStart(new Date()) } } : {}),
      ...(kw
        ? {
            OR: [
              { jobNo: { contains: kw, mode: 'insensitive' as const } },
              { problem: { contains: kw, mode: 'insensitive' as const } },
              {
                shop: {
                  name: { contains: kw, mode: 'insensitive' as const },
                },
              },
            ],
          }
        : {}),
    };

    const [jobs, total] = await Promise.all([
      this.prisma.job.findMany({
        where,
        include: { shop: { include: { client: true } }, assignee: true },
        orderBy: [{ expectedArriveAt: 'asc' }, { createdAt: 'asc' }],
        skip: query.offset ?? 0,
        take: query.limit ?? 100,
      }),
      this.prisma.job.count({ where }),
    ]);

    const now = new Date();
    return { jobs: jobs.map((job) => toJobDetail(job, now)), total };
  }

  async listToday(staffId?: string): Promise<{ jobs: JobDetail[] }> {
    // 没有 staffId 时返回空列表，而不是全员工单：
    // 少传参数不该变成「越权看到所有人的工作」，也不该报错（宽进严出）
    const assigneeId = staffId?.trim();

    if (!assigneeId) {
      return { jobs: [] };
    }

    const jobs = await this.prisma.job.findMany({
      where: {
        status: JobStatus.OPEN,
        type: JobType.FIELD_SUPPORT,
        assigneeId,
      },
      include: { shop: { include: { client: true } }, assignee: true },
      orderBy: [{ expectedArriveAt: 'asc' }, { createdAt: 'asc' }],
    });

    const now = new Date();
    return { jobs: jobs.map((job) => toJobDetail(job, now)) };
  }

  /**
   * 历史工单：默认查已取消（`status=CANCELLED`），可传 `COMPLETED` 看已完成。
   * 按 `updatedAt` 倒序（最近取消/完成的在前），最多 200 条。
   */
  async listHistory(
    query: ListHistoryJobsQueryDto,
  ): Promise<{ jobs: JobDetail[] }> {
    const status = query.status ?? JobStatus.CANCELLED;
    const kw = query.kw?.trim();

    const jobs = await this.prisma.job.findMany({
      where: {
        status,
        ...(kw
          ? {
              OR: [
                { jobNo: { contains: kw, mode: 'insensitive' as const } },
                { problem: { contains: kw, mode: 'insensitive' as const } },
                {
                  shop: {
                    name: { contains: kw, mode: 'insensitive' as const },
                  },
                },
              ],
            }
          : {}),
      },
      include: { shop: { include: { client: true } }, assignee: true },
      orderBy: { updatedAt: 'desc' },
      take: query.limit ?? 100,
    });

    const now = new Date();
    return { jobs: jobs.map((job) => toJobDetail(job, now)) };
  }

  async getDetail(jobId: string): Promise<JobDetail> {
    const job = await this.prisma.job.findUnique({
      where: { jobId },
      include: { shop: { include: { client: true } }, assignee: true },
    });

    if (!job) {
      throw new JobNotFoundException(jobId);
    }

    return toJobDetail(job, new Date());
  }

  /** 编辑工单：更新可编辑字段并推送 job.updated */
  async update(
    jobId: string,
    dto: UpdateJobDto,
    traceId: string,
  ): Promise<JobDetail> {
    const job = await this.prisma.job.findUnique({
      where: { jobId },
      include: { shop: { include: { client: true } }, assignee: true },
    });

    if (!job) {
      throw new JobNotFoundException(jobId);
    }

    if (dto.shopCode !== undefined && dto.shopCode !== job.shopCode) {
      const shop = await this.prisma.shop.findUnique({
        where: { shopCode: dto.shopCode },
        select: { shopCode: true },
      });
      if (!shop) {
        throw new ShopNotFoundException(dto.shopCode);
      }
    }

    if (dto.assigneeId !== undefined && dto.assigneeId !== job.assigneeId) {
      const staff = await this.prisma.staff.findUnique({
        where: { staffId: dto.assigneeId },
        select: { staffId: true },
      });
      if (!staff) {
        throw new StaffNotFoundException(dto.assigneeId);
      }
    }

    const data: {
      shopCode?: string;
      assigneeId?: string;
      problem?: string;
      expectedArriveAt?: Date | null;
      maintenanceType?: string | null;
      maintenanceNote?: string | null;
      maintenanceAt?: Date | null;
      priority?: JobPriority;
    } = {};

    if (dto.shopCode !== undefined) data.shopCode = dto.shopCode;
    if (dto.assigneeId !== undefined) data.assigneeId = dto.assigneeId;
    if (dto.problem !== undefined) data.problem = dto.problem;
    if (dto.expectedArriveAt !== undefined) {
      data.expectedArriveAt =
        dto.expectedArriveAt === null ? null : new Date(dto.expectedArriveAt);
    }
    if (dto.maintenanceType !== undefined) {
      data.maintenanceType = dto.maintenanceType;
    }
    if (dto.maintenanceNote !== undefined) {
      data.maintenanceNote = dto.maintenanceNote;
    }
    if (dto.maintenanceAt !== undefined) {
      data.maintenanceAt =
        dto.maintenanceAt === null ? null : new Date(dto.maintenanceAt);
    }
    if (dto.priority !== undefined) data.priority = dto.priority;

    const updated = await this.prisma.job.update({
      where: { jobId },
      data,
      include: { shop: { include: { client: true } }, assignee: true },
    });

    const detail = toJobDetail(updated, new Date());

    // 转派判定必须在更新前取旧值；同时改了其他字段也只发 job.reassigned，
    // 客户端收到后重拉即可拿到全部变化，避免 reassigned + updated 双刷新。
    const reassigned = dto.assigneeId !== undefined && dto.assigneeId !== job.assigneeId;

    this.realtime.emitJobEvent(
      buildJobCloudEvent({
        type: reassigned ? JobEventType.Reassigned : JobEventType.Updated,
        jobId: detail.jobId,
        jobNo: detail.jobNo,
        assigneeId: detail.assignee.staffId,
        category: detail.category,
        ...(reassigned
          ? {
              fromAssigneeId: job.assigneeId,
              toAssigneeId: detail.assignee.staffId,
            }
          : {}),
        traceId,
      }),
    );

    return detail;
  }

  /**
   * 更新工单负责人的状态（staffJobStatus）。
   *
   * 迁移由「当前状态 + 目标状态」共同决定，因此 `ON_SITE → EN_ROUTE`（取消到场）
   * 与 `PENDING → EN_ROUTE`（出发）虽然目标相同，副作用不同：
   *
   * | from → to | 副作用 |
   * | --- | --- |
   * | PENDING → EN_ROUTE | 写 `departedAt` |
   * | EN_ROUTE → ON_SITE | 写 `arrivedAt/arrivedLat/arrivedLng`（围栏开启时校验 100m） |
   * | ON_SITE → EN_ROUTE | 清到达字段 |
   * | EN_ROUTE → PENDING | 清 `departedAt` |
   *
   * 目标与当前相同时视为幂等成功（不写库、不发事件）。
   */
  async updateStaffStatus(
    jobId: string,
    dto: UpdateStaffStatusDto,
    traceId: string,
  ): Promise<JobDetail> {
    const job = await this.prisma.job.findUnique({
      where: { jobId },
      include: { shop: { include: { client: true } }, assignee: true },
    });

    if (!job) {
      throw new JobNotFoundException(jobId);
    }

    if (job.staffJobStatus === dto.status) {
      return toJobDetail(job, new Date());
    }

    const data = this.staffStatusPatch(job, dto);
    const updated = await this.prisma.job.update({
      where: { jobId },
      data,
      include: { shop: { include: { client: true } }, assignee: true },
    });

    const detail = toJobDetail(updated, new Date());

    this.realtime.emitJobEvent(
      buildJobCloudEvent({
        // 取消/完成/重开用专属事件，客户端不必重拉就能判断
        type: JobEventType.Updated,
        jobId: detail.jobId,
        jobNo: detail.jobNo,
        assigneeId: detail.assignee.staffId,
        category: detail.category,
        traceId,
      }),
    );

    return detail;
  }

  /** 按「from → to」算出要写的字段；非法迁移直接抛 403102 */
  private staffStatusPatch(
    job: {
      jobId: string;
      staffJobStatus: StaffJobStatus;
      shop: { lat: number | null; lng: number | null };
    },
    dto: UpdateStaffStatusDto,
  ): {
    staffJobStatus: StaffJobStatus;
    departedAt?: Date | null;
    arrivedAt?: Date | null;
    arrivedLat?: number | null;
    arrivedLng?: number | null;
  } {
    const now = new Date();

    switch (`${job.staffJobStatus}->${dto.status}`) {
      case 'PENDING->EN_ROUTE':
        return { staffJobStatus: 'EN_ROUTE', departedAt: now };

      case 'EN_ROUTE->ON_SITE': {
        if (this.config.get<boolean>('GEOFENCE_ENABLED')) {
          if (dto.lat === undefined || dto.lng === undefined) {
            throw new BusinessException(
              HttpStatus.BAD_REQUEST,
              ErrorCode.VALIDATION_FAILED,
              'lat/lng are required to mark arrival',
            );
          }
          if (job.shop.lat === null || job.shop.lng === null) {
            throw new BusinessException(
              HttpStatus.BAD_REQUEST,
              ErrorCode.VALIDATION_FAILED,
              'Shop has no coordinates',
            );
          }
          if (
            !isWithinGeofence(
              { lat: job.shop.lat, lng: job.shop.lng },
              { lat: dto.lat, lng: dto.lng },
            )
          ) {
            throw new BusinessException(
              HttpStatus.FORBIDDEN,
              ErrorCode.GEOFENCE_REJECT,
              'GEOFENCE_REJECT',
            );
          }
        }

        return {
          staffJobStatus: 'ON_SITE',
          arrivedAt: now,
          arrivedLat: dto.lat ?? null,
          arrivedLng: dto.lng ?? null,
        };
      }

      case 'ON_SITE->EN_ROUTE':
        return {
          staffJobStatus: 'EN_ROUTE',
          arrivedAt: null,
          arrivedLat: null,
          arrivedLng: null,
        };

      case 'EN_ROUTE->PENDING':
        return { staffJobStatus: 'PENDING', departedAt: null };

      default:
        throw new BusinessException(
          HttpStatus.FORBIDDEN,
          ErrorCode.JOB_STATE_INVALID,
          `Cannot change staff status of ${job.jobId} from ${job.staffJobStatus} to ${dto.status}`,
        );
    }
  }

  async updateStatus(
    jobId: string,
    status: JobStatus,
    traceId: string,
  ): Promise<JobDetail> {
    const job = await this.prisma.job.findUnique({
      where: { jobId },
      include: { shop: { include: { client: true } }, assignee: true },
    });

    if (!job) {
      throw new JobNotFoundException(jobId);
    }

    if (!canTransition(job.status, status)) {
      throw new BusinessException(
        403,
        ErrorCode.JOB_STATE_INVALID,
        `Cannot change job ${jobId} from ${job.status} to ${status}`,
      );
    }

    const updated = await this.prisma.job.update({
      where: { jobId },
      data: {
        status,
        ...(status === JobStatus.COMPLETED
          ? { staffJobStatus: 'COMPLETED' }
          : {}),
        ...(job.status === JobStatus.COMPLETED && status === JobStatus.OPEN
          ? { staffJobStatus: 'PENDING' }
          : {}),
      },
      include: { shop: { include: { client: true } }, assignee: true },
    });

    const detail = toJobDetail(updated, new Date());

    this.realtime.emitJobEvent(
      buildJobCloudEvent({
        // 取消/完成/重开用专属事件，客户端不必重拉就能判断
        type: eventTypeForStatus(status),
        jobId: detail.jobId,
        jobNo: detail.jobNo,
        assigneeId: detail.assignee.staffId,
        category: detail.category,
        traceId,
      }),
    );

    return detail;
  }

  private async nextJobSequence(): Promise<number> {
    const rows = await this.prisma.$queryRaw<
      Array<{ nextval: bigint }>
    >`SELECT nextval('li_job_seq') AS nextval`;
    const nextval = rows[0]?.nextval;

    if (nextval === undefined) {
      throw new BusinessException(
        500,
        ErrorCode.INTERNAL,
        'Job number sequence is unavailable',
      );
    }

    return Number(nextval);
  }
}

/** `PATCH /jobs/{id}/status` 的目标状态 → 推送事件类型 */
function eventTypeForStatus(status: JobStatus): JobEventType {
  switch (status) {
    case JobStatus.CANCELLED:
      return JobEventType.Cancelled;
    case JobStatus.COMPLETED:
      return JobEventType.Completed;
    case JobStatus.OPEN:
      return JobEventType.Reopened;
  }
}
