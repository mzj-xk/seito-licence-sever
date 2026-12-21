# App 端 API 交接文档

> 面向 App（Flutter）开发同事。本文只列**当前后端真实可用**的接口，所有示例都是本机实测返回。
> 后端正在从新库迁回旧 POS 库，**未恢复的接口统一返回 `501` + `501000`**，不要依赖。
> 最后更新：2026-12-21。

## 0. 先看这里：和旧文档的差异

| 旧文档 | 现在 | 说明 |
| --- | --- | --- |
| `GET /api/jobs/today?staffId=xxx` | `GET /api/jobs` | 路径改了；`staffId` **不再从 query 传**，服务端用 token 里的工号；传 `staffId` 会报 `400100` |
| `PATCH /api/jobs/{id}/staff-status` | 已恢复：`PATCH /api/jobs/{jobNumber}/staff-status` | App P05「我現在過去 / 到場確認」，见 §6.4；**仅 App，Web 调用 403** |
| `PATCH /api/jobs/{id}/status` | 未开放 | 完工暂无写接口 |
| `GET /api/hardware/by-sn/{sn}` | `GET /api/hardware/{sn}` | 路径改了；默认返回最近 **5** 条维修记录，`limit=all` 返回全部 |
| `GET /api/models/{modelCode}/parts` | 已删除 | 用 `GET /api/parts?modelCode=xxx` 代替（旧路径现在返回 `501`） |
| `POST /api/uploads` | 未开放 | 照片上传返回 `501` |
| WS `job.created` / `job.updated` / … | 不再推送 | 目前只推 `session.revoked` |
| `GET /api/staff` | 已开放（只读） | 员工目录，`kw` / `limit` 可选 |
| `POST /api/jobs`、`PATCH /api/jobs/{jobNumber}`、`PATCH /api/jobs/{jobNumber}/assignee`、`PATCH /api/jobs/{jobNumber}/status` | 已实现，但**仅 Web 调试端** | **App 不得调用**；也不推送任何 WebSocket 事件 |

错误码沿用原来的编号（`401100` / `404101` / `409200` …），新增 `501000`（迁移期未实现）。

## 1. 接口总览

| 方法 | 路径 | 用途 | 鉴权 |
| --- | --- | --- | --- |
| GET | `/api/health` | 探活（服务 + 数据库） | 公开 |
| POST | `/api/auth/otp/send` | 发送登录验证码到工号邮箱 | 公开 |
| POST | `/api/auth/otp/verify` | 校验验证码换 token | 公开 |
| POST | `/api/auth/logout` | 主动登出 | 需要 |
| GET | `/api/jobs` | 我的开放工单列表 | 需要 |
| GET | `/api/jobs/{jobNumber}` | 工单详情 | 需要 |
| GET | `/api/shops` | 门店列表（建单/选择用） | 需要 |
| GET | `/api/shops/{shopCode}` | 门店资料 | 需要 |
| GET | `/api/shops/{shopCode}/hardware` | 门店已登记设备（P07） | 需要 |
| GET | `/api/hardware/{sn}` | 扫 SN 查设备 + 维修记录（P08/P09） | 需要 |
| GET | `/api/shops/{shopCode}/records` | 门店维修记录（P11，默认最近 10 条） | 需要 |
| GET | `/api/records/{srNo}` | 维修单只读详情（P09，5 个问题字段） | 需要 |
| GET | `/api/clients` | 客户列表 | 需要 |
| GET | `/api/clients/{clientCode}` | 客户资料 | 需要 |
| GET | `/api/clients/{clientCode}/shops` | 客户名下门店 | 需要 |
| GET | `/api/staff` | 员工目录（建单/改派下拉） | 需要 |
| GET | `/api/models` | 设备型号目录（零件筛选下拉） | 需要 |
| GET | `/api/parts` | 零件搜索 | 需要 |
| GET | `/api/parts/{code}` | 零件详情 | 需要 |
| GET | `/api/parts/{code}/models` | 该零件适用的设备型号 | 需要 |
| WS | `ws://<host>:3000/ws` | 实时推送（Socket.IO，namespace `/ws`） | 握手带 token |

除 `/api/health`、`/api/auth/otp/send`、`/api/auth/otp/verify` 外，其余接口都必须带：

```
Authorization: Bearer <token>
```

## 2. 基础约定

### 2.1 Base URL

| 场景 | 值 |
| --- | --- |
| 本机 | `http://localhost:3000/api` |
| Android 模拟器 | `http://10.0.2.2:3000/api` |
| 真机 / 局域网 | `http://<电脑IP>:3000/api` |
| WebSocket | `ws://<host>:3000/ws` |

`/api` 是全局前缀，路径里不要再重复写。

### 2.2 统一信封

成功和失败都是同一个外壳，**只认 `code`**：

```jsonc
{
  "code": 200000,              // 200000 ≤ code < 300000 视为成功
  "message": "OK",             // 英文开发者信息，不要直接展示给用户
  "data": { },                 // 失败时通常为 null，个别错误带结构化信息
  "traceId": "6cde97f3-…",     // 报障时带上它（响应头 X-Trace-Id 同值）
  "timestamp": "2026-12-21T06:43:20.108Z"
}
```

### 2.3 数据类型约定

| 项 | 约定 |
| --- | --- |
| 时间 | ISO 8601 UTC 字符串，带毫秒：`2026-12-21T06:43:20.108Z`；展示时自行转 HKT（UTC+8） |
| 工号 `staffId` | **7 位字符串**，保留前导零（`0001018`），不要转 int |
| 编号 `jobNo` / `sn` / `shopCode` / `part.code` | 字符串，保留原样（含空格清理后的值） |
| 金额 | 数字（HKD），不是字符串；`currency` 目前固定 `HKD` |
| 空值 | 统一 `null`，不返回空字符串（个别历史字段例外，见各接口说明） |
| 分页 | 当前都是 `limit`，返回 `total` 表示**符合条件总数**（不一定等于本次返回条数） |

### 2.4 参数校验很严格

