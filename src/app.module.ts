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
import { ChargeRateModule } from './modules/charge-rate/charge-rate.module.js';
import { ClientsModule } from './modules/clients/clients.module.js';
import { DevicesModule } from './modules/devices/devices.module.js';
import { DbBrowserModule } from './modules/db-browser/db-browser.module.js';
import { HardwareModule } from './modules/hardware/hardware.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { JobsModule } from './modules/jobs/jobs.module.js';
import { PartsModule } from './modules/parts/parts.module.js';
import { PushModule } from './modules/push/push.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { StaffModule } from './modules/staff/staff.module.js';
import { DeliveryModule } from './modules/delivery/delivery.module.js';
import { RecordsModule } from './modules/records/records.module.js';
import { LogsModule } from './modules/logs/logs.module.js';
import { UploadsModule } from './modules/uploads/uploads.module.js';

/**
 * 旧库模式：业务模块直连 `seito_licence_legacy`，旧表走 raw SQL，
 * `li_app_*` 新表由 Prisma 管理（见 docs/legacy-todo.md）。
 */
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
    ChargeRateModule,
    ClientsModule,
    HealthModule,
    HardwareModule,
    JobsModule,
    DevicesModule,
    PushModule,
    PartsModule,
    StaffModule,
    UploadsModule,
    DeliveryModule,
    RecordsModule,
    LogsModule,
    DbBrowserModule,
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
