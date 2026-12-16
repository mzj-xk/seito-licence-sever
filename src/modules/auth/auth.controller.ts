import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service.js';
import type { LoginResult, SendOtpResult } from './auth.service.js';
import { SendOtpDto, VerifyOtpDto } from './dto/otp.dto.js';

/**
 * 登录（OTP）。当前阶段只签发 token，不校验请求是否携带 token ——
 * App 同事还在对接其它接口，等鉴权统一上线后再加 Guard。
 */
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
    return this.auth.verifyOtp(dto.staffId, dto.code);
  }
}
