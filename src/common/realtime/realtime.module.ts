import { Module } from '@nestjs/common';
import { AuthModule } from '../../modules/auth/auth.module.js';
import { RealtimeGateway } from './realtime.gateway.js';

/**
 * 通用实时通道。依赖 AuthModule 做握手鉴权；
 * 业务模块（如 JobsModule）通过自己的 XxxRealtime 使用它广播事件。
 */
@Module({
  imports: [AuthModule],
  providers: [RealtimeGateway],
  exports: [RealtimeGateway],
})
export class RealtimeModule {}
