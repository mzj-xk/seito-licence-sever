# 交接文档（HANDOFF）

> 给接手的 AI / 新同事：**先读这一页**，再按需翻 README、契约与规范。
> 最后更新：2026-12-17。

## 1. 这是什么

`seito-licence-server`：Seito Licence 许可证/现场维修服务的后端（NestJS 12 + TypeScript + PostgreSQL + Prisma 7）。
配套前端 `../seito-licence-web`（Vue 3）、移动端 `../Seito-Licence-App`（Flutter）。

需求与契约（**以文档为准，冲突时先问用户**）：

| 文档 | 内容 |
|---|---|
| `docs/tracy-12-15.md` | PRD（App 侧页面与业务规则） |
| `docs/03-api-contract.md` | API 契约（信封、错误码、推送格式、各接口） |
| `docs/api-reference.md` | **已实现接口清单**（参数、示例、错误码，以代码为准） |
| `docs/app-api-guide.md` | **App 端交接指南**（只列 App 用到的接口、字段、联调 checklist） |
| `docs/db/LI.xml`、`LIC.xml` | 旧版数据库结构（只作设计参考） |
| `.devin/skills/nestjs-backend/SKILL.md` | 本仓库编码规范（**必须遵守**） |

## 2. 五分钟跑起来

### 2.1 准备数据库（三选一）

**A. Homebrew PostgreSQL（macOS，推荐）**

```bash
brew install postgresql@17
brew services start postgresql@17
createdb seito_licence
createdb seito_licence_shadow        # prisma migrate dev 需要的 shadow 库
```

`.env`：

```
DATABASE_URL=postgresql://<你的macOS用户名>@localhost:5432/seito_licence
SHADOW_DATABASE_URL=postgresql://<你的macOS用户名>@localhost:5432/seito_licence_shadow
```

Homebrew 的 Postgres 默认超级用户是当前 macOS 用户（不是 `postgres`），本地 trust 认证、无需密码。

**B. Docker**

```bash
docker compose up -d
```

compose 只建主库；`prisma migrate dev` 还需要一个单独的 shadow 库，否则会报
`You must set datasource.shadowDatabaseUrl`。

**C. prisma dev（临时库，最省事但不适合多实例）**

```bash
npx prisma dev
```

端口不固定（如 51214 / 51215），把 `DATABASE_URL` / `SHADOW_DATABASE_URL` 换成它输出的地址。

### 2.2 启动

```bash
npm install                     # postinstall 会跑 prisma generate
cp .env.example .env            # 填 DATABASE_URL / SHADOW_DATABASE_URL
npm run db:deploy               # 应用 prisma/migrations
npm run db:seed                 # 演示数据（6 员工 / 3 门店 / 3 型号 / 5 零件 / 2 工单）
npm run start:dev
```

验收：`GET http://localhost:3000/api` 返回 `{code:200000,...}`。

> 新增/修改 schema 时用 `npm run db:migrate`（= `prisma migrate dev`），它依赖
> `SHADOW_DATABASE_URL`；只跑 `db:deploy` 不会检查 drift。

门禁（提交前必须全绿）：`npm run lint`、`npx tsc --noEmit`、`npm test`、`npm run build`。

## 3. 已实现

