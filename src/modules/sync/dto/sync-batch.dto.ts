import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  ValidateNested,
} from 'class-validator';

import { SYNC_OP_TYPES, type SyncOpType } from '../sync-op.js';

export class SyncOperationDto {
  /** 客户端生成的幂等键（uuid） */
  @IsString()
  @Length(1, 64)
  opId!: string;

  @IsIn(SYNC_OP_TYPES)
  type!: SyncOpType;

  /** 事件发生真机时间（不用于权限判断） */
  @IsOptional()
  @IsISO8601()
  clientTs?: string;

  @IsObject()
  payload!: Record<string, unknown>;
}

export class SyncBatchDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  deviceId?: string;

  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SyncOperationDto)
  operations!: SyncOperationDto[];
}
