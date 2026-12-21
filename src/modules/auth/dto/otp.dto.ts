import { IsBoolean, IsOptional, IsString, Length, Matches } from 'class-validator';

export class SendOtpDto {
  /** 员工工号（mn_staff.code，7 位字符串） */
  @IsString()
  @Length(1, 32)
  readonly staffId!: string;

  /** 客户端语言（Web 会带），用于以后邮件本地化；当前忽略 */
  @IsOptional()
  @IsString()
  @Length(1, 32)
  readonly language?: string;
}

export class VerifyOtpDto {
  @IsString()
  @Length(1, 32)
  readonly staffId!: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  readonly code!: string;

  /** 已有活跃会话时，带 force=true 才顶掉旧会话 */
  @IsOptional()
  @IsBoolean()
  readonly force?: boolean;
}
