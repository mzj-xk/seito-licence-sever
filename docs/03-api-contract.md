# 03 - API 契约（licence-mobile-api ↔ App）

> **App 只依赖本契约，不依赖后端实现语言。**
> 目标：接口稳定到可让 App 与后端并行开发。

## 1. 基本约定

| 项 | 约定 |
|---|---|
| Base URL | `API_BASE_URL`（`--dart-define`）；debug 默认 `http://10.0.2.2:3000/api`（Android 模拟器）/ `http://localhost:3000/api`（iOS） |
| JSON 字段 | camelCase |
| 时间 | ISO 8601 UTC（`2026-12-14T02:00:00.000Z`）；业务展示按门店时区换算 |
| 认证 | `Authorization: Bearer <accessToken>`；`X-Device-Id: <deviceUuid>` |
| Content-Type | `application/json`（相片上传用 `multipart/form-data`） |
| 追踪 | 响应头 `X-Trace-Id` + body `traceId`，错误日志必填 |

### 1.1 统一响应信封

```json
{
  "code": 200000,
  "message": "OK",
  "data": { },
  "traceId": "0b9c7f3e-...",
  "timestamp": "2026-12-14T02:00:00.000Z"
}
```

- `code` 是唯一判断依据：`200000 ≤ code < 300000` 成功；`message` 是开发者英文说明，**不直接显示给用户**
- 用户可见错误文案由 App 按 `code` 映射 ARB

### 1.2 错误码段

| 段 | 含义 | 例 |
|---|---|---|
| 200xxx | 成功 | `200000` OK |
| 400xxx | 请求错误 | `400100` 参数校验失败、`400101` opId 格式非法、`400102` 员工未绑定邮箱 |
| 401xxx | 认证/会话 | `401100` token 失效、`401101` `SESSION_REVOKED`（新登入顶掉旧会话）、`401102` `SESSION_EXPIRED`（自然过期）、`401103` 验证码错误、`401104` 验证码过期/未申请、`401105` 验证码错误次数超限 |
| 403xxx | 权限/业务禁止 | `403100` 通用禁止、`403101` `GEOFENCE_REJECT`（>100m）、`403102` 工单状态不允许该操作 |
| 404xxx | 不存在 | `404000` 资源不存在（通用）、`404100` 工单、`404101` SN、`404102` SR 单、`404103` 客户、`404104` 员工、`404105` 零件、`404106` 型号、`404107` 门店 |
| 409xxx | 冲突 | `409000` 通用冲突（唯一约束/外键）、`409100` 幂等冲突（同 opId 不同 payload）、`409101` 零件编号已存在、`409200` 该工号已有活跃会话（需 `force: true` 确认强制登录） |
| 413xxx | 上传体积 | `413100` 文件超过限制（5MB） |
| 415xxx | 上传类型 | `415100` 不支持的文件类型（仅 png/jpeg/webp/gif） |
| 429xxx | 频率限制 | `429100` 请求过于频繁 |
| 500xxx | 服务端 | `500100` 通用、`500101` 验证码邮件发送失败 |

> `code` 是唯一判断依据，客户端按 `code` 映射本地化文案；`message` 仅供开发排查，不要直接展示给用户。

## 2. 认证与会话 `/auth`

### POST /auth/login
Entra `idToken` 换 App session。**幂等**：同 device 重复登录返回当前有效 session。

```jsonc
// req
{ "idToken": "eyJ...", "deviceId": "uuid", "deviceName": "Pixel 8", "platform": "android", "appVersion": "1.0.0" }
// res.data
{
  "accessToken": "...", "refreshToken": "...",
  "expiresAt": "2026-12-15T02:00:00.000Z",   // 下一个 02:00(HKT)，最长 24 小时
  "staff": { "staffId": "1000001", "name": "陳大文", "nameEn": "Frankie Chan",
             "position": "現場支援工程師", "initials": "FC" }
}
```

副作用：吊销该 staff 在其他 deviceId 的 session（单设备互踢）。

### POST /auth/logout　/　POST /auth/refresh
refresh 入参 `{refreshToken, deviceId}`，返回新 `accessToken+expiresAt`；refresh 不重置 02:00 边界。

