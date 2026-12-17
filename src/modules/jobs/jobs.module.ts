import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { RealtimeModule } from '../../common/realtime/realtime.module.js';
import { JobsController } from './jobs.controller.js';
import { JobsRealtime } from './jobs-realtime.js';
import { JobsService } from './jobs.service.js';

@Module({
  imports: [AuthModule, RealtimeModule],
  controllers: [JobsController],
  providers: [JobsService, JobsRealtime],
  exports: [JobsService, JobsRealtime],
})
export class JobsModule {}
