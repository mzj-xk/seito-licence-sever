import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { DevicesService } from '../devices/devices.service.js';
import { buildPushData, PushService } from './push.service.js';
import type { JobPushEvent } from './push.service.js';

const event: JobPushEvent = {
  id: 'event-1',
  type: 'job.reassigned',
  subject: '2505-01017',
  data: {
    jobId: '2505-01017',
    jobNo: '2505-01017',
    assigneeId: '0001234',
    category: 'normal',
    fromAssigneeId: '0001018',
    toAssigneeId: '0001234',
  },
};

function createService(values: Record<string, unknown>) {
  const config = {
    get: vi.fn((key: string) => values[key]),
  } as unknown as ConfigService;
  const tokensOf = vi.fn().mockResolvedValue(['token-1']);
  const remove = vi.fn().mockResolvedValue(undefined);
  const devices = { tokensOf, remove } as unknown as DevicesService;

  return { service: new PushService(config, devices), tokensOf };
}

describe('buildPushData', () => {
  it('只放结构化字段，改派带 from/to', () => {
    expect(buildPushData(event)).toEqual({
      eventId: 'event-1',
      type: 'job.reassigned',
      jobId: '2505-01017',
      jobNo: '2505-01017',
      assigneeId: '0001234',
      category: 'normal',
      fromAssigneeId: '0001018',
      toAssigneeId: '0001234',
    });
  });

  it('普通事件不带 from/to', () => {
    const data = buildPushData({
      ...event,
      type: 'job.updated',
      data: { ...event.data, fromAssigneeId: undefined, toAssigneeId: undefined },
    });

    expect(data.fromAssigneeId).toBeUndefined();
    expect(data.toAssigneeId).toBeUndefined();
  });
});

describe('PushService', () => {
  it('FCM 关闭时不查 token、不发送', async () => {
    const { service, tokensOf } = createService({ FCM_ENABLED: false });

    await service.sendJobEvent(event, ['0001234']);

    expect(tokensOf).not.toHaveBeenCalled();
  });

  it('测试推送在 dry-run 时返回 token 数量', async () => {
    const { service, tokensOf } = createService({
      FCM_ENABLED: true,
      FCM_DRY_RUN: true,
    });

    const result = await service.sendTest('0001018');

    expect(tokensOf).toHaveBeenCalledWith(['0001018']);
    expect(result).toMatchObject({ enabled: true, dryRun: true, tokens: 1 });
  });

  it('测试推送未启用时直接返回 disabled', async () => {
    const { service, tokensOf } = createService({ FCM_ENABLED: false });

    const result = await service.sendTest('0001018');

    expect(tokensOf).not.toHaveBeenCalled();
    expect(result.reason).toBe('disabled');
  });

  it('dry-run 时查询 token 但不真正发送', async () => {
    const { service, tokensOf } = createService({
      FCM_ENABLED: true,
      FCM_DRY_RUN: true,
    });

    await service.sendJobEvent(event, ['0001234']);

    expect(tokensOf).toHaveBeenCalledWith(['0001234']);
  });
});
