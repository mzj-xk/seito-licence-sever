import { IsString, Length, Matches } from 'class-validator';

export class SendOtpDto {
  /** 员工工号（7 位数字，历史数据里也有其他格式，这里只限长度） */
  @IsString()
  @Length(1, 32)
  readonly staffId!: string;
}

export class VerifyOtpDto {
  @IsString()
  @Length(1, 32)
  readonly staffId!: string;

  /** 6 位数字验证码 */
  @IsString()
  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  readonly code!: string;
}
