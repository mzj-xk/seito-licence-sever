import { IsOptional, IsString, MaxLength } from 'class-validator';

export class TodayJobsQueryDto {
  /**
   * 员工工号（= li_staff.staffId）。
   * 暂以查询参数区分员工，接入登录后改为从 token 解析。
   * 允许为空：空值不报 400，服务端直接返回空列表（避免越权拿到全员工单）。
   */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  readonly staffId?: string;
}
