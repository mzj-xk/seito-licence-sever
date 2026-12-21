# 后端迁移到旧库（Legacy DB）方案

> 状态：**方案草案**（2026-12-21）
> 目标：后端改为「读旧库 + 只新增关联表」的双后端模式，旧桌面软件继续直接写库；Web 只用于开发调试，不上生产。
> 本文只描述方案，**不包含任何已执行的破坏性操作**。

---

## 0. 结论先行

1. **方向可行**，但「把所有表都删掉」必须限定在**新的开发库**里做；旧库是桌面软件的生产库，不能 DROP。
2. `docs/db/LI.xml` + `LIC.xml` **只有表名、字段名、类型和主键**，没有默认值、非空、外键、索引、序列、触发器、注释——**不足以重建一个可用的旧库**，必须拿到真实 DDL（`pg_dump --schema-only`）或一份旧库备份。
3. 当前后端的表名和旧库**存在硬冲突**（`li_client`、`li_part`、`li_model`、`li_equipment_type` 同名不同结构），所以不能「保留部分旧表再合并」，只能换库。
4. 旧库已经有一套 `li_mobile_*` 表（设备注册、FCM token、审计），很可能是上一轮移动端尝试留下的，**优先复用，不重复造**。
5. 旧库的「问题 5 字段」是**代码 + 文本备注**（`li_problem_set` / `li_problem_cause` / `li_problem_set_item`），不是自由文本；App 端要改成选码 + 备注，不能直接沿用现在的自由文本模型。

---

## 1. 背景与硬约束

### 1.1 新需求

- 领导要求：沿用旧库旧表，**旧桌面软件继续直接填写工单**。
- 新后端与旧软件并存（双后端），共用同一个数据库。
- 新后端只负责 App 需要的接口；Web 仅开发调试，**不上生产**。

### 1.2 硬约束（写进评审）

| # | 约束 |
|---|---|
| 1 | **不修改旧表结构**：不加列、不改类型/长度/约束/索引 |
| 2 | 新功能只能**新增表**，通过外键关联旧表主键 |
| 3 | 旧桌面软件是主要写入方；新后端的写入必须遵守旧表语义、编号规则、触发器 |
| 4 | 旧表的 DDL 归旧软件/供应商所有，**Prisma 不管理旧表** |
| 5 | Web 端禁止生产部署（构建/环境层面拦截） |
| 6 | 迁移期间业务接口先熔断（501），避免半成品写坏旧库 |

---

## 2. 现状盘点

### 2.1 当前后端表（20 张，Prisma 管理）

| 表 | 用途 | 与旧库关系 |
|---|---|---|
| `li_staff` | 员工 | 旧库是 `mn_staff`，**不同名** |
| `li_staff_otp` | 登录验证码 | 旧库无 |
| `li_session` | 登录会话 | 旧库无 |
| `li_chain` | 连锁 | 旧库 `li_client_chain` / `li_client.chain_code` |
| `li_client` | 客户 | **同名冲突**（旧库 105 字段，含门店） |
| `li_shop` | 门店 | 旧库无独立门店表（`li_client.type` 区分） |
| `li_equipment_type` | 设备分类 | **同名冲突**（字段不同） |
| `li_model` | 型号 | **同名冲突**（旧库 47/48 字段） |
| `li_device` | 设备 | 旧库是 `li_item` + `li_client_hardware` |
| `li_job` | 工单 | 旧库是 `li_job_order` |
| `li_service_record` | 维修单目录 | **同名冲突**（旧库 42 字段，结构不同） |
| `li_sr` | 维修单明细 | 旧库字段在 `li_service_record` 内 |
| `li_service_record_device` | 维修单机器行 | 旧库 `li_service_record_problem` |
| `li_service_record_part` | 维修单零件 | 旧库同名表（字段不同） |
| `li_service_record_photo` | 维修单相片 | 旧库 `li_service_record_attachment` |
| `li_service_record_fee` | 特别费用 | 旧库 `li_service_record.charge_amt` 等 |
| `li_service_record_loan` | 借机 | 旧库 `li_service_record_onloan_lend/ret` |
| `li_part` | 零件 | **同名冲突**（旧库 27 字段） |
| `li_part_model` | 零件↔型号 | 旧库 `li_part_item` |
| `li_sync_op` | 离线幂等 | 旧库无（可改 `li_app_sync_op`） |

