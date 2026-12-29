# `record.submit` 契约草案（App 一次提交 + 生成电子维修单）

> 状态：已实现（`POST /api/records/submit`）。
> 关联：PRD §6.1–6.4、`docs/app-api-guide.md` §7.6/§7.7。

## 1. 端点与传输

```
POST /api/records/submit
Authorization: Bearer <token>
Content-Type: multipart/form-data
```

一次请求完成：提交维修记录 + 签名/照片 + 生成电子维修单 JPG，**不再单独调用 `POST /api/uploads`**。

| multipart 字段 | 类型 | 说明 |
| --- | --- | --- |
| `payload` | text（JSON 字符串） | 维修记录主体，见 §3 |
| `signature` | file（必填） | 客户签名 PNG/JPEG，≤5MB |
| `photos` | file × 0..20 | 维修照片，**文件名 = `photoId`**（如 `ph-m1.jpg`），单张 ≤5MB |

限制：`payload` ≤ 512KB；单文件 ≤ 5MB；照片 ≤ 20 张；请求总量 ≤ 50MB。

## 2. 幂等

- `payload.submissionId`（UUID v4）必填，作为幂等键；**由 App 生成**，随草稿持久化，重试必须复用同一个
- 已存在相同 `submissionId` 且 payload 一致 → 直接返回上次结果（200），不重复写库、不重复生成 SR
- 相同 `submissionId` 但 payload 不同 → `409` + `409100`
- 建议落点：`li_app_sr_document` 加一列 `submissionId`（唯一），不新建表

## 3. payload 结构

```jsonc
{
  "submissionId": "8f0d5b0e-…",          // 必填，幂等键：App 生成的 UUID v4
  "jobNo": "2612-01017",                 // 必填，旧库 job_number（jobId 可传但以 jobNo 为准）
  "startedAt": "2026-12-23T09:12:33+08:00",   // 必填，到场/开始时间
  "submittedAt": "2026-12-23T11:47:05+08:00", // 必填，提交时间
  "submitLocation": { "lat": 22.2989, "lng": 114.1723, "coordSystem": "WGS84" }, // 必填
  "deliveryNoteNo": "DN-2026-0042",      // 可选
  "total": 230.0,                        // 必填，App 算好的整单总金额（RMB）
  "hardwares": [
    {
      "localId": "hw-8f3a1c2e",          // 必填，App 本地标识
      "sn": "PP975500W003260043",        // 必填
      "modelNo": "PP-9755W",             // 可选，型号代码
      "name": "輕觸電腦",                 // 可选，型号名称（存 li_app_sr_device.name，JPG 暂不显示）
      "ownership": "customer",           // customer | seito
      "finished": true,
      "photos": {                        // remoteId 不再需要，文件随 multipart 上传
        "machine": [{ "photoId": "ph-m1" }],
        "before":  [{ "photoId": "ph-b1" }],
        "after":   [{ "photoId": "ph-a1" }, { "photoId": "ph-a2" }],
        "note":    []
      },
      "problem": "開機無顯示，電源燈不亮",   // 问题描述
      "problemSet": "電源問題",            // 问题分类
      "problemCause": "電源板電容老化",     // 问题原因
      "solution": "更換電源板，重新測試正常", // 存 li_app_sr_device，JPG 显示
      "remark": "客戶要求加急處理",         // 备注（JPG 显示）
      "note": "機身有明顯刮痕（備註相片）",   // 备注文字，与 remark 分开存（见 §8.4）
      "parts": [
        { "partNo": "PWR-BD-9755", "nameZh": "電源板", "nameEn": "Power Board", "qty": 1 }
      ],
      "lends": [                        // PRD 未要求日期/备注：只写旧表 model/sn，其余丢弃
        {
          "lendId": "lend-5e21",
          "lentAt": "2026-12-23T10:05:00+08:00",
          "expectedReturnAt": "2027-01-06T18:00:00+08:00",
          "returnedAt": null,
          "note": "借予客戶臨時替用"
        }
      ]
    }
  ],
  "fees": [
    { "feeId": "fee-01", "category": "transport", "amount": 150.0 },
    { "feeId": "fee-02", "category": "misc", "amount": 80.0 }
  ],
  "collectedCustomerHardware": [              // 收回客人機器（PRD 5.7），写旧表 inhouse_col
    { "modelNo": "I1139", "sn": "CUST-SN-001", "note": "客機取回維修" }
  ],
  "signature": { "signeeName": "陳大文", "signeeRole": "店長" } // 图片在 multipart 的 signature 字段
}
```

### 校验要点

