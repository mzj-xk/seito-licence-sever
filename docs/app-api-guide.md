# App 端 API 交接文档

> 面向 App（Flutter）开发的接口说明。本文是 App 的唯一接口依据，所有示例均为真实返回。
> 未实现的接口不存在，统一返回 `404` + `404000`，不要依赖。
> 最后更新：2026-12-23。

## 1. 接口总览

| 方法 | 路径 | 用途 | 鉴权 |
| --- | --- | --- | --- |
| GET | `/api/health` | 探活（服务 + 数据库） | 公开 |
| POST | `/api/auth/otp/send` | 发送登录验证码到工号邮箱 | 公开 |
| POST | `/api/auth/otp/verify` | 校验验证码换 token | 公开 |
| POST | `/api/auth/logout` | 主动登出 | 需要 |
| GET | `/api/jobs` | 我的开放工单列表 | 需要 |
| GET | `/api/jobs/{jobNumber}` | 工单详情 | 需要 |
| PATCH | `/api/jobs/{jobNumber}/staff-status` | 更新负责人进度（我現在過去 / 到場確認） | 需要（仅 App） |
| GET | `/api/jobs/{jobNumber}/draft` | 读取维修草稿（断点续修） | 需要 |
| PUT | `/api/jobs/{jobNumber}/draft` | 保存维修草稿（整包覆盖） | 需要 |
| DELETE | `/api/jobs/{jobNumber}/draft` | 删除维修草稿（取消維修） | 需要 |
| GET | `/api/shops` | 门店列表（建单/选择用） | 需要 |
| GET | `/api/shops/{shopCode}` | 门店资料 | 需要 |
| GET | `/api/shops/{shopCode}/location` | 门店坐标（缓存优先，首次 geocode） | 需要 |
| GET | `/api/shops/{shopCode}/hardware` | 门店已登记设备（P07） | 需要 |
| GET | `/api/hardware/{sn}` | 扫 SN 查设备 + 维修记录（P08/P09） | 需要 |
| GET | `/api/shops/{shopCode}/records` | 门店维修记录（P11，默认最近 10 条） | 需要 |
| GET | `/api/records/{srNo}` | 维修单只读详情（P09，5 个问题字段） | 需要 |
| POST | `/api/records/{srNo}/document` | 生成/重新生成电子工单 JPG（P24 渲染） | 需要 |
| POST | `/api/records/{srNo}/delivery-token` | 生成客户扫码下载令牌（P23，App 渲染二维码） | 需要 |
| GET | `/api/d/{token}` | 公开下载电子工单 JPG（客户扫码，无需登录） | 公开 |
| GET | `/api/clients` | 客户列表 | 需要 |
| GET | `/api/clients/{clientCode}` | 客户资料 | 需要 |
| GET | `/api/clients/{clientCode}/shops` | 客户名下门店 | 需要 |
| GET | `/api/staff` | 员工目录（建单/改派下拉） | 需要 |
| POST | `/api/devices/push-token` | 上报推送 token（FCM / 极光） | 需要 |
| GET | `/api/models` | 设备型号目录（零件筛选下拉） | 需要 |
| GET | `/api/parts` | 零件搜索 | 需要 |
| GET | `/api/parts/{code}` | 零件详情 | 需要 |
| GET | `/api/parts/{code}/models` | 该零件适用的设备型号 | 需要 |
| GET | `/api/charge-rates` | 按次收费价目（现行版本，含检查费） | 需要 |
| POST | `/api/uploads` | 上传图片（维修照片 / 手写签名） | 需要 |
| GET | `/api/shop-locations` | 门店坐标缓存全表（**仅 Web 调试**，App 不要用） | 需要（仅 Web 调试） |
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
| 分页 | 当前都是 `limit`（部分接口另有 `offset`），返回 `total` 表示**符合条件总数**（不一定等于本次返回条数） |

> `kw` / `sort` / `status` / `modelCode` / `type` 这类筛选参数**只影响返回哪些数据，不改变响应字段结构**；会新增字段的参数只有 `includeParts`（硬件详情加 `parts`）和 `includeModelCodes`（零件列表加 `modelCodes`），示例里都已体现。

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
| `401102` | 401 | 会话过期（每日 02:00 截点 / 超过有效期） | 回登录页重新登录 |
| `401103` | 400 | 验证码错误 | 提示剩余次数（`data.remainingAttempts`） |
| `401104` | 400 | 验证码过期 / 未申请 | 重新获取验证码 |
| `401105` | 400 | 验证码错误次数超限 | 重新获取验证码 |
| `403100` | 403 | 该接口仅限 App（Web 调用被拒） | 属于调错端 |
| `403101` | 403 | 到场位置超出围栏半径 | `data` 带 `distanceM`/`radiusM`/`shopLat`/`shopLng`，提示靠近门店后再试 |
| `403102` | 403 | 负责人进度不允许该迁移（如 `ON_SITE → PENDING`） | 刷新工单后重试 |
| `403103` | 403 | 工号状态不允许登录（离职/停职等） | 提示联系管理员 |
| `404100` | 404 | 工单不存在 | 刷新列表 |
| `404101` | 404 | 硬件 SN 不存在 | 提示「查無此 SN」 |
| `404103` | 404 | 客户不存在 | 刷新 |
| `404105` | 404 | 零件不存在 | 刷新 |
| `404107` | 404 | 门店不存在 | 刷新 |
| `404000` | 404 | 路由/方法不存在（例如对只读接口发 PATCH） | 属于调错接口 |
| `409200` | 409 | 该工号已有活跃会话，需二次确认 | 弹确认框后带 `force: true` 重试 |
| `410100` | 410 | 交付链接已过期 / 已作废 | 重新生成二维码 |
| `429100` | 429 | 触发限流 | 稍后重试 |
| `429200` | 429 | 验证码重发冷却中（60s） | `data` 带 `retryAfterSec` / `cooldownEndsAt`，按钮倒计时 |
| `500100` | 500 / 503 | 服务端错误 / 数据库不可用 | 稍后重试 |
| `500101` | 500 | 验证码邮件发送失败 | 稍后重试 |

> 验证码相关错误（`401103`–`401105`）HTTP 是 **400**，不是 401 —— 不要当成掉线去清会话。

### 3.2 预留但当前不会出现的码

`400101`（opId）、`403100`、`403101`（地理围栏）、`404104`（工号查询）、`404106`（型号）、`409000`、`409100`、`409101`、`413100`、`415100`、`501000`（旧库迁移熔断，已移除）。
这些随写接口/上传/维修单恢复后才会用到，App 可以先按「通用错误」处理。

### 3.3 错误响应示例