服务端 `ValidationPipe` 开了白名单，**多传一个未声明的参数直接 400**：

```jsonc
// GET /api/jobs?staffId=0001018
{ "code": 400100, "message": "property staffId should not exist", "data": null, … }
```

所以不要顺手加缓存破坏参数（`_t=`、`staffId=` 等），会直接失败。

### 2.5 限流

| 范围 | 限制 |
| --- | --- |
| 普通接口 | 120 次 / 分钟 / IP |
| `POST /api/auth/otp/send` | 5 次 / 分钟 |
| `POST /api/auth/otp/verify` | 10 次 / 分钟 |

超限：HTTP `429` + `429100`，`data.retryAfterSec` 是建议等待秒数。

## 3. 错误码

### 3.1 当前接口会返回的码

| 码 | HTTP | 含义 | App 建议处理 |
| --- | --- | --- | --- |
| `400100` | 400 | 参数不合法（类型/枚举/多传参数） | 检查参数，属于开发错误 |
| `400102` | 400 | 该工号未绑定邮箱 | 提示联系管理员 |
| `401100` | 401 | 未登录 / token 无效 | 清 token，回登录页 |
| `401101` | 401 | 会话被新登录顶掉 | 提示「已在其他裝置登入」→ 回登录页 |
| `401102` | 401 | 会话自然过期（24h） | 回登录页重新登录 |
| `401103` | 400 | 验证码错误 | 提示剩余次数（`data.remainingAttempts`） |
| `401104` | 400 | 验证码过期 / 未申请 | 重新获取验证码 |
| `401105` | 400 | 验证码错误次数超限 | 重新获取验证码 |
| `403100` | 403 | 该接口仅限 App（Web 调用被拒） | 属于调错端 |
| `403102` | 403 | 负责人进度不允许该迁移（如 `ON_SITE → PENDING`） | 刷新工单后重试 |
| `403103` | 403 | 工号状态不允许登录（离职/停职等） | 提示联系管理员 |
| `404100` | 404 | 工单不存在 | 刷新列表 |
| `404101` | 404 | 硬件 SN 不存在 | 提示「查無此 SN」 |
| `404103` | 404 | 客户不存在 | 刷新 |
| `404105` | 404 | 零件不存在 | 刷新 |
| `404107` | 404 | 门店不存在 | 刷新 |
| `404000` | 404 | 路由/方法不存在（例如对只读接口发 PATCH） | 属于调错接口 |
| `409200` | 409 | 该工号已有活跃会话，需二次确认 | 弹确认框后带 `force: true` 重试 |
| `429100` | 429 | 触发限流 | 稍后重试 |
| `429200` | 429 | 验证码重发冷却中（60s） | `data` 带 `retryAfterSec` / `cooldownEndsAt`，按钮倒计时 |
| `500100` | 500 / 503 | 服务端错误 / 数据库不可用 | 稍后重试 |
| `500101` | 500 | 验证码邮件发送失败 | 稍后重试 |
| `501000` | 501 | 迁移期未实现的接口 | 不要调用 |

> 验证码相关错误（`401103`–`401105`）HTTP 是 **400**，不是 401 —— 不要当成掉线去清会话。

### 3.2 预留但当前不会出现的码

`400101`（opId）、`403100`、`403101`（地理围栏）、`404104`（工号查询）、`404106`（型号）、`409000`、`409100`、`409101`、`413100`、`415100`。
这些随写接口/上传/维修单恢复后才会用到，App 可以先按「通用错误」处理。

### 3.3 错误响应示例

```jsonc
// SN 不存在
{ "code": 404101, "message": "Hardware NOPESN not found", "data": null,
  "traceId": "906cc1ea-…", "timestamp": "2026-12-21T06:43:44.192Z" }

// 未带 token
{ "code": 401100, "message": "Missing or invalid session token", "data": null,
  "traceId": "ee17e8f5-…", "timestamp": "2026-12-21T06:43:44.214Z" }

// 迁移期未实现
{ "code": 501000, "message": "Not implemented during legacy DB migration", "data": null,
  "traceId": "0f6ff6bf-…", "timestamp": "2026-12-21T06:43:44.253Z" }
```

## 4. 登录（OTP）

验证码 6 位数字，发到 `mn_staff.email`，**10 分钟有效**，错误超过 5 次需重新获取。
邮件支持繁体中文 / 简体中文 / 英文，按 `language` 决定。

### 4.1 发送验证码

```
POST /api/auth/otp/send
Content-Type: application/json
```

```jsonc
{ "staffId": "0001018", "language": "zh-TW" }
```

- `staffId`：7 位工号，必填
- `language`：可选，`zh-TW`（默认）/ `zh-CN` / `en`；无法识别时回退 `zh-TW`

成功（HTTP 200）：

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "emailMasked": "m***@seitopos.com",
    "expiresAt": "2026-12-21T06:53:20.000Z"
  },
  "traceId": "…",
  "timestamp": "…"
}
```

60 秒内重复请求（HTTP 429）：

```jsonc
{
  "code": 429200,
  "message": "Please wait 37s before requesting a new code",
  "data": {
    "retryAfterSec": 37,
    "cooldownEndsAt": "2026-12-21T06:44:17.000Z"
  },
  "traceId": "…",
  "timestamp": "…"
}
```

> 冷却期内**已发出的验证码仍然有效**，不会被顶掉；只是不能重发。
> `retryAfterSec` 用来禁用按钮倒计时，`cooldownEndsAt` 用来对齐服务端时间。

### 4.2 校验验证码

```
POST /api/auth/otp/verify
Content-Type: application/json
```

```jsonc
{ "staffId": "0001018", "code": "123456" }
```

成功（HTTP 200）：

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "token": "7YElnP…（32 字节 base64url）",
    "expiresAt": "2026-12-22T06:43:24.000Z",
    "staff": {
      "staffId": "0001018",
      "name": "Mike",
      "nameEn": null,
      "short_name": null,
      "position": null,
      "initials": "M"
    }
  },
  "traceId": "…",
  "timestamp": "…"
}
```

