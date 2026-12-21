# App 端 API 使用指南（交接）

> 面向 Flutter App 开发。只列 **App 会用到** 的接口与字段；完整清单见 `docs/api-reference.md`。
> 最后更新：2026-12-17。

## 1. 基础

| 项 | 值 |
| --- | --- |
| Base URL（本机） | `http://localhost:3000/api` |
| Base URL（Android 模拟器） | `http://10.0.2.2:3000/api` |
| Base URL（真机/局域网） | `http://<你的电脑IP>:3000/api` |
| WebSocket | `ws://<host>:3000/ws`（Socket.IO，namespace `/ws`） |
| 鉴权 | 登录已实现（OTP）。`AUTH_ENFORCE=true` 时除公开接口外都要带 `Authorization: Bearer <token>`；当前默认 `false`，不带也能访问（只记日志），见 §1.3 |
| 限流 | 读 120/min、写 30/min、上传 10/min（超限 `429` + `429100`） |

启动时建议先打 `GET /api/health`，返回 `"status":"ok","db":"up"` 说明服务和库都正常。

### 1.1 统一信封

```jsonc
{
  "code": 200000,          // 唯一判断依据：200000 ≤ code < 300000 为成功
  "message": "OK",         // 英文开发者信息，不要直接展示给用户
  "data": { },             // 失败时为 null
  "traceId": "…",          // 报障时带上它
  "timestamp": "…"
}
```

### 1.2 App 需要处理的错误码

| 码 | HTTP | 含义 | App 建议提示 |
| --- | --- | --- | --- |
| `400100` | 400 | 参数不合法 | 检查表单 |
| `400102` | 400 | 员工未绑定邮箱 | 联系管理员 |
| `401100` | 401 | 未登录 / token 失效 | 回登录页重新登录 |
| `401101` | 401 | 会话被新登录顶掉 | 提示「已在其他裝置登入」→ 回登录页 |
| `401102` | 401 | 会话自然过期 | 回登录页重新登录 |
| `401103` | 400 | 验证码错误 | 提示剩余次数 |
| `401104` | 400 | 验证码过期 / 未申请 | 重新获取验证码 |
| `401105` | 400 | 验证码错误次数超限 | 重新获取验证码 |
| `403101` | 403 | 不在店铺 100m 内（**当前服务端已临时关闭**） | 请靠近店铺后重试 |
| `403102` | 403 | 当前状态不允许该操作 | 刷新后重试 |
| `404100` | 404 | 工单不存在 | 刷新列表 |
| `404101` | 404 | 硬件 SN 不存在 | 检查 SN |
| `404104` | 404 | 工号不存在 | 检查工号 |
| `404105` / `404106` | 404 | 零件 / 型号不存在 | 刷新 |
| `409100` | 409 | 幂等冲突（同 opId 不同 payload） | 内部错误 |
| `409200` | 409 | 该工号已有活跃会话，需确认强制登录 | 弹二次确认后带 `force: true` 重试 |
| `413100` | 413 | 上传文件 >5MB | 压缩后重试 |
| `415100` | 415 | 上传类型不支持 | 只支持图片 |
| `429100` | 429 | 触发限流 | 稍后再试 |
| `429200` | 429 | 验证码重发冷却中 | `data` 带 `{ retryAfterSec, cooldownEndsAt }`，按钮按截止时间倒数 |
| `500100` | 500/503 | 服务端错误 | 稍后重试 |
| `500101` | 500 | 验证码邮件发送失败 | 稍后重试 |

> 验证码相关错误（`401103`–`401105`）HTTP 状态是 **400**，不是 401 —— 不要把它们当成「掉线」去清会话。

### 1.3 登录与鉴权（OTP）

