# seito-licence-server

许可证服务后端，基于 NestJS 12 + TypeScript（ESM）+ PostgreSQL。

## 技术栈

| 类别 | 选型 |
| --- | --- |
| 运行时 | Node.js 22 LTS |
| 框架 | NestJS 12 |
| 语言 | TypeScript 6（`strict`） |
| 数据库 | PostgreSQL 17 + Prisma 7（`@prisma/adapter-pg`） |
| 配置校验 | `@nestjs/config` + Zod |
| 参数校验 | `class-validator` + `class-transformer` |
| 实时推送 | Socket.IO（`@nestjs/websockets`，命名空间 `/ws`） |
| 测试 | Vitest（单元 + e2e） |
| 代码检查 | oxlint + Prettier |

## 环境要求

- Node.js >= 22（见 `.nvmrc`，推荐 22.22.3 及以上，`@nestjs/schematics` 要求该版本）
- npm >= 10
- PostgreSQL 17（本地可用 `compose.yaml`）

## 快速开始

```bash
cp .env.example .env
npm install                # postinstall 会执行 prisma generate
docker compose up -d       # 启动本地 PostgreSQL（seito/seito@localhost:5432/seito_licence）
npm run db:deploy          # 应用 prisma/migrations
npm run db:seed            # 灌入演示数据（2 员工 / 3 店铺 / 2 工单）
npm run start:dev
```

