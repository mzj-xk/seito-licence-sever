import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';

/**
 * 新建工单（**仅 Web 调试端**，App 不得调用）。
 * 字段直接映射旧库 `li_job_order`，不新增表结构。
 */
export class CreateJobDto {
  /** 门店编号（`type='S'`）或客户编号（`type='C'`） */
  @IsString()
  @Length(1, 32)
  readonly clientCode!: string;

  @IsString()
  @Length(1, 2000)
  readonly problem!: string;

  /** 旧库 job_type，两位；默认 SC */
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{2}$/)
  readonly jobType?: string;

  /** 旧库 action_type，两位；默认 ON */
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{2}$/)
  readonly actionType?: string;

  @IsOptional()
  @IsBoolean()
  readonly urgent?: boolean;

  @IsOptional()
  @IsISO8601()
  readonly expectedArriveAt?: string;

  /** 负责人工号；不传则默认当前登录工号 */
  @IsOptional()
  @IsString()
  @Length(1, 32)
  readonly assigneeId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  readonly contact?: string;

  @IsOptional()
  @IsString()
  @Length(1, 20)
  readonly tel?: string;
}

/** 改派负责人（**仅 Web 调试端**） */
export class ReassignJobDto {
  @IsString()
  @Length(1, 32)
  readonly assigneeId!: string;
}

/**
 * 修改工单内容（**仅 Web 调试端**，App 不得调用）。
 * 只传需要改的字段；`null` 表示清空（仅 `contact` / `tel` / `expectedArriveAt` 支持）。
 */
export class UpdateJobDto {
  /** 门店编号（`type='S'`）或客户编号（`type='C'`） */
  @IsOptional()
  @IsString()
  @Length(1, 32)
  readonly clientCode?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{2}$/)
  readonly jobType?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{2}$/)
  readonly actionType?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  readonly contact?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 20)
  readonly tel?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 2000)
  readonly problem?: string;

  @IsOptional()
  @IsBoolean()
  readonly urgent?: boolean;

  /** ISO-8601；传 `null` 清空预约时间 */
  @IsOptional()
  @IsISO8601()
  readonly expectedArriveAt?: string | null;
}

/** 更新负责人进度（App P05） */
export class UpdateStaffStatusDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(['PENDING', 'EN_ROUTE', 'ON_SITE'])
  readonly status!: 'PENDING' | 'EN_ROUTE' | 'ON_SITE';

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  readonly lat?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  readonly lng?: number;

  /**
   * 坐标系统：GCJ02（高德，默认）/ WGS84（Google / 系统 GPS）。
   * TODO(geofence): 目前只校验与门店坐标系一致，未做 WGS84↔GCJ02 转换。
   */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(['GCJ02', 'WGS84'])
  readonly coordSystem?: 'GCJ02' | 'WGS84';

  /** 真机事件时间（仅兼容字段，当前不落库） */
  @IsOptional()
  @IsISO8601()
  readonly clientTs?: string;
}

/** 修改工单状态（**仅 Web 调试端**） */
export class ChangeJobStatusDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(['OPEN', 'SCHEDULE', 'FOLLOWING', 'CLOSED'])
  readonly status!: 'OPEN' | 'SCHEDULE' | 'FOLLOWING' | 'CLOSED';
}
