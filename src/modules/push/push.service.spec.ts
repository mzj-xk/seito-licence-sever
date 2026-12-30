import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { DevicesService } from '../devices/devices.service.js';
import type { DeviceRow } from '../devices/devices.service.js';
import { FcmProvider } from './fcm.provider.js';
import { JpushProvider } from './jpush.provider.js';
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

function createService(
  values: Record<string, unknown>,
  rows: DeviceRow[] = [{ token: 'token-1', provider: 'fcm' }],
) {
  const config = {
    get: vi.fn((key: string) => values[key]),
  } as unknown as ConfigService;
  const devicesOf = vi.fn().mockResolvedValue(rows);
  const remove = vi.fn().mockResolvedValue(undefined);
  const devices = { devicesOf, remove } as unknown as DevicesService;
  const fcmSend = vi
    .spyOn(FcmProvider.prototype, 'send')
    .mockResolvedValue({ successCount: 1, failureCount: 0, invalidTokens: [] });
  const jpushSend = vi
    .spyOn(JpushProvider.prototype, 'send')
    .mockResolvedValue({ successCount: 1, failureCount: 0, invalidTokens: [] });

  return {
    service: new PushService(config, devices),
    devicesOf,
    remove,
    fcmSend,
    jpushSend,
  };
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
      data: {
        ...event.data,
        fromAssigneeId: undefined,
        toAssigneeId: undefined,
      },
    });

    expect(data.fromAssigneeId).toBeUndefined();
    expect(data.toAssigneeId).toBeUndefined();
  });
});

describe('PushService', () => {
  it('两个渠道都关闭时不查 token、不发送', async () => {
    const { service, devicesOf, fcmSend, jpushSend } = createService({
      FCM_ENABLED: false,
      JPUSH_ENABLED: false,
    });

    await service.sendJobEvent(event, ['0001234']);

    expect(devicesOf).not.toHaveBeenCalled();
    expect(fcmSend).not.toHaveBeenCalled();
    expect(jpushSend).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('按设备 provider 路由：fcm 设备只走 FCM', async () => {
    const { service, fcmSend, jpushSend } = createService(
      { FCM_ENABLED: true, JPUSH_ENABLED: true },
      [
        { token: 'token-fcm', provider: 'fcm' },
        { token: 'token-jpush', provider: 'jpush' },
      ],
    );

    await service.sendJobEvent(event, ['0001234']);

    expect(fcmSend).toHaveBeenCalledWith(['token-fcm'], expect.any(Object));
    expect(jpushSend).toHaveBeenCalledWith(['token-jpush'], expect.any(Object));
    vi.restoreAllMocks();
  });

  it('渠道未启用时跳过该组设备', async () => {
    const { service, fcmSend, jpushSend } = createService(
      { FCM_ENABLED: true, JPUSH_ENABLED: false },
      [{ token: 'token-jpush', provider: 'jpush' }],
    );

    await service.sendJobEvent(event, ['0001234']);

    expect(fcmSend).not.toHaveBeenCalled();
    expect(jpushSend).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('失效 token 会被删除', async () => {
    const { service, remove, fcmSend } = createService(
      { FCM_ENABLED: true, JPUSH_ENABLED: false },
      [{ token: 'token-bad', provider: 'fcm' }],
    );
    fcmSend.mockResolvedValueOnce({
      successCount: 0,
      failureCount: 1,
      invalidTokens: ['token-bad'],
    });

    await service.sendJobEvent(event, ['0001234']);

    expect(remove).toHaveBeenCalledWith('token-bad');
    vi.restoreAllMocks();
  });

  it('未启用时测试推送返回 disabled', async () => {
    const { service, devicesOf } = createService({
      FCM_ENABLED: false,
      JPUSH_ENABLED: false,
    });

    const result = await service.sendTest('0001018');

    expect(devicesOf).not.toHaveBeenCalled();
    expect(result.reason).toBe('disabled');
    vi.restoreAllMocks();
  });

  it('dry-run 时返回 token 数量与渠道拆分', async () => {
    const { service } = createService(
      { FCM_ENABLED: true, FCM_DRY_RUN: true, JPUSH_ENABLED: false },
      [{ token: 'token-1', provider: 'fcm' }],
    );

    const result = await service.sendTest('0001018');

    expect(result).toMatchObject({
      enabled: true,
      dryRun: true,
      tokens: 1,
      providers: { fcm: { tokens: 1 } },
    });
    vi.restoreAllMocks();
  });
});