- token 有效期 **24 小时**，存在数据库（`li_app_session`），服务端重启不会掉线
- `initials`：英文名取首字母缩写，中文名取首字
- `position` 旧库无对应字段，固定 `null`

### 4.3 单设备登录（互踢）

同一工号同一时间只允许一个有效会话。

| 步骤 | 请求 | 返回 |
| --- | --- | --- |
| 1 | `verify`（不带 `force`） | 若已有活跃会话 → **409 + `409200`**，验证码**不核销** |
| 2 | App 弹确认框 | — |
| 3 | 同一个码 + `{ "force": true }` 再调 `verify` | 200，旧会话被撤销 |
| 4 | 旧设备 | 先收到 WS `session.revoked`；WS 断开则下一次 HTTP 请求收到 **401101** |

`409200` 响应：

```jsonc
{
  "code": 409200,
  "message": "Staff 0001018 already has an active session",
  "data": { "staffId": "0001018" },
  "traceId": "…",
  "timestamp": "…"
}
```

确认框文案建议：

- 標題：`此工號已在其他裝置登入`
- 內容：`工號 {staffId} 目前已在其他裝置登入。繼續登入將使原裝置登出，是否繼續？`
- 按鈕：`取消` / `強制登入`

> 验证码在第一次校验时不会被消耗，所以**不需要重新收邮件**。

### 4.4 主动登出

```
POST /api/auth/logout
Authorization: Bearer <token>
```

```jsonc
{ "code": 200000, "message": "OK", "data": { "loggedOut": true }, "traceId": "…", "timestamp": "…" }
```

- 服务端立即删除该 token 行，同一 token 的 WS 连接随后失效
- 被顶掉（`401101`）或过期（`401102`）时**不要**调用，直接清本地 token 即可
- token 建议存平台安全存储（Keychain / EncryptedSharedPreferences），不要进日志

## 5. 实时推送（WebSocket）

Socket.IO，namespace `/ws`，握手必须带 token：

```dart
IO.io('ws://<host>:3000/ws', <String, dynamic>{
  'transports': ['websocket'],
  'auth': {'token': token},
});
```

- 缺 token / token 无效 / 已被顶掉 / 已过期 → 握手失败，客户端收到 `connect_error: unauthorized`
- 连接成功后服务端把 socket 加入 `staff:<staffId>` 房间，只收该工号的事件
- 断线重连由 Socket.IO 自动处理；重连成功后建议重拉一次 `GET /api/jobs`

### 5.1 `session.revoked`（账号在别处登录）

```jsonc
{
  "specversion": "1.0",
  "id": "9f3b0b8e-…",
  "source": "seito-licence-server",
  "type": "session.revoked",
  "subject": "0001018",
  "time": "2026-12-21T06:50:00.000Z",
  "data": { "staffId": "0001018", "reason": "signed_in_elsewhere" }
}
```

收到后：弹「此帳號已在其他裝置登入」→ 清本地 token → 回登录页。
没收到时，下一次 HTTP 请求会返回 `401101` 兜底。

### 5.2 心跳（可选）

```jsonc
// 客户端 emit 'ping'（带 ack）
socket.emit('ping', (ack) => { /* ack = { event: 'pong', data: { pong: true, timestamp } } */ });
```

- 这是**应用层 echo**，只用于联调确认连接、测 RTT
- **不需要**靠它保活：Socket.IO / engine.io 自带 `pingInterval` / `pingTimeout` 心跳，断线检测与重连由客户端库处理
- 不实现也不影响任何功能

### 5.3 当前**不再推送**的事件

`job.created` / `job.updated` / `job.cancelled` / `job.completed` / `job.reopened` / `job.reassigned` / `job.deleted`
迁移期间工单只读，没有写接口，也就没有这些事件。App 现在**只能靠下拉刷新 / 定时轮询** `GET /api/jobs`。
后续恢复写接口时会重新接上，届时事件结构仍按 CloudEvents 1.0（只有结构化数据，无文案、无客户 PII）。

## 6. 工单（只读）

### 6.1 我的工单列表

```
GET /api/jobs?status=OPEN&limit=100
```

| 参数 | 可选值 | 默认 | 说明 |
| --- | --- | --- | --- |
| `status` | `OPEN` / `CLOSED` / `FINISHED` | `OPEN` | 对应旧库 `O` / `C` / `F` |
| `limit` | 1–200 | 100 | 返回条数上限 |

