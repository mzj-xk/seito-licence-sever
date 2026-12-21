# 数据库变更事件（逻辑复制）

> 桌面端直连数据库写工单，后端不参与写入。为了让 App/Web 及时收到变更，
> 后端用 PostgreSQL **逻辑复制**（`pgoutput`）监听 `li_job_order`，
> 把变更映射成 WS 事件推给 `staff:<staffId>` 房间。

## 事件

| 数据库操作 | WS 事件 | data |
| --- | --- | --- |
| INSERT | `job.created` | `jobId` / `jobNo` / `assigneeId` / `category` |
| UPDATE（换负责人） | `job.reassigned` | 同上 + `fromAssigneeId` / `toAssigneeId` |
| UPDATE（其它） | `job.updated` | 同上 |
| DELETE | `job.deleted` | 同上（`category` 可能为 `null`） |

载荷是 CloudEvents 1.0，只有结构化字段，没有文案和客户 PII。

## 数据库准备

```sql
-- 1. 整行可见（UPDATE 的 old/new 都带全部列）
ALTER TABLE "li_job_order" REPLICA IDENTITY FULL;

-- 2. 发布（幂等写法）
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'li_app_pub') THEN
    CREATE PUBLICATION "li_app_pub" FOR TABLE "li_job_order";
  END IF;
END
$$;
```

文件：`prisma/app-migrations/003_logical_replication.sql`

复制槽由后端启动时自动创建（`pg_create_logical_replication_slot`），
名称由 `DB_EVENTS_SLOT` 控制，默认 `li_app_slot`。

## 服务端配置

```env
DB_EVENTS_ENABLED=true
DB_EVENTS_SLOT=li_app_slot
DB_EVENTS_PUBLICATION=li_app_pub
```

前置条件：`wal_level=logical`。

- 本地 Homebrew：
  ```bash
  psql ... -c "ALTER SYSTEM SET wal_level='logical';"
  pg_ctl -D /opt/homebrew/var/postgresql@17 restart
  ```
- AWS RDS：参数组 `rds.logical_replication=1`，然后重启实例。

## 代码

| 文件 | 作用 |
| --- | --- |
| `src/modules/jobs/jobs-db-events.service.ts` | 启动订阅、映射事件、推 WS |
| `src/modules/jobs/job-db-events.ts` | 纯映射函数（可单测） |

## 运维注意

- **复制槽会保留 WAL**：后端长时间停机时槽不推进，磁盘会增长。
  监控 `pg_replication_slots` 的 `restart_lsn` 落后量；不再使用时删除：
  ```sql
  SELECT pg_drop_replication_slot('li_app_slot');
  ```
- 只允许**一个实例**消费同一个槽；多实例部署需要选主（advisory lock）。
- `REPLICA IDENTITY FULL` 会让 UPDATE 的 WAL 变大（多写一份旧行），只对需要的表开启。
- 事件由数据库变更驱动，**后端自己的写接口也会触发**，这是预期行为。
