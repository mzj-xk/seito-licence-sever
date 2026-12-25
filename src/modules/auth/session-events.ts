import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'node:events';

export interface SessionRevokedPayload {
  staffId: string;
  reason: 'signed_in_elsewhere';
}

export interface SessionExpiredPayload {
  reason: 'daily_cutoff';
  /** 本次截点（ISO-8601） */
  cutoffAt: string;
}

/**
 * 进程内的会话事件总线：AuthService 发、RealtimeGateway 订阅后转成 WS 推送。
 * 用它而不是直接注入 Gateway，避免 AuthModule ↔ RealtimeModule 循环依赖。
 */
@Injectable()
export class SessionEvents {
  private readonly emitter = new EventEmitter();

  revoked(staffId: string): void {
    this.emitter.emit('revoked', {
      staffId,
      reason: 'signed_in_elsewhere',
    } satisfies SessionRevokedPayload);
  }

  onRevoked(listener: (payload: SessionRevokedPayload) => void): void {
    this.emitter.on('revoked', listener);
  }

  /** 每日截点到点：通知所有在线客户端强制下线 */
  expired(cutoffAt: Date): void {
    this.emitter.emit('expired', {
      reason: 'daily_cutoff',
      cutoffAt: cutoffAt.toISOString(),
    } satisfies SessionExpiredPayload);
  }

  onExpired(listener: (payload: SessionExpiredPayload) => void): void {
    this.emitter.on('expired', listener);
  }
}

/** 会话每日截点到点的 CloudEvents 1.0 载荷（只有结构化数据，无文案） */
export function buildSessionExpiredEvent(payload: SessionExpiredPayload) {
  return {
    specversion: '1.0',
    id: crypto.randomUUID(),
    source: 'seito-licence-server',
    type: 'session.expired',
    subject: payload.cutoffAt,
    time: new Date().toISOString(),
    data: payload,
  };
}

/** 会话被顶掉的 CloudEvents 1.0 载荷（只有结构化数据，无文案） */
export function buildSessionRevokedEvent(payload: SessionRevokedPayload) {
  return {
    specversion: '1.0',
    id: crypto.randomUUID(),
    source: 'seito-licence-server',
    type: 'session.revoked',
    subject: payload.staffId,
    time: new Date().toISOString(),
    data: payload,
  };
}
