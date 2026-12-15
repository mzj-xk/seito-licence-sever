import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Response } from 'express';
import { join } from 'node:path';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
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
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);

  const config = app.get(ConfigService);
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