```
POST /api/auth/otp/send     { "staffId": "0001234", "language": "zh-TW" }
  → 200 { emailMasked: "m***@seitopos.com",
          expiresAt: "2026-12-18T03:00:00.000Z",
          cooldownEndsAt: "2026-12-18T02:50:00.000Z" }
  // language 可选：zh-CN / zh-TW / en，为空或无法识别回退 zh-TW
  // 60s 重发冷却：冷却内再请求 → 429 + 429200，已发出的码仍然有效、不会被顶掉
  → 429 { code: 429200, message: "...",
          data: { retryAfterSec: 37,
                  cooldownEndsAt: "2026-12-18T02:50:00.000Z" } }
  // retryAfterSec = 剩余秒数；cooldownEndsAt = 冷却截止时间，前端对它倒数即可

POST /api/auth/otp/verify   { "staffId": "0001234", "code": "123456" }
  → { token, expiresAt, staff: { staffId, name, nameEn, position, initials } }
```

**单设备登录（二次确认）**

同一工号同一时间只允许一个有效会话。验证码正确、但该工号已有活跃会话时：

1. 第一次 `verify`（不带 `force`）返回 **409 + `409200`**，验证码**不核销**
2. App 弹确认框（文案参考）：
   - 標題：`此工號已在其他裝置登入`
   - 內容：`工號 {staffId} 目前已在其他裝置登入。繼續登入將使原裝置登出，是否繼續？`
   - 按鈕：`取消` / `強制登入`
3. 用户确认后，用**同一个验证码**带 `{ "force": true }` 再调一次 `verify`
4. 旧设备会**先通过 WS 收到 `session.revoked`**（见 §9），应提示「已在其他裝置登入」并回登录页；
   若 WS 断开，下一次请求会收到 **`401101`** 兜底

> 验证码在第一次校验时不会失效，所以不需要重新收邮件。

**主动登出**

```
POST /api/auth/logout     Authorization: Bearer <token>
  → { loggedOut: true }
```

- 退出登录时调用，服务端立即删除该 token
- 被顶掉（`401101`）或过期（`401102`）时**不要**调用，直接清本地 token 即可
- 删除后同一 token 的所有连接一起失效

- 验证码 6 位数字，10 分钟有效；错误次数超过 5 次需重新获取
- **工号即 `staffId`**：7 位纯数字字符串（如 `0001234`、`1000001`），要保留前导零，不要转成数字
- token 有效期 24h；会话存在数据库，**服务端重启不会掉线**（但换库/清库会失效）
- 登录成功后，除下面这些公开接口外，其余请求都要带：

```
Authorization: Bearer <token>
```

| 公开接口（不需要 token） |
| --- |
| `GET /api` |
| `GET /api/health` |
| `POST /api/auth/otp/send`、`POST /api/auth/otp/verify` |

- 服务端开关 `AUTH_ENFORCE`：schema 默认 `false`，**当前本地环境已设为 `true`**。切 `true` 后：
  缺少/无效 token → **401 + `401100`**；被新登录顶掉 → **401101**；自然过期 → **401102**
- 收到 `401100` / `401101` / `401102` → 清本地 token，回登录页；不要把后端 `message` 直接展示给用户
- token 存平台安全存储（Keychain / EncryptedSharedPreferences），不要放普通 SharedPreferences 或日志里

## 2. 今日工单列表

```
GET /api/jobs/today?staffId=1000001   # 只看自己的（必须带 staffId）
```

> 不传 `staffId`（或传空）会返回**空列表**，不会返回全员工单，也不报错；员工不存在同样返回空。
> `staffId` 就是 7 位工号，与登录时用的工号一致。

筛选口径：`status=OPEN` ∧ `type=FIELD_SUPPORT` ∧ `assigneeId=staffId`，**不按日期过滤**——预约在未来、或者已过预约时间但还没做完的单都会返回，靠 `category` 区分颜色。

响应 `data.jobs` 是 `JobDetail[]`，App 需要的字段：