**结论**：同名冲突的 5 张表（`li_client`、`li_part`、`li_model`、`li_equipment_type`、`li_service_record`）决定了不能原地合并，必须**换库重建**。

### 2.2 旧库核心表（与 App 相关）

旧库共 **200 + 12 张表**（`LI.xml` / `LIC.xml`，部分重复），其中与 App 相关的是：

| 领域 | 旧表 | 关键字段 |
|---|---|---|
| 员工 | `mn_staff`（83 字段） | `code char(7)` PK、`name1/name2`、`email`、`post char(3)`→`li_position`、`status` |
| API 用户 | `mn_api_user` | `staff`、`username`、`password`、`suspended` |
| 客户/门店 | `li_client`（105 字段） | `code char(6)` PK、`office_code`（门店→客户）、`type char(1)`、`name1/name2`、`address1-3`、`tel/fax/email`、`warranty_*`、`stop_service`、`remote_*` |
| 联系人 | `li_client_contact` | `client_code` + `sequence` |
| 硬件档案 | `li_item`（26 字段） | `key_code char(8)` PK、`serial_num`、`model_code`、`status char(2)`、`provided_by char(2)`、`client_code` |
| 客户硬件 | `li_client_hardware`（19 字段） | `client_code` + `item_key_code`、`location`、`warranty_*`、`provided_by`、`remark` |
| 型号/分类 | `li_model`、`li_equipment_type` | `code`、`desc1/desc2`、分类关联 |
| 零件 | `li_part`、`li_part_item` | `code`、`desc1/desc2`、`stock/min_stock/max_stock`、`standard_selling_price`、`cost`、`part_code/model_code` |
| 工单 | `li_job_order`（42 字段） | `job_number char(10)` PK、`client_code`、`act_staff`（负责人）、`status char(1)`、`urgent`、`arr_est_time`、`call_time`、`problem`、`remark`、`sr_count` |
| 工单↔维修单 | `li_job_order_item` | `job_number` + `sr_number` |
| 维修单 | `li_service_record`（42 字段） | `sr_number char(8)` PK、`job_number`、`client_code`、`handle_staff`、`arr_datetime`/`dept_datetime`、`charge_amt`、`dn_num`、`remark` |
| 维修单机器行 | `li_service_record_problem`（20 字段） | `sr_number` + `code`、`item_key_code`、`model_num`、`serial_num`、`problem_item/problem_set/problem_cause`、`location`、`remark`、`line` |
| 维修单零件 | `li_service_record_part` | `sr_number`+`code`、`part_code`、`qty`、`price` |
| 维修单附件 | `li_service_record_attachment` | `sr_number`+`code`、`file_name`、`upload_by/datetime` |
| 维修单工程师 | `li_service_record_serviceman` | `sr_number`、`assign_staff`、`status` |
| 借机 | `li_service_record_onloan_lend/ret` | `sr_number`+`code`、`model_num`、`serial_num`、`item_key_code` |
| 收机/还机 | `li_service_record_inhouse_col/ret` | `sr_number`+`code`、`inhouse_num`、`collect_reason_code` |
| 问题码表 | `li_problem_set`、`li_problem_cause`、`li_problem_set_item` | `code`、`desc1/desc2`、`inactive` |
| 位置/职位 | `li_location`、`li_position` | `code`、`desc1/desc2` |
| 编号生成 | `li_generate_number` | `generate_number`+`generate_type`、`client_code`、`mark_void` |
| 移动端 | `li_mobile_device`、`li_mobile_device_enroll`、`li_mobile_config`、`li_mobile_audit_log` | **仅 XML 有，实际 `seitoLicence` 库里没有**（见 2.3） |
| 内部工作 | `li_job_list`（17 字段） | **不是现场工单**，是内部任务表，不要混用 |
| R&D | `li_rnd_job` | 与现场维修无关 |

### 2.3 实际库核对（2026-12-21，已连上 RDS）

目标库确认为 **`seitoLicence`**（`db-pos9-dev-postgre-instance-1...ap-east-1.rds.amazonaws.com:5432`，PostgreSQL 17.9，约 1.7GB）。