筛选口径：`status` 匹配 ∧ `job_type='SC'`（现场支援）∧ `act_staff = token 里的工号`。
**不按日期过滤**，预约在未来、或已过预约时间但还没做完的单都会返回，靠 `category` 区分。

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "jobs": [
      {
        "jobId": "2505-01017",
        "jobNo": "2505-01017",
        "jobType": "SC",
        "status": "OPEN",
        "myStatus": "pending",
        "priority": "NORMAL",
        "category": "normal",
        "shop": {
          "shopCode": "S00982",
          "name": "稻香-尖沙咀店",
          "address": null,
          "contact": null,
          "tel": null
        },
        "client": { "clientCode": "C001", "name": "稻香集團" },
        "assignee": {
          "staffId": "0001018",
          "name": "Mike",
          "nameEn": null,
          "position": null,
          "initials": "M"
        },
        "problem": "收銀機無法開機",
        "createdAt": "2026-12-21T11:31:49.549Z",
        "updatedAt": "2026-12-21T11:31:49.549Z",
        "expectedArriveAt": null,
        "bookingStartInMin": null,
        "distanceHintM": null,
        "maintenanceType": null,
        "maintenanceNote": null,
        "maintenanceAt": null,
        "createdById": "0001018",
        "createdByName": "Mike"
      }
    ],
    "total": 1
  },
  "traceId": "80ce7b6e-…",
  "timestamp": "2026-12-21T06:43:24.775Z"
}
```

字段说明：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `jobId` / `jobNo` | string | 旧库只有 `job_number`，两者**相同**，用 `jobNo` 展示即可 |
| `jobType` | string \| null | 旧库 `job_type`，现场单目前是 `SC` |
| `status` | `OPEN` \| `CLOSED` \| `FINISHED` \| `UNKNOWN` | 工单业务状态 |
| `myStatus` | `pending` \| `enRoute` \| `onSite` \| `repairing` \| `awaitingSign` \| `completed` | 负责人进度（§6.4 写入）；工单已结束一律 `completed` |
| `priority` | `NORMAL` \| `URGENT` | 来自 `li_job_order.urgent` |
| `category` | `urgent` \| `booked_today` \| `normal` | 服务端算好，可直接映射颜色 |
| `shop.shopCode` | string | 当工单挂在**客户**而非门店时为空字符串（旧库 `li_client.type != 'S'`），此时 `shop.name` 回退为客户名 |
| `shop.contact` / `tel` | string \| null | 取工单 `contact`、`tel`，`tel` 缺失时回退门店电话 |
| `assignee.position` | null | 旧库无职位字段 |
| `createdAt` | ISO \| null | `li_job_order.create_time` |
| `updatedAt` | ISO \| null | 旧库无 `updated_at`，**暂时等于 `create_time`** |
| `expectedArriveAt` | ISO \| null | 预约到场时间 `arr_est_time` |
| `bookingStartInMin` | int \| null | 距预约时间 **1–60 分钟**时才给值，其余 `null` |
| `distanceHintM` / `maintenance*` | null | 预留字段，旧库未映射 |
| `createdById` / `createdByName` | string \| null | 建单人 |
| `departedAt` | ISO \| null | 出发时间（§6.4 写入） |
| `arrivedAt` | ISO \| null | 到场时间（§6.4 写入） |
| `arrivedLat` / `arrivedLng` | number \| null | 到场坐标（App 传了才有） |

`category` 规则：

```
urgent       → urgent = true
booked_today → arr_est_time 落在今天（HKT）
normal       → 其他
```

> `no_ma` / `booked_future` 目前**不会出现**（旧库保养状态尚未映射），App 按「未知分类」兜底即可。

### 6.2 工单详情

```
GET /api/jobs/2505-01017
```

`data` 是**单个对象**，字段与列表项完全一致：

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "jobId": "2505-01017",
    "jobNo": "2505-01017",
    "jobType": "SC",
    "status": "OPEN",
    "myStatus": "pending",
    "priority": "NORMAL",
    "category": "normal",
    "shop": { "shopCode": "S00982", "name": "稻香-尖沙咀店", "address": null, "contact": null, "tel": null },
    "client": { "clientCode": "C001", "name": "稻香集團" },
    "assignee": { "staffId": "0001018", "name": "Mike", "nameEn": null, "position": null, "initials": "M" },
    "problem": "收銀機無法開機",
    "createdAt": "2026-12-21T11:31:49.549Z",
    "updatedAt": "2026-12-21T11:31:49.549Z",
    "expectedArriveAt": null,
    "bookingStartInMin": null,
    "distanceHintM": null,
    "maintenanceType": null,
    "maintenanceNote": null,
    "maintenanceAt": null,
    "createdById": "0001018",
    "createdByName": "Mike"
  },
  "traceId": "e033cadf-…",
  "timestamp": "2026-12-21T06:43:26.713Z"
}
```

不存在：

```jsonc
{ "code": 404100, "message": "Job NOPE-000 not found", "data": null, … }
```

> 注意：`GET /api/jobs/today` 已不存在，会被当成 `jobNumber=today` 返回 `404100`。

### 6.3 Web 调试专用写接口（App 禁止调用）

下面三个接口已经实现，但**只允许 Web 调试端调用，App 端不得调用**：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/jobs` | 新建工单（HTTP **201**） |
| PATCH | `/api/jobs/{jobNumber}` | 修改工单内容（问题、联系人、预约时间等） |
| PATCH | `/api/jobs/{jobNumber}/assignee` | 改派负责人 |
| PATCH | `/api/jobs/{jobNumber}/status` | 修改状态（`OPEN` / `CLOSED` / `FINISHED`） |

共同约束：

- **不会推送任何 WebSocket 事件**（`job.created` / `job.updated` / `job.reassigned` 都不发）
- 直接写旧库 `li_job_order`，旧桌面系统会看到这些改动
- 工单号沿用旧系统格式 `YYMM-#####`（当月最大序号 +1）
- App 端调用属于越权行为：工单的新建/改派/状态变更由旧桌面系统负责，后端后续会从数据库层面感知改动

请求/响应字段见 `docs/api-reference.md` §3；App 端只需要 §6.1 / §6.2 两个只读接口。

### 6.4 更新负责人进度（App P05）

```
PATCH /api/jobs/{jobNumber}/staff-status
```

```jsonc
// 我現在過去
{ "status": "EN_ROUTE" }

// 到場確認（lat/lng 可选）
{ "status": "ON_SITE", "lat": 22.2989, "lng": 114.1723 }

// 取消前往
{ "status": "PENDING" }

// 取消到場
{ "status": "EN_ROUTE" }
```

迁移规则（与旧版 backup 一致）：

| 当前 → 目标 | 含义 | 副作用 |
| --- | --- | --- |
| `PENDING → EN_ROUTE` | 出发 | 写 `departedAt`，清空到达字段 |
| `EN_ROUTE → ON_SITE` | 到场 | 写 `arrivedAt` 与 `arrivedLat/arrivedLng` |
| `ON_SITE → EN_ROUTE` | 取消到场 | 清空到达字段 |
| `EN_ROUTE → PENDING` | 取消出发 | 清空 `departedAt` |

