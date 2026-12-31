import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  Req,
} from '@nestjs/common';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { SessionInvalidException } from '../../common/http/business.exception.js';
import type { RequestWithTrace } from '../../common/http/request-with-trace.js';
import { PushService } from './push.service.js';
import type { PushTestResult } from './push.service.js';

class PushTestDto {
  /** 不传则发给当前工号已登记的所有 token */
  @IsOptional()
  @IsString()
  @Length(1, 4096)
  readonly token?: string;

  /** 指定渠道（不传用 PUSH_DEFAULT_PROVIDER；仅 token 有值时生效） */
  @IsOptional()
  @IsIn(['fcm', 'jpush'])
  readonly provider?: 'fcm' | 'jpush';

  /** 目标工号（测试用，默认当前登录工号；单设备登录下可指定 App 的工号） */
  @IsOptional()
  @IsString()
  @Length(1, 7)
  readonly staffCode?: string;
}

/**
 * ⚠️ 仅供测试使用：`POST /api/push/test` 只给 Web 调试端「推播測試」页调用，
 * 用来验证 FCM 链路（凭据、token、网络）。App 不得依赖此接口，正式推送由
 * `JobsDbEventsService` 在数据库变更后自动发送。
 */
@Controller('push')
export class PushController {
  private readonly logger = new Logger(PushController.name);

  constructor(private readonly push: PushService) {}

  /** 仅供测试：给自己（或指定 token）发一条测试推送 */
  @Post('test')
  @HttpCode(HttpStatus.OK)
  async test(
    @Body() dto: PushTestDto,
    @Req() req: RequestWithTrace,
  ): Promise<PushTestResult> {
    if (!req.staffId) {
      throw new SessionInvalidException();
    }

    const target = dto.staffCode?.trim() || req.staffId;

    this.logger.log(`push.test target=${target} by ${req.staffId}`);

    return this.push.sendTest(target, dto.token, dto.provider);
  }
}