| 项 | 实际值 |
|---|---|
| 表 | **276** 张（XML 并集只有 202 张） |
| 视图 | **30** 个（XML 完全没有） |
| 序列 | **116** 个（XML 完全没有） |
| 主键 / 外键 / 唯一 / CHECK | 320 / **311** / 54 / 2 |
| 触发器 | **0**（`pg_trigger` 无非内部触发器） |
| 索引 | 272 |
| 行数（核心表） | `mn_staff` 762、`li_client` 11,980、`li_item` 71,794、`li_client_hardware` 64,879、`li_job_order` 351,839、`li_service_record` 335,615、`li_service_record_problem` 424,544、`li_service_record_part` 41,614、`li_part` 765、`li_model` 1,409 |

**XML 与实际库不一致，必须以实际库为准**：

- XML 有、库里没有（6 张）：`li_mobile_device`、`li_mobile_device_enroll`、`li_mobile_config`、`li_mobile_audit_log`、`li_rnd_job_third_party_sync_log`、`li_rnd_job_third_party_sync_queue`
- 库里有、XML 没有（80 张）：主要是 `mn_*` 人事模块（请假、考勤、公交/地铁、门禁、审批…），以及 `edit_log`、`oper_log`、`li_repair_record` 等历史表
- 字段差异示例：
  - `li_job_order`：XML 42 列，库里只有 **28 列**（XML 多出 `temp_*`、`remark`、`country`、`sr_count`、服务时间等 14 列）
  - `li_service_record`：XML 42 列，库里 37 列（多出 `temp_approval*`、`country` 等 5 列）
  - `li_item`：XML 26 列，库里 25 列（少 `master_serial_num`）
  - `li_client`：XML 105 列，库里 109 列（多 `credit_day`、`credit_remark`、`kwxyz_user`、`warranty_grace_period_code`）

真实 DDL 已导出：**`docs/db/seitoLicence_schema.sql`**（385KB，276 张表 + 视图 + 序列 + 外键 + 索引）。

### 2.4 旧库没有、但 App 需要的东西

| 需求 | 缺口 | 处理 |
|---|---|---|
| P04 距离 / P06 地图与围栏 | `li_client` 无 `lat/lng` | 新增 `li_app_client_geo` |
| P05 出发/到场状态 | `li_job_order` 无 `EN_ROUTE/ON_SITE` | 新增 `li_app_job_staff_status` |
| 转派历史 | 旧表只有 `act_staff` 当前值 | 新增 `li_app_job_reassign_log` |
| P21 签名人姓名/岗位/坐标 | 旧表无 | 新增 `li_app_signature`（图片可放附件表） |
| P23 QR 下载时限 / 发送记录 | 旧表无 | 新增 `li_app_delivery_token`、`li_app_delivery_log` |
| 登录验证码/会话 | 旧表无（`mn_api_user` 是账号密码） | 新增 `li_app_staff_otp`、`li_app_session` |
| 离线幂等 | 旧表无 | 新增 `li_app_sync_op` |
| 推送 token | 旧库无 `li_mobile_device` | 新建 `li_app_push_token` |
| 设备注册 | 旧库无 enroll 表 | 需要时新建 `li_app_device_enroll` |

---

## 3. 总体策略

### 3.1 两个 schema owner

```
Legacy（旧库）          App extension（新表）
├─ mn_staff             ├─ li_app_session
├─ li_client            ├─ li_app_staff_otp
├─ li_item              ├─ li_app_client_geo
├─ li_job_order         ├─ li_app_job_staff_status
├─ li_service_record    ├─ li_app_job_reassign_log
└─ ...                  ├─ li_app_signature
                        ├─ li_app_delivery_token
                        └─ li_app_delivery_log
```

- **旧表**：DDL 归旧软件；新后端只读写数据，**Prisma 不纳入 schema**。
- **新表**：统一 `li_app_` 前缀，Prisma 管理迁移。
- 旧表访问方式二选一：
  - **A（推荐）**：`LegacyDbService` 用 `$queryRaw` + 显式 SQL，行类型手写 interface；
  - **B**：单独的 `prisma/legacy.prisma` 生成第二个 client，只读/写数据，**不跑 migrate**。