## 3. 设备与推送 `/devices`

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/devices/push-token` | `{deviceId, channel: "fcm"\|"unipush", token, region}` 幂等 upsert |
| DELETE | `/devices/push-token` | 登出时清理 |

## 4. 离线同步 `/sync`

### GET /sync/snapshot?since=<iso8601>
早班/手动「同步」拉取离线工作所需全部数据；`since` 增量，无参全量。

```jsonc
// res.data
{
  "serverTime": "...",
  "jobs": [ /* Job 全量，见 §5.1 */ ],
  "dicts": {
    "problemSets": [ { "code": "PS01", "descZh": "...", "descEn": "..." } ],
    "problemCauses": [ ... ],
    "feeTypes": [ "NON_MA_CLIENT","NON_MA_HOUR","TRANSPORT","LOAN","OTHER" ]
  },
  "shops": [ { "clientCode": "...", "name": "...", "region": "HK"|"MO"|"CN",
               "lat": 22.3, "lng": 114.1 } ]   // 坐标恒为 WGS-84
}
```

> ⚠️ **已停用**：`POST /sync/batch` 已从后端移除（返回 `404` + `404000`），功能由
> `PATCH /jobs/{jobId}/staff-status` 取代（见 `docs/api-reference.md` §3.1）。
> 以下为原始设计，仅作历史参考。

### POST /sync/batch —— outbox 批量补传（已停用）

```jsonc
// req
{ "deviceId": "uuid", "operations": [
  { "opId": "uuid-1", "type": "job.depart",  "clientTs": "...", "payload": {"jobId":"J1"} },
  { "opId": "uuid-2", "type": "job.arrive",  "clientTs": "...", "payload": {"jobId":"J1","lat":22.3,"lng":114.1,"accuracyM":18} },
  { "opId": "uuid-3", "type": "record.submit","clientTs": "...", "payload": { /* §7.1 record payload */ } }
]}
// res.data.results —— 逐条对应，顺序处理、独立成败
[ { "opId": "uuid-1", "code": 200000 },
  { "opId": "uuid-2", "code": 200000 },
  { "opId": "uuid-3", "code": 403101, "message": "GEOFENCE_REJECT" } ]
```

- 服务端按 `opId` 幂等：重发同 opId 返回首次结果；同 opId 不同 payload → `409100`（记录在 `li_sync_op`）
- `clientTs` 为事件发生真机时间，落库并标 `offlineReported=true`；服务端不以其越权（仍查围栏/归属）
- **HTTP 始终 200**，逐条结果在 `data.results` 里；整批校验失败（缺 `operations`、超 50 条、未知 `type`）才返回 400

#### 支持的操作类型（v1）

| `type` | staffJobStatus 迁移 | 副作用 |
| --- | --- | --- |
| `job.depart` | `PENDING → EN_ROUTE` | 写 `departedAt` |
| `job.cancel_depart` | `EN_ROUTE → PENDING` | 清 `departedAt` |
| `job.arrive` | `EN_ROUTE → ON_SITE` | 写 `arrivedAt/arrivedLat/arrivedLng`；围栏 >100m → `403101`（强制校验，半径由 `GEOFENCE_RADIUS_M` 控制） |
| `job.cancel_arrive` | `ON_SITE → EN_ROUTE` | 清到达字段 |

- 已是目标状态（如重复 `depart`）视为**幂等成功**，不重复写库、不重复发事件
- 其余状态（如 `COMPLETED` 上 `depart`）→ `403102`
- 每次成功操作推送一条 `job.updated` CloudEvent
- `record.submit` 等维修单操作待维修单模块落地后追加

## 5. 工单 `/jobs`

### 5.1 GET /jobs/today —— 今日 Call 列表
服务端已过滤：`assignee = 当前staff` ∧ `type = 現場支援` ∧ `status = open`。
`staffId` 必须带：缺失/空白时返回空列表（不报错），员工不存在或无单也返回空。

```jsonc
// res.data.jobs[]（每张卡片的数据）
{
  "jobId": "J2026-01024", "jobNo": "2610-01024",
  "category": "urgent"|"booked_today"|"no_ma"|"booked_future"|"normal", // 5色分类，服务端定
  "shop": { "shopCode":"SH001","clientCode":"C001","name":"稻香-尖沙咀店","address":"...",
            "contact":"陳生","tel":"...","region":"HK","lat":22.3,"lng":114.1 },
  "client": { "clientCode":"C001","name":"稻香集團" },
  "problem": "...", "createdAt": "...",
  "expectedArriveAt": "2026-11-08T16:00:00.000Z" | null,  // 预订时间；无则 null，前端留空
  "bookingStartInMin": 45 | null,                          // ≤60 时供冲突警告
  "myStatus": "pending"|"enRoute"|"onSite"|"repairing"|"awaitingSign"|"completed",
  "distanceHintM": 320 | null                              // 服务端可算则给，否则前端本地算
}
```

### 5.2 编辑工单

`PATCH /jobs/{jobId}`，所有字段可选；传 `null` 表示清空可空字段。成功后推送 `job.updated`（CloudEvents）。

```jsonc
{
  "shopCode": "SH001", "assigneeId": "1000001",
  "problem": "…", "expectedArriveAt": "2026-12-20T02:00:00.000Z" | null,
  "maintenanceType": "人工及零件" | null,
  "maintenanceNote": "…" | null,
  "maintenanceAt": "…" | null,
  "priority": "NORMAL" | "URGENT"
}
```

校验：工单不存在 `404100`；门店不存在 `404107`；员工不存在 `404104`。

### 5.3 其他

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/jobs/{jobId}` | P05 详情（READ ONLY 8 字段 + 保养时间/备注） |
| GET | `/jobs/{jobId}/depart-check` | 返回 1h 内预订工单冲突列表，供「我現在過去」警告弹窗 |
| GET | `/orders/recent?limit=10` | P25 已完成 SR 列表（新→旧） |