- **只有 open（旧库 `O`）的工单可以改**；已关闭 / 完成 → `403` + `403102`，`data` 带 `{ jobNumber, status }`
- **幂等**：目标与当前相同 → 200，不写库（仅限 open 工单）
- 非法组合 → `403` + `403102`（`data` 带 `{ from, to }`）
- 工单不存在 → `404` + `404100`
- 返回更新后的 `JobListItem`，`myStatus` 同步变化
- 状态存在新表 `li_app_job_staff_status`，**不改旧表**
- **不推送 WebSocket 事件**，App 以接口返回为准
- **仅 App 可调用**：Web 端（浏览器请求带 `Origin`）会被拒绝，返回 `403` + `403100`
- `clientTs`（ISO-8601）为兼容字段，可传但当前忽略
- TODO：地理围栏（100m）未实现 —— 旧库门店没有经纬度，`lat/lng` 只记录、不校验

## 7. 门店与硬件（P07 / P08 / P09）

### 7.1 门店列表

```
GET /api/shops?kw=S20479
```

| 参数 | 说明 |
| --- | --- |
| `kw` | 可选，匹配门店编号 / 中文名 / 英文名，模糊匹配 |

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "shops": [
      {
        "shopCode": "S20479",
        "clientCode": "C92002",
        "clientName": "C92002",
        "name": "S20479",
        "nameEn": "S20479",
        "address": null,
        "contact": null,
        "tel": null,
        "region": "HK",
        "maActive": true
      }
    ]
  },
  "traceId": "8f630e16-…",
  "timestamp": "2026-12-21T06:43:26.984Z"
}
```

- 只返回 `li_client.type='S'`（门店）；客户用 §8 的接口
- `contact` 旧库无字段，固定 `null`
- `maActive` = `stop_service` 为假
- `region`：`HK` / `MO` / `CN` / `OTHER`（由 `country` 映射）
- 最多返回 200 条，**没有分页参数**，用 `kw` 收窄

> 测试数据里门店名被脱敏成编号（`S20479`），生产数据会显示真实店名。

### 7.2 门店资料

```
GET /api/shops/S20479
```

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "shopCode": "S20479",
    "clientCode": "C92002",
    "clientName": "C92002",
    "name": "S20479",
    "nameEn": "S20479",
    "address": null,
    "contact": null,
    "tel": null,
    "region": "HK",
    "maActive": true,
    "client": { "clientCode": "C92002", "name": "C92002" },
    "lat": null,
    "lng": null,
    "broadbandCompany": null,
    "broadbandExpiry": null,
    "fixedIp": false,
    "currentIp": null,
    "method1": null,
    "port1": 0,
    "method2": null,
    "port2": 0,
    "remoteContact": null,
    "remoteRemark": null,
    "remoteUpdatedAt": null,
    "createdAt": "2003-09-24T00:00:00.000Z",
    "updatedAt": ""
  },
  "traceId": "9fe07ecf-…",
  "timestamp": "2026-12-21T06:43:27.019Z"
}
```

| 字段 | 说明 |
| --- | --- |
| `lat` / `lng` | 旧库无坐标，固定 `null`（围栏/地图功能暂无数据） |
| `broadband*` / `method*` / `port*` / `remote*` / `currentIp` | 远程支援信息，来自 `li_client` 及其关联表 |
| `fixedIp` | `li_client.fix_ip` |
| `createdAt` / `updatedAt` | 旧库无创建/更新时间，用 `install_date` / `contact_date` 兜底，缺失时是空字符串 `""` |

不存在 → `404` + `404107`。

### 7.3 门店已登记设备（P07）

```
GET /api/shops/S20479/hardware
```

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "shop": {
      "shopCode": "S20479",
      "name": "S20479",
      "client": { "clientCode": "C92002", "name": "C92002" }
    },
    "hardware": [
      {
        "id": "00486837",
        "sn": "0101LV5G1Y0037757",
        "model": {
          "code": "I1028",
          "nameZh": "3Com Hub (24port)",
          "nameEn": "3Com Hub (24port)",
          "brand": "3Com"
        },
        "equipmentType": {
          "code": "0000000010",
          "nameZh": "網絡設備",
          "nameEn": "Network Device"
        },
        "equipmentStatus": "SEITO_EQUIPMENT",
        "status": "WRITTEN_OFF",
        "warrantyScope": "LABOUR_ONLY",
        "warrantyStart": "2013-07-02T00:00:00.000Z",
        "warrantyEnd": "2014-07-01T00:00:00.000Z",
        "currentWarrantyScope": "NONE",
        "currentWarrantyStart": null,
        "currentWarrantyEnd": null,
        "deliveredAt": null,
        "startUseDate": null,
        "location": "LO000001",
        "locationAdditional": null,
        "remark": null
      }
    ]
  },
  "traceId": "…",
  "timestamp": "…"
}
```

- 门店不存在 → `404` + `404107`
- 设备按 `serial_num` 升序；**没有分页参数**，一次返回该门店全部设备（实测 192 台）
- P07 卡片需要：`equipmentType.nameZh`（分類名）、`warrantyScope`（保養範圍標籤）、`model.nameEn`（完整型號）、`sn`
- 点击卡片 → 用 `sn` 调 §7.4

字段枚举：

| 字段 | 值 | 旧库来源 |
| --- | --- | --- |
| `equipmentStatus` | `SEITO_EQUIPMENT`（公司设备）/ `CUSTOMER`（客户设备） | `provided_by`：`SE` / `CL`，其他值按 `CUSTOMER` |
| `status` | `IN_USE` / `WRITTEN_OFF` / `ON_LOAN` / `UNDER_REPAIR` / `IDLE` | `li_item.status`：`IU` / `WO` / `OL` / `IH`，**其他值（`DE`/`IN`/`UD`/`IP`…）暂归 `IDLE`** |
| `warrantyScope` | `PARTS_AND_LABOUR` / `LABOUR_ONLY` / `NONE` | `warranty_type`：`LP` / `LO` / `NO`，未知值按 `NONE` |
| `currentWarrantyScope` | 同上，或 `null` | `current_warranty_type`（续保后的现时值） |

### 7.4 扫 SN：设备 + 维修记录（P08 / P09）

```
GET /api/hardware/{sn}
GET /api/hardware/{sn}?limit=2
GET /api/hardware/{sn}?limit=all
GET /api/hardware/{sn}?limit=all&includeParts=true
```

| 参数 | 可选值 | 默认 | 说明 |
| --- | --- | --- | --- |
| `limit` | `all` 或 `1`–`999` | **5** | 维修记录条数。App P08 用默认（最近 5 条）；`all` 返回全部（Web 调试用）；数字超过 500 按 500 处理 |
| `includeParts` | `true` / `false` | `false` | `true` 时额外返回该设备型号的合用零件 |

> 一条接口同时给出设备、门店/客户、维修记录、合用零件，P08 → P09 不需要二次请求。
> 旧路径 `/api/hardware/by-sn/{sn}` 已删除，会返回 `404` + `404000`。

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "id": "00023261",
    "sn": "93921241521",
    "model": {
      "code": "I1042",
      "nameZh": "Preh 80 Keyboard",
      "nameEn": "Preh 80 Keyboard",
      "brand": "Preh"
    },
    "equipmentType": {
      "code": "0000000008",
      "nameZh": "鍵盤",
      "nameEn": "Keyboard"
    },
    "equipmentStatus": "SEITO_EQUIPMENT",
    "status": "WRITTEN_OFF",
    "warrantyScope": "LABOUR_ONLY",
    "warrantyStart": "2017-07-02T00:00:00.000Z",
    "warrantyEnd": "2018-07-01T00:00:00.000Z",
    "currentWarrantyScope": "NONE",
    "currentWarrantyStart": null,
    "currentWarrantyEnd": null,
    "deliveredAt": "2010-04-26T00:00:00.000Z",
    "startUseDate": "2010-01-20T00:00:00.000Z",
    "location": "LO000012",
    "locationAdditional": null,
    "remark": null,
    "shop": { "shopCode": "S20479", "name": "S20479" },
    "client": { "clientCode": "C92002", "name": "C92002" },
    "records": [
      {
        "srNo": "SR187789",
        "sn": "93921241521",
        "type": "SR",
        "repairedAt": "2018-05-16T09:56:03.123Z",
        "jobId": "1805-01148",
        "jobNo": "1805-01148",
        "staffId": "0022540",
        "problem": "Check and Clean the return machine",
        "problemSet": "Other Problem / Duties",
        "problemCause": "Collect HW",
        "solution": null,
        "remark": "收全場機Refer: SR188587, SR188657"
      }
    ]
  },
  "traceId": "…",
  "timestamp": "…"
}
```

