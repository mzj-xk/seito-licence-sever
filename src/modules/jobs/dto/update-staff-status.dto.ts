import {
  IsIn,
  IsISO8601,
  IsNumber,
  IsOptional,
  Max,
  Min,
} from 'class-validator';

/** 负责人状态：只允许 App 侧的三个目标（REPAIRING/AWAITING_SIGN/COMPLETED 由其它流程驱动） */
export const STAFF_STATUS_TARGETS = ['PENDING', 'EN_ROUTE', 'ON_SITE'] as const;

export type StaffStatusTarget = (typeof STAFF_STATUS_TARGETS)[number];

export class UpdateStaffStatusDto {
  /** 目标状态；与当前相同视为幂等成功 */
  @IsIn(STAFF_STATUS_TARGETS)
  status!: StaffStatusTarget;

  /** 到场坐标（ON_SITE 需要；围栏校验开启时必填） */
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number;

  /** 真机事件时间（仅记录，不用于权限判断） */
  @IsOptional()
  @IsISO8601()
  clientTs?: string;
}
