import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** 历史工单只看已结束的状态 */
export const HISTORY_STATUSES = ['CANCELLED', 'COMPLETED'] as const;

export type HistoryStatus = (typeof HISTORY_STATUSES)[number];

export class ListHistoryJobsQueryDto {
  /** 默认 CANCELLED（「历史工单」= 已取消；传 COMPLETED 可看已完成） */
  @IsOptional()
  @IsIn(HISTORY_STATUSES)
  status?: HistoryStatus;

  /** 工单号 / 问题 / 店铺名 模糊搜索 */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  kw?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