设备字段与 §7.3 的 `hardware[]` 完全一致，另外多了 `shop` / `client` / `records`。

`records[]`（按 `repairedAt` **倒序**）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `srNo` | string | 维修单号，如 `SR187789` / `RM300001` |
| `sn` | string | 维修记录上的 SN（缺失时回退为查询的 SN） |
| `type` | `SR` \| `RM` | `srNo` 以 `RM` 开头 → `RM`（遥控），否则 `SR`（现场） |
| `repairedAt` | ISO \| null | **维修时间**，取 `li_service_record.create_datetime` |
| `jobId` / `jobNo` | string \| null | 关联工单号，历史数据可能为 `null`；两者相同 |
| `staffId` | string \| null | 处理人工号 |
| `problem` | string \| null | 问题名称（查不到字典时回退代码，如 `PS000042`） |
| `problemSet` | string \| null | 问题分类名称 |
| `problemCause` | string \| null | 问题原因名称 |
| `solution` | null | 旧库无对应字段，固定 `null` |
| `remark` | string \| null | 备注原文 |

P08 卡片用 `repairedAt`（左上日期时间）+ `srNo`（右上单号）+ `problem`（左下摘要）。

`includeParts=true` 时多一个 `parts`：

```jsonc
"parts": [
  {
    "code": "NW-00003",
    "nameZh": "OEM 12\" RJ-45 Printer Cable",
    "nameEn": "OEM 12\" RJ-45 Printer Cable",
    "stock": 208,
    "minStock": 100,
    "maxStock": 500,
    "price": 0,
    "cost": 28.5,
    "maxDiscount": 0,
    "currency": "HKD",
    "iconUrl": null,
    "status": "ACTIVE",
    "modelCodes": []
  }
]
```

- 按 `minStock desc, code asc` 排序，最多 500 条
- 这里的 `modelCodes` **固定是空数组**（只按型号反查，不再回查每个零件的适用型号）；需要型号列表请调 `GET /api/parts/{code}/models`
- `parts` 只在 `includeParts=true` 时出现；默认不返回该字段

实测：

```
GET /api/hardware/93921241521                          → records 5
GET /api/hardware/93921241521?limit=2                  → records 2
GET /api/hardware/93921241521?limit=all                → records 22
GET /api/hardware/93921241521?limit=all&includeParts=true → records 22, parts 26
```

- `records: []` = 设备存在但没有维修记录，**不是错误**
- `404` + `404101` = SN 不存在，应提示「查無此 SN」
- `limit` 只接受 `all` 或 1–999 的数字，其他值 → `400` + `400100`

### 7.5 门店维修记录（P11）

```
GET /api/shops/S20479/records?type=SR&limit=10
```

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| `type` | 不传=全部 | `SR` 现场 / `RM` 遥控 |
| `limit` | 10 | 1..50 |

```jsonc
{
  "code": 200000,
  "message": "OK",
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
  },
  "traceId": "…",
  "timestamp": "…"
}
```

- 按 `repairedAt` 倒序（旧库 `create_datetime`）
- `srNo` 以 `RM` 开头 → `type=RM`，否则 `SR`
- `deviceCount` = 这张维修单涉及的设备数
- 门店不存在 → `404` + `404107`

### 7.6 维修单只读详情（P09 / P26）

```
GET /api/records/SR240622
```

```jsonc
{
  "code": 200000,
  "message": "OK",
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
  },
  "traceId": "…",
  "timestamp": "…"
}
```

- `devices[]` 就是 P09 的 5 个只读字段（`problem` / `problemSet` / `problemCause` / `solution` / `remark`）
- `solution` 旧库没有对应字段，固定 `null`
- 维修单不存在 → `404` + `404102`
- 只读，没有修改/重签接口

