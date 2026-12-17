import { Injectable } from '@nestjs/common';
import { RealtimeGateway } from '../../common/realtime/realtime.gateway.js';
import type { JobCloudEvent } from './job-events.js';

/**
 * 工单领域的实时出口：只负责把工单事件交给通用通道广播。
 * 以后零件/客户等模块可以各自有 `XxxRealtime`，互不影响。
 */
@Injectable()
export class JobsRealtime {
  constructor(private readonly gateway: RealtimeGateway) {}

  emitJobEvent(event: JobCloudEvent): void {
    this.gateway.emitToAll(event);
  }
}