```jsonc
// SN 不存在
{ "code": 404101, "message": "Hardware NOPESN not found", "data": null,
  "traceId": "906cc1ea-…", "timestamp": "2026-12-21T06:43:44.192Z" }

// 未带 token
{ "code": 401100, "message": "Missing or invalid session token", "data": null,
  "traceId": "ee17e8f5-…", "timestamp": "2026-12-21T06:43:44.214Z" }

// 路径/方法不存在（未实现的接口）
{ "code": 404000, "message": "Cannot GET /api/uploads", "data": null,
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
- `language`：可选，`zh-TW`（默认）/ `zh-CN` / `en`；无法识别时回退 `zh-TW`。**只影响验证码邮件的语言，不改变响应字段**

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

- token 有效期到**下一个每日截点**（香港时间 02:00，最长 24 小时），存在数据库（`li_app_session`），服务端重启不会掉线
- `initials`：英文名取首字母缩写，中文名取首字
- `position` 暂无数据源，固定 `null`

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
- 连接成功后服务端把 socket 加入 `staff:<staffId>` 房间，收该工号的事件；`session.expired` 是全局广播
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

### 5.2 `session.expired`（每日 02:00 强制下线）

每天 `SESSION_CUTOFF_HOUR`（默认 02:00，香港时间）到点时，服务端向**所有在线连接**广播：

```jsonc
{
  "specversion": "1.0",
  "id": "…",
  "source": "seito-licence-server",
  "type": "session.expired",
  "subject": "2026-12-24T18:00:00.000Z",
  "time": "…",
  "data": { "reason": "daily_cutoff", "cutoffAt": "2026-12-24T18:00:00.000Z" }
}
```

收到后：清本地 token → 显示「02:00 已到，請重新登入」→ 回登录页。

- 与 `session.revoked` 不同，这个是**全局广播**，所有在线设备都会收到
- 多实例部署时每个实例都会发一次，**重复收到只处理第一次**即可
- WS 断线/后台挂起没收到时，下一次 HTTP 请求会返回 `401102` 兜底

### 5.3 心跳（可选）

```jsonc
// 客户端 emit 'ping'（带 ack）
socket.emit('ping', (ack) => { /* ack = { event: 'pong', data: { pong: true, timestamp } } */ });
```

- 这是**应用层 echo**，只用于联调确认连接、测 RTT
- **不需要**靠它保活：Socket.IO / engine.io 自带 `pingInterval` / `pingTimeout` 心跳，断线检测与重连由客户端库处理
- 不实现也不影响任何功能

### 5.4 前后台上报（App → 服务端，推送决策用）

App 切前后台时各发一次（Socket.IO 事件，无需 ack）：

```dart
socket.emit('app.foreground'); // 回到前台
socket.emit('app.background'); // 切到后台 / 锁屏 / 划走
```

- 服务端据此决定 `job.*` 是否补发推送：**前台只发 WS，后台/离线才推送**
- 断线（App 被杀）由 socket `disconnect` 自动视为离线，无需额外上报
- 多实例部署时，非持有连接的实例查不到前台状态 → 默认推送（安全兜底，最多多一条横幅）

### 5.5 工单事件（数据库变更驱动）

桌面端直接写数据库，后端监听数据库变更后推送以下事件：

| 事件 | 触发 |
| --- | --- |
| `job.created` | 新建工单 |
| `job.updated` | 工单内容被修改 |
| `job.reassigned` | 负责人被改派 |
| `job.deleted` | 工单被删除 |

- 服务端**只推给该工单的负责人**（`staff:<assigneeId>` 房间）；`job.reassigned` 会同时推给原负责人和新负责人
- 不是全局广播，App 不需要再按工号过滤（保留判断也无害）
- 事件由数据库变更驱动：Web 调试端、桌面端、后端自身的写操作走同一条链路
- **推送只在「非前台」时补发**：App 在前台 → 只发 WS（App 内已有提示）；后台/离线 → WS + 推送（系统横幅），避免重复

载荷（CloudEvents 1.0，只有结构化字段）：

```jsonc
{
  "specversion": "1.0",
  "id": "…",
  "source": "seito-licence-server",
  "type": "job.reassigned",
  "subject": "2505-01017",
  "time": "2026-12-21T08:21:19.000Z",
  "data": {
    "jobId": "2505-01017",
    "jobNo": "2505-01017",
    "assigneeId": "0001234",
    "category": "normal",
    "fromAssigneeId": "0001018",
    "toAssigneeId": "0001234"
  }
}
```

处理建议：

- `job.created` / `job.updated` → 重拉 `GET /api/jobs`
- `job.reassigned`：`toAssigneeId` 是我 → 重拉；`fromAssigneeId` 是我 → 从列表移除
- `job.deleted` → 从列表移除
- 事件不落库，**重拉接口才是真相**；断线重连后也建议重拉一次

## 6. 工单

### 6.1 我的工单列表

```
GET /api/jobs?status=OPEN&limit=100
```

| 参数 | 可选值 | 默认 | 说明 |
| --- | --- | --- | --- |
| `status` | `OPEN` / `SCHEDULE` / `FOLLOWING` / `CLOSED` | `OPEN` | 工单业务状态 |
| `limit` | 1–200 | 100 | 返回条数上限 |

筛选口径：`status` 匹配 ∧ `action_type='ON'`（On Site 现场）∧ `act_staff = token 里的工号`。
即 App 只显示**现场维修工单**，远程（RM）、电话（PH）等不会出现。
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
        "actionType": "ON",
        "status": "OPEN",
        "myStatus": "pending",
        "priority": "NORMAL",
        "category": "normal",
        "shop": {
          "shopCode": "S00982",
          "name": "稻香-尖沙咀店",
          "address1": null,
          "address2": null,
          "address3": null,
          "contact": null,
          "tel": null,
          "lat": null,
          "lng": null,
          "coordSystem": null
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
        "closedOn": null,
        "expectedArriveAt": null,
        "bookingStartInMin": null,
        "distanceHintM": null,
        "maintenanceType": null,
        "maintenanceNote": null,
        "maintenanceAt": null,
        "createdById": "0001018",
        "createdByName": "Mike",
        "departedAt": null,
        "arrivedAt": null,
        "arrivedLat": null,
        "arrivedLng": null
      }
    ],
    "total": 1
  },
  "traceId": "80ce7b6e-…",
  "timestamp": "2026-12-21T06:43:24.775Z"
}
```

> 示例只列 1 条工单；`limit` 控制本次返回条数（`total` 是符合条件的总数），`status` 决定取 OPEN / SCHEDULE / FOLLOWING / CLOSED 哪一类。