depart/arrive/submit 等写操作一律走 `/sync/batch`（在线时 batch 立即发，等价直发）。

## 6. 客户 / 门店与查询 `/clients` `/shops` `/hardware` `/parts`

> 术语（三层模型，对应旧版 `li_client.type = Office/Shop` + `office_code`）：
> **客户 / 服务主体（Client）** = 签约、账单、保养合同；**门店（Shop）** = 地址、设备、工单、远程接入；**连锁（Chain）** = 分组。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/clients?kw=` | 客户列表（名称/编码模糊搜索，含连锁名与门店数） |
| GET | `/clients/{clientCode}` | 客户资料：基本資料、合约、账单名 |
| GET | `/clients/{clientCode}/shops` | 客户名下门店 |
| GET | `/shops?kw=` | 全部门店（名称/编码模糊搜索，新建工单下拉用） |
| GET | `/shops/{shopCode}` | 门店资料：地址、联系人、保养状态、远程支援 |
| GET | `/shops/{shopCode}/hardware?limit=100` | P07 硬件卡片：分类、保养范围标签、型号、SN |
| GET | `/hardware/by-sn/{sn}` | P08 扫 SN 反查设备（型号/状态含 `SEITO_EQUIPMENT`） |
| GET | `/hardware/{sn}/records?limit=5` | P08 最近 5 次维修（未实现） |
| GET | `/records/{srNo}` | P09/P26 维修单 READ ONLY 详情（5 问题栏等） |
| GET | `/shops/{shopCode}/records?type=SR\|RM&limit=10` | P11 门店历史 |
| GET | `/models/{modelId}/parts?kw=&sort=min_stock_desc` | P10 零件搜索（中/英名即时筛选服务端做） |

### 6.1 `GET /clients/{clientCode}`

客户 / 服务主体资料；不存在返回 `404` + `404103`。

```jsonc
{
  "clientCode": "C001", "name": "稻香集團", "nameEn": "Rice Grain Group",
  "chainCode": "TAO-HS", "chainName": "稻香集團",
  "billName": "稻香集團有限公司", "maName": "稻香集團",
  "tel": "+852 2123 4500", "fax": "+852 2123 4501", "email": "group@ricegrain.example",
  "address": "香港尖沙咀彌敦道63號", "region": "HK",
  "maActive": true, "shopCount": 2,
  "warrantyStart": "2026-01-01T00:00:00.000Z", "warrantyEnd": "2027-12-31T00:00:00.000Z",
  "remark": null, "createdAt": "…", "updatedAt": "…"
}
```

### 6.2 `GET /clients/{clientCode}/shops`

```jsonc
{
  "shops": [{
    "shopCode": "SH001", "clientCode": "C001",
    "name": "稻香-尖沙咀店", "nameEn": "Rice Grain Restaurant - Tsim Sha Tsui",
    "address": "…", "contact": "陳生", "tel": "+852 2123 4567",
    "region": "HK", "maActive": true
  }]
}
```

### 6.3 `GET /shops/{shopCode}`

门店资料；不存在返回 `404` + `404107`。

```jsonc
{
  "shopCode": "SH001", "clientCode": "C001",
  "name": "稻香-尖沙咀店", "nameEn": "…", "address": "…", "contact": "陳生",
  "tel": "+852 2123 4567", "region": "HK", "maActive": true,
  "client": { "clientCode": "C001", "name": "稻香集團" },
  "lat": 22.2988, "lng": 114.1722,
  "broadbandCompany": "HKT", "broadbandExpiry": "2027-03-31T00:00:00.000Z",
  "fixedIp": true, "currentIp": "112.120.34.30",
  "method1": "TeamViewer", "port1": 5938, "method2": "AnyDesk", "port2": 7070,
  "remoteContact": "陳生 / +852 9123 4567", "remoteRemark": "…",
  "remoteUpdatedAt": "2026-09-23T09:17:13.000Z", "createdAt": "…", "updatedAt": "…"
}
```

### 6.4 `GET /shops/{shopCode}/hardware`

`limit` 默认 100、上限 200；门店不存在返回 `404` + `404107`。

```jsonc
{
  "shop": { "shopCode": "SH001", "name": "稻香-尖沙咀店",
            "client": { "clientCode": "C001", "name": "稻香集團" } },
  "hardware": [{
    "id": "DEV-SH001-01", "sn": "PP975500W003260043",
    "model": { "code": "PP-9755W", "nameZh": "15.6 吋輕觸電腦",
               "nameEn": "FEC PP-9755W 15.6-inch Terminal", "brand": "FEC" },
    "equipmentType": { "code": "TOUCH_PC", "nameZh": "輕觸電腦", "nameEn": "Touch Terminal" },
    "equipmentStatus": "CUSTOMER" | "SEITO_EQUIPMENT",
    "status": "IN_USE" | "IDLE" | "UNDER_REPAIR" | "WRITTEN_OFF" | "ON_LOAN",
    // 原保养
    "warrantyScope": "PARTS_AND_LABOUR" | "LABOUR_ONLY",
    "warrantyStart": "2026-01-01T00:00:00.000Z" | null,
    "warrantyEnd": "2027-12-31T00:00:00.000Z" | null,
    // 现时保养（续保后与原始值不同）
    "currentWarrantyScope": "PARTS_AND_LABOUR" | "LABOUR_ONLY" | null,
    "currentWarrantyStart": "2026-01-01T00:00:00.000Z" | null,
    "currentWarrantyEnd": "2027-12-31T00:00:00.000Z" | null,
    "deliveredAt": "2026-01-10T00:00:00.000Z" | null,
    "startUseDate": "2026-01-15T00:00:00.000Z" | null,
    "location": "前台收銀位" | null,
    "locationAdditional": "收銀台 1 號機" | null,
    "remark": null
  }]
}
```

### 6.5 `GET /hardware/by-sn/{sn}`

返回单台设备并附带 `shop` 与 `client`；SN 不存在返回 `404` + `404101`。

## 7. 维修单 `/records` `/photos`

### POST /photos（multipart）
`{opId, jobId, hwKey, category: machine|before|after|remark, file}` → `res.data.photoId`。
**幂等** by opId；离线时入 outbox 优先于 record.submit 上传。

### 7.1 record.submit payload（经 /sync/batch）

```jsonc
{
  "jobId": "J2026-01024",
  "deliveryNoteNo": "DN123",                    // 送貨單號碼，可空
  "hardware": [ {
    "hwKey": "uuid-本地硬件键",
    "sn": "XD7R005035", "modelCode": "PP-9755W",
    "equipmentStatus": "CUSTOMER"|"SEITO_EQUIPMENT",
    "photos": { "machine": ["p1"], "before": ["p2"], "after": ["p3"], "remark": [] },
    "problem": { "problem":"...","problemSet":"PS01","problemCause":"...",
                 "solution":"...","remark":"..." },
    "parts": [ {"partCode":"PART-001","qty":1} ],
    "loan":  { "action":"none"|"collect"|"repair"|"replace", "targetSn":"..." } 
  } ],
  "fees": [ {"type":"TRANSPORT","amount":1000} ],
  "signature": { "signerName":"陳先生","signerRole":"店長",
                 "imagePhotoId":"pSign",                     // 签名图先走 /photos 上传
                 "signedAt":"...","lat":22.3,"lng":114.1,"accuracyM":20 }
}
```

服务端校验顺序：归属(jobStillMine) → 围栏(≤100m) → 幂等 → 生成 SR 号 → 写 `li_service_record` 族表 → `res.data.srNo`。

## 8. 交付 `/delivery`（须在线）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/records/{srNo}/jpg` | 返回 JPG URL（服务端渲染，紧凑排版分页） |
| POST | `/records/{srNo}/qr` | 签发下载 token，返回 `{qrContent, expiresAt, ttlSec:1800}` |
| GET | `/download/{token}` | QR 指向地址；exp 校验，过期 410 |
| POST | `/records/{srNo}/send` | `{channel:"email","to":"..."}`（WhatsApp 走客户端 `whatsapp://`，不经后端） |
| GET | `/records/{srNo}` | P23「選擇以往維修單」补发数据源 |

