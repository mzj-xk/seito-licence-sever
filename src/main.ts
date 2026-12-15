import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'node:path';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);

  const config = app.get(ConfigService);
  const uploadDir =
    config.get<string>('UPLOAD_DIR') ?? join(process.cwd(), 'uploads');
  app.useStaticAssets(uploadDir, { prefix: '/uploads/' });
  // 仓库内置的种子图片（随代码提交，只读）
  app.useStaticAssets(join(process.cwd(), 'public'), { prefix: '/static/' });

  const port = config.getOrThrow<number>('PORT');
  await app.listen(port);
}

await bootstrap();