启动后访问 `GET http://localhost:3000/api`，应返回统一信封。

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run start:dev` | 开发模式（watch） |
| `npm run start:prod` | 运行构建产物 `dist/main` |
| `npm run build` | 编译到 `dist/` |
| `npm run lint` | oxlint 类型感知检查 |
| `npm run format` | Prettier 格式化 |
| `npm test` | 单元测试 |
| `npm run test:e2e` | e2e 测试 |
| `npm run test:cov` | 覆盖率 |
| `npm run db:generate` | 重新生成 Prisma Client |
| `npm run db:migrate` | 开发环境创建并应用迁移 |
| `npm run db:deploy` | 应用已有迁移（生产/CI） |
| `npm run db:seed` | 执行 `prisma/seed.sql` |
| `npm run db:studio` | Prisma Studio |

> 本地用 `npx prisma dev` 起的数据库不支持 shadow database，`prisma migrate dev` 会因枚举重复报错。
> 改 schema 后生成迁移用差分：`git show HEAD:prisma/schema.prisma > /tmp/old.prisma && npx prisma migrate diff --from-schema /tmp/old.prisma --to-schema prisma/schema.prisma --script`，
> 把输出存到 `prisma/migrations/<时间戳>_<名称>/migration.sql`，再 `npm run db:deploy`。

## 目录结构

```
prisma/
├── schema.prisma           # 数据模型
├── migrations/             # 迁移 SQL（含 li_job_seq 发号器）
└── seed.sql                # 演示数据
src/
├── main.ts                 # 启动入口
├── app.setup.ts            # 全局配置（/api 前缀、CORS、traceId、ValidationPipe、停机钩子）
├── app.module.ts           # 根模块
├── common/http/            # 统一信封、异常过滤器、业务码、traceId
├── config/env.schema.ts    # 环境变量 Zod 校验
├── modules/jobs/           # 工单：创建 / 今日列表 / 详情 / WebSocket 推送
├── prisma/                 # PrismaService / PrismaModule
└── generated/prisma/       # Prisma Client（git 忽略，构建时生成）
test/                       # e2e 测试
```

## 数据模型

| 表 | 说明 |
| --- | --- |
| `li_staff` | 员工（现场支援工程师），`staffId` 为 7 位数字工号，如 `1000001` |
| `li_chain` | 连锁线，`code` 如 `TAO-HS` |
| `li_client` | 客户 / 服务主体（旧版 `li_client.type = Office`），`clientCode` 如 `C001`，含合约、账单名、连锁 |
| `li_shop` | 门店（旧版 `li_client.type = Shop`），`shopCode` 如 `SH001`、`clientCode` 指向客户，含 WGS-84 坐标、`maActive` 与远程支援 |
| `li_job` | 工单，`jobId` 如 `J2026-1024`、`jobNo` 如 `2612-01024`，`shopCode` 指向门店，由序列 `li_job_seq` 发号 |
| `li_model` | 硬件型号（`code` 如 `TM-T88`，中/英名、品牌） |
| `li_part` | 零件主档：中/英名、`stock`/`minStock`/`maxStock`、`price`/`cost`/`maxDiscount` + `currency`、`iconUrl`、状态与软删除 |
| `li_part_model` | 零件 ↔ 型号 合用关系（复合主键，双向可查） |

工单 5 色分类由服务端计算（优先级从高到低）：`urgent` → `booked_today` → `no_ma` → `booked_future` → `normal`，规则见 `src/modules/jobs/job-category.ts`。

## 接口

> 已实现接口的完整清单（参数、示例、错误码）：[`docs/api-reference.md`](docs/api-reference.md)
> App 端交接用的精简指南：[`docs/app-api-guide.md`](docs/app-api-guide.md)

统一响应信封（`docs/03-api-contract.md` §1.1）：

```json
{ "code": 200000, "message": "OK", "data": {}, "traceId": "…", "timestamp": "2026-12-14T02:00:00.000Z" }
```

HTTP 状态码语义正确，`code` 为业务码（`200000` 成功；`400100` 参数校验失败；`404100` 工单不存在；`500100` 服务端错误等）。响应头同时返回 `X-Trace-Id`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api` | 健康探针，返回 `Hello World!` |
| GET | `/api/health` | 探活：返回 `status/db/uptimeSec/serverTime`；数据库不可用时 503 + `500100` |
| POST | `/api/jobs` | 新建工单，返回工单详情；创建后通过 WebSocket 推送 `job.created` |
| GET | `/api/jobs/today?staffId=1000001` | 今日 Call 列表（`status=OPEN` ∧ `type=FIELD_SUPPORT`，`staffId` 可选） |
| GET | `/api/jobs/{jobId}` | 工单详情 |
| PATCH | `/api/jobs/{jobId}` | 编辑工单（门店/负责人/问题/时间/保养/优先级），成功后推送 `job.updated` |
| PATCH | `/api/jobs/{jobId}/status` | 更改工单状态，body `{ "status": "COMPLETED" }`；成功后推送 `job.updated` |
| GET | `/api/clients?kw=` | 客户列表（按名称/编码模糊搜索，最多 200 条，含连锁名与门店数） |
| GET | `/api/clients/{clientCode}` | 客户资料（基本資料、合约、账单名） |
| GET | `/api/clients/{clientCode}/shops` | 客户名下门店 |
| GET | `/api/shops?kw=` | 全部门店（名称/编码模糊搜索，最多 200 条），供新建工单下拉选择 |
| GET | `/api/shops/{shopCode}` | 门店资料（地址、联系人、保养状态、远程支援） |
| GET | `/api/shops/{shopCode}/hardware?limit=100` | 门店已登记硬件（PRD §4.1：分类、保养范围、型号、SN） |
| GET | `/api/hardware/by-sn/{sn}` | 按 SN 反查设备（PRD §4.2，含门店与客户） |
| GET | `/api/staff` | 在职员工列表（最多 200 条），供后台下拉选择 |
| GET | `/api/models` | 硬件型号列表 |
| GET | `/api/models/{modelCode}/parts?kw=&sort=min_stock_desc` | 某型号的合用零件（PRD §4.4） |
| GET | `/api/parts?kw=&modelCode=&sort=&status=` | 零件列表，`kw` 匹配编号/中英名，`sort` 支持 `min_stock_desc` |
| GET | `/api/parts/{code}` | 零件详情 |
| GET | `/api/parts/{code}/models` | 零件适用的型号（反向查询） |
| POST | `/api/parts` | 新建零件（`modelCodes` 传合用型号） |
| PATCH | `/api/parts/{code}` | 更新零件；传 `modelCodes` 会整体替换合用关系 |
| DELETE | `/api/parts/{code}` | 软删除（写 `deletedAt` 并置为 `DISCONTINUED`） |
| POST | `/api/uploads` | 上传图片（multipart 字段 `file`，≤5MB，png/jpeg/webp/gif），返回 `{ url }` |
| POST | `/api/sync/batch` | outbox 批量补传：`job.depart/cancel_depart/arrive/cancel_arrive`，opId 幂等，逐条返回业务码 |

工单状态流转（`src/modules/jobs/job-status.ts`）：

| 当前 | 可改为 | 副作用 |
| --- | --- | --- |
| `OPEN` | `COMPLETED` / `CANCELLED` | `COMPLETED` 时 `staffJobStatus` 置为 `COMPLETED` |
| `COMPLETED` | `OPEN` | `staffJobStatus` 复位为 `PENDING` |
| `CANCELLED` | `OPEN` | — |

非法流转（含「改成当前状态」）返回 `403` + `403102`；`status` 取值非法返回 `400` + `400100`。

新建工单请求体：

```json
{
  "shopCode": "C001",
  "assigneeId": "1000001",
  "problem": "收銀機無法開機，螢幕黑屏",
  "expectedArriveAt": "2026-12-15T09:00:00.000Z",
  "maintenanceType": "人工及零件",
  "maintenanceNote": "客戶反映早上開始",
  "maintenanceAt": "2026-12-20T02:00:00.000Z",
  "priority": "NORMAL",
  "type": "FIELD_SUPPORT"
}
```

