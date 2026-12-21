# Server API 参考（已实现部分）

> 生成日期：2026-12-16。**以代码为准**，与 `docs/03-api-contract.md`（设计契约）互补：
> 契约描述「要做什么」，本文件描述「现在实际有什么」。
> 未实现的接口见文末「未实现 / 预留」。

## 1. 基础

| 项 | 值 |
| --- | --- |
| Base URL（本机） | `http://localhost:3000/api` |
| Base URL（局域网） | `http://<你的IP>:3000/api` |
| 探活 | `GET /api/health` |
| 鉴权 | `SessionGuard`：除 `GET /api`、`GET /api/health`、`POST /api/auth/otp/send|verify` 外，都要求 `Authorization: Bearer <token>`；没有灰度开关 |
| 限流 | 读 120/min、写 30/min、上传 10/min、发验证码 5/min、校验验证码 10/min、`GET /api` 与 `GET /api/health` 豁免 |
| 时间 | 旧库时间列是香港 wall clock（`timestamp without time zone`），API 统一转成 UTC ISO 输出；「今天」等业务判定按 UTC+8 |

### 1.1 统一信封

所有响应（含错误）：

```jsonc
{
  "code": 200000,          // 业务码，唯一判断依据
  "message": "OK",         // 开发者信息，禁止直接展示给用户
  "data": { },             // 成功时是数据；失败时为 null 或错误详情
  "traceId": "8ecd4aae-…", // 与响应头 X-Trace-Id 一致
  "timestamp": "2026-12-16T02:37:48.548Z"
}
```

成功区间：`200000 ≤ code < 300000`。HTTP 状态码同时保持语义正确（4xx/5xx + 业务码）。

### 1.2 错误码（已使用）

| 码 | HTTP | 含义 | 典型场景 |
| --- | --- | --- | --- |
| `400100` | 400 | 参数校验失败 | DTO 校验、非法 JSON、上传缺文件 |
| `401100` | 401 | 未登录 / token 无效 | 缺少或无效 `Authorization` |
| `401101` | 401 | 会话被新登录顶掉 | 单设备登录，旧设备再次请求 |
| `401102` | 401 | 会话自然过期 | token 超过 24h |
| `403101` | 403 | 围栏拒绝（>100m） | `job.arrive`（由 `GEOFENCE_ENABLED` 控制，默认关闭） |
| `403102` | 403 | 工单状态不允许该操作 | 状态机非法迁移 |
| `404100` | 404 | 工单不存在 | 详情 / 状态变更 / 同步操作 |
| `404103` | 404 | 客户不存在 | 建单 / 客户详情 |
| `404101` | 404 | 硬件 SN 不存在 | `/hardware/by-sn/{sn}` |
| `404104` | 404 | 员工不存在 | 建单 |
| `404105` | 404 | 零件不存在 | 零件 CRUD |
| `404106` | 404 | 型号不存在 | 零件合用型号 |
| `404000` | 404 | 资源不存在（通用） | 未匹配路由、静态文件缺失 |
| `409000` | 409 | 通用冲突 | 唯一约束 / 外键冲突 |
| `409200` | 409 | 该工号已有活跃会话 | `POST /auth/otp/verify` 未带 `force` |
| `409101` | 409 | 零件编号已存在 | `POST /parts` |
| `409100` | 409 | 幂等冲突（同 opId 不同 payload） | `/sync/batch` |
| `413100` | 413 | 上传文件过大（>5MB） | `/uploads` |
| `415100` | 415 | 不支持的文件类型 | `/uploads` |
| `500100` | 500 | 服务端错误 | 未捕获异常、数据库不可用（503） |

预留未启用：`400101`（opId 格式）、`404102`（维修单）、`429100`（限流触发时返回）。

## 2. 探活

### GET /api

```json
{ "code": 200000, "data": "Hello World!" }
```

### GET /api/health

```json
{
  "code": 200000,
  "data": {
    "status": "ok",              // ok | degraded
    "db": "up",                  // up | down（内部执行 SELECT 1）
    "uptimeSec": 5,
    "serverTime": "2026-12-16T02:37:48.548Z"
  }
}
```

数据库不可用时：HTTP `503` + `code: 500100`，`data` 带 `db: "down"`。

## 3. 工单 `/jobs`