## 9. 推送消息格式（CloudEvents 1.0）

> **⚠️ 旧格式已废弃 —— 此需求忽略**
>
> 原格式 `{ "type": "job.created|...", "jobId", "jobNo", "summary": "已轉派予其他同事", "traceId" }` 不再使用，原因：
> 1. `summary` 是服务端硬编码文案，无法支持 App 的简/繁/英三语，文案必须由接收方组装；
> 2. 文案字段容易夹带客户信息（店名、地址），与本节「消息不含客户 PII」自相矛盾；
> 3. 缺少标准信封（无事件 ID、无发生时间），无法做去重、重试与事件总线对接。
>
> 后端现在**只推送纯结构化数据，不携带任何文案**。

### 9.1 事件类型

| `type` | 触发 |
| --- | --- |
| `job.created` | 新建工单 |
| `job.updated` | 字段编辑（`PATCH /jobs/{id}`）、负责人状态变更（`PATCH /jobs/{id}/staff-status`） |
| `job.cancelled` | 工单被取消（`status → CANCELLED`） |
| `job.completed` | 工单完成（`status → COMPLETED`） |
| `job.reopened` | 已取消/已完成的工单被重开（`status → OPEN`） |
| `job.deleted` | 预留：真删除接口未实现 |
| `job.reassigned` | 预留：转派接口未实现 |