字段说明：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `jobId` / `jobNo` | string | 两者**相同**，展示与传参统一用 `jobNo` |
| `jobType` | string \| null | 旧库 `job_type`：`SC` 服务单 / `TS` 故障排查 / `IN` 内部 / `RE` 改造 / `PM` 保养检查 / `DY` 送收机 / `RQ` 请求 / `FM` 论坛 / `TR` 培训 / `PJ` 项目工单（完整见 `docs/legacy-enums.md`） |
| `actionType` | string \| null | 旧库 `action_type`：`ON` 上门 / `PH` 电话 / `RM` 远程 / `IH` 内修 / `TR` 培训 / `CL` 取消 / `VD` 作废 |
| `status` | `OPEN` \| `SCHEDULE` \| `FOLLOWING` \| `CLOSED` \| `UNKNOWN` | 工单业务状态：开放 / 已排期 / 跟进中 / 已关闭 |
| `myStatus` | `pending` \| `enRoute` \| `onSite` \| `repairing` \| `awaitingSign` \| `completed` | 负责人进度（§6.3 写入）；工单已结束一律 `completed` |
| `priority` | `NORMAL` \| `URGENT` | 来自 `li_job_order.urgent` |
| `category` | `urgent` \| `booked_today` \| `no_ma` \| `booked_future` \| `normal` | 服务端算好，可直接映射颜色 |
| `shop.shopCode` | string | 当工单挂在**客户**而非门店时为空字符串，此时 `shop.name` 回退为客户名 |
| `shop.contact` / `tel` | string \| null | 取工单 `contact`、`tel`，`tel` 缺失时回退门店电话 |
| `shop.lat` / `lng` | number \| null | 门店坐标，用于画店舖 Pin；没有坐标时为 `null`，客户类型工单恒为 `null` |
| `shop.coordSystem` | `GCJ02` \| `WGS84` \| null | 门店坐标的坐标系（与 staff-status 请求的 `coordSystem` 对齐）；没有坐标时为 `null` |
| `assignee.position` | null | 暂无职位数据 |
| `createdAt` | ISO \| null | `li_job_order.create_time` |
| `updatedAt` | ISO \| null | 暂无独立更新时间，**暂时等于 `createdAt`** |
| `closedOn` | ISO \| null | 关单时间（`li_job_order.closed_on`），用于「今天已完成」；未关单为 `null` |
| `expectedArriveAt` | ISO \| null | 预约到场时间 `arr_est_time` |
| `bookingStartInMin` | int \| null | 距预约时间 **1–60 分钟**时才给值，其余 `null` |
| `distanceHintM` / `maintenance*` | null | 预留字段，暂未映射 |
| `createdById` / `createdByName` | string \| null | 建单人 |
| `departedAt` | ISO \| null | 出发时间（§6.3 写入） |
| `arrivedAt` | ISO \| null | 到场时间（§6.3 写入） |
| `arrivedLat` / `arrivedLng` | number \| null | 到场坐标（App 传了才有） |

`category` 规则：

```
urgent        → urgent = true
booked_today  → arr_est_time 落在今天（HKT）
no_ma         → 客户没有有效保养（见下）
booked_future → arr_est_time 落在今天之后（HKT）
normal        → 其他
```

`no_ma`（沒有保養客戶）的判定，满足任一条件即视为没有保养：

- `li_client.warranty_type` 不是 `SH`（`SH` = 保养合同；`PC` / `NS` 待桌面端最终确认）
- `warranty_end_date` 为空，或 `warranty_end_date + 宽限期天数 < 今天`
  （宽限期取 `li_grace_period.grace_day`，按 `warranty_grace_period_code` 关联）
- `li_client_stop_service_hist` 最新一条记录未结束（停服务中）

> 分类每次请求实时计算，跨天后重新拉列表会变成新的分类。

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
    "actionType": "ON",
    "status": "OPEN",
    "myStatus": "pending",
    "priority": "NORMAL",
    "category": "normal",
    "shop": { "shopCode": "S00982", "name": "稻香-尖沙咀店", "address1": null, "address2": null, "address3": null, "contact": null, "tel": null, "lat": null, "lng": null },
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
    "createdByName": "Mike",
    "departedAt": null,
    "arrivedAt": null,
    "arrivedLat": null,
    "arrivedLng": null
  },
  "traceId": "e033cadf-…",
  "timestamp": "2026-12-21T06:43:26.713Z"
}
```

不存在：

```jsonc
{ "code": 404100, "message": "Job NOPE-000 not found", "data": null, … }
```

### 6.3 更新负责人进度（App P05）

```
PATCH /api/jobs/{jobNumber}/staff-status
```

```jsonc
// 我現在過去
{ "status": "EN_ROUTE" }

// 到場確認：lat/lng 用高德定位返回的 GCJ-02 坐标
{ "status": "ON_SITE", "lat": 22.2989, "lng": 114.1723,
  "coordSystem": "GCJ02",
  "clientTs": "2026-12-21T07:10:00.000Z" }
// 距门店 > GEOFENCE_RADIUS_M（默认 100m）：
//   → 403 { "code": 403101, "message": "Too far from shop: 150m > 100m",
//            "data": { "distanceM": 150, "radiusM": 100,
//                      "shopLat": 22.2989, "shopLng": 114.1723 } }
// 缺 lat/lng：→ 400 { "code": 400100,
//   "data": { "jobNumber": "J2026-91001", "fields": ["lat","lng"] } }
// 门店定位不到 / geocode 精度过粗 → fail-open，不校验距离，正常写库

// 取消前往
{ "status": "PENDING" }

// 取消到場
{ "status": "EN_ROUTE" }
```

状态迁移规则：

| 当前 → 目标 | 含义 | 副作用 |
| --- | --- | --- |
| `PENDING → EN_ROUTE` | 出发 | 写 `departedAt`，清空到达字段 |
| `EN_ROUTE → ON_SITE` | 到场 | 写 `arrivedAt` 与 `arrivedLat/arrivedLng` |
| `ON_SITE → EN_ROUTE` | 取消到场 | 清空到达字段 |
| `EN_ROUTE → PENDING` | 取消出发 | 清空 `departedAt` |

- **只有 `OPEN` 的工单可以改**；已关闭 / 完成 → `403` + `403102`，`data` 带 `{ jobNumber, status }`
- **幂等**：目标与当前相同 → 200，不写库（仅限 open 工单）
- 非法组合 → `403` + `403102`（`data` 带 `{ from, to }`）
- 工单不存在 → `404` + `404100`
- 返回更新后的 `JobListItem`，`myStatus` 同步变化
- 状态存在独立表 `li_app_job_staff_status`，不改动工单主表
- **不推送 WebSocket 事件**，App 以接口返回为准
- **仅 App 可调用**：Web 端（浏览器请求带 `Origin`）会被拒绝，返回 `403` + `403100`
- `coordSystem`（可选）：`GCJ02`（默认，高德）/ `WGS84`（Google / 系统 GPS）
  - 与门店坐标系不一致时**当前 fail-open**（跳过距离校验），坐标转换是 TODO
- `clientTs`（ISO-8601）为兼容字段，可传但当前忽略

**到場地理围栏（强制校验）**

| 情况 | 结果 |
| --- | --- |
| 缺少 `lat` 或 `lng` | `400` + `400100`，`data: { jobNumber, fields: ["lat","lng"] }` |
| 距门店 ≤ `GEOFENCE_RADIUS_M`（默认 100m） | 通过，写 `arrivedAt/arrivedLat/arrivedLng` |
| 距门店 > 半径 | `403` + `403101`，`data: { distanceM, radiusM, shopLat, shopLng }` |
| 门店无法定位（非门店 / 无地址 / 高德失败） | **fail-open**：记录坐标、跳过距离校验，服务端打 warn |
| 门店 geocode 精度过粗（道路 / 城市级） | **fail-open**：同上，避免误拒 |

- 坐标统一 **GCJ-02**（高德地图 / 定位 SDK 返回的坐标系）；门店坐标由后端用高德 Web 服务 geocode，结果缓存在 `li_app_shop_location`
- 超距示例：

```jsonc
{
  "code": 403101,
  "message": "Too far from shop: 150m > 100m",
  "data": { "distanceM": 150, "radiusM": 100, "shopLat": 22.2989, "shopLng": 114.1723 },
  "traceId": "…",
  "timestamp": "…"
}
```

返回字段说明：

| 字段 | 含义 |
| --- | --- |
| `data.distanceM` | 手机坐标到门店坐标的实测直线距离（米，haversine） |
| `data.radiusM` | 围栏半径，即 `GEOFENCE_RADIUS_M` 当前值 |
| `data.shopLat` / `shopLng` | 门店坐标（**GCJ-02**），来自 `li_app_shop_location` 缓存或高德 geocode |

- `message` 里的 `150m > 100m` 主要给调试看，用户侧建议用 App 自己的本地化文案
- `shopLat/shopLng` 可用于排查「门店标错 vs 人没到」，也可在地图上画门店位置和围栏圈——但底图必须是高德系坐标，叠在 Google/WGS-84 底图上会偏
- 被拒时**什么都不写库**：`arrivedAt`/`arrivedLat/Lng` 不落，状态仍是 `EN_ROUTE`，走近后重发同一请求即可
- 该响应在门店可定位时必然生效（门店定位失败时 fail-open 放行，见上表）

成功返回（`data` 是更新后的工单，下面是 `ON_SITE` 的关键字段）：

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "jobNo": "2505-01017",
    "status": "OPEN",
    "myStatus": "onSite",
    "departedAt": "2026-12-21T07:00:00.000Z",
    "arrivedAt": "2026-12-21T07:10:00.000Z",
    "arrivedLat": 22.2989,
    "arrivedLng": 114.1723
  },
  "traceId": "…",
  "timestamp": "…"
}
```

