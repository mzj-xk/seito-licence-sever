import { IsOptional, IsString, Length } from 'class-validator';

export class TodayJobsQueryDto {
  /** 暂以查询参数区分员工；接入登录后改为从 token 解析 */
  @IsOptional()
  @IsString()
  @Length(1, 32)
  readonly staffId?: string;
}
