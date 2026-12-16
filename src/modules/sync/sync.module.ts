import { Module } from '@nestjs/common';

import { JobsModule } from '../jobs/jobs.module.js';
import { SyncController } from './sync.controller.js';

/**
 * 只保留已停用的 `POST /sync/batch`（固定 501）。
 * `SyncService` 保留在仓库里作为离线 outbox 的参考实现，但不再注册。
 */
@Module({
  imports: [JobsModule],
  controllers: [SyncController],
})
export class SyncModule {}