## 8. 客户

### 8.1 客户列表

```
GET /api/clients?kw=C92002
```

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "clients": [
      {
        "clientCode": "C92002",
        "name": "C92002",
        "nameEn": "C92002",
        "chainCode": null,
        "chainName": null,
        "tel": null,
        "email": null,
        "region": "HK",
        "maActive": true,
        "shopCount": 1
      }
    ]
  },
  "traceId": "…",
  "timestamp": "…"
}
```

- 只返回 `li_client.type='C'`（客户）
- `shopCount` = 该客户名下门店数
- `kw` 匹配客户编号 / 中文名 / 英文名；最多 200 条

### 8.2 客户资料

```
GET /api/clients/C92002
```

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "clientCode": "C92002",
    "name": "C92002",
    "nameEn": "C92002",
    "chainCode": null,
    "chainName": null,
    "tel": null,
    "email": null,
    "region": "HK",
    "maActive": true,
    "shopCount": 1,
    "billName": "C92002",
    "maName": "C92002",
    "fax": null,
    "address": null,
    "warrantyStart": "2010-12-03T00:00:00.000Z",
    "warrantyEnd": null,
    "remark": "Martin's fax no: 3162 8635/ 26907578\n…",
    "createdAt": "",
    "updatedAt": ""
  },
  "traceId": "…",
  "timestamp": "…"
}
```

不存在 → `404` + `404103`。

### 8.3 客户名下门店

```
GET /api/clients/C92002/shops
```

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "shops": [
      {
        "shopCode": "S20479",
        "clientCode": "C92002",
        "clientName": "C92002",
        "name": "S20479",
        "nameEn": "S20479",
        "address": null,
        "contact": null,
        "tel": null,
        "region": "HK",
        "maActive": true
      }
    ]
  },
  "traceId": "…",
  "timestamp": "…"
}
```

- 元素结构与 `GET /api/shops` 一致
- 客户不存在时返回**空数组**（不报 404）

### 8.4 员工目录

```
GET /api/staff?kw=Mike&limit=50
```

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| `kw` | — | 匹配工号 / 中文名 / 英文名 / 简称 |
| `limit` | 500 | 1..2000 |

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "staff": [
      {
        "staffId": "0001018",
        "name": "Mike",
        "nameEn": null,
        "shortName": "Mike",
        "initials": "M",
        "status": "R"
      }
    ]
  },
  "traceId": "…",
  "timestamp": "…"
}
```

- `status` 是旧库 `mn_staff.status`，`R` / `N` 为在职
- 工号保留前导零
- 只读，App 可用于展示负责人，不要用它做权限判断

## 9. 零件与型号

### 9.1 关系说明

```
设备型号 Model（li_model）        例：I1028 3Com Hub (24port)
      │  多对多：li_part_item
零件 Part（li_part）              例：NW-00003 RJ-45 Printer Cable
```

- **Model = 整台设备的型号**；**Part = 零件/配件**
- 一个零件可装多个型号，一个型号可用多种零件
- 客户实际拥有的设备实例（某台 SN）是 `li_item` / `li_client_hardware`，见 §7

### 9.2 型号目录

```
GET /api/models
```

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "models": [
      { "code": "0068", "nameZh": "備用", "nameEn": "備用" },
      { "code": "E0001", "nameZh": "ASUS 21.5\" wide LED Monitor", "nameEn": "ASUS 21.5\" wide LED Monitor" }
    ]
  },
  "traceId": "…",
  "timestamp": "…"
}
```

- 最多 2000 条，按 `code` 升序
- 每项只有 `code` / `nameZh` / `nameEn`（**没有 `brand`**；设备卡片里的 `model.brand` 是另一条查询补的）
- 用途：零件页「全部设备型号」下拉、按型号筛选

### 9.3 零件搜索

```
GET /api/parts?kw=IBM&modelCode=I1115&sort=min_stock_desc&status=ACTIVE&limit=50
```

| 参数 | 可选值 | 默认 | 说明 |
| --- | --- | --- | --- |
| `kw` | 1–64 字符 | — | 匹配零件编号 / 英文名 / 中文名（不区分大小写） |
| `modelCode` | 型号 code | — | 只看该型号合用的零件（走 `li_part_item`） |
| `sort` | `min_stock_desc` / `code_asc` | `min_stock_desc` | 按最少存量由大至小 / 按编号升序 |
| `status` | `ACTIVE` / `DISCONTINUED` | 全部 | 按 `discontinue_date` 是否为空判断 |
| `limit` | 1–500 | 200 | 返回条数上限 |

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "parts": [
      {
        "code": "NW-00003",
        "nameZh": "OEM 12\" RJ-45 Printer Cable",
        "nameEn": "OEM 12\" RJ-45 Printer Cable",
        "stock": 208,
        "minStock": 100,
        "maxStock": 500,
        "price": 0,
        "cost": 28.5,
        "maxDiscount": 0,
        "currency": "HKD",
        "iconUrl": null,
        "status": "ACTIVE",
        "modelCodes": ["I1003", "I1004", "I1005"]
      }
    ],
    "total": 765
  },
  "traceId": "…",
  "timestamp": "…"
}
```

| 字段 | 说明 |
| --- | --- |
| `nameZh` / `nameEn` | 旧库 `desc2` 是中文名、`desc1` 是英文名；中文缺失时回退英文；名称会去掉 `**` 前缀 |
| `price` | `standard_selling_price` |
| `cost` | 成本，可能为 `null` |
| `currency` | 目前固定 `HKD` |
| `iconUrl` | 旧库只有文件名/二进制，暂不暴露，固定 `null` |
| `status` | `discontinue_date` 为空 → `ACTIVE`，否则 `DISCONTINUED` |
| `modelCodes` | 该零件适用的型号 code 列表（**列表接口已带，不用再逐个查**） |
| `total` | 符合筛选条件的总数（与 `limit` 无关） |

### 9.4 零件详情

