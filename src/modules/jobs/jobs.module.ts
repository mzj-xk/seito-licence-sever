import { Module } from '@nestjs/common';
import { JobsController } from './jobs.controller.js';
import { JobsGateway } from './jobs.gateway.js';
import { JobsService } from './jobs.service.js';

@Module({
  controllers: [JobsController],
  providers: [JobsService, JobsGateway],
  exports: [JobsService, JobsGateway],
})
export class JobsModule {}
