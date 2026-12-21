import { Module } from '@nestjs/common';
import { RealtimeModule } from '../../common/realtime/realtime.module.js';
import { JobsController } from './jobs.controller.js';
import { JobsDbEventsService } from './jobs-db-events.service.js';
import { JobsService } from './jobs.service.js';

@Module({
  imports: [RealtimeModule],
  controllers: [JobsController],
  providers: [JobsService, JobsDbEventsService],
})
export class JobsModule {}