### 3.2 API 层

- 所有接口的 DTO 保持现有形状，内部做旧表映射（`job_number` ↔ `jobNo`，`mn_staff.code` ↔ `staffId`）。
- 旧库没有的概念（距离、分类、员工状态）由新表 + 计算补齐。
- Web 继续用同一套接口，但仅调试。

### 3.3 Web 不上生产

- 构建时注入 `VITE_APP_ENV`，生产构建若检测到 `VITE_APP_ENV=production` 直接抛错；
- 或 CI 只允许部署 `dev/staging`；
- 后端也加 `WEB_ORIGIN_ALLOWLIST`，生产不配置 Web 域名。

---

## 4. 分阶段迁移

### Phase 0：准备（必须先完成）

| 事项 | 说明 |
|---|---|
| 拿到真实 DDL | ✅ 已导出 `docs/db/seitoLicence_schema.sql`（276 张表） |
| 确认旧库版本/字符集/时区 | PostgreSQL 17.9；字符集/时区需再查 `show timezone` |
| 备份当前开发库 | `pg_dump seito_licence > backup.sql` |
| 确认旧库账号权限 | 新后端只需目标表的 SELECT/INSERT/UPDATE，**不给 DDL** |
| 冻结当前写路径 | 打 tag；停止对旧库的任何写入 |
| 确认 `li_mobile_*` | 实际库里不存在，App 推送/注册改为新建 `li_app_*` |

**验收**：拿到 DDL，能在本地起一个与旧库一致的库；`psql \dt` 数量与旧库一致。

### Phase 1：接口熔断（第一步）✅ 已完成（2026-12-21）

- 已实现 env：`LEGACY_MODE=true`（默认），白名单只有 `GET /api/health`；`OPTIONS` 与
  `/uploads`、`/static` 静态资源放行。
- 实现位置：`src/common/http/legacy-mode.middleware.ts`，在 `src/app.setup.ts` 里注册，
  位于 `traceIdMiddleware` 之后、全局 Guard 之前，所以未登录也会先拿到 501。
- 错误码：`501000`（`ErrorCode.NOT_IMPLEMENTED`）。
- 恢复某个接口：把路径加进 `ENABLED_PATHS`；整体回滚：`LEGACY_MODE=false`。
- 旧 `prisma/migrations` 与 `seed.sql` 已归档到 `docs/archive/prisma-old/`。
- 全局拦截器/Guard：非白名单路由统一返回：

```json
{ "code": 501000, "message": "Not implemented in legacy mode", "data": null, "traceId": "…", "timestamp": "…" }
```

- 白名单：
  - `GET /api`
  - `GET /api/health`
  - `POST /api/auth/otp/send`、`POST /api/auth/otp/verify`、`POST /api/auth/logout`
  - `GET /api/db/*`（仅开发环境）
- 不删除业务代码，只关开关；后续按 Phase 3/5 逐个放开。
- 需要新增错误码 `501000`（契约 §1.2 补一行）。

**验收**：`/api/jobs`、`/api/clients` 等全部 501；登录、健康检查正常；日志有 traceId。

### Phase 2：换库（第二步）

> 注意：**不要在旧库上 DROP**。

1. 新建开发库：`createdb seito_licence_legacy`
2. 导入旧库 DDL + 必要基础数据（或整库备份）
3. 修改 `.env` 指向新库
4. 删除/重建**开发库里**当前 Prisma 表（20 张），只保留/重建 `li_app_*`
5. Prisma 迁移只管理 `li_app_*`；旧表用 baseline 标记为「不由 Prisma 管理」

**验收**：

- `\dt` = 旧库表 + `li_app_*`
- 旧桌面软件连接同一库可正常建单/改单
- `npx prisma migrate status` 只关心 `li_app_*`

### Phase 3：重新接线（读）

按依赖顺序实现只读接口：

