import { Module } from '@nestjs/common';
import { DeliveryController } from './delivery.controller.js';
import { DownloadController } from './download.controller.js';
import { DeliveryService } from './delivery.service.js';
import { SrDocumentService } from './sr-document.service.js';

@Module({
  controllers: [DeliveryController, DownloadController],
  providers: [DeliveryService, SrDocumentService],
})
export class DeliveryModule {}
