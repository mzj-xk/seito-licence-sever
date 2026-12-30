import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Response } from 'express';
import { join } from 'node:path';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { FileLogger } from './common/logging/file-logger.js';
import { ErrorCode } from './common/http/error-codes.js';
import type { RequestWithTrace } from './common/http/request-with-trace.js';
import { TRACE_ID_HEADER } from './common/http/trace-id.middleware.js';

/** 静态资源未命中时也返回统一信封，而不是 Express 默认的 HTML 404 */
function staticNotFound(
  req: RequestWithTrace,
  res: Response,
  next: NextFunction,
): void {
  if (res.headersSent) {
    next();
    return;
  }

  res.status(404).header(TRACE_ID_HEADER, req.traceId).json({
    code: ErrorCode.NOT_FOUND,
    message: 'File not found',
    data: null,
    traceId: req.traceId,
    timestamp: new Date().toISOString(),
  });
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  const config = app.get(ConfigService);

  // 文件日志：按 HKT 日期写 logs/app-YYYY-MM-DD.log，同时保留控制台输出
  const logger = new FileLogger({
    dir: config.get<string>('LOG_DIR') ?? join(process.cwd(), 'logs'),
    level:
      config.get<'error' | 'warn' | 'log' | 'debug' | 'verbose'>('LOG_LEVEL') ??
      'log',
    toFile: config.get<boolean>('LOG_TO_FILE') ?? true,
    retentionDays: config.get<number>('LOG_RETENTION_DAYS') ?? 14,
  });
  app.useLogger(logger);

  // 进程级异常：先写文件再退出，避免崩溃时日志丢失
  const processLogger = new Logger('Process');

  process.on('uncaughtException', (error) => {
    processLogger.error(
      'uncaughtException',
      error instanceof Error ? (error.stack ?? error.message) : String(error),
    );
    void logger.close().finally(() => process.exit(1));
  });

  process.on('unhandledRejection', (reason) => {
    processLogger.error(
      'unhandledRejection',
      reason instanceof Error
        ? (reason.stack ?? reason.message)
        : String(reason),
    );
  });

  configureApp(app);
  app.set('trust proxy', config.get<number>('TRUST_PROXY') ?? 1);
  const uploadDir =
    config.get<string>('UPLOAD_DIR') ?? join(process.cwd(), 'uploads');
  app.useStaticAssets(uploadDir, { prefix: '/uploads/' });
  // 仓库内置的种子图片（随代码提交，只读）
  app.useStaticAssets(join(process.cwd(), 'public'), { prefix: '/static/' });
  app.use(['/uploads', '/static'], staticNotFound);

  const port = config.getOrThrow<number>('PORT');
  await app.listen(port);
}

await bootstrap();