| 模块 | 接口 |
|---|---|
| 探活 | `GET /api/health`（含 `SELECT 1` 数据库检查，503 表示库不可用） |
| 工单 | 只读：`GET /api/jobs`（当前工号 + `action_type='ON'` 现场单）、`GET /api/jobs/all`（**仅 Web 调试端**，全部工单 + 分页）、`GET /api/jobs/{jobNumber}`；负责人进度：`PATCH /api/jobs/{jobNumber}/staff-status`（**仅 App**，Web 带 Origin 返回 403；存新表 `li_app_job_staff_status`）；写：`POST /api/jobs`、`PATCH /api/jobs/{jobNumber}`（改内容）、`PATCH /api/jobs/{jobNumber}/assignee`、`PATCH /api/jobs/{jobNumber}/status` —— **写接口仅 Web 调试端，App 不得调用，且不推任何 WS 事件** |
| 客户/员工 | `GET /api/clients?kw=`（含连锁名与门店数）、`GET /api/clients/{clientCode}`（合约/账单名）、`GET /api/clients/{clientCode}/shops`、`GET /api/staff?kw=&limit=` |
| 门店 | `GET /api/shops?kw=`（新建工单下拉）、`GET /api/shops/{shopCode}`（地址/联系人/保养状态/远程支援） |
| 硬件（P07/P08） | `GET /api/shops/{shopCode}/hardware`、`GET /api/hardware/{sn}`（默认最近 5 条记录，`limit=all` 全部，`includeParts=true` 带合用零件） |
| 维修记录（P09/P11） | `GET /api/shops/{shopCode}/records?type=SR|RM&limit=10`、`GET /api/records/{srNo}`（只读 5 个问题字段） |
| 维修单（表结构） | 目录 `li_service_record`（单号/类型/门店/客户/call/工程师）+ `li_sr`（纸质单字段、签署、意见调查、办公室）+ 机器行 `li_service_record_device` + `_loan` / `_part` / `_photo` / `_fee`；接口目前只有 `by-sn` 内联最近 5 条 |
| 零件 | `GET /api/parts?kw=&modelCode=&sort=&status=`、`GET/POST/PATCH/DELETE /api/parts[/{code}]`、`GET /api/parts/{code}/models` |
| 型号 | `GET /api/models`、`GET /api/models/{modelCode}/parts` |
| 离线同步 | `POST /api/sync/batch`（`job.depart/cancel_depart/arrive/cancel_arrive`，opId 幂等，`li_sync_op`） |
| 上传 | `POST /api/uploads`（≤5MB，png/jpeg/webp/gif）→ `/uploads/<uuid>` |
| 推送 | FCM（`FCM_ENABLED` 控制，data-only）；`POST/DELETE /api/devices/push-token`；见 `docs/push.md` |
| 实时 | Socket.IO `/ws`（`RealtimeGateway`，握手鉴权 + `staff:<staffId>` 房间）；推 `session.revoked` 与数据库变更驱动的 `job.created/updated/reassigned/deleted`（逻辑复制，见 `docs/db-events.md`） |
| 基础设施 | 统一信封 + 业务码 + `X-Trace-Id`、全局异常过滤器（含 Prisma 映射）、按 IP 限流、静态资源 |
| 调试 | `GET /api/db/tables`、`GET /api/db/tables/{table}/rows`（Web「数据库」页用的只读浏览；非 production 默认开启，`DB_BROWSER_ENABLED` 可强制开关） |

状态：旧库 `O`（Open）/ `S`（Schedule）/ `F`（Following）/ `C`（Closed），API 暴露 `OPEN` / `SCHEDULE` / `FOLLOWING` / `CLOSED`；Web 写接口直接改 `status`，不校验迁移。

## 4. 未实现 / 预留（别当成 bug）

| 项 | 现状 |
|---|---|
| 登录与会话 | 登录已实现（OTP，工号来自 `mn_staff`，验证码发到 `mn_staff.email`）；`SessionGuard` 强制校验 token（无灰度开关）；验证码/会话在 `li_app_otp` / `li_app_session`；单设备登录已实现；02:00 强制过期、WS 未恢复 |
| 删单/转派 | 未实现；编辑已实现并发 `job.updated`，`deleted/reassigned` 仍是预留类型 |
| 维修单/维修记录 | **只读已实现**：`GET /api/hardware/{sn}` 内联维修记录（默认 5 条，`limit=all` 全部），来自 `li_service_record` + `li_service_record_problem` + `li_problem_set` / `li_problem_cause`；`record.submit`、SR 详情/发送/JPG 未做（`404102` 已留） |
| JPG/QR/邮件交付 | 未实现 |
| FCM 推送 | 未实现（App 侧 `NoopPushGateway`） |
| 限流 Redis 存储 | 现在内存，**多实例会各自计数** |

## 5. 必须知道的约定

