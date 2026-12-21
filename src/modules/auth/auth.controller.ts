import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { bearerToken } from '../../common/http/bearer-token.js';
import { Public } from '../../common/http/public.decorator.js';
import type { RequestWithTrace } from '../../common/http/request-with-trace.js';
import { AuthService } from './auth.service.js';
import type { LoginResult, SendOtpResult } from './auth.service.js';
import { SendOtpDto, VerifyOtpDto } from './dto/otp.dto.js';

/**
 * 登录（OTP）：工号从 `mn_staff` 查，验证码发到 `mn_staff.email`。
 * `otp/send` 与 `otp/verify` 公开；`logout` 需要请求头里的 token。
 */
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('otp/send')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  sendOtp(@Body() dto: SendOtpDto): Promise<SendOtpResult> {
    return this.auth.sendOtp(dto.staffId, dto.language);
  }

  @Public()
  @Post('otp/verify')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  verifyOtp(
    @Body() dto: VerifyOtpDto,
    @Req() req: RequestWithTrace,
  ): Promise<LoginResult> {
    return this.auth.verifyOtp(dto.staffId, dto.code, dto.force ?? false, {
      userAgent: req.headers['user-agent'],
      ip: req.ip,
    });
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() req: RequestWithTrace,
  ): Promise<{ loggedOut: boolean }> {
    await this.auth.logout(bearerToken(req.headers.authorization));
    return { loggedOut: true };
  }
}
