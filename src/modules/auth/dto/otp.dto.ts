import { IsBoolean, IsOptional, IsString, Length, Matches } from 'class-validator';

export class SendOtpDto {
  /** 员工工号（7 位数字，历史数据里也有其他格式，这里只限长度） */
  @IsString()
  @Length(1, 32)
  readonly staffId!: string;

  /** 邮件语言：zh-CN / zh-TW / en；为空或无法识别回退 zh-TW */
  @IsOptional()
  @IsString()
  @Length(1, 32)
  readonly language?: string;
}

export class VerifyOtpDto {
  @IsString()
  @Length(1, 32)
  readonly staffId!: string;

  /** 6 位数字验证码 */
  @IsString()
  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  readonly code!: string;

  /**
   * 二次确认：该工号已有活跃会话时，第一次校验返回 409200；
   * 用户确认「强制登录」后带 force=true 重试同一个验证码。
   */
  @IsOptional()
  @IsBoolean()
  readonly force?: boolean;
}
