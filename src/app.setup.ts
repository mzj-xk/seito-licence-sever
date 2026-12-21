import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { legacyModeMiddleware } from './common/http/legacy-mode.middleware.js';
import { traceIdMiddleware } from './common/http/trace-id.middleware.js';

export const API_PREFIX = 'api';

export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix(API_PREFIX);
  app.enableCors({ origin: true });
  app.use(traceIdMiddleware);
  app.use(legacyModeMiddleware(app.get(ConfigService)));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );
  app.enableShutdownHooks();
}
