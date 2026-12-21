import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export class ListJobsQueryDto {
  /** 员工工号；不传时默认当前登录工号 */
  @IsOptional()
  @IsString()
  @Length(1, 32)
  readonly staffId?: string;

  /** OPEN（默认） / CLOSED / FINISHED，对应旧库 O / C / F */
  @IsOptional()
  @IsIn(['OPEN', 'CLOSED', 'FINISHED'])
  readonly status?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  readonly limit?: number;
}

export class TodayJobsQueryDto {
  /** 不传时用当前登录工号 */
  @IsOptional()
  @IsString()
  @Length(1, 32)
  readonly staffId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  readonly limit?: number;
}
