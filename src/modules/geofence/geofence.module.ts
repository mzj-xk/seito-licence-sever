import { Module } from '@nestjs/common';
import { AmapGeocodingClient } from './amap-geocoding.client.js';
import { GeofenceService } from './geofence.service.js';

@Module({
  providers: [AmapGeocodingClient, GeofenceService],
  exports: [GeofenceService],
})
export class GeofenceModule {}