```jsonc
{
  "jobId": "J2026-1006",
  "jobNo": "2612-01006",
  "category": "urgent",       // urgent | booked_today | no_ma | booked_future | normal（服务端已算好，5 色直接用）
  "myStatus": "pending",      // pending | enRoute | onSite | repairing | awaitingSign | completed
  "status": "OPEN",           // 工单本身状态：OPEN | COMPLETED | CANCELLED
  "priority": "NORMAL",
  "problem": "收銀機無法開機",
  "createdAt": "2026-12-16T01:00:00.000Z",
  "expectedArriveAt": null,   // 预订到场时间；null = 无预订
  "bookingStartInMin": null,
  "departedAt": null,         // 出发时间（PATCH staff-status 写入）
  "arrivedAt": null,          // 到场时间（PATCH staff-status 写入）
  "arrivedLat": null, "arrivedLng": null,
  "offlineReported": false,
  "shop": {
    "shopCode": "SH001", "clientCode": "C001",
    "name": "稻香-尖沙咀店", "address": "…", "contact": "陳生", "tel": "+852 …",
    "region": "HK",            // HK | MO | CN
    "lat": 22.2988, "lng": 114.1722   // 围栏/地图用
  },
  "client": { "clientCode": "C001", "name": "稻香集團" },
  "assignee": { "staffId": "1000001", "name": "陳大文", "nameEn": "Frankie Chan", "initials": "FC" }
}
```

> `myStatus` 是**负责人进度**，`status` 是**工单业务状态**，两者独立。

## 3. 工单详情

```
GET /api/jobs/{jobId}
```

返回同上单个对象。不存在 → `404100`。

## 4. 更新负责人状态（最常用）

```
PATCH /api/jobs/{jobId}/staff-status
```

```jsonc
// 我現在過去
{ "status": "EN_ROUTE" }

// 到場確認
{ "status": "ON_SITE", "lat": 22.2989, "lng": 114.1723 }

// 取消前往
{ "status": "PENDING" }

// 取消到场
{ "status": "EN_ROUTE" }
```

服务端按「当前状态 + 目标状态」判断，规则：

| 当前 → 目标 | 含义 | 副作用 |
| --- | --- | --- |
| `PENDING → EN_ROUTE` | 出发 | 写 `departedAt` |
| `EN_ROUTE → ON_SITE` | 到场 | 写 `arrivedAt/arrivedLat/arrivedLng` |
| `ON_SITE → EN_ROUTE` | 取消到场 | 清到达字段 |
| `EN_ROUTE → PENDING` | 取消出发 | 清 `departedAt` |

- **幂等**：目标与当前相同 → 200 成功，不会重复写库
- 非法组合 → `403` + `403102`
- 围栏：由服务端 `GEOFENCE_ENABLED` 控制，默认关闭（>100m 也放行）；开启后返回 `403101`
- 成功后 WebSocket 推 `job.updated`

> ⚠️ 旧接口 `POST /api/sync/batch` **已停用**，固定返回 `501`。请勿再调用。

## 5. 完工

```
PATCH /api/jobs/{jobId}/status
{ "status": "COMPLETED" }
```

- 服务端会把 `staffJobStatus` 同步置为 `COMPLETED`
- 可逆：`COMPLETED → OPEN`（重开，`staffJobStatus` 复位 `PENDING`）
- 非法迁移 → `403102`

> 维修单模块未实现前，「客户签署提交」先用这个接口完工；`record.submit` 属于未实现范围。

## 6. 店铺 / 硬件（P07-P08）

```
GET /api/shops/{shopCode}/hardware?limit=100
```

```jsonc
// data = { shop: {...}, hardware: [...] }
{
  "id": "DEV-SH001-01",
  "sn": "PP975500W003260043",
  "model": { "code": "PP-9755W", "nameZh": "15.6 吋輕觸電腦", "nameEn": "…", "brand": "FEC" },
  "equipmentType": { "code": "TOUCH_PC", "nameZh": "輕觸電腦", "nameEn": "Touch Terminal" },
  "equipmentStatus": "CUSTOMER",          // CUSTOMER | SEITO_EQUIPMENT（借机）
  "status": "IN_USE",                     // IN_USE | IDLE | UNDER_REPAIR | WRITTEN_OFF | ON_LOAN
  "warrantyScope": "PARTS_AND_LABOUR",    // PARTS_AND_LABOUR | LABOUR_ONLY
  "warrantyStart": "…", "warrantyEnd": "…",
  "currentWarrantyScope": "…",            // 续保后的现时值（与原始值可能不同）
  "currentWarrantyStart": "…", "currentWarrantyEnd": "…",
  "deliveredAt": "…", "startUseDate": "…",
  "location": "前台", "locationAdditional": "…", "remark": "…"
}
```