> 客户端可用 `job.cancelled` / `job.completed` 直接把该单从列表移除，无需重拉；
> `job.reopened` / `job.created` / `job.updated` 建议重拉列表。

> 事件只推给该工单的负责人（`staff:<assigneeId>` 房间），改派时同时通知原负责人；**不是全局广播**。

推送统一使用 **CloudEvents 1.0** 信封，WebSocket 与 FCM 复用同一结构：

```jsonc
{
  "specversion": "1.0",
  "id": "0f8fad5b-d9cb-469f-a165-70867728950e",   // 事件唯一 ID，客户端去重
  "source": "seito-licence-server",
  "type": "job.created",                            // 见下方「事件类型」表
  "subject": "J2026-01024",                         // = data.jobId，便于路由/去重
  "time": "2026-12-14T02:00:00.000Z",               // 事件发生时间（UTC）
  "traceid": "0b9c7f3e-...",                        // CloudEvents 扩展属性
  "data": {
    "jobId": "J2026-01024",
    "jobNo": "2610-01024",
    "assigneeId": "1000001",
    "category": "booked_today"
  }
}
```

约定：

- `data` **只放结构化字段**：不含 `summary`/任何文案，不含店名、地址、联系人、电话等客户信息。
- 通知与卡片文案由接收方按 `type` + `data.jobNo` 用本地 ARB 资源组装，服务端不下发可展示文本。
- 需要店名、地址等详情时，按 `data.jobId` 调 `GET /jobs/{jobId}` 拉取，不要在推送里携带。
- 事件不落库：断线重连后必须重新拉取列表补偿，不能只依赖事件增量。
- FCM 的 data 消息要求所有值为字符串，发送时把整个事件序列化为单个字段（如 `{"ce": "<json>"}`），结构不变。

## 10. 客户端映射速查

| 错误码 | App 行为 |
|---|---|
| 401101 SESSION_REVOKED | 清 session → P02「登入已失效」页（草稿保留） |
| 401102 SESSION_EXPIRED | 清 session → P03「02:00」页 |
| 403101 GEOFENCE_REJECT | op 置 failed；提示返回 100m 内重试 |
| 403100 工单已转派 | 卡片置灰 removedByServer + 通知 |
| 409100 | 按服务端返回结果视为已同步 |