| 字段 | 规则 |
| --- | --- |
| `submissionId` | UUID，必填 |
| `jobNo` | 必填；工单存在（否则 `404` + `404100`）；必须 `OPEN`（否则 `403` + `403102`） |
| `staffCode` | **不接受**，服务端用 token 里的工号（防止冒用） |
| `startedAt` / `submittedAt` | ISO-8601，必填；写入旧库时转香港 wall clock |
| `submitLocation` | 必填；按门店 100m 围栏校验（`403` + `403101`，复用现有 geofence） |
| `total` | 必填，≥0；写入 `li_service_record.charge_amt` |
| `hardwares` | 至少 1 条；`sn` 必填；`modelNo` 必须在 `li_model`（旧表外键）；`parts[].partNo` 必须在 `li_part`、`qty` ≥1 |
| `collectedCustomerHardware` | 可选；每台 `sn` 必填；`modelNo` 必须在 `li_model` |
| `fees[].category` | 枚举：`non_ma_client` / `non_ma_time` / `transport` / `loan` / `misc`（→ `OTHER`） |
| `signature` | `signeeName` / `signeeRole` 必填；文件必填 |

## 4. 服务端写入映射

> 原则：PRD 未要求的字段**优先写旧表**；旧表没有落点、且 PRD 明确要求的（如 Solution、照片），才放进 `li_app_*`；不轻易新增表。

| 数据 | 落点 |
| --- | --- |
| SR 头 | `li_service_record`：`sr_number`（生成，见 §8）、`job_number`、`client_code`（按 job 反查）、`handle_staff`（token 工号）、`arr_datetime` = `startedAt`、`dept_datetime` = `submittedAt`、`create_datetime` = `submittedAt`、`charge_amt` = `total`、`part_total` = 零件合计、`dn_num` = `deliveryNoteNo` |
| 设备/问题（JPG 数据源） | 新表 `li_app_sr_device`：每台设备一行，存 5 个文本字段（problem / problemSet / problemCause / solution / remark）+ modelNo / name / sn / ownership / note |
| 设备/问题（旧库兼容） | `li_service_record_problem`：每台设备一行，写 `model_num`、`serial_num`、`remark`；代码列（problem_item/problem_set/problem_cause）留空 |
| 零件 | `li_service_record_part`：`part_code`、`qty`、`price`（按 `li_part.standard_selling_price` 查价并**快照**）、`model_num`、`serial_num` |
| 特别费用 | **不落库**：只在本次渲染 JPG 时使用；合计已含在 `total` 里 |
| 签名 | 文件存 `UPLOAD_DIR`；`li_app_signature`：`srNo`、`signerName`、`signerRole`、`imageUrl`、`staffCode`、`lat`/`lng`、`signedAt` = `submittedAt` |
| 照片 | 文件存 `UPLOAD_DIR`；引用写入 `li_app_sr_device.photos`（JSONB，按 machine/before/after/note 分组），不另建表 |
| 工单状态 | `li_job_order.status` → `C`，写 `closed_by` / `closed_on`；`li_app_job_staff_status` → `COMPLETED`（PRD 6.3） |
| 借机 | 只写旧库：`li_service_record_onloan_lend`（model/sn/equ_num）；`returnedAt` 非空时再写 `li_service_record_onloan_ret`。借出/预计归还/备注日期 **PRD 未要求，丢弃** |
| 收回客人機器 | 旧表 `li_service_record_inhouse_col`：`sr_number`、`code`、`model_num`、`serial_num`、`remark`、`line` |
| 草稿 | 删除 `li_app_job_draft` |

### 4.1 新表 `li_app_sr_device`

```prisma
model AppSrDevice {
  id           String   @id @default(dbgenerated("gen_random_uuid()")) @db.Text
  srNo         String   @db.Char(8)
  line         Int?     @db.SmallInt
  localId      String?  @db.VarChar(64)
  modelNo      String?  @db.VarChar(32)
  name         String?  @db.VarChar(100)
  sn           String?  @db.VarChar(100)
  ownership    String?  @db.VarChar(16)   // customer / seito
  finished     Boolean  @default(false)
  problem      String?  @db.Text
  problemSet   String?  @db.Text
  problemCause String?  @db.Text
  solution     String?  @db.Text
  remark       String?  @db.Text
  note         String?  @db.Text
  /// 照片引用：{ machine: [{ photoId, imageUrl }], before: [...], after: [...], note: [...] }
  photos       Json?    @db.JsonB
  createdAt    DateTime @default(now()) @db.Timestamptz(6)

  @@index([srNo])
  @@map("li_app_sr_device")
}
```

只新增表，不改旧表结构。

### 4.2 双写说明（桌面端读旧表，App / JPG 读新表）