> ⚠️ `POST /api/jobs`、`PATCH /api/jobs/{jobNumber}`、`PATCH /api/jobs/{jobNumber}/assignee`、
> `PATCH /api/jobs/{jobNumber}/status` 只给 **Web 调试端** 使用，**App 端不允许调用**。
> 这些写接口**不推送任何 WebSocket 事件**：工单变更由旧桌面系统的数据库改动驱动，后端后续从数据库层面感知。

### GET /api/jobs — 我的工单列表

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| `status` | `OPEN` | `OPEN` / `CLOSED` / `FINISHED`，映射旧库 `O` / `C` / `F` |
| `limit` | `100` | 1..200 |

筛选口径：`status` 匹配 ∧ `job_type='SC'` ∧ `act_staff = token 里的工号`；**不按日期过滤**。

```jsonc
{ "code": 200000, "data": { "jobs": [ /* JobListItem[] */ ], "total": 42 } }
```

`JobListItem`：

```jsonc
{
  "jobId": "2505-01017",
  "jobNo": "2505-01017",           // 旧库只有 job_number，两者相同
  "jobType": "SC",
  "status": "OPEN",                // OPEN | CLOSED | FINISHED | UNKNOWN
  "myStatus": "pending",           // pending | completed
  "priority": "NORMAL",            // NORMAL | URGENT
  "category": "normal",            // urgent | booked_today | normal
  "shop": { "shopCode": "S00982", "name": "稻香-尖沙咀店", "address": null, "contact": null, "tel": null },
  "client": { "clientCode": "C001", "name": "稻香集團" },
  "assignee": { "staffId": "0001018", "name": "Mike", "nameEn": null, "position": null, "initials": "M" },
  "problem": "收銀機無法開機",
  "createdAt": "2025-05-18T01:28:47.411Z",
  "updatedAt": "2025-05-18T01:28:47.411Z",   // 旧库无 updated_at，暂用 create_time
  "expectedArriveAt": null,
  "bookingStartInMin": null,       // 距预约 1..60 分钟时才给值
  "distanceHintM": null,
  "maintenanceType": null,
  "maintenanceNote": null,
  "maintenanceAt": null,
  "createdById": "0021000",
  "createdByName": "李小明",
  "departedAt": null,
  "arrivedAt": null,
  "arrivedLat": null,
  "arrivedLng": null
}
```

### GET /api/jobs/{jobNumber} — 详情

返回单个 `JobListItem`；不存在 → `404` + `404100`。
`GET /api/jobs/today` 已移除（会被当成 `jobNumber=today` → `404100`）。

### PATCH /api/jobs/{jobNumber}/staff-status — 负责人进度（App P05）

```jsonc
{ "status": "ON_SITE", "lat": 22.2989, "lng": 114.1723 }
```

| 当前 → 目标 | 副作用 |
| --- | --- |
| `PENDING → EN_ROUTE` | 写 `departedAt`，清空到达字段 |
| `EN_ROUTE → ON_SITE` | 写 `arrivedAt` + `arrivedLat/arrivedLng` |
| `ON_SITE → EN_ROUTE` | 清空到达字段 |
| `EN_ROUTE → PENDING` | 清空 `departedAt` |

- **仅 open（`status='O'`）工单可改**：非 open → `403` + `403102`（`data: { jobNumber, status }`）
- 目标与当前相同 → 幂等 200（仅 open）；其它组合 → `403` + `403102`；工单不存在 → `404100`
- 状态存新表 `li_app_job_staff_status`（`prisma/app-migrations/002_job_staff_status.sql`），不改旧表
- 返回更新后的 `JobListItem`；**不推 WS 事件**
- **仅 App 可调用**：带 `Origin` 的浏览器请求返回 `403` + `403100`
- `clientTs` 兼容字段，可传但忽略；地理围栏 TODO（旧库无门店坐标）

### POST /api/jobs — 新建（201，**仅 Web 调试端**）

```jsonc
{
  "clientCode": "S20479",                    // 必填，门店（type='S'）或客户（type='C'）编号
  "problem": "收銀機無法開機",                 // 必填，1..2000
  "jobType": "SC",                           // 可选，两位大写，默认 SC
  "actionType": "ON",                        // 可选，两位大写，默认 ON
  "urgent": false,                           // 可选，默认 false
  "expectedArriveAt": "2026-12-22T02:00:00.000Z", // 可选，ISO-8601
  "assigneeId": "0001018",                   // 可选，默认当前登录工号
  "contact": "陳生",                          // 可选，≤200
  "tel": "+852 2123 4567"                    // 可选，≤20
}
```