> 省略了 `shop` / `client` / `assignee` 等字段，完整结构同 §6.1 的 `JobListItem`。

### 6.4 维修草稿（P12–P19 的「儲存」）

```
GET    /api/jobs/{jobNumber}/draft    → { "draft": {…} | null }
PUT    /api/jobs/{jobNumber}/draft    { "payload": { … } }   // 整包覆盖
DELETE /api/jobs/{jobNumber}/draft    → { "deleted": true | false }
```

- **用途**：App 维修过程中每个「儲存」按钮把整张草稿落库，换设备 / 重装 / 被顶号后可恢复继续修
- **可选**：服务端草稿不是必须的——App 也可以只存本地（SQLite / 文件），或本地为主、服务端仅作换机恢复；
  不调用这几个接口不影响维修流程，服务端也不会校验本地草稿的内容
- **payload 结构由 App 定义**（设备、5 个问题字段、零件、借机、费用、照片 URL、送货单号等），服务端**不解析**，只校验：
  - 必须是 JSON 对象
  - **≤512KB**（超限 `400` + `400100`）
- 一张工单只有一份草稿，`PUT` 整包覆盖；`updatedAt` 由服务端维护
- 只有 `OPEN` 工单可以读写草稿；已关闭 → `403` + `403102`
- `record.submit` 成功或「取消維修」后删除草稿
- 响应示例：

```jsonc
// PUT 成功
{ "code": 200000, "message": "OK",
  "data": { "jobNumber": "2612-01017", "staffCode": "0001234",
            "payload": { "devices": [ … ], "parts": [ … ] },
            "updatedAt": "2026-12-24T02:00:00.000Z" }, … }

// 无草稿
{ "code": 200000, "message": "OK", "data": { "draft": null }, … }
```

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
        "address1": null,
        "address2": null,
        "address3": null,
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
- `contact` 暂无数据源，固定 `null`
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
    "address1": null,
    "address2": null,
    "address3": null,
    "contact": null,
    "tel": null,
    "region": "HK",
    "maActive": true,
    "client": { "clientCode": "C92002", "name": "C92002" },
    "lat": null,
    "lng": null,
    "coordSystem": null,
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
| `address1` / `address2` / `address3` | 旧库的三行地址，**后端不拼接**；客户端按需显示或拼接 |
| `lat` / `lng` | 门店坐标，来自 `li_app_shop_location`；门店还没 geocode 过时为 `null` |
| `coordSystem` | 坐标的坐标系（`GCJ02` / `WGS84`，与 staff-status 请求的 `coordSystem` 对齐）；没有坐标时为 `null` |
| `broadband*` / `method*` / `port*` / `remote*` / `currentIp` | 远程支援信息，来自 `li_client` 及其关联表 |
| `fixedIp` | `li_client.fix_ip` |
| `createdAt` / `updatedAt` | 无值时是空字符串 `""` |

不存在 → `404` + `404107`。

### 7.2.1 门店坐标（P05 / P06）

```
GET /api/shops/{shopCode}/location
```

- 缓存优先：`li_app_shop_location` 有记录且地址未变时直接返回
- 首次调用会用门店地址 geocode，并写入缓存
- 门店不存在 → `404` + `404107`
- 门店无地址 / geocode 失败 → `200`，坐标字段为 `null`

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "shopCode": "S93001",
    "lat": 23.121108,
    "lng": 113.405504,
    "coordSystem": "GCJ02",
    "accuracy": "兴趣点"
  },
  "traceId": "…",
  "timestamp": "…"
}
```

| 字段 | 说明 |
| --- | --- |
| `lat` / `lng` | GCJ-02 坐标；没有时为 `null` |
| `coordSystem` | `GCJ02` / `WGS84`；没有坐标时为 `null` |
| `accuracy` | 高德 `level`（门址 / 兴趣点 / 道路…） |

App 在 P05/P06 打开时先调这个接口，拿到店舖坐标后再画地图、算距离。

### 7.3 门店已登记设备（P07）

```
GET /api/shops/S20479/hardware
GET /api/shops/S20479/hardware?limit=50&offset=0
```

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| `limit` | 不传 = 全部 | 1..500 |
| `offset` | 0 | 仅在传 `limit` 时生效 |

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
    ],
    "total": 192
  },
  "traceId": "…",
  "timestamp": "…"
}
```

- 门店不存在 → `404` + `404107`
- 设备按 `serial_num` 升序；不传 `limit` 返回全部（192 台约 124 KB，420 台约 290 KB），App 建议 `limit=50` 分页
- `total` 是该门店设备总数，与本次返回条数无关
- 示例只列 1 台设备；`limit` / `offset` 只改变 `hardware[]` 的条数与起点
- P07 卡片需要：`equipmentType.nameZh`（分類名）、`warrantyScope`（保養範圍標籤）、`model.nameEn`（完整型號）、`sn`
- 点击卡片 → 用 `sn` 调 §7.4

字段枚举：

