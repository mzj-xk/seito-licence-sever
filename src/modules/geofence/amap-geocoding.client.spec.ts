import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AmapGeocodingClient,
  parseAmapLocation,
} from './amap-geocoding.client.js';

function createClient(key?: string): AmapGeocodingClient {
  const config = {
    get: vi.fn((name: string) => (name === 'AMAP_WEB_KEY' ? key : undefined)),
  };
  return new AmapGeocodingClient(config as unknown as ConfigService);
}

function jsonResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('parseAmapLocation', () => {
  it('高德返回 lng,lat，需要交换顺序', () => {
    expect(parseAmapLocation('114.1723,22.2989')).toEqual({
      lat: 22.2989,
      lng: 114.1723,
    });
  });

  it('格式非法返回 null', () => {
    expect(parseAmapLocation('')).toBeNull();
    expect(parseAmapLocation('abc,def')).toBeNull();
    expect(parseAmapLocation('114.1723')).toBeNull();
    expect(parseAmapLocation('200,100')).toBeNull();
  });
});

describe('AmapGeocodingClient', () => {
  it('成功时返回 GCJ-02 坐标', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({
          status: '1',
          geocodes: [{ location: '114.1723,22.2989', level: '门牌号' }],
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await createClient('test-key').geocode('尖沙咀彌敦道63號');

    expect(result).toEqual({ lat: 22.2989, lng: 114.1723, level: '门牌号' });
    const url = fetchMock.mock.calls[0]?.[0] as URL;
    expect(url.searchParams.get('key')).toBe('test-key');
    expect(url.searchParams.get('address')).toBe('尖沙咀彌敦道63號');
  });

  it('未配 Key 时不发请求，返回 null', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await createClient(undefined).geocode('尖沙咀彌敦道63號');

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('高德 status != 1 时返回 null', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ status: '0', info: 'INVALID_USER_KEY', infocode: '10001' }),
      ),
    );

    expect(await createClient('bad-key').geocode('x')).toBeNull();
  });

  it('网络异常时返回 null 而不是抛错', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('timeout')));

    expect(await createClient('test-key').geocode('x')).toBeNull();
  });

  it('HTTP 非 2xx 时返回 null', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 502 } as Response),
    );

    expect(await createClient('test-key').geocode('x')).toBeNull();
  });
});