## 错误码

响应信封里的 `code` 是唯一判断依据（`docs/03-api-contract.md` §1.1）：`200000 ≤ code < 300000` 为成功。

| 段 | 含义 |
| --- | --- |
| 200xxx | 成功 |
| 400xxx | 请求错误（参数、格式） |
| 401xxx | 认证与会话 |
| 403xxx | 权限与业务禁止 |
| 404xxx | 资源不存在 |
| 409xxx | 冲突 |
| 413xxx / 415xxx | 上传体积 / 类型 |
| 500xxx | 服务端错误 |

### 完整码表

| 业务码 | HTTP | 含义 | 触发场景 | 状态 |
| --- | --- | --- | --- | --- |
| `200000` | 200 | 成功 | 所有成功响应 | 已用 |
| `400100` | 400 | 参数校验失败 | DTO 校验、JSON 解析失败、上传缺少 `file` 或非图片类型 | 已用 |
| `400101` | 400 | `opId` 格式非法 | `/sync/batch` 幂等键 | 预留 |
| `401100` | 401 | 未认证 / token 无效 | 登录接入后 | 预留 |
| `401101` | 401 | `SESSION_REVOKED`（他机登入互踢） | 登录接入后 | 预留 |
| `401102` | 401 | `SESSION_EXPIRED`（02:00 强制登出） | 登录接入后 | 预留 |
| `403100` | 403 | 无权限 / 业务禁止（通用兜底） | 未具名的 403 | 已用 |
| `403101` | 403 | `GEOFENCE_REJECT`（距店 >100m） | `/sync/batch` 的 `job.arrive` | 已用 |
| `403102` | 403 | 工单状态不允许该操作 | `PATCH /jobs/{jobId}/status` 非法流转 | 已用 |
| `404000` | 404 | 资源不存在（通用） | 未匹配路由、未具名的 404 | 已用 |
| `404100` | 404 | 工单不存在 | `GET /jobs/{jobId}`、状态变更 | 已用 |
| `404101` | 404 | 硬件 SN 不存在 | `GET /hardware/by-sn/{sn}` | 已用 |
| `404102` | 404 | 维修单不存在 | `/records/{srNo}` | 预留 |
| `404103` | 404 | 客户不存在 | `GET /clients/{clientCode}`、`GET /clients/{clientCode}/shops` | 已用 |
| `404107` | 404 | 门店不存在 | `GET /shops/{shopCode}`、`GET /shops/{shopCode}/hardware`、`POST /jobs` | 已用 |
| `404104` | 404 | 员工不存在 | `POST /jobs` 校验 | 已用 |
| `404105` | 404 | 零件不存在 | `/parts` 查询、更新、删除 | 已用 |
| `404106` | 404 | 型号不存在 | `/parts` 的 `modelCodes`、`/models/{code}/parts` | 已用 |
| `409000` | 409 | 通用冲突 | 唯一约束 / 外键冲突（Prisma `P2002`/`P2003`） | 已用 |
| `409100` | 409 | 幂等冲突（同 `opId` 不同 payload） | `/sync/batch` | 已用 |
| `409101` | 409 | 零件编号已存在 | `POST /parts` | 已用 |
| `413100` | 413 | 上传文件过大（>5MB） | `POST /uploads` | 已用 |
| `415100` | 415 | 不支持的文件类型 | `POST /uploads` | 已用 |
| `429100` | 429 | 请求过于频繁 | 触发限流，响应含 `Retry-After` 与 `data.retryAfterSec` | 已用 |
| `500100` | 500 | 服务端错误 | 未捕获异常 | 已用 |

### HTTP → 默认业务码（`DEFAULT_CODE_BY_STATUS`）

| HTTP | 默认业务码 | 说明 |
| --- | --- | --- |
| 400 | `400100` | 参数校验（非法 JSON 会统一改写为 `Malformed JSON body`） |
| 401 | `401100` | 未认证 |
| 403 | `403100` | 通用禁止 |
| 404 | `404000` | 通用资源不存在 |
| 409 | `409000` | 通用冲突 |
| 413 | `413100` | 上传文件过大 |
| 415 | `415100` | 不支持的文件类型 |
| 422 | `400100` | 参数校验 |
| 429 | `429100` | 限流 |
| 500 | `500100` | 服务端错误 |

实现位置：`src/common/http/error-codes.ts`（码表与状态映射）、`src/common/http/business.exception.ts`（具名异常）、`src/common/http/all-exceptions.filter.ts`（统一渲染）。

## WebSocket

