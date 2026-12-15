# 交接文档（HANDOFF）

> 给接手的 AI / 新同事：**先读这一页**，再按需翻 README、契约与规范。
> 最后更新：2026-12-15。

## 1. 这是什么

`seito-licence-server`：Seito Licence 许可证/现场维修服务的后端（NestJS 12 + TypeScript + PostgreSQL + Prisma 7）。
配套前端 `../seito-licence-web`（Vue 3）、移动端 `../Seito-Licence-App`（Flutter）。

需求与契约（**以文档为准，冲突时先问用户**）：

| 文档 | 内容 |
|---|---|
| `docs/tracy-12-15.md` | PRD（App 侧页面与业务规则） |
| `docs/03-api-contract.md` | API 契约（信封、错误码、推送格式、各接口） |
| `docs/db/LI.xml`、`LIC.xml` | 旧版数据库结构（只作设计参考） |
| `.devin/skills/nestjs-backend/SKILL.md` | 本仓库编码规范（**必须遵守**） |

## 2. 五分钟跑起来

```bash
npm install                     # postinstall 会跑 prisma generate
cp .env.example .env            # 需要 DATABASE_URL
docker compose up -d            # 或 npx prisma dev（本地临时库，不支持 shadow DB）
npm run db:deploy               # 应用 prisma/migrations
npm run db:seed                 # 演示数据（2 员工 / 3 店铺 / 3 型号 / 5 零件 / 示例工单）
npm run start:dev
```

验收：`GET http://localhost:3000/api` 返回 `{code:200000,...}`。

门禁（提交前必须全绿）：`npm run lint`、`npx tsc --noEmit`、`npm test`、`npm run build`。

## 3. 已实现

| 模块 | 接口 |
|---|---|
| 工单 | `POST /api/jobs`、`GET /api/jobs/today?staffId=`、`GET /api/jobs/{jobId}`、`PATCH /api/jobs/{jobId}/status` |
| 客户/员工 | `GET /api/clients?kw=`（含已登记设备数）、`GET /api/clients/{clientCode}`（基本資料/保養/遠程支援）、`GET /api/staff` |
| 硬件（P07/P08） | `GET /api/clients/{clientCode}/hardware?limit=100`、`GET /api/hardware/by-sn/{sn}` |
| 零件 | `GET /api/parts?kw=&modelCode=&sort=&status=`、`GET/POST/PATCH/DELETE /api/parts[/{code}]`、`GET /api/parts/{code}/models` |
| 型号 | `GET /api/models`、`GET /api/models/{modelCode}/parts` |
| 上传 | `POST /api/uploads`（≤5MB，png/jpeg/webp/gif）→ `/uploads/<uuid>` |
| 实时 | Socket.IO `/ws`，CloudEvents 1.0：`job.created/updated/deleted/reassigned` |
| 基础设施 | 统一信封 + 业务码 + `X-Trace-Id`、全局异常过滤器（含 Prisma 映射）、按 IP 限流、静态资源 |

状态机：`OPEN → COMPLETED|CANCELLED`、`COMPLETED|CANCELLED → OPEN`（`src/modules/jobs/job-status.ts`）。

## 4. 未实现 / 预留（别当成 bug）

| 项 | 现状 |
|---|---|
| 登录与会话 | 完全没有；`/jobs/today` 用 `staffId` 查询参数代替；WS 全量广播 |
| `/sync/batch` | 未实现 → App 的出发/到场/签收会抛 `UnsupportedError` |
| 改单/删单/转派 | 未实现 → 只发 `job.created` / `job.updated`，`deleted/reassigned` 是预留类型 |
| 维修单/维修记录 | 未实现；硬件与扫 SN 已实现，`/hardware/{sn}/records`、`/records` 未做（`404102` 已留） |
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
- **术语**：**客户（client）** ＝ 旧版 `li_client`；Prisma 模型仍叫 `Shop`（表 `li_shop`），API 与 UI 一律用 `client` / 「客戶」。
  设备表 `li_device`（`Device`）通过 `shopCode` 指向客户，`modelCode` 指向型号，分类经 `Model.equipmentTypeCode` → `li_equipment_type`。

## 6. 数据与迁移的坑

1. **本地 `prisma dev` 不支持 shadow DB**，`prisma migrate dev` 会报枚举重复。改 schema 后生成迁移：
   ```bash
   git show HEAD:prisma/schema.prisma > /tmp/old.prisma
   npx prisma migrate diff --from-schema /tmp/old.prisma --to-schema prisma/schema.prisma --script \
     > prisma/migrations/<时间戳>_<名称>/migration.sql
   npm run db:deploy
   ```
2. **`seed.sql` 里的发号器只前进不回拨**（`GREATEST(last_value, 1000)`）。回拨会导致 `jobId` 主键冲突 → 409000。
3. **示例工单固定用 `J2026-9xxxx` 区段**，避开 `li_job_seq` 的正常区段。
4. 工单号规则：`jobId = J<年>-<seq 4位>`、`jobNo = <YYMM>-<seq 5位>`（HKT）。
5. `20261215060000_equipment_types_and_devices` 新增 `li_equipment_type`、`li_device`，并给 `li_model` 加 `equipmentTypeCode` / `warrantyScope`；`20261215070000_client_profile_fields` 给 `li_shop` 加客户资料与远程支援字段（`nameEn` / `company` / `chainCode` / `fax` / `email` / 保養起止 / `remote*`）。部署前先 `npm run db:deploy`，再 `npm run db:seed` 灌演示数据。

## 7. 已知坑 / 设计取舍

- `403100` 语义是「通用禁止」（契约里 App 侧曾当作「工单已转派」）。
- WS **全量广播**，任何人连上都能收到所有工单事件（登录接入后要按 `assigneeId` 分房间）。
- 静态资源未命中会返回 JSON 404（`404000`），不是 Express HTML。
- 限流：读 120/min、写 30/min、上传 10/min、`GET /api` 豁免；**部署在代理后必须配 `TRUST_PROXY`**。
- 上传只校验 MIME 与大小，**没有图片内容校验/病毒扫描**。

## 8. 接手后建议的下一步

1. 登录与会话（Entra idToken → 单设备 session、02:00 过期）+ WS 按 staffId 分房间
2. `/sync/batch`（幂等 opId）+ 出发/到场/围栏校验
3. 改单/删单/转派接口（补齐 4 类推送事件）
4. 维修单与耗用零件（含单价快照）、库存流水
5. FCM 发送 + `/devices/push-token`

## 9. 和另外两个仓库的关系

- Web（Vue）已接：工单列表/建单/详情/状态、零件 CRUD、分类筛选、错误码映射、限流提示；客户列表、客户资料页（基本資料/保養/硬件/遠程資料，`/clients/:clientCode`）。
- App（Flutter）已接：工单列表（自动刷新 + 下拉刷新 + 分类筛选）、WS 实时、新单 SnackBar；登录/出发/到场仍是假实现或未接。
- 三端共用的契约只有 `docs/03-api-contract.md` 与推送 payload 结构，改契约要三端一起看。
