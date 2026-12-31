import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  Req,
} from '@nestjs/common';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { SessionInvalidException } from '../../common/http/business.exception.js';
import type { RequestWithTrace } from '../../common/http/request-with-trace.js';
import { DevicesService } from './devices.service.js';
import type { DevicePlatform } from './devices.service.js';

class RegisterDeviceDto {
  @IsString()
  @Length(1, 4096)
  readonly token!: string;

  @IsOptional()
  @IsIn(['android', 'ios', 'web'])
  readonly platform?: DevicePlatform;

  /** 推送渠道：不传时用 PUSH_DEFAULT_PROVIDER */
  @IsOptional()
  @IsIn(['fcm', 'jpush'])
  readonly provider?: 'fcm' | 'jpush';
}

class RemoveDeviceDto {
  @IsString()
  @Length(1, 4096)
  readonly token!: string;
}

/** App 推送 token（FCM）：登录后上报，登出/换设备删除 */
@Controller('devices')
export class DevicesController {
  private readonly logger = new Logger(DevicesController.name);

  constructor(private readonly devices: DevicesService) {}

  @Post('push-token')
  @HttpCode(HttpStatus.OK)
  async register(
    @Body() dto: RegisterDeviceDto,
    @Req() req: RequestWithTrace,
  ): Promise<{ registered: boolean }> {
    if (!req.staffId) {
      throw new SessionInvalidException();
    }

    await this.devices.register(
      dto.token,
      req.staffId,
      dto.platform ?? 'android',
      dto.provider,
    );
    this.logger.log(
      `push.token ${req.staffId} ${dto.platform ?? 'android'} ${
        dto.provider ?? 'default'
      }`,
    );
    return { registered: true };
  }

  /**
   * 删除推送 token：**暂不对外暴露给 App**，仅保留作内部/调试用。
   * 正常流程无需调用——登录、登出、会话过期时后端会自动清理该工号的 token。
   */
  @Delete('push-token')
  @HttpCode(HttpStatus.OK)
  async remove(
    @Body() dto: RemoveDeviceDto,
    @Req() req: RequestWithTrace,
  ): Promise<{ removed: boolean }> {
    await this.devices.remove(dto.token);
    this.logger.log(`push.token.remove staff=${req.staffId ?? '-'}`);
    return { removed: true };
  }
}
