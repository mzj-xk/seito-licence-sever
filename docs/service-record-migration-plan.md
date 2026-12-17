# 维修单重构方案：目录表 + SR 单 + 子表

> 状态：**已实施**（迁移 `20261217094423_service_record_catalog`，2026-12-17）。
> 实施偏差：`li_service_record.staffId` 改为必填（保持 `by-sn` 响应不变）；采用方案 A（重建 + 重跑 seed）；`li_rm` 未建。
> 依据：真实纸质 SR 单（Ref `SR 248986`、Job No `2609-01517`）、PRD `docs/tracy-12-15.md` P08–P26、现有 56 条种子数据。
> 实施前先读本文件，再动 `schema.prisma`。

## 1. 目标

1. `li_service_record` 只做「**单据 ↔ 门店**」的目录，不放 SR/RM 各自的业务字段。
2. `li_sr` 存所有现场维修单（纸质 SR 单的字段 + App 的签署/意见调查/办公室字段）。
3. `li_rm` 暂不建，等 RM 样单。
4. 机器、借机、零件、相片、费用各一张子表，都挂在目录表的单号下。
5. Problem/Solution **两级都留**：
   - 单级：`li_sr.problem` / `li_sr.solution`（纸质单/JPG/签名用）
   - 设备级：机器行的 `problem` / `problemSet` / `problemCause` / `solution` / `problemRemark`（App P18 用）

## 2. 目标表结构

### 2.1 `li_service_record`（目录）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `recordNo` | `VARCHAR(16)` PK | 单号，如 `SR248986` / `RM300001` |
| `type` | `RecordType` | `SR` / `RM` |
| `shopCode` | `VARCHAR(32)`? | 门店 |
| `clientCode` | `VARCHAR(32)`? | 客户快照 |
| `jobId` | `TEXT`? | 对应 call（纸质单 Job No） |
| `staffId` | `TEXT`? | 处理工程师 |
| `createdAt` / `updatedAt` | `TIMESTAMP(3)` | |

索引：`jobId`、`staffId`、`(shopCode, type, createdAt)`。外键：`jobId → li_job`（SetNull）、`staffId → li_staff`（RESTRICT）。

### 2.2 `li_sr`（SR 单，1:1 目录）

| 字段 | 类型 | 来源 |
| --- | --- | --- |
| `recordNo` | `VARCHAR(16)` PK/FK | 目录 |
| `serviceDate` | `DATE`? | 纸质单「日期」 |
| `arrivalAt` / `departureAt` | `TIMESTAMP(3)`? | 到達 / 離開 |
| `problem` / `solution` | `TEXT`? | 单级壞機問題 / 解決方案 |
| `deliveryNoteNo` | `VARCHAR(50)`? | 送貨單號 |
| `paymentMethod` | `PaymentMethod` | 支票 / 现金 / 未收款 |
| `paymentReceived` | `BOOLEAN` | 款項已收 |
| `totalAmount` | `DECIMAL(12,2)` | 合計（含零件/人工） |
| `partsReturned` | `BOOLEAN` | 壞零件已退回客戶 |
| `signerName` / `signerRole` | `VARCHAR(100)`? | App P21 |
| `signatureUrl` | `VARCHAR(500)`? | 签名图 |
| `signedAt` / `signLat` / `signLng` | | 签署时间与 GPS |
| `surveyStaffPerformance` / `surveyStaffAttitude` | `INT`? | 意见调查 1–5 |
| `surveyContactName` / `surveyContactTel` | `VARCHAR(100)`? | 请与我联络 |
| `surveyComments` | `TEXT`? | 客户意见 |
| `handledBy` / `inputBy` / `checkedBy` / `reviewedBy` | `VARCHAR(32)`? | 办公室专用（staffId 或姓名，见 §9） |
| `createdAt` / `updatedAt` | | |

外键：`recordNo → li_service_record`（Cascade）。

### 2.3 `li_service_record_device`（机器行）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | `TEXT` PK (cuid) | 供零件/相片/借机可选绑定 |
| `recordNo` | `VARCHAR(16)` | 所属单据 |
| `ownership` | `RecordDeviceOwnership` | `SEITO` 世通機器 / `CUSTOMER` 客戶機器 |
| `action` | `RecordDeviceAction` | 客户机器：`COLLECTED` 收取維修 / `RETURNED` 退回 / `NONE` |
| `modelNo` | `VARCHAR(16)`? | 型号快照 |
| `serialNo` | `VARCHAR(100)` | SN |
| `position` | `VARCHAR(100)`? | 位置 |
| `equipmentNo` | `VARCHAR(50)`? | 世通編號 |
| `inhouseNo` | `VARCHAR(50)`? | 硬件編號 |
| `remark` | `TEXT`? | 纸质单备注列 |
| `problem` / `problemSet` / `problemCause` / `solution` / `problemRemark` | | App P18 的 5 个字段 |
| `status` | `RecordDeviceStatus` | 已完成 / 未完成 |
| `line` | `INT` | 排序 |
| `createdAt` | | |