| 字段 | 可能值 | 说明 |
| --- | --- | --- |
| `equipmentStatus` | `SEITO_EQUIPMENT` / `CUSTOMER` | 公司借机 / 客户设备 |
| `status` | `IN_USE` / `WRITTEN_OFF` / `ON_LOAN` / `UNDER_REPAIR` / `IDLE` | 使用中 / 已报废 / 借出 / 维修中 / 其它（服务端归为 `IDLE`） |
| `warrantyScope` | `PARTS_AND_LABOUR` / `LABOUR_ONLY` / `NONE` | 人工及零件 / 只包人工 / 无保养；未知值按 `NONE` |
| `currentWarrantyScope` | 同上，或 `null` | 续保后的现时值，没有则为 `null` |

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

`ownership`（设备归属）：

| 值 | 含义 | 来源 |
| --- | --- | --- |
| `customer` | 客户设备 | `li_item.item_type = 'SA'` |
| `seito` | 公司设备（借机） | `li_item.item_type = 'SE'` |

扫到公司借机（PRD §5.3 的 Seito Equipment）时：

- **库存中**（`li_item.client_code` 为空）：`shop` / `client` 返回 `null`
- **已借出**（状态 `OL`）：`shop` 为当前借出的门店（以 `li_item.client_code` 为准，**不用** `li_client_hardware` 里的历史安装记录）
- `records` 仍按 SN 返回维修历史

App 据此进入借机流程（显示「替換另一台借機」）。

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "id": "00023261",
    "sn": "93921241521",
    "ownership": "customer",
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
    ],
    // 仅 includeParts=true 时返回；默认没有这个字段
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
        "modelCount": 415
      }
    ]
  },
  "traceId": "…",
  "timestamp": "…"
}
```

> 示例只列 1 条维修记录和 1 个零件。默认返回最近 **5** 条记录，`limit=all` 返回全部；`parts` 仅在 `includeParts=true` 时出现。

`data` 的结构：

| 部分 | 字段 |
| --- | --- |
| 与 `GET /api/shops/{shopCode}/hardware` 的 `hardware[]` 每一项相同 | `id`、`sn`、`model`、`equipmentType`、`equipmentStatus`、`status`、`warrantyScope`、`warrantyStart` / `warrantyEnd`、`currentWarranty*`、`deliveredAt`、`startUseDate`、`location`、`locationAdditional`、`remark` |
| 本接口额外返回 | `shop`、`client`、`records`；`includeParts=true` 时还有 `parts` |

> 列表接口的 `shop` 在 `data.shop`（外层），详情接口的 `shop` 在设备对象里。

`records[]`（按 `repairedAt` **倒序**）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `srNo` | string | 维修单号，如 `SR187789` / `RM300001` |
| `sn` | string | 维修记录上的 SN（缺失时回退为查询的 SN） |
| `type` | `SR` \| `RM` | `srNo` 以 `RM` 开头 → `RM`（遥控），否则 `SR`（现场） |
| `repairedAt` | ISO \| null | **维修时间** |
| `jobId` / `jobNo` | string \| null | 关联工单号，历史数据可能为 `null`；两者相同 |
| `staffId` | string \| null | 处理人工号 |
| `problem` | string \| null | 问题名称（查不到字典时回退代码，如 `PS000042`） |
| `problemSet` | string \| null | 问题分类名称 |
| `problemCause` | string \| null | 问题原因名称 |
| `solution` | null | 固定 `null` |
| `remark` | string \| null | 备注原文 |

P08 卡片用 `repairedAt`（左上日期时间）+ `srNo`（右上单号）+ `problem`（左下摘要）。

`parts[]` 的字段说明：

- 按 `minStock desc, code asc` 排序，最多 500 条
- 这里的零件**不返回 `modelCodes`**，只有 `modelCount`（合用型号数量）；需要型号列表请调 `GET /api/parts/{code}/models`
- `parts` 只在 `includeParts=true` 时出现；默认不返回该字段。传了 `true` 一定会有 `parts`，型号为空或没有合用零件时是 `[]`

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

- 按 `repairedAt` 倒序
- `srNo` 以 `RM` 开头 → `type=RM`，否则 `SR`
- `deviceCount` = 这张维修单涉及的设备数
- 示例只列 1 条；`limit` 默认 10，`type` 决定返回现场（SR）还是遥控（RM）
- 门店不存在 → `404` + `404107`

### 7.6 维修单只读详情（P09 / P26）

> 设备与 5 个问题字段：App 提交的单据优先读 `li_app_sr_device`（自由文本，含 `solution`）；桌面端创建的历史单回退 `li_service_record_problem` 联表取描述。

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
- `solution` 固定 `null`
- 维修单不存在 → `404` + `404102`
- 只读，没有修改/重签接口

### 7.7 交付令牌（P23 二维码）

```
POST /api/records/{srNo}/delivery-token
```

生成一个**随机令牌**，App 用返回的 `downloadUrl` 渲染二维码；客户扫码即可下载电子维修单（下载端点见 §7.8）。

- 令牌 32 字节随机串（base64url，43 字符），**不可枚举**——二维码里绝不放 SR 号
- 有效期默认 **7 天**（`DELIVERY_TOKEN_TTL_DAYS`），过期后扫码返回 `410` + `410100`
- **重新生成不作废旧令牌**：旧二维码在到期前仍可用
- 下载域名：`PUBLIC_BASE_URL` 优先，未配置时用请求的 Origin（局域网联调直接可用）
- 维修单不存在 → `404` + `404102`
- **电子工单未生成**（`li_app_sr_document` 无记录，如历史单）→ `409` + `409000`，先调 `POST /api/records/{srNo}/document` 生成

响应示例（`res.data` 是二维码要用的三个字段）：

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "token": "3q2-7wJ9…（32 字节随机串，43 字符 base64url）",
    "downloadUrl": "https://licence.example.com/api/d/3q2-7wJ9…",
    "expiresAt": "2026-12-31T03:00:00.000Z"
  },
  "traceId": "…",
  "timestamp": "…"
}
```

### 7.7.1 生成电子工单（P24 版面）

```
POST /api/records/{srNo}/document
```

- 服务端按 PRD P24 的紧凑版面渲染（表头 / 设备卡片含 5 个问题字段 / 零件表 / 特别费用 / 签名与总额）
- 输出 **JPG**（1240px 宽），存私有目录（`SR_DOCUMENT_DIR`），记录写入 `li_app_sr_document`
- 同一 SR 重复调用会**覆盖**文件与记录（改数据后重新生成即可）
- `?blank=1` 只印表头/表尾的空白模板（Web 校对版面用）
- 维修单不存在 → `404` + `404102`
- 正式流程中由 `record.submit` 成功后自动调用；Web 调试页可手动触发

