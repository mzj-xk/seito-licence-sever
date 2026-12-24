import { createReadStream } from 'node:fs';
import {
  Controller,
  Get,
  Param,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../../common/http/public.decorator.js';
import { DeliveryService } from './delivery.service.js';

/**
 * 电子工单公开下载：客户扫码打开 `/api/d/<token>`，无需登录。
 * 访问控制靠「随机令牌 + 7 天有效期」，不暴露 SR 号。
 */
@Controller('d')
export class DownloadController {
  constructor(private readonly delivery: DeliveryService) {}

  @Public()
  @Get(':token')
  async download(
    @Param('token') token: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { filePath, srNo } = await this.delivery.resolveDownload(token);

    res.set({
      'Content-Type': 'image/jpeg',
      'Content-Disposition': `attachment; filename="${srNo}.jpg"`,
      'Cache-Control': 'private, no-store',
    });

    return new StreamableFile(createReadStream(filePath));
  }
}
