import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { JobStatus, JobType } from '../../../generated/prisma/enums.js';

/** 管理端列表允许的状态：默认 OPEN，其余两个用于「已结束」 */
export const JOB_LIST_STATUSES = ['OPEN', 'COMPLETED', 'CANCELLED'] as const;

/**
 * 管理端通用工单列表参数（Web 用）。
 * 与 App 的 `GET /jobs/today` 区分：这里不限制类型、支持「仅今日」、关键词与分页。
 */
export class ListJobsQueryDto {
  /** 默认 OPEN（含重新打开的单） */
  @IsOptional()
  @IsIn([...JOB_LIST_STATUSES])
  readonly status?: JobStatus;

  /** 不传则不限制类型，管理端可以看到 REMOTE */
  @IsOptional()
  @IsIn(['FIELD_SUPPORT', 'REMOTE'])
  readonly type?: JobType;

  /** 只看 HKT 当天创建的工单 */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  readonly today?: boolean;

  /** 工单号 / 报修问题 / 店铺名 模糊搜索 */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  readonly kw?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  readonly limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  readonly offset?: number;
}
