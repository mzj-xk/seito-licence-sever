import { Logger } from '@nestjs/common';
import {
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server } from 'socket.io';
import type { JobCloudEvent } from './job-events.js';

@WebSocketGateway({ namespace: 'ws', cors: { origin: true } })
export class JobsGateway {
  private readonly logger = new Logger(JobsGateway.name);

  @WebSocketServer()
  private server!: Server;

  emitJobEvent(event: JobCloudEvent): void {
    if (!this.server) {
      this.logger.warn(
        `WebSocket server not ready, dropped ${event.type} for ${event.subject}`,
      );
      return;
    }

    this.server.emit(event.type, event);
  }

  @SubscribeMessage('ping')
  handlePing(): { event: string; data: { pong: boolean; timestamp: string } } {
    return {
      event: 'pong',
      data: { pong: true, timestamp: new Date().toISOString() },
    };
  }
}
