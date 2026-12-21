import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export class ListJobsQueryDto {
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