索引：`recordNo`、`serialNo`。

### 2.4 `li_service_record_loan`（借机表，单独一张）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | `TEXT` PK | |
| `recordNo` | `VARCHAR(16)` | 所属单据 |
| `deviceId` | `TEXT`? | 关联机器行（可空） |
| `deviceSn` | `VARCHAR(100)`? | 借机 SN 快照 |
| `action` | `LoanAction` | `LOAN_OUT` 借機 / `COLLECT` 收回 / `REPLACE` 替換 |
| `targetSn` | `VARCHAR(100)`? | 替换时的新 SN |
| `remark` | `TEXT`? | |
| `createdAt` | | |

### 2.5 `li_service_record_part`（零件/收费行）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | `TEXT` PK | |
| `recordNo` | `VARCHAR(16)` | |
| `deviceId` | `TEXT`? | **可选**绑定到机器行 |
| `partsName` | `VARCHAR(200)` | 零件名称快照 |
| `partCode` | `VARCHAR(16)`? | 关联 `li_part`（可空） |
| `modelNo` / `serialNo` | | 纸质单的两列 |
| `qty` | `INT` | |
| `unitPrice` / `amount` | `DECIMAL(12,2)` | |
| `category` | `PartCategory` | 零件 / 消耗品 / 人工 |
| `createdAt` | | |

### 2.6 `li_service_record_photo`

`id`、`recordNo`、`deviceId?`、`category`（MACHINE / BEFORE / AFTER / REMARK）、`url`、`createdAt`。

### 2.7 `li_service_record_fee`（App 特别费用）

`id`、`recordNo`、`type`（NON_MA_CLIENT / NON_MA_TIME / TRANSPORT / LOAN / OTHER）、`amount`、`currency`、`remark`、`createdAt`。

### 2.8 枚举

```prisma
enum RecordType { SR RM }                       // 已有
enum RecordDeviceOwnership { SEITO CUSTOMER }   // 新
enum RecordDeviceAction { NONE COLLECTED RETURNED } // 新
enum RecordDeviceStatus { COMPLETED INCOMPLETE } // 已有
enum RecordPhotoCategory { MACHINE BEFORE AFTER REMARK } // 已有
enum LoanAction { LOAN_OUT COLLECT REPLACE }     // 改：原 COLLECT/REPAIR/REPLACE
enum FeeType { NON_MA_CLIENT NON_MA_TIME TRANSPORT LOAN OTHER } // 已有
enum PaymentMethod { CHEQUE CASH NONE }          // 新
enum PartCategory { PART CONSUMABLE LABOUR }     // 新
```

`li_rm` 字段待定（见 §9），本次不建表。

## 3. 纸质单字段对照

| 纸质单区块 | 目标位置 |
| --- | --- |
| Ref / Job No / Client / District / Date | 目录（recordNo/type/clientCode/jobId）+ `li_sr.serviceDate`；District 见 §9 |
| Arrival / Departure | `li_sr.arrivalAt` / `departureAt` |
| 世通機器（Model/Serial/Position/Equipment No.，On-Loan / Returned） | 机器行（ownership=SEITO）+ 借机表 |
| 客戶機器（Model/Serial/Position/Inhouse No./Remark，Collected / Returned） | 机器行（ownership=CUSTOMER，action） |
| Delivery Note No. / Cheque / Cash / 已收款 | `li_sr.deliveryNoteNo` / `paymentMethod` / `paymentReceived` |
| Problem(s) / Solution(s) | `li_sr.problem` / `solution`（单级） |
| Parts 表（Name/Model/Serial/Qty/Unit Price/Amount） | `li_service_record_part` |
| Total 合計 | `li_sr.totalAmount`（或由零件行汇总） |
| 壞零件已退回客戶 / 客戶簽署 | `li_sr.partsReturned` / `signerName` / `signatureUrl` / `signedAt` |
| Customer Survey（评分/联络/意见/签章） | `li_sr.survey*` |
| For Office Use Only（Handled/Input/Checked/Reviewed） | `li_sr.handledBy/inputBy/checkedBy/reviewedBy` |