- 地址：`ws://localhost:3000/ws`（Socket.IO 命名空间 `/ws`）
- 事件名：`job.created` / `job.updated` / `job.deleted` / `job.reassigned`
- 消息体为 **CloudEvents 1.0** 信封，**纯结构化数据、不含任何文案**：

```json
{
  "specversion": "1.0",
  "id": "0f8fad5b-d9cb-469f-a165-70867728950e",
  "source": "seito-licence-server",
  "type": "job.created",
  "subject": "J2026-1024",
  "time": "2026-12-14T02:00:00.000Z",
  "traceid": "0b9c7f3e-...",
  "data": {
    "jobId": "J2026-1024",
    "jobNo": "2610-01024",
    "assigneeId": "1000001",
    "category": "booked_today"
  }
}
```

约定：

- 通知与卡片文案由**接收方**按 `type` + `data.jobNo` 用本地资源组装，服务端不下发可展示文本。
- `data` 不含客户信息（店名、地址、联系人、电话）；需要详情时按 `data.jobId` 调 `GET /api/jobs/{jobId}`。
- `id` 用于客户端去重；`subject` 与 `data.jobId` 相同，便于按工单路由。
- 事件不落库：断线重连后必须重新拉取列表补偿。
- 客户端可用 `ping` 事件探测连通性（返回 `pong`）。当前为全量广播，接入登录后会按 `assigneeId` 分房间投递。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development` / `test` / `production` |
| `PORT` | `3000` | HTTP 监听端口 |
| `DATABASE_URL` | 无（必填） | PostgreSQL 连接串 |
| `TRUST_PROXY` | `1` | 反向代理层数；决定 `req.ip` 是否可信（直连设 `0`） |
| `RATE_LIMIT_ENABLED` | `true` | 限流总开关（测试环境设 `false`） |
| `RATE_LIMIT_TTL_MS` | `60000` | 限流窗口（毫秒） |
| `RATE_LIMIT_LIMIT` | `120` | 默认额度（读接口），写接口/上传在路由上单独收紧 |

变量在启动时由 `src/config/env.schema.ts` 校验，非法值会直接导致启动失败。配置统一通过 `ConfigService` 读取。

## 开发约定

完整的后端开发规范见 `.devin/skills/nestjs-backend/SKILL.md`。提交前请确保 `npm run lint`、`npm test`、`npm run build` 全部通过。

## 限流

基于 `@nestjs/throttler`，按 IP + 路由维度计数（**内存存储，单实例有效**）。

| 类别 | 覆盖路由 | 额度 |
| --- | --- | --- |
| 读 | `GET /jobs*`、`/parts*`、`/models*`、`/clients*`、`/shops*`、`/staff` | `RATE_LIMIT_LIMIT`（默认 120/分钟） |
| 写 | `POST /jobs`、`PATCH /jobs/:id/status`、parts 的 POST/PATCH/DELETE | 30/分钟（`@Throttle` 覆盖） |
| 上传 | `POST /uploads` | 10/分钟（`@Throttle` 覆盖） |
| 探针 | `GET /api` | 豁免（`@SkipThrottle`） |

触发限流时返回 `429` + `429100`，响应头带 `Retry-After`，body 的 `data.retryAfterSec` 为剩余秒数。

注意事项：

- **部署在代理后面必须配 `TRUST_PROXY`**，否则 `req.ip` 全是代理 IP，要么全站共用一个桶、要么限流失效。
- 内存存储重启清零，**多实例各自计数**；上多副本前需换 Redis storage。
- 静态资源（`/uploads`、`/static`）走 Express 层，不经过 Guard，不在限流范围（由网关兜）。
- WebSocket 不受 HTTP 限流影响。

## 种子图片

- 演示用的零件图标放在 `public/seed/parts/*.svg`（随仓库提交），通过 `/static/seed/parts/<file>` 访问。
- 图标是本地生成的原生 SVG 插画（打印头 / 送纸滚轮 / 电源板 / 感应器 / 电池），无第三方版权，不需要署名。
- 要换成真实照片：把图片放进 `public/seed/parts/`，然后把对应零件的 `iconUrl` 改成 `/static/seed/parts/<file>`（或直接在后台编辑页上传，走 `/uploads`）。
- 静态目录：`/uploads/` → `UPLOAD_DIR`（用户上传，git 忽略）；`/static/` → `public/`（仓库内置资源）。

## 图片上传

- `POST /api/uploads`，字段名 `file`，限制 5MB，只接受 `image/png|jpeg|webp|gif`。
- 文件落在 `UPLOAD_DIR`（默认 `<repo>/uploads/`，已加入 `.gitignore`），数据库只存 URL（如 `/uploads/xxx.png`）。
- 通过 `http://localhost:3000/uploads/<file>` 静态访问；换对象存储时只需替换上传实现，表结构不变。
