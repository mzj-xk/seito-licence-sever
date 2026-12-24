import { Controller, Param, Post, Req } from '@nestjs/common';
import { SessionInvalidException } from '../../common/http/business.exception.js';
import type { RequestWithTrace } from '../../common/http/request-with-trace.js';
import { DeliveryService } from './delivery.service.js';
import type { DeliveryToken } from './delivery.service.js';

/**
 * SR 交付令牌：App 拿 token 拼下载链接并渲染二维码，客户扫码下载电子维修单。
 * 公开下载端点（`GET /api/d/{token}`）随 JPG 渲染一起落地。
 */
@Controller('records')
export class DeliveryController {
  constructor(private readonly delivery: DeliveryService) {}

  @Post(':srNo/delivery-token')
  createToken(
    @Param('srNo') srNo: string,
    @Req() req: RequestWithTrace,
  ): Promise<DeliveryToken> {
    const staffId = req.staffId?.trim();

    if (!staffId) {
      throw new SessionInvalidException();
    }

    return this.delivery.createToken(
      srNo,
      staffId,
      `${req.protocol}://${req.get('host') ?? 'localhost'}`,
    );
  }
}
