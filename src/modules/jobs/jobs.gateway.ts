import { Logger } from '@nestjs/common';
import {
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server } from 'socket.io';
import type { JobEventPayload } from './job-events.js';

@WebSocketGateway({ namespace: 'ws', cors: { origin: true } })
export class JobsGateway {
  private readonly logger = new Logger(JobsGateway.name);

  @WebSocketServer()
  private server!: Server;

  emitJobEvent(payload: JobEventPayload): void {
    if (!this.server) {
      this.logger.warn(
        `WebSocket server not ready, dropped ${payload.type} for ${payload.jobId}`,
      );
      return;
    }

    this.server.emit(payload.type, payload);
  }

  @SubscribeMessage('ping')
  handlePing(): { event: string; data: { pong: boolean; timestamp: string } } {
    return {
      event: 'pong',
      data: { pong: true, timestamp: new Date().toISOString() },
    };
  }
}
