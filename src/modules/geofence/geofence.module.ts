import { Module } from '@nestjs/common';
import { AmapGeocodingClient } from './amap-geocoding.client.js';
import { GeofenceDebugController } from './geofence-debug.controller.js';
import { GeofenceService } from './geofence.service.js';

@Module({
  controllers: [GeofenceDebugController],
  providers: [AmapGeocodingClient, GeofenceService],
  exports: [GeofenceService],
})
export class GeofenceModule {}