## 4. 现有结构 → 目标结构

当前（提交 `0292728`）：

- `li_service_record`：单头（`srNo`、`type`、`jobId`、`shopCode`、`clientCode`、`staffId`、`arrivedAt`、`leftAt`、`deliveryNoteNo`、签署字段、`createdAt`、`updatedAt`）
- `li_service_record_device`：`(srNo, deviceSn)` 主键，含 5 个问题字段 + `modelCode`/`equipmentStatus`/`status`
- `li_service_record_part`：`(srNo, deviceSn, partCode)` 主键，`qty`、`price`
- `li_service_record_photo` / `_loan` / `_fee`
- 数据量：56 张 SR、56 台机器行、1 个零件、2 笔费用、0 相片、0 借机

迁移映射：

| 旧 | 新 |
| --- | --- |
| `li_service_record` 单头 | 目录表 + `li_sr`（`arrivedAt→arrivalAt`、`leftAt→departureAt`，`serviceDate = leftAt::date`） |
| 旧设备行 | 新机器行（`ownership=CUSTOMER`、`action=NONE`、`line` 按 `deviceSn` 排序） |
| 旧零件行 | 新零件行（`deviceId` 按 `recordNo + serialNo` 关联，`partCode` 保留） |
| 旧费用行 | 新费用行（按 `recordNo`） |
| 旧相片/借机 | 直接按 `recordNo` 复制（当前 0 行） |

单级 `problem/solution` 回填建议：由设备行聚合，例如
`string_agg(DISTINCT problem, '；')`、`string_agg(DISTINCT solution, '；')`。

## 5. 数据迁移

> 两种做法，二选一。**执行前先 `pg_dump` 备份**；确认库里没有种子以外的数据。

### 方案 A（推荐，开发库）：重建 + 重跑 seed

1. `pg_dump` 备份。
2. 按目标结构改 `schema.prisma`。
3. `npx prisma migrate dev --create-only --name service_record_catalog`，把生成的 SQL 改成「先 `DROP TABLE` 旧子表/旧单头，再 `CREATE` 新表」。
4. `npm run db:migrate` → `npm run db:generate`。
5. 重写 `prisma/seed.sql`（见 §6），`npm run db:seed`。
6. 校验 `npx prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --script` 输出 `-- This is an empty migration.`。

优点：SQL 简单、schema 与迁移一定一致；缺点：丢旧表数据（开发库只有种子，可接受）。

### 方案 B（保数据）：rename → 新建 → 复制 → 删旧

注意：直接 `RENAME` 旧表会保留索引/约束名，新建同名表会冲突。顺序：

```sql
ALTER TABLE "li_service_record_device" RENAME TO "li_service_record_device_old";
ALTER TABLE "li_service_record_part"   RENAME TO "li_service_record_part_old";
ALTER TABLE "li_service_record_photo"  RENAME TO "li_service_record_photo_old";
ALTER TABLE "li_service_record_loan"   RENAME TO "li_service_record_loan_old";
ALTER TABLE "li_service_record_fee"    RENAME TO "li_service_record_fee_old";
ALTER TABLE "li_service_record"        RENAME TO "li_service_record_old";
-- 旧表上的索引/约束也要改名，避免新表同名冲突（pkey、_idx、_fkey 逐个 RENAME）

-- 建新表（li_service_record 目录、li_sr、_device、_part、_photo、_loan、_fee）
-- 复制：
INSERT INTO "li_service_record" ("recordNo","type","shopCode","clientCode","jobId","staffId","createdAt","updatedAt")
SELECT "srNo","type","shopCode","clientCode","jobId","staffId","createdAt","updatedAt" FROM "li_service_record_old";

INSERT INTO "li_sr" ("recordNo","serviceDate","arrivalAt","departureAt","deliveryNoteNo","signerName","signerRole","signatureUrl","signedAt","signLat","signLng")
SELECT "srNo", "leftAt"::date, "arrivedAt", "leftAt", "deliveryNoteNo", "signerName", "signerRole", "signatureUrl", "signedAt", "signLat", "signLng"
FROM "li_service_record_old";

INSERT INTO "li_sr" ("recordNo","problem","solution")
SELECT r."srNo",
       string_agg(DISTINCT d."problem", '；'),
       string_agg(DISTINCT d."solution", '；')
FROM "li_service_record_old" r JOIN "li_service_record_device_old" d ON d."srNo" = r."srNo"
GROUP BY r."srNo"
ON CONFLICT ("recordNo") DO UPDATE SET "problem" = EXCLUDED."problem", "solution" = EXCLUDED."solution";

INSERT INTO "li_service_record_device" ("id","recordNo","ownership","action","modelNo","serialNo","position","problem","problemSet","problemCause","solution","problemRemark","status","line","createdAt")
SELECT gen_random_uuid()::text, "srNo", 'CUSTOMER', 'NONE', "modelCode", "deviceSn", NULL,
       "problem", "problemSet", "problemCause", "solution", "remark", "status",
       row_number() OVER (PARTITION BY "srNo" ORDER BY "deviceSn"), "createdAt"
FROM "li_service_record_device_old";

-- 零件：deviceId 按 recordNo + serialNo 关联新机器行
-- 费用：按 recordNo 复制；相片/借机当前 0 行

DROP TABLE "li_service_record_part_old", "li_service_record_photo_old", "li_service_record_loan_old",
           "li_service_record_fee_old", "li_service_record_device_old", "li_service_record_old";
```