`record.submit` 对设备数据**同时写两张表**，各自服务不同的读取方：

| 表 | 写入内容 | 读取方 |
| --- | --- | --- |
| `li_service_record_problem`（旧表） | 每台设备一行：`model_num`、`serial_num`、`remark`；问题代码列留空 | **桌面客户端**（旧软件只读旧表） |
| `li_app_sr_device`（新表） | 5 个文本字段（含 `solution`）、`name` / `ownership` / `finished`、`photos` JSONB、`note` | **App 历史 / JPG 渲染器** |

读取规则：

- **JPG 渲染器**：优先读 `li_app_sr_device`；没有记录（桌面端创建的历史单）→ 回退到旧表联表取描述
- **桌面客户端**：只读旧表，能看到设备行和 `remark`，但看不到 Solution、照片和自由文本的分类/原因 —— 这是双写方案的已知限制
- **App**：读新表，能看到 5 个字段和照片引用

## 5. JPG 生成

1. 旧表 + 新表都写入完成后，调用 `SrDocumentPhoneService.generate(srNo, { fees })`（`total` 已写入 `charge_amt`，渲染器直接读）
   - `fees` 从本次 payload 传入（不查 `li_app_sr_fee`）
   - 设备：优先读 `li_app_sr_device`；历史单（没有该表记录）回退到旧表联表取描述
   - 零件/签名仍从旧表 + `li_app_signature` 读
2. 首页写入 `li_app_sr_document`（含 `submissionId`）
3. 返回：

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "srNo": "SR300011",
    "jobNo": "2612-01017",
    "pages": 1,
    "sizeBytes": 86249,
    "generatedAt": "2026-12-23T03:47:10.000Z"
  }
}
```

> ⚠️ 已知限制：特别费用不落库，所以**事后重新生成 JPG**（Web 调试 / 文件丢失重渲染）时没有费用明细，只剩零件行 + 合计（`charge_amt` 仍在）。正常交付用提交时生成的那份 JPG，不受影响。

## 6. 错误码

| 场景 | 状态码 / 业务码 |
| --- | --- |
| payload 非法 / JSON 解析失败 | `400` + `400100` |
| 未登录 / token 无效 | `401` + `401100` |
| 工单不存在 | `404` + `404100` |
| 型号不存在（`modelNo` 必须在 `li_model.code`） | `404` + `404106` |
| 零件不存在（`partNo` 必须在 `li_part.code`） | `404` + `404105` |
| 工单已关闭 / 已提交 | `403` + `403102` |
| 提交位置超出 100m | `403` + `403101`（`data` 带距离/半径/门店坐标） |
| 同一 `submissionId` 不同 payload | `409` + `409100` |
| 文件过大 | `413` + `413100` |
| 文件类型不支持 | `415` + `415100` |

## 7. App 侧注意事项（Flutter / Dio）

- Dio 5 在 `data` 为 `FormData` 时会自动写入 `multipart/form-data; boundary=...`（覆盖全局 `Content-Type`），无需手动处理
- 提交请求单独设 120s 超时，并用 `onSendProgress` 显示进度
- 照片在 App 端先压缩（建议 1600px / quality 80）
- 重试必须带同一个 `submissionId`，服务端幂等
- `MultipartFile.fromFile` 流式读文件，避免内存峰值

## 8. 待确认的开放问题

1. ~~问题字段是文本还是代码~~：**已定方案 B**——PRD §5.6 要求 5 个输入栏位、§6.4 要求 JPG 显示 5 个问题字段（含 Solution），旧表无 solution 列，所以新增 `li_app_sr_device` 存文本；旧表仍写设备行（代码列空），保证桌面端能看到单据
2. ~~照片落库~~：**已定不建表**——照片引用写 `li_app_sr_device.photos`（JSONB），按 `machine/before/after/note` 分组存 `{ photoId, imageUrl }`；文件本身仍在 `UPLOAD_DIR`
3. **SR 单号生成**（已确认方向）
   - 优先调用旧库 `li_generate_number`（规则细节仍见 `docs/legacy-todo.md`）
   - 未接入前开发环境用 `max(right(sr_number,6))+1` 兜底，代码里标 TODO
4. ~~`note` 与 `remark`~~：**已定**——两个字段都存 `li_app_sr_device`（`remark` / `note`）；JPG 显示 `remark`，`note` 留给 App 历史查看
5. **费用类别映射**
   - `transport` → `TRANSPORT`、`misc` → `OTHER`、`loan` → `LOAN`、`non_ma_client` → `NON_MA_CLIENT`、`non_ma_time` → `NON_MA_TIME`
   - 仅用于 JPG 显示，不落库
