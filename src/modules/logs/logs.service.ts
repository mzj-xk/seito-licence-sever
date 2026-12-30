import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createReadStream, type ReadStream } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import {
  BusinessException,
} from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { hktTodayKey } from '../../common/legacy-time.js';

export interface LogLine {
  time: string;
  level: string;
  context: string | null;
  message: string;
}

export interface LogQueryResult {
  date: string;
  lines: LogLine[];
  totalLines: number;
  truncated: boolean;
}

export interface LogDownload {
  stream: ReadStream;
  filename: string;
  size: number;
}

const FILE_RE = /^app-(\d{4}-\d{2}-\d{2})\.log$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const LINE_RE =
  /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}) \[([A-Z]+)\]\s*(?:\[([^\]]*)\])?\s?(.*)$/;

/** 读取 `logs/app-YYYY-MM-DD.log`：列表、按级别过滤 + tail、流式下载 */
@Injectable()
export class LogsService {
  constructor(private readonly config: ConfigService) {}

  /** 已有日志文件的日期，新→旧 */
  async dates(): Promise<string[]> {
    try {
      const files = await readdir(this.dir());

      return files
        .map((file) => FILE_RE.exec(file)?.[1])
        .filter((date): date is string => !!date)
        .sort()
        .reverse();
    } catch {
      return [];
    }
  }

  async query(options: {
    date?: string;
    level?: string;
    tail?: number;
  }): Promise<LogQueryResult> {
    const date = options.date?.trim() || hktTodayKey();
    const tail = options.tail ?? 1000;
    const levels = (options.level ?? '')
      .split(',')
      .map((value) => value.trim().toUpperCase())
      .filter(Boolean);

    const text = await this.readFile(date);
    const entries = parseLog(text);
    const matched = levels.length
      ? entries.filter((entry) => levels.includes(entry.level))
      : entries;

    return {
      date,
      lines: matched.slice(-tail),
      totalLines: matched.length,
      truncated: matched.length > tail,
    };
  }

  async open(dateInput?: string): Promise<LogDownload> {
    const date = dateInput?.trim() || hktTodayKey();

    if (!DATE_RE.test(date)) {
      throw new BusinessException(
        400,
        ErrorCode.VALIDATION_FAILED,
        'date must be YYYY-MM-DD',
      );
    }

    const file = join(this.dir(), `app-${date}.log`);

    try {
      const info = await stat(file);

      return {
        stream: createReadStream(file),
        filename: `app-${date}.log`,
        size: info.size,
      };
    } catch {
      throw new BusinessException(
        404,
        ErrorCode.NOT_FOUND,
        `Log file ${date} not found`,
      );
    }
  }

  private dir(): string {
    return this.config.get<string>('LOG_DIR') ?? join(process.cwd(), 'logs');
  }

  private async readFile(date: string): Promise<string> {
    if (!DATE_RE.test(date)) {
      throw new BusinessException(
        400,
        ErrorCode.VALIDATION_FAILED,
        'date must be YYYY-MM-DD',
      );
    }

    try {
      return await readFile(join(this.dir(), `app-${date}.log`), 'utf8');
    } catch {
      throw new BusinessException(
        404,
        ErrorCode.NOT_FOUND,
        `Log file ${date} not found`,
      );
    }
  }
}

/**
 * 一行一条：`2026-12-30 11:20:52.101 [ERROR] [Context] message`。
 * 不匹配前缀的行（如异常堆栈）合并到上一条的 message。
 */
export function parseLog(text: string): LogLine[] {
  const lines: LogLine[] = [];

  for (const raw of text.split('\n')) {
    if (!raw) {
      continue;
    }

    const match = LINE_RE.exec(raw);

    if (match) {
      lines.push({
        time: match[1],
        level: match[2],
        context: match[3] || null,
        message: match[4] ?? '',
      });
    } else if (lines.length) {
      lines[lines.length - 1].message += `\n${raw}`;
    }
  }

  return lines;
}
