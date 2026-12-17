import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AllExceptionsFilter } from './common/http/all-exceptions.filter.js';
import { RealtimeModule } from './common/realtime/realtime.module.js';
import { AppThrottlerGuard } from './common/http/app-throttler.guard.js';
import { SessionGuard } from './common/http/session.guard.js';
import { TransformInterceptor } from './common/http/transform.interceptor.js';
import { validateEnv } from './config/env.schema.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { ClientsModule } from './modules/clients/clients.module.js';
import { DbBrowserModule } from './modules/db-browser/db-browser.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { JobsModule } from './modules/jobs/jobs.module.js';
import { MailModule } from './modules/mail/mail.module.js';
import { ModelsModule } from './modules/models/models.module.js';
import { PartsModule } from './modules/parts/parts.module.js';
import { ShopsModule } from './modules/shops/shops.module.js';
import { StaffModule } from './modules/staff/staff.module.js';
import { SyncModule } from './modules/sync/sync.module.js';
import { UploadsModule } from './modules/uploads/uploads.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          name: 'default',
          ttl: config.get<number>('RATE_LIMIT_TTL_MS') ?? 60_000,
          limit: config.get<number>('RATE_LIMIT_LIMIT') ?? 120,
        },
      ],
    }),
    PrismaModule,
    RealtimeModule,
    AuthModule,
    ClientsModule,
    DbBrowserModule,
    ShopsModule,
    HealthModule,
    JobsModule,
    StaffModule,
    PartsModule,
    ModelsModule,
    UploadsModule,
    SyncModule,
    MailModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
  ],
})
export class AppModule {}