响应示例（`pages` 为总页数，设备过多会自动分页）：

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "srNo": "SR300011",
    "pages": 1,
    "sizeBytes": 86249,
    "generatedAt": "2026-12-24T06:53:54.000Z"
  },
  "traceId": "…",
  "timestamp": "…"
}
```

### 7.7.2 预览电子工单（Web 交付测试页）

```
GET /api/records/{srNo}/document
```

- 需要登录，直接返回已生成的 JPG（`image/jpeg`），供 Web 交付测试页预览
- 维修单不存在 → `404` + `404102`；文档未生成或文件丢失 → `409` + `409000`

### 7.7.3 提交维修单（`record.submit`，App 一次完成）

```
POST /api/records/submit          // multipart/form-data
```

- 一次请求完成：提交维修记录 + 签名/照片 + 生成电子维修单 JPG，**不再单独调 `POST /api/uploads`**
- 字段：`payload`（JSON 字符串）、`signature`（文件，必填）、`photos`（文件，文件名 = `photoId`）
- 服务端对设备数据**双写**（旧表 `li_service_record_problem` + `li_app_sr_device`），同时更新工单状态，随后自动生成 JPG
- `payload.submissionId` 为幂等键：重复提交返回上次结果，不会生成第二张 SR
- 完整字段、校验规则、错误码见 `docs/record-submit-contract.md`

请求示例（multipart）：

```bash
curl -X POST http://localhost:3000/api/records/submit \
  -H "Authorization: Bearer <token>" \
  -F 'payload=<payload.json;type=application/json' \
  -F 'signature=@signature.png' \
  -F 'photos=@ph-m1.jpg'
```

- `signature`：**签名图片文件**（PNG/JPEG，必填），不放在 JSON 里
- `photos`：照片文件，**文件名 = payload 里的 `photoId`**（如 `ph-m1.jpg`），按 `machine/before/after/note` 分组引用

multipart 字段一览：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `payload` | 文本字段 | 是 | JSON **字符串**（`jsonEncode(payload)`），不是文件 |
| `signature` | 文件 | 是 | 签名图片 PNG/JPEG，≤5MB |
| `photos` | 文件（可多个） | 否 | 照片，文件名必须是 payload 里的 `photoId`；≤20 张、单张 ≤5MB |

Flutter（Dio）调用示例：

```dart
final form = FormData();
form.fields.add(MapEntry('payload', jsonEncode(payload)));

form.files.add(MapEntry(
  'signature',
  await MultipartFile.fromFile(signaturePath, filename: 'signature.png'),
));

for (final photo in photos) {
  form.files.add(MapEntry(
    'photos',
    // 文件名 = payload 里的 photoId（如 ph-m1.jpg）
    await MultipartFile.fromFile(photo.path, filename: '${photo.photoId}.jpg'),
  ));
}

final res = await dio.post(
  '/records/submit',
  data: form, // data 是 FormData 时，Dio 自动写 multipart boundary，覆盖全局 Content-Type
  options: Options(
    sendTimeout: const Duration(seconds: 120),
    receiveTimeout: const Duration(seconds: 120),
  ),
  onSendProgress: (sent, total) => debugPrint('$sent / $total'),
);
```

`payload.json`（完整结构）：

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
      "note": "機身有明顯刮痕（備註相片）",   // 备注文字，与 remark 分开存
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

响应示例：

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "srNo": "SR300011",
    "jobNo": "2612-01017",
    "pages": 1,
    "sizeBytes": 142004,
    "generatedAt": "2026-12-28T02:56:33.556Z"
  }
}
```

### 7.8 公开下载（客户扫码）

```
GET /api/d/{token}          // 无需登录，二维码里就是这个地址
```

- 成功 → `200 image/jpeg`，文件名 `<srNo>.jpg`；首次下载记录 `usedAt`
- 令牌不存在 → `404` + `404000`
- 已过期 / 已作废 → `410` + `410100`
- 电子工单文件缺失 → `409` + `409000`（服务端会按需重新渲染后恢复）

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "token": "8f3c…（43 字符）",
    "downloadUrl": "http://192.168.6.106:3000/api/d/8f3c…",
    "expiresAt": "2026-12-31T03:00:00.000Z"
  },
  "traceId": "…",
  "timestamp": "…"
}
```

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
    "address1": null,
    "address2": null,
    "address3": null,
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
        "address1": null,
        "address2": null,
        "address3": null,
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

- `status`：`R` / `N` 为在职
- 工号保留前导零
- 只读，App 可用于展示负责人，不要用它做权限判断

### 8.5 推送 token（FCM / 极光）

登录成功后把设备的推送 token 上报给后端，用于 App 在后台/关闭时接收工单变更。

```
POST /api/devices/push-token
{ "token": "fcm-device-token", "platform": "android", "provider": "fcm" }
→ { "code": 200000, "data": { "registered": true } }
```

| 字段 | 说明 |
| --- | --- |
| `token` | `provider=fcm` 时为 FCM 注册 token（`firebase_messaging`）；`provider=jpush` 时为极光 `registrationId`（`jpush_flutter`）。1..4096 |
| `platform` | `android` / `ios` / `web`，默认 `android` |
| `provider` | `fcm` / `jpush`，不传用服务端 `PUSH_DEFAULT_PROVIDER`（默认 `jpush`） |

推送渠道按设备选择：

- **港澳/海外**：`fcm`（Android 需 GMS；iOS 走 APNs）
- **大陆**：`jpush`（Android 可接厂商通道；iOS 走 APNs）
- 同一工号只保留一台设备，所以一个工号只会有一个 token、一个 provider

规则：

- **一个工号只保留一个 token**：上报新 token 会删除该工号其它 token（配合单设备登录）
- **App 不需要调用删除接口**：登录、登出、会话过期时服务端都会清理 token（登出后不会继续推送）
- 登录成功、登出时服务端也会清理该工号的旧 token
- **会话过期**（02:00 截点 / `401102`）后，服务端在下一次请求时自动清除该工号的 token，之后不再推送，直到重新登录并上报
- 推送消息是 **data-only**（FCM）或 `extras` 结构化字段（极光），字段与 WS 事件一致（`eventId` / `type` / `jobNo` / `fromAssigneeId` / `toAssigneeId` …），文案由 App 本地化
- 收到推送后请调 `GET /api/jobs` 取最新数据

测试接口（**仅供测试使用**，App 不得依赖）：

```
POST /api/push/test
{ "token": "可选", "provider": "可选（fcm / jpush）" }
→ {
  "enabled": true,
  "dryRun": false,
  "tokens": 1,
  "successCount": 1,
  "failureCount": 0,
  "providers": { "fcm": { "tokens": 1, "successCount": 1, "failureCount": 0 } }
}
```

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
GET /api/models?kw=printer&limit=50
```

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| `kw` | — | 匹配型号编号 / 中文名 / 英文名 |
| `limit` | 2000 | 1..2000 |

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

- 示例只列 2 个型号；`kw` 过滤、`limit` 控制条数
- 按 `code` 升序，默认最多 2000 条（1409 条约 143 KB）；做下拉建议传 `kw` 收窄
- 每项只有 `code` / `nameZh` / `nameEn`（**没有 `brand`**；设备卡片里的 `model.brand` 是另一条查询补的）
- 用途：零件页「全部设备型号」下拉、按型号筛选

### 9.3 零件搜索

```
GET /api/parts?kw=IBM&modelCode=I1115&sort=min_stock_desc&status=ACTIVE&limit=50
GET /api/parts?kw=IBM&includeModelCodes=true
```

