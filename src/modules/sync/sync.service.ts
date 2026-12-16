import { HttpStatus, Injectable, Logger } from '@nestjs/common';

import { BusinessException } from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { JobEventType, buildJobCloudEvent } from '../jobs/job-events.js';
import { toJobDetail } from '../jobs/job-detail.js';
import { JobsGateway } from '../jobs/jobs.gateway.js';
import type { SyncBatchDto, SyncOperationDto } from './dto/sync-batch.dto.js';
import { isWithinGeofence } from './geofence.js';
import { SYNC_TRANSITIONS, payloadHash, type SyncOpResult } from './sync-op.js';

/**
 * TODO(location): 临时关闭围栏校验（客户要求先打通「到場確認」流程）。
 * 当前阶段不因定位误差 / 模拟器无定位而拒绝到场；坐标仍会尽量落库。
 * 恢复步骤：把下面的值改成 true —— 届时 `job.arrive` 会强制要求 lat/lng，
 * 并与 `shop.lat/lng` 做 100m Haversine 判定，超距返回 403101。
 */
const GEOFENCE_ENABLED = false;

const JOB_INCLUDE = {
  shop: { include: { client: true } },
  assignee: true,
} as const;

@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: JobsGateway,
  ) {}

  /** 逐条处理，单条失败不影响其余；响应始终 200，业务码在 results 里 */
  async batch(
    dto: SyncBatchDto,
    traceId: string,
  ): Promise<{ results: SyncOpResult[] }> {
    const results: SyncOpResult[] = [];

    for (const op of dto.operations) {
      results.push(await this.processOne(op, traceId));
    }

    return { results };
  }

  private async processOne(
    op: SyncOperationDto,
    traceId: string,
  ): Promise<SyncOpResult> {
    const hash = payloadHash(op.payload);
    const existing = await this.prisma.syncOp.findUnique({
      where: { opId: op.opId },
    });

    if (existing) {
      if (existing.payloadHash !== hash) {
        return {
          opId: op.opId,
          code: ErrorCode.IDEMPOTENCY_CONFLICT,
          message: 'Same opId with different payload',
        };
      }
      return {
        opId: op.opId,
        code: existing.resultCode,
        ...(existing.resultMessage ? { message: existing.resultMessage } : {}),
      };
    }

    const jobId = this.jobIdOf(op);
    let result: SyncOpResult;

    try {
      if (!jobId) {
        throw new BusinessException(
          HttpStatus.BAD_REQUEST,
          ErrorCode.VALIDATION_FAILED,
          'payload.jobId is required',
        );
      }
      await this.apply(op, jobId, traceId);
      result = { opId: op.opId, code: ErrorCode.OK };
    } catch (error) {
      result = this.toResult(op, error);
      if (result.code === ErrorCode.INTERNAL) {
        this.logger.error(
          { opId: op.opId, type: op.type },
          error instanceof Error ? error.stack : undefined,
        );
      }
    }

    await this.remember(op, hash, jobId, result);
    return result;
  }

  private async apply(
    op: SyncOperationDto,
    jobId: string,
    traceId: string,
  ): Promise<void> {
    const job = await this.prisma.job.findUnique({
      where: { jobId },
      include: JOB_INCLUDE,
    });

    if (!job) {
      throw new BusinessException(
        HttpStatus.NOT_FOUND,
        ErrorCode.JOB_NOT_FOUND,
        `Job ${jobId} not found`,
      );
    }

    const rule = SYNC_TRANSITIONS[op.type];

    // 已是目标状态：幂等成功（重发/重复点击）
    if (job.staffJobStatus === rule.idempotentAt) {
      return;
    }
    if (job.staffJobStatus !== rule.from) {
      throw new BusinessException(
        HttpStatus.FORBIDDEN,
        ErrorCode.JOB_STATE_INVALID,
        `Cannot apply ${op.type} to job ${jobId} in ${job.staffJobStatus}`,
      );
    }

    const coords =
      op.type === 'job.arrive' ? this.coordsOf(op.payload) : undefined;
    if (GEOFENCE_ENABLED && op.type === 'job.arrive') {
      if (!coords) {
        throw new BusinessException(
          HttpStatus.BAD_REQUEST,
          ErrorCode.VALIDATION_FAILED,
          'payload.lat/lng are required for job.arrive',
        );
      }
      if (job.shop.lat === null || job.shop.lng === null) {
        throw new BusinessException(
          HttpStatus.BAD_REQUEST,
          ErrorCode.VALIDATION_FAILED,
          `Shop ${job.shopCode} has no coordinates`,
        );
      }
      const within = isWithinGeofence(
        { lat: job.shop.lat, lng: job.shop.lng },
        coords,
      );
      if (!within) {
        throw new BusinessException(
          HttpStatus.FORBIDDEN,
          ErrorCode.GEOFENCE_REJECT,
          'GEOFENCE_REJECT',
        );
      }
    }

    const now = new Date();
    const updated = await this.prisma.job.update({
      where: { jobId },
      data: {
        staffJobStatus: rule.to,
        offlineReported: true,
        ...(op.type === 'job.depart' ? { departedAt: now } : {}),
        ...(op.type === 'job.cancel_depart' ? { departedAt: null } : {}),
        ...(op.type === 'job.arrive'
          ? {
              arrivedAt: now,
              arrivedLat: coords?.lat ?? null,
              arrivedLng: coords?.lng ?? null,
            }
          : {}),
        ...(op.type === 'job.cancel_arrive'
          ? { arrivedAt: null, arrivedLat: null, arrivedLng: null }
          : {}),
      },
      include: JOB_INCLUDE,
    });

    const detail = toJobDetail(updated, now);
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
  }

  private toResult(op: SyncOperationDto, error: unknown): SyncOpResult {
    if (error instanceof BusinessException) {
      return {
        opId: op.opId,
        code: error.code,
        message: error.message,
      };
    }
    return {
      opId: op.opId,
      code: ErrorCode.INTERNAL,
      message: 'Internal error',
    };
  }

  private async remember(
    op: SyncOperationDto,
    hash: string,
    jobId: string | undefined,
    result: SyncOpResult,
  ): Promise<void> {
    try {
      await this.prisma.syncOp.create({
        data: {
          opId: op.opId,
          type: op.type,
          payloadHash: hash,
          resultCode: result.code,
          resultMessage: result.message ?? null,
          jobId: jobId ?? null,
        },
      });
    } catch {
      // 并发重复插入：已有记录即视为已幂等，忽略
    }
  }

  private jobIdOf(op: SyncOperationDto): string | undefined {
    const value = op.payload['jobId'];
    return typeof value === 'string' && value.length > 0 ? value : undefined;
  }

  private coordsOf(
    payload: Record<string, unknown>,
  ): { lat: number; lng: number } | undefined {
    const lat = payload['lat'];
    const lng = payload['lng'];
    if (typeof lat !== 'number' || typeof lng !== 'number') {
      return undefined;
    }
    return { lat, lng };
  }
}