| 顺序 | 接口 | 旧表 |
|---|---|---|
| 1 | `GET /clients`、`GET /clients/{code}` | `li_client`（`type` 区分客户/门店） |
| 2 | `GET /shops`、`GET /shops/{code}` | `li_client`（`office_code`） |
| 3 | `GET /shops/{code}/hardware` | `li_client_hardware` + `li_item` + `li_model` |
| 4 | `GET /hardware/by-sn/{sn}` | `li_item` + `li_client_hardware` + `li_service_record_problem` |
| 5 | `GET /models`、`GET /models/{code}/parts` | `li_model` + `li_part_item` |
| 6 | `GET /parts` | `li_part` |
| 7 | `GET /jobs`、`GET /jobs/{id}` | `li_job_order` + `li_job_order_item` |
| 8 | `GET /shops/{code}/records`、`GET /records/{srNo}` | `li_service_record` + `problem` + `part` + `attachment` |
| 9 | `GET /staff` | `mn_staff` + `li_position` |

映射要点：

- `job_number` 直接作为对外的 `jobNo`；`jobId` 可以等于 `job_number`（不再维护双编号）。
- `sr_number` 作为 `srNo`；`char(8)` 可能含空格，读取时 `trim()`。
- 客户/门店：`li_client.type` 决定是客户还是门店；门店的 `office_code` 指向客户 `code`。
- 设备：`li_item.serial_num` 是 SN；`li_client_hardware` 提供位置/保修/归属。
- 员工：`mn_staff.code` 是工号；`post` 通过 `li_position` 转职位名。
- 问题字段：`problem_set` / `problem_cause` 是代码，需联表取 `desc1/desc2`；`remark` 才是自由文本。

**验收**：App/Web 只读页面与旧软件显示一致（抽 10 条对比）。

### Phase 4：新增关联表（第三步）

统一 `li_app_` 前缀，主键/外键类型与旧表一致（`char(7)`、`char(6)`、`char(8)`、`char(10)`）。

| 表 | 关键列 | 关联 |
|---|---|---|
| `li_app_session` | `token` PK、`staff_code char(7)`、`expires_at`、`revoked_at`、`created_at` | → `mn_staff.code` |
| `li_app_staff_otp` | `staff_code` PK、`code_hash`、`expires_at`、`attempts`、`used_at` | → `mn_staff.code` |
| `li_app_client_geo` | `client_code` PK、`lat`、`lng`、`updated_by`、`updated_at` | → `li_client.code` |
| `li_app_job_staff_status` | `job_number` PK、`staff_code`、`status`、`departed_at`、`arrived_at`、`arrived_lat/lng`、`updated_at` | → `li_job_order.job_number` |
| `li_app_job_reassign_log` | `id`、`job_number`、`from_staff`、`to_staff`、`by_staff`、`created_at` | → `li_job_order`、`mn_staff` |
| `li_app_signature` | `sr_number` PK、`signer_name`、`signer_role`、`image_url`、`signed_at`、`lat`、`lng`、`accuracy` | → `li_service_record.sr_number` |
| `li_app_delivery_token` | `token` PK、`sr_number`、`expires_at`、`used_at`、`created_at` | → `li_service_record` |
| `li_app_delivery_log` | `id`、`sr_number`、`channel`、`target`、`sent_by`、`sent_at`、`result` | → `li_service_record` |
| `li_app_sync_op` | `op_id` PK、`type`、`payload_hash`、`result_code`、`created_at` | 无 |

复用而非新建：

- 推送：`li_mobile_device.fcm_token`（按 `staff_code`）
- 设备注册：`li_mobile_device_enroll`
- 移动端配置/审计：`li_mobile_config`、`li_mobile_audit_log`

**验收**：新表建好，旧表零变更（`pg_dump --schema-only` diff 为空）。

### Phase 5：写入路径（逐个放开 501）

| 功能 | 写入 |
|---|---|
| 建单 | `INSERT li_job_order`，编号走 `li_generate_number` |
| 改单/转派 | `UPDATE li_job_order.act_staff` 等；转派写 `li_app_job_reassign_log` |
| 出发/到场 | 写 `li_app_job_staff_status`（旧表不动） |
| 维修单提交 | `li_service_record` + `li_service_record_problem` + `_part` + `_attachment` + `onloan_*`；SR 号走 `li_generate_number` |
| 签名 | `li_app_signature` + 附件表 |
| 交付 | `li_app_delivery_token` / `li_app_delivery_log` |
| 推送 | 复用 `li_mobile_device` + FCM |

写入注意：