- 直接写 `li_job_order`，不改旧表结构
- 工单号沿用旧系统格式 `YYMM-#####`（当月最大序号 +1，`pg_advisory_xact_lock` 串行化）
- `create_time` / `call_time` 写香港 wall clock；`status='O'`
- 错误：`404` + `404103`（客户/门店不存在）、`404` + `404104`（工号不存在）
- **不发 WebSocket 事件**

### PATCH /api/jobs/{jobNumber} — 修改工单内容（**仅 Web 调试端**）

模仿桌面端编辑：**只传需要修改的字段**，`null` 表示清空。

```jsonc
{
  "clientCode": "S20479",            // 可选，门店 S / 客户 C
  "jobType": "SC",                   // 可选，两位大写
  "actionType": "ON",                // 可选，两位大写
  "contact": "陳生",                  // 可选，传 null 清空
  "tel": "+852 2123 4567",           // 可选，传 null 清空
  "problem": "新的報修內容",           // 可选，1..2000
  "urgent": true,                    // 可选
  "expectedArriveAt": "2026-12-23T02:00:00.000Z"  // 可选，传 null 清空
}
```

- 更新 `li_job_order` 对应列 + `last_modify_by`，返回更新后的 `JobListItem`
- 负责人请用 `/assignee`，状态请用 `/status`
- 错误：`404100` 工单不存在、`404103` 客户/门店不存在
- **不发 WebSocket 事件**

### PATCH /api/jobs/{jobNumber}/assignee — 改派（**仅 Web 调试端**）

```json
{ "assigneeId": "0001234" }
```

只更新 `act_staff` / `last_modify_by`，返回更新后的 `JobListItem`。
错误：`404100` 工单不存在、`404104` 工号不存在。**不发 WebSocket 事件。**

### PATCH /api/jobs/{jobNumber}/status — 改状态（**仅 Web 调试端**）

```json
{ "status": "CLOSED" }
```

| 入参 | 旧库值 | 副作用 |
| --- | --- | --- |
| `OPEN` | `O` | 清空 `closed_by` / `closed_on` |
| `CLOSED` | `C` | 写 `closed_by` / `closed_on`（HKT） |
| `FINISHED` | `F` | 写 `closed_by` / `closed_on`（HKT） |

返回更新后的 `JobListItem`；工单不存在 → `404100`。**不发 WebSocket 事件。**

## 3.1 员工 `/staff`

### GET /api/staff — 员工目录（只读）

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| `kw` | — | 匹配工号 / 中文名 / 英文名 / 简称 |
| `limit` | `500` | 1..2000 |

```jsonc
{
  "code": 200000,
  "data": {
    "staff": [
      { "staffId": "0001018", "name": "Mike", "nameEn": null, "shortName": "Mike", "initials": "M", "status": "R" }
    ]
  }
}
```

## 4. 客户与门店

