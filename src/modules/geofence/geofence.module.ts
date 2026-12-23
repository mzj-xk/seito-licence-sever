import { Module } from '@nestjs/common';
import { AmapGeocodingClient } from './amap-geocoding.client.js';
import { GeofenceDebugController } from './geofence-debug.controller.js';
import { GeofenceService } from './geofence.service.js';
import { ShopLocationController } from './shop-location.controller.js';

@Module({
  controllers: [GeofenceDebugController, ShopLocationController],
  providers: [AmapGeocodingClient, GeofenceService],
  exports: [GeofenceService],
})
export class GeofenceModule {}