```
GET /api/hardware/by-sn/{sn}     # 扫 SN 查硬件 + 最近 5 次维修记录；不存在 → 404101
GET /api/shops?kw=               # 门店列表（建单/选择用）
GET /api/shops/{shopCode}        # 门店资料
GET /api/clients?kw=             # 客户列表（含设备数）
GET /api/staff                   # 员工列表
```

**扫 SN（P08）**：`GET /api/hardware/by-sn/{sn}` 一次返回设备 + 门店/客户 + 最近 5 次维修记录，
不需要再请求维修记录列表接口。

完整响应（`data` 就是设备字段 + `shop` / `client` / `records`）：

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "id": "DEV-SH001-01",
    "sn": "PP975500W003260043",
    "model": {
      "code": "PP-9755W",
      "nameZh": "15.6 吋輕觸電腦",
      "nameEn": "FEC PP-9755W 15.6-inch Terminal",
      "brand": "FEC"
    },
    "equipmentType": { "code": "TOUCH_PC", "nameZh": "輕觸電腦", "nameEn": "Touch Terminal" },
    "equipmentStatus": "CUSTOMER",              // CUSTOMER | SEITO_EQUIPMENT（借机）
    "status": "IN_USE",                         // IN_USE | IDLE | UNDER_REPAIR | WRITTEN_OFF | ON_LOAN
    "warrantyScope": "PARTS_AND_LABOUR",        // 原始保养范围
    "warrantyStart": "2026-01-01T00:00:00.000Z",
    "warrantyEnd": "2027-12-31T00:00:00.000Z",
    "currentWarrantyScope": "PARTS_AND_LABOUR", // 续保后的现时值
    "currentWarrantyStart": "2026-01-01T00:00:00.000Z",
    "currentWarrantyEnd": "2027-12-31T00:00:00.000Z",
    "deliveredAt": "2026-01-10T00:00:00.000Z",
    "startUseDate": "2026-01-15T00:00:00.000Z",
    "location": "前台收銀位",
    "locationAdditional": "收銀台 1 號機",
    "remark": null,
    "shop": { "shopCode": "SH001", "name": "稻香-尖沙咀店" },
    "client": { "clientCode": "C001", "name": "稻香集團" },
    "records": [ /* 见下，按 repairedAt 倒序，最多 5 条；没有记录时是 [] */ ]
  },
  "traceId": "db07a3da-1a75-4317-b7b8-b0af103e02cd",
  "timestamp": "2026-12-17T07:10:14.167Z"
}
```

`data.records[]` 每条：

```jsonc
{
  "srNo": "SR300001",
  "sn": "PP975500W003260043",                 // 与查询的 SN 一致
  "type": "SR",                               // SR 现场 / RM 遥控
  "repairedAt": "2026-12-10T03:20:00.000Z",   // 卡片左上日期时间
  "jobId": "J2026-90001",                     // 历史数据可能为 null
  "jobNo": "2612-90001",                      // 同上
  "staffId": "1000001",
  "problem": "收銀機無法開機",                  // P09 五个只读字段
  "problemSet": "電源模組",
  "problemCause": "電源板老化",
  "solution": "更換電源板並測試",
  "remark": "已恢復正常"
}
```

错误响应：

```jsonc
// SN 不存在：HTTP 404
{ "code": 404101, "message": "Hardware XD7R999999 not found", "data": null, "traceId": "…", "timestamp": "…" }