| 方法 | 路径 | 参数 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/clients` | `kw?`（≤64） | 客户列表，按名称/编码模糊搜索，≤200 条，含 `deviceCount` |
| GET | `/api/clients/{clientCode}` | — | 客户资料（基本资料、合约、账单名） |
| GET | `/api/clients/{clientCode}/shops` | — | 客户名下门店 |
| GET | `/api/shops` | `kw?`（≤64） | 全部门店（建单下拉用） |
| GET | `/api/shops/{shopCode}` | — | 门店资料（地址、联系人、保养状态、远程支援） |
| GET | `/api/shops/{shopCode}/hardware` | `limit?`（1..200，默认 100） | 门店已登记硬件（PRD §4.1：分类、保养范围、型号、SN） |
| GET | `/api/shops/{shopCode}/records` | `type?`（`SR`/`RM`）、`limit?`（1..50，默认 10） | 门店维修记录（PRD §4.5）：默认最近 10 条，可按现场/遥控过滤 |
| GET | `/api/records/{srNo}` | — | 维修单只读详情（PRD §4.3 / §6.5）：头部 + 每台设备的 5 个问题字段 |
| GET | `/api/hardware/{sn}` | `limit?`（`all` 或 1..999，默认 5）、`includeParts?` | 按 SN 查硬件 + 维修记录；`limit=all` 返回全部，`includeParts=true` 附带合用零件（不存在 → `404101`） |
| GET | `/api/staff` | `kw?`、`limit?`（默认 500） | 员工目录（建单/改派下拉用），见 §3.1 |

> `/api/shops` 与 `/api/clients` **并存**：`shops` 是门店维度（旧接口，Web/App 在用），`clients` 是客户维度（新增，含连锁与设备数）。

`/api/hardware/{sn}` 的 `data` 在设备字段之外额外带：

```jsonc
{
  "shop": { "shopCode": "SH001", "name": "稻香-尖沙咀店" },
  "client": { "clientCode": "C001", "name": "稻香集團" },
  "records": [
    {
      "srNo": "SR300001", "sn": "XD7R005035", "type": "SR",              // SR 现场 / RM 遥控
      "repairedAt": "2026-12-10T03:20:00.000Z",
      "jobId": "J2026-90001", "jobNo": "2612-90001", // 历史导入可能为 null
      "staffId": "1000001",
      "problem": "收銀機無法開機",
      "problemSet": "電源模組",
      "problemCause": "電源板老化",
      "solution": "更換電源板並測試",
      "remark": "已恢復正常"
    }
  ]
}
```

- 数据来自 `li_service_record`（目录）+ `li_sr`（SR 明细）+ `li_service_record_device`（机器行）：
  一张 SR 可覆盖多台设备，这里的每条记录是该设备出现过的机器行
- 固定按 `li_sr.departureAt` 倒序取最近 **5** 条，不需要再调其他接口
- `repairedAt` 即离场时间；历史数据没有离场时间时退回 `li_service_record.createdAt`
- `jobId` / `jobNo` 可能为 `null`（历史数据没有工单）

### 4.1 门店维修记录与维修单详情

```
GET /api/shops/S20479/records?type=SR&limit=10
```

```jsonc
{
  "code": 200000,
  "data": {
    "records": [
      {
        "srNo": "SR240622",
        "type": "SR",
        "repairedAt": "2025-05-13T09:36:56.572Z",
        "arrivedAt": "2025-05-13T07:50:00.000Z",
        "departedAt": "2025-05-13T08:00:00.000Z",
        "jobNo": "2505-00691",
        "staffId": "0022745",
        "deviceCount": 1,
        "problem": "Printing fuzzy",
        "problemSet": "Printer Problem",
        "problemCause": "Others Support",
        "remark": "無保,客決定暫不維修"
      }
    ]
  }
}
```

- `type` 不传返回现场 + 遥控；`srNo` 以 `RM` 开头即遥控
- 门店不存在 → `404` + `404107`

```
GET /api/records/SR240622
```

```jsonc
{
  "code": 200000,
  "data": {
    "srNo": "SR240622",
    "type": "SR",
    "jobNo": "2505-00691",
    "shopCode": "S20479",
    "shopName": "S20479",
    "clientCode": "C92002",
    "clientName": "C92002",
    "staffId": "0022745",
    "repairedAt": "2025-05-13T09:36:56.572Z",
    "arrivedAt": "2025-05-13T07:50:00.000Z",
    "departedAt": "2025-05-13T08:00:00.000Z",
    "remark": null,
    "devices": [
      {
        "sn": "F6KA08010029",
        "modelCode": "I1118",
        "modelNameZh": "Bixolon Printer SRP275C",
        "modelNameEn": "Bixolon Printer SRP275C",
        "problem": "Printing fuzzy",
        "problemSet": "Printer Problem",
        "problemCause": "Others Support",
        "solution": null,
        "remark": "調整托架後正常"
      }
    ]
  }
}
```

- `solution` 旧库无对应字段，固定 `null`
- 维修单不存在 → `404` + `404102`

## 5. 型号与零件

| 方法 | 路径 | 参数 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/models` | — | 型号列表（`code/nameZh/nameEn/brand/equipmentTypeCode/warrantyScope`） |
| GET | `/api/models/{modelCode}/parts` | `kw?`、`sort?=min_stock_desc` | 某型号的合用零件（PRD §4.4） |
| GET | `/api/parts` | `kw?`、`modelCode?`、`sort?`、`status?` | 零件列表/搜索，`kw` 匹配编号/中文名/英文名（不区分大小写） |
| GET | `/api/parts/{code}` | — | 零件详情 |
| POST | `/api/parts` | 见下 | 新建（201），编号冲突 → `409101` |
| PATCH | `/api/parts/{code}` | 见下 | 更新（编号不可改） |
| DELETE | `/api/parts/{code}` | — | **软删除**（`deletedAt` + `status=DISCONTINUED`） |
| GET | `/api/parts/{code}/models` | — | 该零件适用的型号（反向查询） |

