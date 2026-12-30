import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FileLogger } from './file-logger.js';

describe('FileLogger', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'seito-log-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('按 HKT 日期写 app-YYYY-MM-DD.log，行内含级别与 context', async () => {
    const logger = new FileLogger({
      dir,
      level: 'log',
      toFile: true,
      retentionDays: 14,
    });

    logger.log('hello', 'TestCtx');
    logger.error('boom', 'stack line 1\nstack line 2', 'TestCtx');
    await logger.close();

    const [file] = await readdir(dir);
    expect(file).toMatch(/^app-\d{4}-\d{2}-\d{2}\.log$/);

    const text = await readFile(join(dir, file!), 'utf8');
    expect(text).toContain('[LOG] [TestCtx] hello');
    expect(text).toContain('[ERROR] [TestCtx] boom');
    expect(text).toContain('stack line 1');
    expect(text).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3} /);
  });

  it('LOG_LEVEL 以下的级别不写文件', async () => {
    const logger = new FileLogger({
      dir,
      level: 'warn',
      toFile: true,
      retentionDays: 14,
    });

    logger.log('not written');
    logger.warn('written');
    await logger.close();

    const [file] = await readdir(dir);
    const text = await readFile(join(dir, file!), 'utf8');

    expect(text).toContain('[WARN]');
    expect(text).not.toContain('not written');
  });

  it('启动时删除超过保留天数的日志', async () => {
    await writeFile(join(dir, 'app-2000-01-01.log'), 'old\n');

    new FileLogger({
      dir,
      level: 'log',
      toFile: true,
      retentionDays: 14,
    });

    await expect(readdir(dir)).resolves.toEqual([]);
  });

  it('LOG_TO_FILE=false 时不写文件', async () => {
    const logger = new FileLogger({
      dir,
      level: 'log',
      toFile: false,
      retentionDays: 14,
    });

    logger.log('console only');
    await logger.close();

    await expect(readdir(dir)).resolves.toEqual([]);
  });
});
