import { Module } from '@nestjs/common';
import { DeliveryController } from './delivery.controller.js';
import { DownloadController } from './download.controller.js';
import { DeliveryService } from './delivery.service.js';
import { SrDocumentPhoneService } from './sr-document-phone.service.js';

@Module({
  controllers: [DeliveryController, DownloadController],
  providers: [DeliveryService, SrDocumentPhoneService],
  exports: [SrDocumentPhoneService],
})
export class DeliveryModule {}