| 参数 | 可选值 | 默认 | 说明 |
| --- | --- | --- | --- |
| `kw` | 1–64 字符 | — | 匹配零件编号 / 英文名 / 中文名（不区分大小写） |
| `modelCode` | 型号 code | — | 只看该型号合用的零件 |
| `sort` | `min_stock_desc` / `code_asc` | `min_stock_desc` | 按最少存量由大至小 / 按编号升序 |
| `status` | `ACTIVE` / `DISCONTINUED` | 全部 | 按 `discontinue_date` 是否为空判断 |
| `limit` | 1–500 | 200 | 返回条数上限 |
| `includeModelCodes` | `true` / `false` | `false` | `true` 时每项额外返回 `modelCodes` 数组（体积较大） |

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
        "modelCount": 415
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
| `nameZh` / `nameEn` | 中文名缺失时回退英文；名称会去掉 `**` 前缀 |
| `price` | `standard_selling_price` |
| `cost` | 成本，可能为 `null` |
| `currency` | 目前固定 `HKD` |
| `iconUrl` | 暂不暴露，固定 `null` |
| `status` | `discontinue_date` 为空 → `ACTIVE`，否则 `DISCONTINUED` |
| `modelCount` | 该零件适用的型号数量（列表总是返回） |
| `modelCodes` | 合用型号 code 列表，**只有 `includeModelCodes=true` 时才返回**；默认不带，避免体积过大 |
| `total` | 符合筛选条件的总数（与 `limit` 无关） |

`includeModelCodes=true` 时每项多一个数组：

```jsonc
{
  "code": "NW-00003",
  "modelCount": 417,
  "modelCodes": ["I1003", "I1004", "I1005", "…"]
}
```

> 示例只列 1 个零件；不带 `includeModelCodes` 时**没有** `modelCodes` 字段。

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
    "modelCount": 2,
    "modelCodes": ["I1115", "I1473"]
  },
  "traceId": "…",
  "timestamp": "…"
}
```

- 详情**总是**返回 `modelCount` 与 `modelCodes`
- 不存在 → `404` + `404105`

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

## 10. 收费表（Per Call）

按次收费客户的标准价目，来源 `China - Per Call Charge_2018Jan_V2.pdf`（2018-01-01 起生效，至今未调价）。
**保养（MA）客户不收费，不适用本表。** 设计说明与数据来源见 `docs/per-call-charge-rate.md`。
**仅供参考展示，不参与业务逻辑**：SR 特别费用金额由 App 人工输入，服务端不会查本表做校验，也不会自动带出金额。

### 10.1 现行价目

```
GET /api/charge-rates
```

无参数，一次返回全部现行价目（约 25 行，不分页）。只返回**今天生效**的版本：已关闭的历史价、提前录入的下一版价格都不会出现。

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": {
    "rates": [
      {
        "id": "1",
        "region": "CN",
        "currency": "CNY",
        "category": "ON_SITE_LABOR",
        "timeBand": "OFFICE",
        "area": "CORE4",
        "deviceClass": null,
        "unit": "HOUR",
        "amount": 450,
        "minQty": 2,
        "minAmount": null,
        "note": "深圳/广州/上海/北京；以维修员到场开始计算",
        "effectiveFrom": "2018-01-01"
      },
      {
        "id": "22",
        "region": "CN",
        "currency": "CNY",
        "category": "PARTS_SURCHARGE",
        "timeBand": null,
        "area": null,
        "deviceClass": null,
        "unit": "PERCENT",
        "amount": 30,
        "minQty": null,
        "minAmount": null,
        "note": "非保养零件价 = 保养价 +30%",
        "effectiveFrom": "2018-01-01"
      }
    ]
  },
  "traceId": "…",
  "timestamp": "…"
}
```

> 示例只列 2 行；实际 25 行，按 `category` 升序返回。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | string | 行 id（bigint 转字符串，可能不连续） |
| `region` | `CN` \| `HK` | 目前只有 `CN` |
| `currency` | ISO 4217 | `CNY`（PDF 原文写作 RMB）；香港接入后是 `HKD` |
| `category` | 枚举 | 见下表 |
| `timeBand` | `OFFICE` / `NON_OFFICE` / `MIDNIGHT` \| null | 时段，非时段类为 null |
| `area` | `CORE4` / `GUANGDONG` / `OTHER` \| null | 地区档位，仅大陆使用 |
| `deviceClass` | `MAIN` / `TOUCH_PC` / `PRINTER_OTHER` \| null | 设备等级 |
| `unit` | `HOUR` / `CALL` / `PIECE` / `TRIP` / `3W` / `PERCENT` | 计价单位 |
| `amount` | number | 单价；`PERCENT` 时是百分数（`30` 表示 30%） |
| `minQty` | number \| null | 最低计费小时数（只有 `ON_SITE_LABOR` 有） |
| `minAmount` | number \| null | 最低收费金额（只有 `ON_SITE_LABOR` 的「其它地区」有） |
| `note` | string \| null | 备注，可直接展示 |
| `effectiveFrom` | `YYYY-MM-DD` | 生效日 |

`category` 取值：

| 值 | 含义 |
| --- | --- |
| `ON_SITE_LABOR` | 现场维修人工费，按小时；随时段、地区变价 |
| `REMOTE` | 遥距维修，每次 / 每个问题 |
| `LOAN` | 借机，每件 / 三星期 |
| `TRANSPORT` | 借机运费，每程（来回各 150） |
| `HARDWARE_REPAIR` | 硬件维修人工费，每件 |
| `INSPECTION_FEE` | 检查费，每件；客户取消维修亦须缴付 |
| `COLLECT_FEE` | 收机费，每件 |
| `DELIVERY_FEE` | 送机费，每件 |
| `PARTS_SURCHARGE` | 零件加价，百分数（非保养价 = 保养价 +30%） |

注意：

- `minQty` / `minAmount` 二选一：深圳/广州/上海/北京最少 2 小时、广东省最少 3 小时，其它地区是最低收费 1800
- `HARDWARE_REPAIR` 与 `INSPECTION_FEE` 目前同价，但是**两个独立 category**，按名取价即可
- 时段窗口（办公 / 非办公 / 深宵的具体时间）和计费算法（先加 30 分钟交通时间、超过整点 5 分钟进位）**不在接口里**，见 `docs/per-call-charge-rate.md` §4 / §5

## 11. 上传图片（维修照片 / 签名）

```
POST /api/uploads        multipart/form-data，字段名 file
```

- 只接受 `png` / `jpeg` / `webp` / `gif`，**≤5MB**
- 返回 `/uploads/<uuid>.<ext>` 相对路径，数据库只存这个 URL；展示时拼 Base URL
- 维修照片（P15-P17）与手写签名（P21）都走这个接口；签名建议导出**透明背景 PNG**
- 超限：`413` + `413100`；类型不支持：`415` + `415100`；没带文件：`400` + `400100`
- 限流：10 次/分钟/IP

```jsonc
{
  "code": 200000,
  "message": "OK",
  "data": { "url": "/uploads/6f1c2f6a-…-b2c3.png", "size": 18432, "mimeType": "image/png" },
  "traceId": "…",
  "timestamp": "…"
}
```

