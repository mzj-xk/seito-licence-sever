import {
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';
import { JobPriority, JobType } from '../../../generated/prisma/enums.js';

export class CreateJobDto {
  @IsString()
  @Length(1, 32)
  readonly shopCode!: string;

  @IsString()
  @Length(1, 32)
  readonly assigneeId!: string;

  @IsString()
  @Length(1, 1000)
  readonly problem!: string;

  @IsOptional()
  @IsISO8601()
  readonly expectedArriveAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  readonly maintenanceType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  readonly maintenanceNote?: string;

  @IsOptional()
  @IsISO8601()
  readonly maintenanceAt?: string;

  @IsOptional()
  @IsEnum(JobPriority)
  readonly priority?: JobPriority;

  @IsOptional()
  @IsEnum(JobType)
  readonly type?: JobType;
}
