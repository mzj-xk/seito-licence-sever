import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class LogsQueryDto {
  /** 日志日期（HKT），默认今天 */
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'date must be YYYY-MM-DD' })
  readonly date?: string;

  /** 级别过滤，逗号分隔：error,warn,log,debug,verbose；不传 = 全部 */
  @IsOptional()
  @IsString()
  readonly level?: string;

  /** 从末尾取多少行，默认 1000，最大 5000 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5000)
  readonly tail?: number;
}

export class LogDownloadQueryDto {
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'date must be YYYY-MM-DD' })
  readonly date?: string;
}
