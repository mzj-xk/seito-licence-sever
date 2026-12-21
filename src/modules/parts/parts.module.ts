import { Module } from '@nestjs/common';
import { ModelsController, PartsController } from './parts.controller.js';
import { PartsService } from './parts.service.js';

@Module({
  controllers: [PartsController, ModelsController],
  providers: [PartsService],
})
export class PartsModule {}