```
GET /api/parts/00L8369
```

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "code": "00L8369",
    "nameZh": "IBM 4610-1NR 接口卡. RS-232, 24V",
    "nameEn": "IBM 4610-1NR Interface Card. RS-232, 24V",
    "stock": 0,
    "minStock": 0,
    "maxStock": 0,
    "price": 0,
    "cost": 1564,
    "maxDiscount": 0,
    "currency": "HKD",
    "iconUrl": null,
    "status": "ACTIVE",
    "modelCodes": ["I1115", "I1473"]
  },
  "traceId": "…",
  "timestamp": "…"
}
```

不存在 → `404` + `404105`。

### 9.5 某零件适用型号

```
GET /api/parts/00L8369/models
```

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "models": [
      { "code": "I1115", "nameZh": "IBM 4610 Thermal Printer", "nameEn": "IBM 4610 Thermal Printer" },
      { "code": "I1473", "nameZh": "IBM 4610-1NR Thermal Printer", "nameEn": "IBM 4610-1NR Thermal Printer" }
    ]
  },
  "traceId": "…",
  "timestamp": "…"
}
```

- 零件不存在时返回**空数组**（不报 404）
- 「某型号的合用零件」请用 `GET /api/parts?modelCode=xxx`（`/api/models/{code}/parts` 已删除）

## 10. 健康检查

```
GET /api/health
```

正常（HTTP 200）：

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "status": "ok",
    "uptimeSec": 465,
    "db": "up",
    "serverTime": "2026-12-21T06:43:20.108Z"
  },
  "traceId": "…",
  "timestamp": "…"
}
```

数据库不可用（HTTP 503，信封不变）：

```jsonc
{
  "code": 500100,
  "message": "Database unavailable",
  "data": { "status": "degraded", "uptimeSec": 465, "db": "down", "serverTime": "…" },
  "traceId": "…",
  "timestamp": "…"
}
```

启动时建议先打一次，`status=ok` 且 `db=up` 再进入登录流程。

## 11. 当前未实现（不要依赖）

| 项 | 现状 |
| --- | --- |
| 出发 / 到场（`staff-status`） | 已实现，见 §6.4（App 可用） |
| 建单 / 改单 / 改派 / 改状态 | 已实现，但**仅 Web 调试端**，App 不得调用（见 §6.3） |
| 删除工单 | 未实现 |
| 维修单提交（`record.submit`） | 未实现（维修记录只读，见 §7.5 / §7.6） |
| 照片上传 `POST /api/uploads` | 返回 `501` + `501000` |
| 员工列表 `GET /api/staff` | 已开放（只读，见 §8.4） |
| 离线快照 / 批量同步（`/sync/*`） | 未实现（旧 `/sync/batch` 已停用） |
| WS 工单事件（`job.*`） | 不再推送，只有 `session.revoked` 与 `ping/pong` |
| FCM 推送 / `POST /devices/push-token` | 未实现 |
| 02:00 强制登出 | 未实现（token 24h 自然过期） |
| 远程工单（`type=REMOTE`） | 只有枚举，无流程 |

`/api/db/*` 是 Web 调试用的只读数据库浏览器，迁移期也被熔断（`501`），App 不要用。

## 12. 联调 checklist

1. `GET /api/health` → `status=ok`、`db=up`
2. `POST /api/auth/otp/send {staffId}` → 拿到 `emailMasked`、`expiresAt`；收邮件拿 6 位码
3. `POST /api/auth/otp/verify {staffId, code}` → 拿到 `token`、`staff`
4. 之后所有请求带 `Authorization: Bearer <token>`；WS 握手带 `auth.token`
5. `GET /api/jobs` → 返回该工号的开放单；`total` 与 `jobs.length` 可能不同（受 `limit` 影响）
6. `GET /api/jobs/{jobNo}` → 单条详情；乱填单号应得 `404` + `404100`
7. `GET /api/shops?kw=` → 门店列表；`GET /api/shops/{code}` → 门店资料；乱填应得 `404` + `404107`
8. `GET /api/shops/{code}/hardware` → 设备卡片数据（P07）
9. `GET /api/hardware/{sn}` → 默认 5 条记录；`?limit=2` → 2 条；`?limit=all&includeParts=true` → 全部记录 + 合用零件
10. 乱填 SN → `404` + `404101`；旧路径 `/api/hardware/by-sn/{sn}` → `404` + `404000`
11. `GET /api/parts?kw=IBM` → 列表带 `modelCodes`；`GET /api/parts/{code}/models` → 适用型号
12. 同一工号在第二台设备登录 → 第二次 `verify` 返回 `409` + `409200`；确认后带 `force:true` 成功；第一台设备收到 WS `session.revoked`，随后请求得 `401` + `401101`
13. 主动 `POST /api/auth/logout` → 同一 token 再请求应得 `401` + `401100`

### 常见问题

| 现象 | 原因 / 处理 |
| --- | --- |
| 所有请求失败（network） | Base URL 不对：Android 模拟器用 `10.0.2.2`，真机用局域网 IP |
| `400` + `400100` `property xxx should not exist` | 多传了未声明的参数（如 `staffId`、`_t`） |
| `401` + `401100` | 没带 `Authorization` 或 token 已失效 → 重新登录 |
| `401` + `401101` | 账号在别处登录过 → 提示后回登录页 |
| `403` + `403103` | 工号状态不允许登录（离职/停职） |
| `404` + `404000` | 路径/方法不存在：调了未恢复的写接口，或用了旧路径 |
| `409` + `409200` | 需要二次确认，带 `force: true` 重试 |
| `429` + `429200` | 验证码 60s 冷却，按 `retryAfterSec` 倒计时 |
| `501` + `501000` | 接口迁移期未恢复，先别接 |
| WS `connect_error: unauthorized` | 握手没带 `auth.token`，或 token 已被顶掉/过期 |
| iOS 真机请求被拒 | ATS 限制明文 HTTP（开发期在 `Info.plist` 放开） |
| Android 9+ 明文被拒 | `usesCleartextTraffic="true"` |
