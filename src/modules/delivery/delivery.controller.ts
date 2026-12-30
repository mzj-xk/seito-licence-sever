import { createReadStream } from 'node:fs';
import { Logger } from '@nestjs/common';
import {
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { SessionInvalidException } from '../../common/http/business.exception.js';
import type { RequestWithTrace } from '../../common/http/request-with-trace.js';
import { DeliveryService } from './delivery.service.js';
import type { DeliveryToken } from './delivery.service.js';
import { SrDocumentPhoneService } from './sr-document-phone.service.js';
import type { PhoneDocumentResult } from './sr-document-phone.service.js';

/**
 * SR 交付令牌：App 拿 token 拼下载链接并渲染二维码，客户扫码下载电子维修单。
 * 公开下载端点（`GET /api/d/{token}`）随 JPG 渲染一起落地。
 */
@Controller('records')
export class DeliveryController {
  private readonly logger = new Logger(DeliveryController.name);

  constructor(
    private readonly delivery: DeliveryService,
    private readonly documents: SrDocumentPhoneService,
  ) {}

  @Post(':srNo/delivery-token')
  async createToken(
    @Param('srNo') srNo: string,
    @Req() req: RequestWithTrace,
  ): Promise<DeliveryToken> {
    const staffId = req.staffId?.trim();

    if (!staffId) {
      throw new SessionInvalidException();
    }

    const token = await this.delivery.createToken(
      srNo,
      staffId,
      `${req.protocol}://${req.get('host') ?? 'localhost'}`,
    );

    this.logger.log(`delivery.token ${srNo} expires=${token.expiresAt}`);

    return token;
  }

  /** 读取已生成的电子工单 JPG（Web 交付测试页预览用） */
  @Get(':srNo/document')
  async getDocument(
    @Param('srNo') srNo: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { filePath, srNo: number } =
      await this.delivery.resolveDocument(srNo);

    res.set({
      'Content-Type': 'image/jpeg',
      'Content-Disposition': `inline; filename="${number}.jpg"`,
      'Cache-Control': 'private, no-store',
    });

    return new StreamableFile(createReadStream(filePath));
  }

  /** 生成/重新生成电子工单 JPG（提交成功后由服务端调用；Web 调试也可手动触发，`?blank=1` 只印 SR 单号的空白模板） */
  @Post(':srNo/document')
  generateDocument(
    @Param('srNo') srNo: string,
    @Query('blank') blank?: string,
  ): Promise<PhoneDocumentResult> {
    return this.documents.generate(srNo, {
      blank: blank === '1' || blank === 'true',
    });
  }
}
