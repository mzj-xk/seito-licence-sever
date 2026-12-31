import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import {
  LogicalReplicationService,
  PgoutputPlugin,
} from 'pg-logical-replication';
import type { Message } from 'pg-logical-replication/dist/output-plugins/pgoutput/pgoutput.types.js';
import { RealtimeGateway } from '../../common/realtime/realtime.gateway.js';
import { PushService } from '../push/push.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { mapJobChange } from './job-db-events.js';
import { JobsService } from './jobs.service.js';

/**
 * 推送目标：去重、过滤空工号、跳过前台（前台只走 WS，避免和 App 内提示重复）。
 * 多实例部署时非本实例的连接查不到前台状态 → 按非前台处理（安全兜底）。
 */
export function pushTargets(
  ids: (string | null | undefined)[],
  isForeground: (staffCode: string) => boolean,
): string[] {
  return [...new Set(ids.filter((id): id is string => !!id))].filter(
    (id) => !isForeground(id),
  );
}

/**
 * 监听 PostgreSQL 逻辑复制流（pgoutput），把 `li_job_order` 的变更转成 WS 事件。
 *
 * 桌面端直连数据库写工单，后端不参与写入，因此用数据库层面的变更作为唯一真相：
 * insert → job.created，update（换人）→ job.reassigned，update → job.updated，
 * delete → job.deleted。事件按 CloudEvents 1.0 推给 `staff:<staffId>` 房间。
 */
@Injectable()
export class JobsDbEventsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobsDbEventsService.name);
  private replication?: LogicalReplicationService;
  private stopped = false;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly jobs: JobsService,
    private readonly push: PushService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!this.config.get<boolean>('DB_EVENTS_ENABLED')) {
      this.logger.log('DB events disabled (DB_EVENTS_ENABLED=false)');
      return;
    }

    try {
      await this.ensureSlot();
      this.start();
    } catch (error) {
      this.logger.error(
        `启动逻辑复制失败：${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    await this.replication?.destroy();
    this.replication = undefined;
  }

  private async ensureSlot(): Promise<void> {
    const slot = this.config.get<string>('DB_EVENTS_SLOT') ?? 'li_app_slot';
    const rows = await this.prisma.$queryRaw<
      { slot_name: string }[]
    >(Prisma.sql`
      SELECT slot_name FROM pg_replication_slots WHERE slot_name = ${slot}
    `);

    if (!rows[0]) {
      // 函数返回 record，Prisma 不能直接反序列化，取其中的文本列
      await this.prisma.$queryRaw(Prisma.sql`
        SELECT slot_name FROM pg_create_logical_replication_slot(${slot}, 'pgoutput')
      `);
      this.logger.log(`已创建复制槽 ${slot}`);
    }
  }

  private start(): void {
    const slot = this.config.get<string>('DB_EVENTS_SLOT') ?? 'li_app_slot';
    const publication =
      this.config.get<string>('DB_EVENTS_PUBLICATION') ?? 'li_app_pub';

    const service = new LogicalReplicationService(
      { connectionString: this.config.get<string>('DATABASE_URL') },
      {
        acknowledge: { auto: true, timeoutSeconds: 1 },
        flowControl: { enabled: true },
      },
    );

    const plugin = new PgoutputPlugin({
      protoVersion: 1,
      publicationNames: [publication],
    });

    service.on('data', async (_lsn: string, log: Message) => {
      await this.handle(log);
    });

    service.on('error', (error: Error) => {
      if (!this.stopped) {
        this.logger.error(`逻辑复制错误：${error.message}`);
      }
    });

    this.replication = service;
    this.logger.log(`监听 ${publication} / 复制槽 ${slot}`);

    void service.subscribe(plugin, slot).catch((error: unknown) => {
      if (!this.stopped) {
        this.logger.error(
          `订阅失败：${error instanceof Error ? error.message : String(error)}`,
        );
      }
    });
  }

  private async handle(log: Message): Promise<void> {
    const change = mapJobChange(log);

    if (!change) {
      return;
    }

    const job = await this.jobs.detail(change.jobNo).catch((error: unknown) => {
      this.logger.warn(
        `job.detail ${change.jobNo} 失败，category 置空：${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    });
    const event = {
      specversion: '1.0',
      id: randomUUID(),
      source: 'seito-licence-server',
      type: change.type,
      subject: change.jobNo,
      time: new Date().toISOString(),
      data: {
        jobId: change.jobNo,
        jobNo: change.jobNo,
        assigneeId: change.assigneeId ?? '',
        category: job?.category ?? null,
        ...(change.type === 'job.reassigned'
          ? {
              fromAssigneeId: change.fromAssigneeId ?? null,
              toAssigneeId: change.toAssigneeId ?? null,
            }
          : {}),
      },
    };

    if (change.assigneeId) {
      this.realtime.emitToStaff(change.assigneeId, event);
    }

    if (change.fromAssigneeId && change.fromAssigneeId !== change.assigneeId) {
      this.realtime.emitToStaff(change.fromAssigneeId, event);
    }

    // 后台唤醒：按工号查设备 token，和 WS 用同一个事件 id 便于客户端去重
    void this.push.sendJobEvent(
      event,
      [change.assigneeId, change.fromAssigneeId].filter((id): id is string =>
        Boolean(id),
      ),
    );

    this.logger.log(
      `${change.type} ${change.jobNo} → staff:${change.assigneeId ?? '-'}`,
    );
  }
}
