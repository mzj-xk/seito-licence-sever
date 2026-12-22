import { Module } from '@nestjs/common';
import { RealtimeModule } from '../../common/realtime/realtime.module.js';
import { GeofenceModule } from '../geofence/geofence.module.js';
import { PushModule } from '../push/push.module.js';
import { JobsController } from './jobs.controller.js';
import { JobsDbEventsService } from './jobs-db-events.service.js';
import { JobsService } from './jobs.service.js';

@Module({
  imports: [RealtimeModule, PushModule, GeofenceModule],
  controllers: [JobsController],
  providers: [JobsService, JobsDbEventsService],
})
export class JobsModule {}
