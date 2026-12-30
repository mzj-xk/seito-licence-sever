import { createWriteStream, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { ConsoleLogger, type LoggerService } from '@nestjs/common';
import { hktWallClock } from '../legacy-time.js';

export type FileLogLevel = 'error' | 'warn' | 'log' | 'debug' | 'verbose';

const SEVERITY: Record<FileLogLevel, number> = {
  error: 0,
  warn: 1,
  log: 2,
  debug: 3,
  verbose: 4,
};

const FILE_RE = /^app-(\d{4}-\d{2}-\d{2})\.log$/;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface FileLoggerOptions {
  dir: string;
  /** 写入文件的最低级别（低于它的日志只进控制台） */
  level: FileLogLevel;
  toFile: boolean;
  retentionDays: number;
}

/**
 * 文件日志：按 HKT 日期写 `app-YYYY-MM-DD.log`，一行一条
 * `2026-12-30 11:20:52.101 [ERROR] [Context] message {"meta":"…"}`。
 * 控制台输出保持 Nest 默认样式；文件写入按 `LOG_LEVEL` 过滤。
 */
export class FileLogger implements LoggerService {
  private readonly console = new ConsoleLogger();
  private readonly severity: number;
  private stream: ReturnType<typeof createWriteStream> | null = null;
  private currentDate = '';

  constructor(private readonly options: FileLoggerOptions) {
    this.severity = SEVERITY[options.level] ?? SEVERITY.log;

    if (options.toFile) {
      this.cleanup();
    }
  }

  log(message: unknown, ...optionalParams: unknown[]): void {
    this.write('log', message, optionalParams);
    this.console.log(message, ...optionalParams);
  }

  error(message: unknown, ...optionalParams: unknown[]): void {
    this.write('error', message, optionalParams);
    this.console.error(message, ...optionalParams);
  }

  warn(message: unknown, ...optionalParams: unknown[]): void {
    this.write('warn', message, optionalParams);
    this.console.warn(message, ...optionalParams);
  }

  debug(message: unknown, ...optionalParams: unknown[]): void {
    this.write('debug', message, optionalParams);
    this.console.debug(message, ...optionalParams);
  }

  verbose(message: unknown, ...optionalParams: unknown[]): void {
    this.write('verbose', message, optionalParams);
    this.console.verbose(message, ...optionalParams);
  }

  fatal(message: unknown, ...optionalParams: unknown[]): void {
    this.write('error', message, optionalParams);
    this.console.fatal(message, ...optionalParams);
  }

  /** 关闭文件流（测试/优雅退出用），等 flush 完成 */
  close(): Promise<void> {
    const stream = this.stream;

    this.stream = null;

    if (!stream) {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      stream.end(resolve);
    });
  }

  private write(
    level: FileLogLevel,
    message: unknown,
    params: unknown[],
  ): void {
    if (!this.options.toFile || SEVERITY[level] > this.severity) {
      return;
    }

    try {
      const now = new Date();
      const hkt = hktWallClock(now);
      const date = hkt.toISOString().slice(0, 10);
      const { context, meta, stack } = splitParams(params);

      this.ensureStream(date);

      const head = `${formatTime(hkt)} [${level.toUpperCase()}]${
        context ? ` [${context}]` : ''
      } ${formatMessage(message)}${meta ? ` ${meta}` : ''}`;

      this.stream?.write(`${head}\n`);

      if (stack) {
        this.stream?.write(`${stack.replace(/\n+$/, '')}\n`);
      }
    } catch {
      // 日志写入失败不影响业务
    }
  }

  private ensureStream(date: string): void {
    if (this.stream && this.currentDate === date) {
      return;
    }

    this.stream?.end();
    mkdirSync(this.options.dir, { recursive: true });
    this.stream = createWriteStream(join(this.options.dir, `app-${date}.log`), {
      flags: 'a',
    });
    this.stream.on('error', () => {
      this.stream = null;
    });
    this.currentDate = date;
    this.cleanup();
  }

  /** 删除超过保留天数的日志文件 */
  private cleanup(): void {
    try {
      const cutoff = hktWallClock(
        new Date(Date.now() - this.options.retentionDays * DAY_MS),
      )
        .toISOString()
        .slice(0, 10);

      for (const file of readdirSync(this.options.dir)) {
        const match = FILE_RE.exec(file);

        if (match && match[1] < cutoff) {
          unlinkSync(join(this.options.dir, file));
        }
      }
    } catch {
      // 目录不存在/无权限时忽略
    }
  }
}

function formatTime(hkt: Date): string {
  return hkt.toISOString().replace('T', ' ').slice(0, 23);
}

function formatMessage(message: unknown): string {
  if (typeof message === 'string') {
    return message;
  }

  if (message instanceof Error) {
    return message.message;
  }

  try {
    return JSON.stringify(message);
  } catch {
    return String(message);
  }
}

/**
 * Nest 的调用约定：最后一个字符串参数是 context；
 * 含换行的字符串按 stack 处理；其余对象合并成 JSON meta。
 */
function splitParams(params: unknown[]): {
  context?: string;
  meta?: string;
  stack?: string;
} {
  const rest = [...params];
  let context: string | undefined;

  const last = rest[rest.length - 1];

  if (typeof last === 'string') {
    context = last;
    rest.pop();
  }

  const stack = rest.find(
    (value): value is string =>
      typeof value === 'string' && value.includes('\n'),
  );
  const metaParts = rest.filter((value) => value !== stack);
  const meta = metaParts.length
    ? metaParts
        .map((value) =>
          typeof value === 'string' ? value : formatMessage(value),
        )
        .join(' ')
    : undefined;

  return { context, meta, stack };
}