`sort` 取值：`min_stock_desc`（默认，最少存量降序）、`code_asc`。

**创建零件**

```jsonc
{
  "code": "PART-006",        // 必填，1..16，唯一
  "nameZh": "加熱棒",         // 必填，1..200
  "nameEn": "Heater",        // 可选，≤200
  "stock": 10, "minStock": 5, "maxStock": 50,   // 可选，≥0
  "price": 260.00,           // 必填，2 位小数，≥0
  "cost": 120.00,            // 可选
  "maxDiscount": 0.1,        // 可选
  "currency": "HKD",         // 可选，默认 HKD
  "iconUrl": "/static/seed/parts/print-head.svg",
  "status": "ACTIVE",        // ACTIVE | DISCONTINUED
  "modelCodes": ["TM-T88"]   // 可选，合用型号；整体替换
}
```

**更新零件**：同上但无 `code`（编号不可改）。

金额用 `Decimal(12,2)` + `currency`，不要用浮点。

## 6. ~~批量补传 `/sync/batch`~~（已停用）

> ⚠️ **已停用**：固定返回 `501` + `500100`，不写库、不发事件。
> 功能由 `PATCH /api/jobs/{jobId}/staff-status`（§3.1）取代。
> 保留路由只为让旧客户端拿到明确错误。下面内容仅作历史参考。

## 6.1 历史实现（参考）

> 这是一个**普通 HTTP 接口**，在线时也能直接调用；「离线」只是它的典型用法
> （App 断网期间把操作攒在 outbox，恢复网络后一次性重放）。
> 当前 App **尚未落 outbox**，每次操作直接调用，`opId` 每次新生成 —— 断线重试没有幂等保护（见 TODO(offline)）。

### POST /api/sync/batch（200，逐条结果）

```jsonc
// req
{
  "deviceId": "dev-1",                    // 可选
  "operations": [                         // 必填，≤50 条
    { "opId": "uuid-1", "type": "job.depart", "clientTs": "…", "payload": { "jobId": "J2026-1007" } },
    { "opId": "uuid-2", "type": "job.arrive", "clientTs": "…", "payload": { "jobId": "J2026-1007", "lat": 22.2989, "lng": 114.1723 } }
  ]
}
// res.data —— 逐条对应，顺序处理、独立成败
{ "results": [
  { "opId": "uuid-1", "code": 200000 },
  { "opId": "uuid-2", "code": 403102, "message": "Cannot apply job.arrive to job J2026-1007 in PENDING" }
] }
// 注：403101（GEOFENCE_REJECT）只在 GEOFENCE_ENABLED=true 时才会出现
```

| `type` | staffJobStatus 迁移 | 副作用 |
| --- | --- | --- |
| `job.depart` | `PENDING → EN_ROUTE` | 写 `departedAt` |
| `job.cancel_depart` | `EN_ROUTE → PENDING` | 清 `departedAt` |
| `job.arrive` | `EN_ROUTE → ON_SITE` | 写 `arrivedAt/arrivedLat/arrivedLng`；`GEOFENCE_ENABLED=false`（默认）时 `lat/lng` 可缺省，落库为 `null` |
| `job.cancel_arrive` | `ON_SITE → EN_ROUTE` | 清到达字段 |

- 已是目标状态 → **幂等成功**（不重复写库、不重复发事件）
- 非法迁移 → `403102`；工单不存在 → `404100`；缺 `jobId` → `400100`
- 幂等：`li_sync_op` 表按 `opId` 记录首次结果；同 opId 不同 payload → `409100`
- 每次成功操作推送一条 `job.updated`
- `clientTs` 当前**只接收、不持久化**（契约要求落库，尚未实现，见 TODO）
- **HTTP 恒 200**，成败看 `results[].code`；整批校验失败（缺 `operations`、>50 条、未知 `type`）才 400

> 围栏校验由环境变量 `GEOFENCE_ENABLED` 控制，默认 `false`。设为 `true` 后 `job.arrive` 会强制要求 `lat/lng` 并做 100m 判定。

## 7. 上传

### POST /api/uploads（201，multipart）

