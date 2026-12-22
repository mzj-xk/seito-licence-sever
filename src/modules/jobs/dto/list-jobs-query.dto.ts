import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export class ListJobsQueryDto {
  /** OPEN（默认） / CLOSED / FINISHED，对应旧库 O / C / F */
  @IsOptional()
  @IsIn(['OPEN', 'SCHEDULE', 'FOLLOWING', 'CLOSED'])
  readonly status?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  readonly limit?: number;
}


/** 全部工单（Web 调试端专用） */
export class ListAllJobsQueryDto {
  @IsOptional()
  @IsIn(['OPEN', 'SCHEDULE', 'FOLLOWING', 'CLOSED'])
  readonly status?: string;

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
