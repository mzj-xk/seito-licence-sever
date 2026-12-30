import { createReadStream } from 'node:fs';
import {
  Controller,
  Get,
  Logger,
  Param,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Public } from '../../common/http/public.decorator.js';
import { DeliveryService } from './delivery.service.js';

/**
 * 电子工单公开下载：客户扫码打开 `/api/d/<token>`，无需登录。
 * 访问控制靠「随机令牌 + 7 天有效期」，不暴露 SR 号。
 */
@Controller('d')
export class DownloadController {
  private readonly logger = new Logger(DownloadController.name);

  constructor(private readonly delivery: DeliveryService) {}

  @Public()
  @Get(':token')
  async download(
    @Param('token') token: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { filePath, srNo } = await this.delivery.resolveDownload(token);

    this.logger.log(`delivery.download ${srNo} ip=${req.ip ?? '-'}`);

    res.set({
      'Content-Type': 'image/jpeg',
      'Content-Disposition': `attachment; filename="${srNo}.jpg"`,
      'Cache-Control': 'private, no-store',
    });

    return new StreamableFile(createReadStream(filePath));
  }
}