| 项 | 值 |
| --- | --- |
| 字段名 | `file` |
| 大小 | ≤5MB（超限 → `413` + `413100`） |
| 类型 | `image/png`、`image/jpeg`、`image/webp`、`image/gif`（其它 → `415` + `415100`） |
| 返回 | `{ "url": "/uploads/<uuid>.png" }` |

文件落在 `UPLOAD_DIR`（默认 `<repo>/uploads`），通过 `/uploads/...` 静态访问；数据库只存 URL。

## 8. 实时推送（WebSocket）

| 项 | 值 |
| --- | --- |
| 地址 | `ws://<host>:3000/ws`（Socket.IO，namespace `/ws`） |
| 事件名 | 工单：`job.created`、`job.updated`、`job.cancelled`、`job.completed`、`job.reopened`、`job.reassigned`（`job.deleted` 预留）；会话：`session.revoked` |
| 载荷 | CloudEvents 1.0，**纯结构化数据、无文案、无客户 PII** |

```json
{
  "specversion": "1.0",
  "id": "…",
  "source": "seito-licence-server",
  "type": "job.created",
  "subject": "J2026-1007",
  "time": "2026-12-16T02:09:06.375Z",
  "traceid": "…",
  "data": { "jobId": "J2026-1007", "jobNo": "2612-01007", "assigneeId": "1000001", "category": "normal" }
}
```

> **工单事件仍全量广播**（不按 `assigneeId` 过滤），任何连接都会收到；以后可以改成按 staffId 分房间，但那是破坏性变更，需和 App 对齐。
> **会话事件定向推送**：连接鉴权通过后加入 `staff:<staffId>` 房间，`session.revoked` 只发给该工号的连接。
> 握手鉴权：连接时在 `auth.token`（或 `Authorization: Bearer` 头）带登录 token；无效 token 会收到 `connect_error: unauthorized`。
> `job.deleted` 是预留类型，服务端暂无删除接口，实际不会发出。
> `job.reassigned` 在 `PATCH /jobs/{jobId}` 修改 `assigneeId` 时发出，`data` 额外带 `fromAssigneeId`；同时改了其他字段也只发这一个事件，客户端重拉即可。

会话被新登录顶掉时，旧连接会收到：

```json
{
  "specversion": "1.0",
  "id": "…",
  "source": "seito-licence-server",
  "type": "session.revoked",
  "subject": "0001234",
  "time": "2026-12-17T03:05:00.000Z",
  "data": { "staffId": "0001234", "reason": "signed_in_elsewhere" }
}
```

收到后客户端应清本地 token 并回登录页；没收到时下一次 HTTP 请求也会返回 `401101` 兜底。

## 8. 登录（OTP）

员工用工号登录，验证码发到 `li_staff.email` 绑定的邮箱，验证通过签发 24h token。
登录后的请求在 `Authorization: Bearer <token>` 里带上它；`SessionGuard` 会校验并注入 `staffId`。
缺少/无效 token → `401100`，被新登录顶掉 → `401101`，自然过期 → `401102`。

**单设备登录**：同一工号同一时间只允许一个有效会话。新登录会顶掉旧会话，但需要客户端先确认
（见下方 `force`）；旧设备下一次请求收到 `401101`。

> 验证码与会话持久化在 `li_app_otp` / `li_app_session`：服务重启不再失效，多实例共用同一个库即可。
> 过期行由服务端定时清理。接口形状不因此变化。

### `POST /api/auth/otp/send`

请求：

```jsonc
{ "staffId": "0001234", "language": "zh-TW" }   // staffId 必填；language 可选：zh-CN / zh-TW / en
```

- `language` 可选：验证码邮件的语言，`zh-CN`（简中）/ `zh-TW`（繁中）/ `en`（英文）；
  为空或无法识别（如 `fr`、裸 `zh`）一律回退 `zh-TW`。`zh-Hant` / `zh-HK` 等写法也会归一到这三种。

响应 `data`：

| 字段 | 含义 |
| --- | --- |
| `emailMasked` | 脱敏后的收件邮箱，如 `z***@seitopos.com` |
| `expiresAt` | 验证码过期时间（ISO-8601，默认 10 分钟） |
| `cooldownEndsAt` | 冷却截止时间（ISO-8601，`OTP_RESEND_COOLDOWN_SEC` 默认 60s），客户端对它做倒计时 |

- 验证码为 **6 位数字**，库里只存 sha256 哈希，不存明文
- 同一员工重新获取时，新码覆盖旧码
- 重发冷却期：距上次发码不足冷却秒数 → `429` + `429200`，`data` 带
  `{ retryAfterSec, cooldownEndsAt }`；冷却期内旧码仍有效，不会被顶掉
