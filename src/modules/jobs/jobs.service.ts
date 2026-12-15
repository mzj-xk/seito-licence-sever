import { Injectable } from '@nestjs/common';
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
import { toJobDetail, type JobDetail } from './job-detail.js';
import { JobEventType, buildJobCloudEvent } from './job-events.js';
import { hktYearMonth } from './job-category.js';
import { canTransition } from './job-status.js';
import { JobsGateway } from './jobs.gateway.js';

@Injectable()
export class JobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: JobsGateway,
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

    this.gateway.emitJobEvent(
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

  async listToday(staffId?: string): Promise<{ jobs: JobDetail[] }> {
    const jobs = await this.prisma.job.findMany({
      where: {
        status: JobStatus.OPEN,
        type: JobType.FIELD_SUPPORT,
        ...(staffId ? { assigneeId: staffId } : {}),
      },
      include: { shop: { include: { client: true } }, assignee: true },
      orderBy: [{ expectedArriveAt: 'asc' }, { createdAt: 'asc' }],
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

    this.gateway.emitJobEvent(
      buildJobCloudEvent({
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

    this.gateway.emitJobEvent(
      buildJobCloudEvent({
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