// 未带 token：HTTP 401
{ "code": 401100, "message": "Missing or invalid session token", "data": null, "traceId": "…", "timestamp": "…" }
```

- `records: []` = 设备存在但**没有维修记录**，不是错误
- `404101` = **SN 不存在**，应提示「查無此 SN」
- P08 列表卡片用 `repairedAt` + `srNo` + `problem`；点进 P09 详情直接用同一份数据，无需再请求

## 7. 零件搜索（P10）

```
GET /api/models                                # 型号列表
GET /api/models/{modelCode}/parts?kw=&sort=min_stock_desc   # 某型号的合用零件
GET /api/parts?kw=&modelCode=&sort=&status=    # 全局零件搜索
GET /api/parts/{code}                          # 零件详情
GET /api/parts/{code}/models                   # 该零件适用型号
```

零件字段：

```jsonc
{
  "code": "PART-001", "nameZh": "打印頭", "nameEn": "Print Head",
  "stock": 12, "minStock": 8, "maxStock": 50,
  "price": 680, "cost": 320, "maxDiscount": 0, "currency": "HKD",
  "iconUrl": "/static/seed/parts/print-head.svg",   // 相对路径，需拼后端 origin
  "status": "ACTIVE"
}
```

`kw` 同时匹配编号 / 中文名 / 英文名；`sort` 可选 `min_stock_desc`（默认）、`code_asc`。
`GET /api/models` 每项只有 `code / nameZh / nameEn / brand`。
`GET /api/parts/{code}` 额外返回 `modelCodes`（合用型号 code 列表）。

## 8. 图片上传（维修照片）

```
POST /api/uploads      multipart，字段名 file
```

- ≤5MB，`image/png|jpeg|webp|gif`
- 返回 `{ "url": "/uploads/<uuid>.png" }`，数据库只存这个相对路径
- 相对路径要拼上后端 origin（如 `http://192.168.9.59:3000/uploads/...`）

## 9. 实时推送（WebSocket）

握手时带上登录 token：

```dart
IO.io('ws://<host>:3000/ws', <String, dynamic>{
  'transports': ['websocket'],
  'auth': {'token': token},
});
```

- 服务端 `AUTH_ENFORCE=true` 时，无效/缺失 token 会收到 `connect_error: unauthorized`，需重新登录后再连
- 当前默认 `false`：不带也能连，只在服务端记日志
- 连上后断线重连由 Socket.IO 自动处理；重连成功建议重新拉一次 `GET /jobs/today`

```jsonc
// 事件名 = CloudEvents 的 type
job.created | job.updated | job.cancelled | job.completed | job.reopened
session.revoked
（job.deleted 为预留，当前不会发出）

// 载荷（无任何文案、无客户 PII）
{
  "specversion": "1.0", "id": "…", "source": "seito-licence-server",
  "type": "job.created", "subject": "J2026-1006",
  "time": "…", "traceid": "…",
  "data": { "jobId": "J2026-1006", "jobNo": "2612-01006", "assigneeId": "1000001", "category": "urgent" }
}
```

- `job.cancelled` / `job.completed` → 该单已不在今日列表，可本地移除
- `job.reopened` → 重新拉列表（单子回到 OPEN）
- `job.created` / `job.updated` → 重新拉 `GET /jobs/today`（事件不落库，重拉是唯一真相）
- `session.revoked` → 账号已在其他装置登录：
  ```jsonc
  {
    "specversion": "1.0", "type": "session.revoked", "subject": "0001234",
    "data": { "staffId": "0001234", "reason": "signed_in_elsewhere" }
  }
  ```
  收到后弹「此帳號已在其他裝置登入」→ 清本地 token → 回登录页。
  **只推给该工号的连接**，所以握手必须带 token；没收到时下一次 HTTP 请求会返回 `401101` 兜底。