## 11.1 日志查看（Web 调试端）

服务端按 HKT 日期写 `logs/app-YYYY-MM-DD.log`，一行一条：

```
2026-12-30 09:00:00.001 [LOG] [HTTP] GET /api/jobs 200 12ms {"traceId":"…","staff":"0001018"}
2026-12-30 09:00:02.003 [ERROR] [RecordsService] record.submit failed
```

级别：`error` / `warn` / `log` / `debug` / `verbose`；写入文件的最低级别由 `LOG_LEVEL` 控制，保留 `LOG_RETENTION_DAYS` 天（默认 14）。

```
GET /api/logs/dates
→ { "dates": ["2026-12-30", "2026-12-29"] }

GET /api/logs?date=2026-12-30&level=error,warn&tail=1000
→ { "date": "…", "lines": [{ "time": "…", "level": "ERROR", "context": "…", "message": "…" }], "totalLines": 38421, "truncated": true }

GET /api/logs/download?date=2026-12-30
→ text/plain 附件，流式返回整个文件
```

- 查看器用 `tail`（默认 1000，最大 5000）+ `level` 服务端过滤，避免大响应
- 完整文件走下载接口（流式，不进 JSON 信封）
- 仅登录用户可访问

## 12. 健康检查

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

## 13. 实现状态 / App 限制

| 项 | 现状 |
| --- | --- |
| 建单 / 改单 / 改派 / 改状态 | 已实现，但**仅 Web 调试端**，App 不得调用（见 §13.1） |
| 删除工单 | 未实现 |
| 维修单提交（`record.submit`） | 未实现（维修记录只读，见 §7.5 / §7.6） |
| 照片上传 `POST /api/uploads` | 已实现：png/jpeg/webp/gif ≤5MB，返回 `/uploads/<uuid>.<ext>`（见 §11） |
| 离线快照 / 批量同步（`/sync/*`） | 未实现（旧 `/sync/batch` 已停用） |
| WS 工单事件（`job.*`） | 已实现：`job.created` / `updated` / `reassigned` / `deleted`，见 §5.5 |
| FCM 推送 / `POST /devices/push-token` | 已实现：token 注册 + FCM 推送，`FCM_ENABLED=false` 时为 dry-run（见 §8.5） |
| 02:00 强制登出 | 已实现（登录到期时间 = 下一个 HKT 02:00；跨截点会话由 SessionGuard 拦截） |
| 远程工单（`type=REMOTE`） | 只有枚举，无流程 |

`/api/db/*` 是 Web 调试用的只读数据库浏览器，App 不要用。

### 13.1 App 禁止调用的接口（Web 调试端专用）

下面这些接口已经实现，但**只允许 Web 调试端调用，App 端不得调用**：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/jobs/all` | 全部工单（不按工号过滤，支持 `status` / `limit` / `offset`） |
| POST | `/api/jobs` | 新建工单（HTTP **201**） |
| PATCH | `/api/jobs/{jobNumber}` | 修改工单内容（问题、联系人、预约时间等） |
| PATCH | `/api/jobs/{jobNumber}/assignee` | 改派负责人 |
| PATCH | `/api/jobs/{jobNumber}/status` | 修改状态（`OPEN` / `SCHEDULE` / `FOLLOWING` / `CLOSED`） |
| GET | `/api/shop-locations` | 门店坐标缓存全表（`li_app_shop_location`，只读，不触发 geocode） |

共同约束：

- **不会推送任何 WebSocket 事件**
- 直接写旧库 `li_job_order`，旧桌面系统会看到这些改动
- 工单号沿用旧系统格式 `YYMM-#####`（当月最大序号 +1）
- App 端调用属于越权行为：建单 / 改派 / 改状态由旧桌面系统负责

App 只需要 §6.1 / §6.2 / §6.3 三个工单接口；`/api/jobs/all` 仅供 Web 调试端。

## 14. 联调 checklist

1. `GET /api/health` → `status=ok`、`db=up`
2. `POST /api/auth/otp/send {staffId}` → 拿到 `emailMasked`、`expiresAt`；收邮件拿 6 位码
3. `POST /api/auth/otp/verify {staffId, code}` → 拿到 `token`、`staff`
4. 之后所有请求带 `Authorization: Bearer <token>`；WS 握手带 `auth.token`
5. `GET /api/jobs` → 返回该工号的开放单；`total` 与 `jobs.length` 可能不同（受 `limit` 影响）
6. `GET /api/jobs/{jobNo}` → 单条详情；乱填单号应得 `404` + `404100`
7. `PATCH /api/jobs/{jobNo}/staff-status {status:"EN_ROUTE"}` → `myStatus` 变 `enRoute`；再 `{status:"ON_SITE",lat,lng}` → `onSite`；已关闭工单应得 `403` + `403102`
8. `GET /api/shops?kw=` → 门店列表；`GET /api/shops/{code}` → 门店资料；乱填应得 `404` + `404107`
9. `GET /api/shops/{code}/hardware` → 设备卡片数据（P07）
10. `GET /api/hardware/{sn}` → 默认 5 条记录；`?limit=2` → 2 条；`?limit=all&includeParts=true` → 全部记录 + 合用零件
11. 乱填 SN → `404` + `404101`
12. `GET /api/parts?kw=IBM` → 列表带 `modelCodes`；`GET /api/parts/{code}/models` → 适用型号
13. 同一工号在第二台设备登录 → 第二次 `verify` 返回 `409` + `409200`；确认后带 `force:true` 成功；第一台设备收到 WS `session.revoked`，随后请求得 `401` + `401101`
14. 主动 `POST /api/auth/logout` → 同一 token 再请求应得 `401` + `401100`
15. `GET /api/charge-rates` → 25 条，`category` 含 `INSPECTION_FEE`，`amount` 是数字（不是字符串）

### 常见问题

| 现象 | 原因 / 处理 |
| --- | --- |
| 所有请求失败（network） | Base URL 不对：Android 模拟器用 `10.0.2.2`，真机用局域网 IP |
| `400` + `400100` `property xxx should not exist` | 多传了未声明的参数（如 `staffId`、`_t`） |
| `401` + `401100` | 没带 `Authorization` 或 token 已失效 → 重新登录 |
| `401` + `401101` | 账号在别处登录过 → 提示后回登录页 |
| `403` + `403103` | 工号状态不允许登录（离职/停职） |
| `404` + `404000` | 路径/方法不存在：调了 App 不应使用的写接口，或路径写错 |
| `409` + `409200` | 需要二次确认，带 `force: true` 重试 |
| `429` + `429200` | 验证码 60s 冷却，按 `retryAfterSec` 倒计时 |
| WS `connect_error: unauthorized` | 握手没带 `auth.token`，或 token 已被顶掉/过期 |
| iOS 真机请求被拒 | ATS 限制明文 HTTP（开发期在 `Info.plist` 放开） |
| Android 9+ 明文被拒 | `usesCleartextTraffic="true"` |
