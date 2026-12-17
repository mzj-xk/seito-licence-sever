import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/http/public.decorator.js';
import { AuthService } from './auth.service.js';
import type { LoginResult, SendOtpResult } from './auth.service.js';
import { SendOtpDto, VerifyOtpDto } from './dto/otp.dto.js';

/**
 * 登录（OTP）：签发 token。这两个接口必须公开，
 * 其余接口由 SessionGuard 统一校验 `Authorization: Bearer <token>`。
 */
@Public()
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** 发验证码：按 IP 限流，防止被拿来刷邮件 */
  @Post('otp/send')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  sendOtp(@Body() dto: SendOtpDto): Promise<SendOtpResult> {
    return this.auth.sendOtp(dto.staffId);
  }

  /** 校验验证码并登录：限流比发码宽一点，留出输错重试的余地 */
  @Post('otp/verify')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  verifyOtp(@Body() dto: VerifyOtpDto): Promise<LoginResult> {
    return this.auth.verifyOtp(dto.staffId, dto.code, dto.force ?? false);
  }
}
