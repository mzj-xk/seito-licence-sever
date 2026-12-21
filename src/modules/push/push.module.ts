import { Module } from '@nestjs/common';
import { DevicesModule } from '../devices/devices.module.js';
import { PushService } from './push.service.js';

@Module({
  imports: [DevicesModule],
  providers: [PushService],
  exports: [PushService],
})
export class PushModule {}
