import { Module } from '@nestjs/common';
import { DeliveryController } from './delivery.controller.js';
import { DownloadController } from './download.controller.js';
import { DeliveryService } from './delivery.service.js';
import { SrDocumentElectronicService } from './sr-document-electronic.service.js';

@Module({
  controllers: [DeliveryController, DownloadController],
  providers: [DeliveryService, SrDocumentElectronicService],
})
export class DeliveryModule {}
