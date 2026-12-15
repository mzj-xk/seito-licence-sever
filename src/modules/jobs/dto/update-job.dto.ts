import {
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';
import { JobPriority } from '../../../generated/prisma/enums.js';

/** 编辑工单：所有字段可选，传 null 表示清空可空字段。 */
export class UpdateJobDto {
  @IsOptional()
  @IsString()
  @Length(1, 32)
  readonly shopCode?: string;

  @IsOptional()
  @IsString()
  @Length(1, 32)
  readonly assigneeId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 1000)
  readonly problem?: string;

  @IsOptional()
  @IsISO8601()
  readonly expectedArriveAt?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  readonly maintenanceType?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  readonly maintenanceNote?: string | null;

  @IsOptional()
  @IsISO8601()
  readonly maintenanceAt?: string | null;

  @IsOptional()
  @IsEnum(JobPriority)
  readonly priority?: JobPriority;
}
