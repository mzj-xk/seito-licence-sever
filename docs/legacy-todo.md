# Legacy 迁移遗留事项

> 从 `migration-legacy-db.md`（2026-12-21 方案，已删除）抽取的**未完结**内容。
> 迁移本身已执行完：后端直连 `seito_licence_legacy`，业务读接口走 `$queryRaw`，
> 已建 `li_app_otp` / `li_app_session` / `li_app_job_staff_status` / `li_app_shop_location` / `li_app_device_token` / `li_app_per_call_charge_rate`（收费标准见 `docs/per-call-charge-rate.md`）/ `li_app_sr_fee` / `li_app_signature` / `li_app_job_draft` / `li_app_sr_delivery_token`（客户扫码下载 JPG）/ `li_app_sr_document`（电子工单 JPG 记录；渲染器 SVG+sharp，`POST /api/records/{srNo}/document` 生成）。
> 旧库权威结构看 `docs/db/seitoLicence_schema.sql`（276 张表真实 DDL）+ `seitoLicence_schema.md`。

## 1. 生效中的约定

- **不修改旧表结构**：不加列、不改类型/长度/约束/索引；新功能只能新增表，FK 关联旧表主键
- 新表统一 **`li_app_` 前缀**，由 Prisma 管理迁移；旧表 DDL 归旧软件/供应商，不进 `schema.prisma`
- 旧桌面软件是主要写入方；新后端的写入必须遵守旧表语义与编号规则
- Web 仅开发调试不上生产（App-only 接口已用 `403100` 拦浏览器 `Origin`）
- `li_app_*` 表的主键/外键类型跟旧表：工号 `char(7)`、客户/门店 `char(6)`、SR `char(8)`、工单 `char(10)`

## 2. 待建的 `li_app_*` 表

| 表 | 用途 | 关键列 | 关联 |
|---|---|---|---|
| `li_app_job_reassign_log` | 转派历史（旧表只有 `act_staff` 当前值） | `id`、`job_number`、`from_staff`、`to_staff`、`by_staff`、`created_at` | `li_job_order`、`mn_staff` |
| `li_app_delivery_log` | 交付发送记录（WhatsApp / Email 发送，**暂不做**） | `id`、`sr_number`、`channel`、`target`、`sent_by`、`sent_at`、`result` | `li_service_record` |
| `li_app_sync_op` | 离线幂等（`/sync/batch` 已移除，是否恢复待定） | `op_id` PK、`type`、`payload_hash`、`result_code`、`created_at` | 无 |

`li_app_sr_fee`（特别费用，已建）：`id`(uuid)、`srNo`、`type`、`price`、`currency`（CNY/HKD，默认 HKD）、`remark`、`createdAt`；整单维度，FK → `li_service_record.sr_number`。
`type` 枚举（对应 PRD 五个类别）：`NON_MA_CLIENT`（非保養客戶費用）/ `NON_MA_TIME`（非保養時間費用）/ `TRANSPORT`（運輸費）/ `LOAN`（借機費）/ `OTHER`（其他）。

`li_app_signature`（客户签名，已建）：`srNo` PK（一 SR 一条）、`signerName`、`signerRole`、`imageUrl`（`/uploads/...`）、`staffCode`、`lat`/`lng`（审计，与 arrivedLat/Lng 同口径）、`signedAt`（客户签名时间）、`createdAt`（服务端收到）。校验过程不入库。

## 3. 写入路径注意点

- **维修单提交**：`li_service_record` + `li_service_record_problem` + `_part` + `_attachment` + `onloan_*` 必须在**同一事务**，SR 号走 `li_generate_number`
- **并发**：旧桌面软件可能同时改同一张单，写旧表用乐观校验（`UPDATE ... WHERE job_number=? AND act_staff=?`），冲突返回 `409`
- **编号**：`job_number char(10)`、`sr_number char(8)` 的生成走 `li_generate_number`（`generate_number` + `generate_type` + `client_code` + `mark_void`）；旧的 `li_job_seq`/`li_sr_seq` 已废弃
- **时间**：统一按 HKT 解释，写入 timestamp 前先确认旧软件的时区约定
- **问题字段**：旧库是「代码 + 备注」（`li_problem_set`/`li_problem_cause`/`li_problem_set_item` 联表取 `desc1/desc2`），`remark` 才是自由文本——SR 提交接口要按这个建模
- `sr_number`/`job_number` 等 `char` 字段读出记得 `trim()`

## 4. 未决问题（需要拍板）

1. **编号**：`li_generate_number` 的生成规则细节（`generate_type` 取值、client_code 语义）——直接看旧软件代码或实测
2. **MA 判定**：用 `warranty_start_date/end_date`、`stop_service` 还是 `warranty_type`？
3. **问题字段**：App 端「选代码 + 备注」能否满足（见上），还是仍要自由文本映射
4. ~~签名~~：`li_app_signature` 已建；待 `record.submit` 时与 SR 同事务写入
5. ~~02:00 强制登出~~：已实现——登录时 `expiresAt` 设为下一个 HKT 02:00，`SessionGuard` 拦截跨截点的旧会话，启动任务把存量会话压缩到截点
6. **生产库**：本地 `seito_licence_legacy` 是 RDS `seitoLicence` 的副本；上线时新后端是直连还是给只读副本，账号权限建议只授目标表 DML
7. **`/sync/batch`**：已移除，离线队列现在逐条重放直连接口；`li_app_sync_op` 建不建取决于是否恢复 batch
8. **`li_mobile_*`**：XML 有、真实库没有，已确认不復用——推送走了 `li_app_device_token` + FCM
