import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LogsService, parseLog } from './logs.service.js';

const SAMPLE = [
  '2026-12-30 09:00:00.001 [LOG] [HTTP] GET /api/jobs 200 12ms {"traceId":"a"}',
  '2026-12-30 09:00:01.002 [WARN] [HTTP] GET /api/jobs 401 3ms {"traceId":"b"}',
  '2026-12-30 09:00:02.003 [ERROR] [RecordsService] submit failed',
  '    at RecordsService.submit (records.service.ts:1:1)',
  '2026-12-30 09:00:03.004 [DEBUG] [JobsService] cache hit',
].join('\n');

describe('LogsService', () => {
  let dir: string;
  let service: LogsService;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'seito-logs-api-'));
    await writeFile(join(dir, 'app-2026-12-30.log'), `${SAMPLE}\n`);
    await writeFile(join(dir, 'app-2026-12-29.log'), '');
    await writeFile(join(dir, 'notes.txt'), 'ignore me');
    service = new LogsService({
      get: (key: string) => (key === 'LOG_DIR' ? dir : undefined),
    } as unknown as ConfigService);
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('dates 只返回日志文件日期，新→旧', async () => {
    await expect(service.dates()).resolves.toEqual([
      '2026-12-30',
      '2026-12-29',
    ]);
  });

  it('query 解析级别/context，堆栈行并入上一条 message', async () => {
    const result = await service.query({ date: '2026-12-30', tail: 10 });

    expect(result.totalLines).toBe(4);
    expect(result.truncated).toBe(false);
    expect(result.lines[0]).toEqual({
      time: '2026-12-30 09:00:00.001',
      level: 'LOG',
      context: 'HTTP',
      message: 'GET /api/jobs 200 12ms {"traceId":"a"}',
    });
    expect(result.lines[2]?.message).toContain('at RecordsService.submit');
  });

  it('level 过滤 + tail 截断', async () => {
    const result = await service.query({
      date: '2026-12-30',
      level: 'warn,error',
      tail: 1,
    });

    expect(result.totalLines).toBe(2);
    expect(result.truncated).toBe(true);
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]?.level).toBe('ERROR');
  });

  it('文件不存在 → 404', async () => {
    await expect(
      service.query({ date: '2020-01-01' }),
    ).rejects.toMatchObject({ code: 404000 });
  });

  it('open 返回流式下载信息；非法日期 → 400', async () => {
    const file = await service.open('2026-12-30');

    expect(file.filename).toBe('app-2026-12-30.log');
    expect(file.size).toBeGreaterThan(0);
    file.stream.destroy();

    await expect(service.open('../etc/passwd')).rejects.toMatchObject({
      code: 400100,
    });
  });
});

describe('parseLog', () => {
  it('忽略空行，非前缀行并入上一条', () => {
    const lines = parseLog(
      '2026-12-30 09:00:00.001 [LOG] [Ctx] one\n\nstack line\n',
    );

    expect(lines).toHaveLength(1);
    expect(lines[0]?.message).toBe('one\nstack line');
  });
});