- `job.updated` 也包含**负责人状态变更**（出发 / 到场），收到后重拉即可
- 目前**全量广播**，不按 `assigneeId` 过滤（鉴权已接入，但分房间仍未实现）
- `job.deleted` 暂无对应接口，实际不会发出
- `job.reassigned` → 负责人被转派，`data` 带原负责人与新负责人：

  ```jsonc
  {
    "specversion": "1.0", "type": "job.reassigned", "subject": "J2026-1006",
    "data": {
      "jobId": "J2026-1006", "jobNo": "2612-01006",
      "fromAssigneeId": "1000001", "toAssigneeId": "1000002",
      "assigneeId": "1000002", "category": "normal"
    }
  }
  ```

  处理：`fromAssigneeId === 我的工号` → 从列表移除；`toAssigneeId === 我的工号` → 重拉列表；
  两者都不是则忽略。若同时改了其他字段，服务端只发 `job.reassigned`，重拉即可拿到全部变化。

## 10. 未实现（别依赖）

| 项 | 状态 |
| --- | --- |
| 02:00 强制过期（`401102`） | 未实现（token 24h 自然过期） |
| WS 工单事件按 `staffId` 分房间 | 未实现（`job.*` 仍全量广播；`session.revoked` 已定向推送） |
| `GET /sync/snapshot`（离线快照） | 未实现 |
| `POST /sync/batch` | **已停用**（501） |
| 维修单、`record.submit`、JPG/QR/邮件 | 未实现 |
| 硬件维修记录查询 | 未实现 |
| FCM / `POST /devices/push-token` | 未实现 |
| 工单删除 / 转派 | 未实现 |
| 远程工单（`type=REMOTE`） | 只有枚举，无建单入口、无远程字段与流程；当前所有工单都是 `FIELD_SUPPORT` |

## 11. 联调 checklist

1. `GET /api/health` → `status=ok, db=up`
2. `POST /api/auth/otp/send` → `emailMasked` 有值；收到验证码后 `POST /api/auth/otp/verify` → 拿到 `token`
3. 之后所有请求带 `Authorization: Bearer <token>`；WS 握手带 `auth.token`
4. `GET /api/jobs/today?staffId=1000001` → 有工单；去掉 `staffId` 应返回空列表
5. 详情页点「我現在過去」→ `PATCH .../staff-status {status:EN_ROUTE}` → 200，`myStatus` 变 `enRoute`
6. 点「到場確認」→ `{status:ON_SITE, lat, lng}` → 200，`myStatus` 变 `onSite`，`arrivedAt` 有值
7. 点「完工」→ `PATCH .../status {status:COMPLETED}` → 200
8. 另开 Web 端建一张单 → App 应在几秒内收到 `job.created` 并刷新列表
9. 手动删掉本地 token 再请求 → 服务端开启强制后应收到 `401` + `401100`，App 回到登录页
10. 同一工号在第二台设备走完整登录 → 第二次 `verify` 返回 `409` + `409200`；确认后带 `force: true` 重试成功，第一台设备的请求收到 `401` + `401101`
11. Web 详情页把工单改派给另一名员工 → 新负责人收到 `job.reassigned`（`toAssigneeId` = 自己），原负责人收到同一事件（`fromAssigneeId` = 自己）

### 常见问题

| 现象 | 原因 |
| --- | --- |
| 所有请求失败 / `network` | base URL 不对：Android 模拟器要用 `10.0.2.2`，真机要用局域网 IP |
| iOS 真机请求被拒 | ATS 限制明文 HTTP（开发期已在 `Info.plist` 放开） |
| Android 9+ 明文被拒 | `usesCleartextTraffic="true"`（已配置） |
| `401` + `401100` | 没带 `Authorization` 或 token 已失效 → 重新登录 |
| WS `connect_error: unauthorized` | 握手没带 `auth.token`，或 token 已失效 |
| `401103` | 验证码错误（HTTP 是 400，不是掉线） |
| `403102` | 状态机不允许，比如已完成单再点「出发」 |
| `501` | 调了已停用的 `/sync/batch` |
