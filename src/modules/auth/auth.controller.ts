import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { bearerToken } from '../../common/http/bearer-token.js';
import { Public } from '../../common/http/public.decorator.js';
import type { RequestWithTrace } from '../../common/http/request-with-trace.js';
import { AuthService } from './auth.service.js';
import type { LoginResult, SendOtpResult } from './auth.service.js';
import { SendOtpDto, VerifyOtpDto } from './dto/otp.dto.js';

/**
 * 登录（OTP）：`otp/send` 与 `otp/verify` 必须公开；
 * `logout` 需要有效 token，由 SessionGuard 统一校验。
 */
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** 发验证码：按 IP 限流，防止被拿来刷邮件 */
  @Public()
  @Post('otp/send')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  sendOtp(@Body() dto: SendOtpDto): Promise<SendOtpResult> {
    return this.auth.sendOtp(dto.staffId, dto.language);
  }

  /** 校验验证码并登录：限流比发码宽一点，留出输错重试的余地 */
  @Public()
  @Post('otp/verify')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  verifyOtp(@Body() dto: VerifyOtpDto): Promise<LoginResult> {
    return this.auth.verifyOtp(dto.staffId, dto.code, dto.force ?? false);
  }

  /** 主动登出：删除当前 token 对应的会话（需要有效 token） */
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req: RequestWithTrace): Promise<{ loggedOut: boolean }> {
    const token = bearerToken(req.headers.authorization);

    if (token) {
      await this.auth.logout(token);
    }

    return { loggedOut: true };
  }
}
