import {
  Controller,
  Get,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { LogDownloadQueryDto, LogsQueryDto } from './dto/logs-query.dto.js';
import { LogsService } from './logs.service.js';
import type { LogQueryResult } from './logs.service.js';

/** 日志查看（Web 调试端）：仅登录用户可访问 */
@Controller('logs')
export class LogsController {
  constructor(private readonly logs: LogsService) {}

  /** 有日志的日期列表（新→旧） */
  @Get('dates')
  async dates(): Promise<{ dates: string[] }> {
    return { dates: await this.logs.dates() };
  }

  /** 按日期 + 级别读取尾部 N 行 */
  @Get()
  query(@Query() dto: LogsQueryDto): Promise<LogQueryResult> {
    return this.logs.query({
      date: dto.date,
      level: dto.level,
      tail: dto.tail,
    });
  }

  /** 下载完整日志文件（流式，不进 JSON 信封） */
  @Get('download')
  async download(
    @Query() dto: LogDownloadQueryDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const file = await this.logs.open(dto.date);

    res.set({
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="${file.filename}"`,
      'Content-Length': String(file.size),
    });

    return new StreamableFile(file.stream);
  }
}