- 事务边界：主表 + 子表 + 编号生成必须在同一事务；
- 旧软件可能同时改同一张单：用 `UPDATE ... WHERE job_number=? AND act_staff=?` 之类的乐观校验，冲突返回 409；
- 旧表可能有触发器/审计，先在测试库验证；
- 时间统一按 HKT 解释，写入 `timestamp` 前确认旧软件的时区约定。

**验收**：新后端建的单，旧软件能打开、能继续编辑；旧软件建的单，App 能读。

---

## 5. 当前表 → 旧表映射（草案）

| 当前 Prisma 模型 | 迁移去向 |
|---|---|
| `Staff` | `mn_staff`（`code`、`name1/name2`、`email`、`post`） |
| `StaffOtp` / `Session` | 新建 `li_app_staff_otp` / `li_app_session` |
| `Chain` | `li_client_chain` 或 `li_client.chain_code` |
| `Client` | `li_client`（`type` 客户） |
| `Shop` | `li_client`（`type` 门店，`office_code` 指客户） |
| `EquipmentType` | `li_equipment_type` |
| `Model` | `li_model` |
| `Device` | `li_item` + `li_client_hardware` |
| `Job` | `li_job_order` |
| `ServiceRecord` | `li_service_record` |
| `SrDetail` | `li_service_record` 字段 + `li_app_signature` |
| `ServiceRecordDevice` | `li_service_record_problem` |
| `ServiceRecordPart` | `li_service_record_part` |
| `ServiceRecordPhoto` | `li_service_record_attachment` |
| `ServiceRecordFee` | `li_service_record.charge_amt` / `dn_amt`（或新表） |
| `ServiceRecordLoan` | `li_service_record_onloan_lend/ret` |
| `Part` | `li_part` |
| `PartModel` | `li_part_item` |
| `SyncOp` | `li_app_sync_op` |

---

## 6. 开放问题（需要拍板）

1. ~~DDL 来源~~：已导出 `docs/db/seitoLicence_schema.sql`；**XML 与库不一致时以库为准**。
2. **目标库**：确认为 `seitoLicence`；新后端是**直连这个库**，还是连一份副本？
3. **编号**：`job_number char(10)`、`sr_number char(8)` 的生成规则是否统一走 `li_generate_number`？现有 `li_job_seq`/`li_sr_seq` 要废弃。
4. **客户/门店**：确认 `li_client.type` 的取值（客户/门店/办公室）和 `office_code` 语义。
5. **MA 判定**：用 `warranty_start_date/end_date`、`stop_service` 还是 `warranty_type`？
6. **坐标**：`li_app_client_geo` 的数据由谁维护（后台工具/一次性导入/App 首次到场采集）？
7. **问题字段**：App 是否接受「选代码 + 备注」，还是必须自由文本？这决定是否要额外映射表。
8. **签名**：旧软件是否已有签名图/签署人字段？没有就新建 `li_app_signature`。
9. **`li_mobile_*`**：是否已被旧软件或其他系统使用？能否复用？
10. **02:00 强制登出**：仍按 PRD 做吗？做的话逻辑放 `li_app_session`（按 HKT 日切）。
11. **Web 禁生产**：用构建期报错、CI 限制，还是后端 Origin 白名单？
12. **旧库权限**：新后端账号是否只给目标表的 DML 权限（推荐），还是整库权限？

---

## 7. 回滚策略

- Phase 1：`API_MODE=current` 即可恢复原接口。
- Phase 2：保留当前库备份 + `.env` 回滚；旧库始终不动。
- Phase 3–5：按接口开关逐个回退（501 ↔ 实现）。
- 任何阶段都不执行 `DROP` 旧表；只在新开发库里重建。

---

## 8. 下一步（建议顺序）

1. 用 `docs/db/seitoLicence_schema.sql` 在本地建 `seito_licence_legacy`，确认与 RDS 一致。
2. 写 `li_app_*` 的 Prisma schema（只含新表），生成迁移。
3. 实现 Phase 1 的 501 开关 + 错误码 `501000`。
4. 起一个 `seito_licence_legacy` 开发库，导入旧库，验证旧软件可写。
5. 按 Phase 3 顺序接只读接口，每接一个放开一个 501。
