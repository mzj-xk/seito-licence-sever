import { Module } from '@nestjs/common';
import { DeliveryModule } from '../delivery/delivery.module.js';
import { GeofenceModule } from '../geofence/geofence.module.js';
import { RecordsController } from './records.controller.js';
import { RecordsService } from './records.service.js';

@Module({
  imports: [DeliveryModule, GeofenceModule],
  controllers: [RecordsController],
  providers: [RecordsService],
})
export class RecordsModule {}