- 邮件标题含验证码，正文按 `language` 出单语文案、验证码大字加粗
- 发送失败会丢掉刚生成的码并返回 `500101`，避免用户拿到收不到的码

### `POST /api/auth/otp/verify`

请求：

```jsonc
{ "staffId": "0001234", "code": "123456", "force": false }   // code 必须是 6 位数字
```

- `force` 可选。该工号已有活跃会话时：
  - 不带 `force` → **`409` + `409200`**，验证码**不核销**
  - 用户确认后带 `force: true` 用同一个验证码重试 → 顶掉旧会话并签发新 token
- 并发两个 `force: true`：最后提交的会话有效，先前的会被标记撤销

响应 `data`：

```jsonc
{
  "token": "…",                                   // 32 字节随机数 base64url
  "expiresAt": "2026-12-17T08:19:45.010Z",        // 24 小时后
  "staff": { "staffId": "0001234", "name": "Zoey", "nameEn": null, "position": "…", "initials": "Z" }
}
```

- 校验通过即核销，同一码不能复用
- 单个验证码最多错 `OTP_MAX_ATTEMPTS` 次（默认 5），超限需重新获取
- 错误码见 `docs/03-api-contract.md` §1.2：`400102` / `401103` / `401104` / `401105` / `404104` / `500101`

### `POST /api/auth/logout`

主动登出：删除当前 `Authorization` 头里的 token 对应的会话。

```jsonc
// 请求头
Authorization: Bearer <token>
// 响应
{ "loggedOut": true }
```

- 需要有效 token（无效 token 会先被 `SessionGuard` 拒绝为 401）
- 删除后该 token 立即失效，同一 token 的所有标签页/连接一起掉线
- 被顶掉（401101）或过期（401102）时不需要调用，直接清本地即可

## 9. 调试：数据库浏览器 `/db`

> **仅调试用**：只读，代码里只有 `SELECT`；表名必须来自 `information_schema` 的白名单。
> 默认只在 `NODE_ENV != production` 时开启，可用 `DB_BROWSER_ENABLED=true|false` 强制开关，
> 关闭时返回 `403` + `403100`。仍走 `SessionGuard`，需要 Bearer token。
> 它会原样返回库内数据（含 `li_app_session` 的 token），**不要在生产库开启**。

### `GET /api/db/tables`

列出 `public` schema 下所有表，每张表带列定义与精确行数。

- 下划线开头的内部表（如 Prisma 的 `_prisma_migrations`）不返回，也不能通过行接口访问

响应 `data`：

```jsonc
{
  "tables": [
    {
      "name": "li_staff",
      "comment": "员工（现场支援工程师）", // 来自 COMMENT ON TABLE，未注释为 null
      "rowCount": 6,
      "columns": [
        { "name": "staffId", "dataType": "text", "nullable": false, "primaryKey": true }
      ]
    }
  ]
}
```

### `GET /api/db/tables/{table}/rows?limit=&offset=`

只读分页读取单表数据。`limit` 1..200（默认 50），`offset` ≥ 0。

- 表名不在白名单 → `404` + `404000`，且不会执行任何 SQL
- 有主键时按主键排序，分页稳定
- 值序列化：日期 → ISO-8601、`bigint` / `Decimal` → 字符串、`jsonb` → JSON 文本、`bytea` → base64

响应 `data`：

```jsonc
{
  "table": "li_staff",
  "columns": [ /* 同上 */ ],
  "rows": [ { "staffId": "0001234", "name": "Zoey", "email": null } ],
  "total": 6,
  "limit": 50,
  "offset": 0
}
```

## 10. 未实现 / 预留

| 项 | 状态 |
| --- | --- |
| 鉴权与 401 校验 | token 校验已实现（`SessionGuard` + WS 握手）；单设备互踢、02:00 过期未实现 |
| `/sync/snapshot`（离线快照） | 未实现 |
| 工单删除 / 转派接口 | 未实现（事件类型已预留） |
| 维修单 / `record.submit` 同步操作 | 未实现 |
| 硬件维修记录、JPG / QR / 邮件交付 | 未实现 |
| FCM 推送、`/devices/push-token` | 未实现 |
| 限流 Redis 存储 | 未实现（内存，多实例需换） |