- **响应信封**：`{code, message, data, traceId, timestamp}`；`code` 是唯一判断依据，成功 `200000`。
- **错误码**：`src/common/http/error-codes.ts` + README「错误码」表；新增码要同步 README 与 web 的 `error-message.ts`。
- **HTTP 状态码语义正确**（4xx/5xx + 业务码同时给对），不要一律 200。
- **推送**：CloudEvents 1.0，**纯结构化数据、无文案、无客户 PII**；客户端按 `type` 自行本地化。
- **软删除**：零件用 `deletedAt`，所有查询过滤；金额用 `Decimal` + `currency`。
- **金额/日期**：DB 存 UTC；「今天」「02:00」等按 UTC+8 计算（`job-category.ts`）。
- **静态目录**：`/uploads` → `UPLOAD_DIR`（git 忽略）；`/static` → `public/`（种子图）。
- **文件命名**：`xxx.service.ts` / `xxx.controller.ts` / `xxx.module.ts`，ESM 相对导入带 `.js`。
- **术语（三层）**：**Chain（连锁）→ Client（客户/服务主体，旧版 `li_client.type = Office`）→ Shop（门店，旧版 `li_client.type = Shop`）**。
  工单/硬件挂在门店（`shopCode`）；合约/账单挂在客户（`clientCode`）。API 与 UI 用 `client` / 「客戶」、`shop` / 「門店」。

## 6. 数据与迁移的坑

1. **改 schema 用 `npm run db:migrate`**（= `prisma migrate dev`）。它依赖 `SHADOW_DATABASE_URL`，
   没配会报 `You must set datasource.shadowDatabaseUrl`；`SHADOW_DATABASE_URL` 要和主库分开建库。
   旧版 `prisma dev`（pglite）不支持 shadow，已不再作为默认方案。
2. **`seed.sql` 里的发号器只前进不回拨**（`GREATEST(last_value, 1000)`）。回拨会导致 `jobId` 主键冲突 → 409000。
3. **示例工单固定用 `J2026-9xxxx` 区段**，避开 `li_job_seq` 的正常区段。
4. 工单号规则：`jobId = J<年>-<seq 4位>`、`jobNo = <YYMM>-<seq 5位>`（HKT）。
5. 设备/客户资料相关迁移：
   - `20261215060000_equipment_types_and_devices`：`li_equipment_type`、`li_device`，`li_model` 加 `equipmentTypeCode` / `warrantyScope`
   - `20261215070000_client_profile_fields`：`li_shop` 加 `nameEn` / `company` / `chainCode` / `fax` / `email` / 保養起止 / `remote*`
   - `20261215080000_client_shop_chain_split`：新增 `li_chain`、`li_client`；`li_shop.clientCode` 改名 `shopCode` 并挂 `clientCode`，公司/连锁/合约字段迁到 `li_client`
   - `20261215090000_device_detail_fields`：`li_device` 补设备状态、原/现时保养起止与类型、交付/开始使用日期、位置补充与备注（对应旧版 `li_item` + `li_client_hardware`）
   - `20261216170000_shop_column_types`：`li_shop.shopCode` / `name` 改为 `VARCHAR(32)` / `VARCHAR(200)`。
     **该迁移文件曾丢失**（本地迁移残骸），现按 `schema.prisma` 用 `migrate diff` 重建；如果某个旧环境
     报 checksum 不一致，说明它当时用的是原始文件，以本仓库版本为准重建即可。
   - `20261217040915_table_comments`：给业务表写 `COMMENT ON TABLE`（表用途，Web「数据库」页会显示）。
     **Prisma 不管理注释**——`schema.prisma` 里的 `///` 只用于生成 Client 类型提示，不会写进库；
     改注释要新增迁移，不要改历史文件。
   - `20261217073553_service_record_header_device`：`li_service_record` 从「一台设备一行」拆成
     「单头 + `li_service_record_device`」，另建 `_part` / `_photo` / `_loan` / `_fee` 子表。
   - `20261217094423_service_record_catalog`：按纸质 SR 单重构。`li_service_record` 变成
     **目录**（单号/类型/门店/客户/call/工程师），新增 `li_sr`（纸质单字段、签署、意见调查、
     办公室字段）；机器行改 `id` 主键并加 `ownership` / `action` / 世通编号 / 硬件编号；
     借机表改 `LOAN_OUT` / `COLLECT` / `REPLACE`；零件行改 `partsName` / `unitPrice` / `amount` / `category`。
     **开发库直接重建，随后 `npm run db:seed`**；设计见 `docs/service-record-migration-plan.md`。
   部署前先 `npm run db:deploy`，再 `npm run db:seed`。