复制完成后同样跑 `migrate diff` 校验。

## 6. seed.sql 重写要点

- 保留现有 56 张 SR 号段（`SR300001`–`SR300056`）与每台设备 8 条记录的演示效果。
- 每张 SR 写三处：目录表、`li_sr`、机器行。
- 设备映射固定（`PP975500W003260043` → 1 …），SR 号 = `300021 + (设备序号-1)*5 + 序号`，避免增删设备导致号段漂移。
- 演示数据：
  - `SR300001`：送貨單 `DN300001`、签署人、2 笔费用（TRANSPORT / LOAN）、1 个零件（PART-003）
  - 意见调查：给 1–2 张单填评分/联络人/意见
  - 办公室字段：给 1–2 张单填 Handled/Input/Checked/Reviewed
- 全部用 `ON CONFLICT ... DO UPDATE` 保持幂等。

## 7. 代码改动清单

1. `prisma/schema.prisma`：按 §2 重写 `ServiceRecord`，新增 `SrDetail`（`li_sr`），改设备/借机/零件/相片/费用模型与枚举；`Device` 不挂 `records`。
2. `prisma/seed.sql`：按 §6 重写。
3. `src/modules/hardware/hardware.service.ts`：
   - `by-sn` 查 `li_service_record_device`（`serialNo = sn`）→ 关联目录 + `li_sr`
   - 仍按 `li_sr.departureAt` 倒序取 5 条；响应字段不变（`repairedAt = departureAt ?? createdAt`）
   - `records` 的 `problem` 等仍取机器行 5 字段
4. `src/modules/hardware/hardware.service.spec.ts`：mock 改为新的嵌套查询。
5. 文档：`docs/HANDOFF.md`（迁移列表、已实现表）、`docs/api-reference.md`（记录来源说明）。
6. 以后新增接口（不在本次范围）：`/records/{recordNo}`、`/shops/{shopCode}/records`、`record.submit`、`/records/{recordNo}/jpg|qr|send`。

## 8. 验收

- `npm run db:migrate` 成功；`migrate diff` 输出空
- `npm run db:seed` 幂等（连跑两次行数不变）
- `GET /api/hardware/by-sn/{sn}` 返回 5 条、按离场时间倒序、字段与现在一致
- 多设备单：一张 SR 两台设备，两个 SN 的历史里都能看到同一个 `recordNo`
- `npm run lint`、`npm test`、`npm run build` 全绿

## 9. 待定

1. **RM 单**：等用户提供 RM 样单后再建 `li_rm`；目录表的 `type` 已预留。
2. **District 地區**：纸质单有，但门店表没有该字段。可加到 `li_shop`，或暂不入库。
3. **办公室字段类型**：`handledBy` 等用 `staffId`（外键）还是自由文本（可能是不在职的人名）。
4. **SR 号规则**：种子里是 `SR300001`，真实单是 `SR248986`；生成规则（发号器）未定。
5. **Total 合計**：存 `li_sr.totalAmount` 快照，还是每次由零件行汇总。
6. **借机表与机器行的分工**：当前约定「借机/收回/替换」走借机表，客户机器的「收取維修/退回」走机器行 `action`。

## 10. 工作量与 token 估算

- 规模：比上一轮「SR 单头 + 设备行」大约 **1.5–2 倍**（7 张表 + 枚举 + 数据迁移 + seed 重写 + by-sn 适配 + 测试/文档）。
- 预计工具调用：30–45 次；token：**60k–100k**（上一轮约 30–50k）。
- 建议：新开一个会话，把本文件作为唯一依据；先做方案 A，跑通后再补 seed 演示数据。
