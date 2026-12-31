import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import { JpushProvider } from './jpush.provider.js';

function createProvider(values: Record<string, unknown> = {}) {
  const config = {
    get: vi.fn((key: string) => values[key]),
  } as unknown as ConfigService;

  return new JpushProvider(config);
}

function mockFetch(status: number, body: string): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
  });

  vi.stubGlobal('fetch', fetchMock);

  return fetchMock;
}

describe('JpushProvider', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('未启用时不发送', async () => {
    const provider = createProvider({ JPUSH_ENABLED: false });
    const fetchMock = mockFetch(200, '{}');

    const result = await provider.send(['r1'], { type: 'job.updated' });

    expect(result).toEqual({
      successCount: 0,
      failureCount: 0,
      invalidTokens: [],
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('dry-run 只打日志不请求', async () => {
    const provider = createProvider({
      JPUSH_ENABLED: true,
      JPUSH_DRY_RUN: true,
    });
    const fetchMock = mockFetch(200, '{}');

    const result = await provider.send(['r1'], { type: 'job.updated' });

    expect(result.successCount).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('按 registration_id 发送，extras 带结构化字段', async () => {
    const provider = createProvider({
      JPUSH_ENABLED: true,
      JPUSH_APP_KEY: 'app-key',
      JPUSH_MASTER_SECRET: 'secret',
      JPUSH_APNS_PRODUCTION: true,
    });
    const fetchMock = mockFetch(200, '{"sendno":1,"msg_id":"123"}');

    const result = await provider.send(['r1', 'r2'], {
      type: 'job.updated',
      jobNo: '2612-01017',
    });

    expect(result).toEqual({
      successCount: 2,
      failureCount: 0,
      invalidTokens: [],
    });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];

    expect(url).toBe('https://api.jpush.cn/v3/push');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe(
      `Basic ${Buffer.from('app-key:secret').toString('base64')}`,
    );

    const body = JSON.parse(init.body as string) as {
      platform: string;
      audience: { registration_id: string[] };
      notification: {
        android: { alert: string; extras: Record<string, string> };
        ios: {
          alert: string;
          extras: Record<string, string>;
          'content-available': number;
        };
      };
      options: { apns_production: boolean };
    };

    expect(body.platform).toBe('android,ios');
    expect(body.audience.registration_id).toEqual(['r1', 'r2']);
    expect(body.notification.android.extras).toEqual({
      type: 'job.updated',
      jobNo: '2612-01017',
    });
    expect(body.notification.android.alert).toBe('工单已更新');
    expect(body.notification.ios.alert).toBe('工单已更新');
    expect(body.notification.ios['content-available']).toBe(1);
    expect(body.options.apns_production).toBe(true);
  });

  it('1011（无有效目标）时把 token 标记为失效', async () => {
    const provider = createProvider({
      JPUSH_ENABLED: true,
      JPUSH_APP_KEY: 'app-key',
      JPUSH_MASTER_SECRET: 'secret',
    });
    mockFetch(400, '{"error":{"code":1011,"message":"cannot find user"}}');

    const result = await provider.send(['r1'], { type: 'job.updated' });

    expect(result.successCount).toBe(0);
    expect(result.failureCount).toBe(1);
    expect(result.invalidTokens).toEqual(['r1']);
  });

  it('其它错误不删 token', async () => {
    const provider = createProvider({
      JPUSH_ENABLED: true,
      JPUSH_APP_KEY: 'app-key',
      JPUSH_MASTER_SECRET: 'secret',
    });
    mockFetch(401, '{"error":{"code":1004,"message":"auth failed"}}');

    const result = await provider.send(['r1'], { type: 'job.updated' });

    expect(result.failureCount).toBe(1);
    expect(result.invalidTokens).toEqual([]);
  });
});