### 6.1 迁移规矩（务必遵守）

1. **改 schema 用 `npm run db:migrate`**（= `prisma migrate dev`），它需要 `SHADOW_DATABASE_URL`；
   提交时 **`schema.prisma` 与 `migration.sql` 一起提**，不要只提其中一个。
2. **已提交的 `migration.sql` 永不修改**。写错了就再加一个新迁移去修正；改历史文件会造成
   checksum 不一致（P3008/P3009），其他环境全部卡住。
3. **生产 / 共享库只用 `npm run db:deploy`**，禁止 `prisma db push`：它绕开迁移历史直接改表，
   之后 `migrate dev` 会检测到 drift 并要求 reset。
4. **`prisma migrate reset` 会清空数据**，执行前先备份（`pg_dump` 或直接拷贝数据目录）。
5. **迁移目录里不能留空目录**：目录存在但缺 `migration.sql` 会报 P3015，所有 migrate 命令都会挂。
   误删文件用 `prisma migrate resolve` 处理，不要手工造目录或补空文件。
6. CI / 部署只跑 `db:deploy`；需要确认 schema 与迁移一致时用：
   ```bash
   npx prisma migrate diff --from-migrations prisma/migrations \
     --to-schema prisma/schema.prisma --script
   ```
   输出 `-- This is an empty migration.` 即一致。

## 7. 已知坑 / 设计取舍

- `403100` 语义是「通用禁止」（契约里 App 侧曾当作「工单已转派」）。
- WS **全量广播**，任何人连上都能收到所有工单事件（登录接入后要按 `assigneeId` 分房间）。
- **登录鉴权**：`SessionGuard` 是全局 `APP_GUARD`，除 `@Public()`（`GET /api`、`GET /api/health`、`POST /api/auth/otp/send|verify`）外都要求 `Authorization: Bearer <token>`。缺少/无效 → `401100`，被顶掉 → `401101`，过期 → `401102`；没有 `AUTH_ENFORCE` 开关。
- **单设备登录**：同一工号只保留一个有效会话。`POST /auth/otp/verify` 在验证码正确但已有活跃会话时返回 `409200`（不核销验证码），客户端确认后带 `force: true` 重试；旧会话标记 `revokedAt`，旧设备会通过 WS 收到 `session.revoked`（只推该工号），下一次请求也会收到 `401101` 兜底。主动登出调用 `POST /auth/logout`，服务端删除该 token。
- 静态资源未命中会返回 JSON 404（`404000`），不是 Express HTML。
- 限流：读 120/min、写 30/min、上传 10/min、`GET /api` 豁免；**部署在代理后必须配 `TRUST_PROXY`**。
- **围栏校验开关**：环境变量 `GEOFENCE_ENABLED`，默认 `false`（`job.arrive` 不因距离拒绝，坐标仍落库）。设为 `true` 后强制要求 `lat/lng` 并做 100m 判定，同时把 `sync.service.spec.ts` 里那条「超距也能到场」的用例改回 403101。
- 上传只校验 MIME 与大小，**没有图片内容校验/病毒扫描**。

## 8. 接手后建议的下一步

1. 鉴权收尾：App 端带上 `Authorization` 与 WS `auth.token`；再补 02:00 强制过期、WS 按 staffId 分房间
2. `/sync/snapshot`（App 离线快照）
3. 改单/删单/转派接口（补齐 4 类推送事件）
4. 维修单与耗用零件（含单价快照）、库存流水；随后补 `record.submit` 同步操作
5. FCM 发送 + `/devices/push-token`

## 9. 和另外两个仓库的关系

- Web（Vue）已接：工单列表/建单/详情/状态、零件 CRUD、分类筛选、错误码映射、限流提示；客户列表 `/clients`、客户资料（基本資料/合約/門店）、门店资料（基本資料/硬件/遠程資料，`/shops/:shopCode`）；只读数据库浏览 `/database`（调试用，对应 `/api/db/*`）。
- App（Flutter）已接：工单列表（自动刷新 + 下拉刷新 + 分类筛选）、WS 实时、新单 SnackBar；登录/出发/到场仍是假实现或未接。
- 三端共用的契约只有 `docs/03-api-contract.md` 与推送 payload 结构，改契约要三端一起看。
