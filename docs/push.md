# App 推送（FCM）

> WS 负责 App 在前台时的实时刷新；FCM 负责后台/关闭时的唤醒。
> 两者共用同一个事件 `id`，客户端据此去重。

## 开关与凭据

```env
FCM_ENABLED=true
FCM_DRY_RUN=false
FCM_PROJECT_ID=your-project
FCM_CLIENT_EMAIL=firebase-adminsdk-xxx@your-project.iam.gserviceaccount.com
FCM_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```

- `FCM_ENABLED=false`（默认）：完全不推送
- `FCM_DRY_RUN=true`：只把 payload 打到日志，不真正发送（没有凭据时联调）
- 凭据来自 Firebase 控制台 → 项目设置 → 服务账号 → 生成新的私钥

## 设备 token

新表 `li_app_device_token`（不改旧表），一个工号只保留一个有效 token：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/devices/push-token` | 上报 `{ token, platform }`，会删除该工号其它 token |
| DELETE | `/api/devices/push-token` | 删除 `{ token }` |

登录成功时清空该工号的旧 token，登出时也清空。

## 测试接口（仅供测试使用）

> `POST /api/push/test` 只用于验证 FCM 链路，App 不得依赖；正式推送由数据库变更自动触发。

```
POST /api/push/test
{ "token": "可选，指定则只发这个 token" }
→ { enabled, dryRun, tokens, successCount, failureCount, reason? }
```

- 不传 `token` 时发给当前工号已登记的所有 token
- `reason`: `disabled`（FCM_ENABLED=false）或 `no-token`（该工号没有 token）
- Web 调试端「推播測試」页用的就是它

## Web 调试端

页面：`/push-test`（导航「推播測試」）

1. 点「啟用推送」→ 浏览器授权 → 取得 FCM token → 自动上报后端
2. 点「發送測試推送」→ 调 `POST /api/push/test`
3. 前台收到消息会弹提示；后台由 Service Worker 弹系统通知

前提：

- 必须用 **`http://localhost` 或 HTTPS**（浏览器限制，局域网 `http://192.168.x.x` 不行）
- `VITE_FIREBASE_VAPID_KEY` 已配置（Firebase 控制台 → 云消息传递 → Web 推送证书 → 生成密钥对）
- 网络能访问 Google（`fcmregistrations.googleapis.com`、`www.gstatic.com`）

## 消息格式

data-only，不带 `notification` 文案（由 App 本地化）：

```jsonc
{
  "eventId": "…",
  "type": "job.reassigned",
  "jobId": "2505-01017",
  "jobNo": "2505-01017",
  "assigneeId": "0001234",
  "category": "normal",
  "fromAssigneeId": "0001018",
  "toAssigneeId": "0001234"
}
```

Android 使用 `priority=high`；iOS 使用 `apns-push-type=background` + `content-available`。

## 发送时机

`JobsDbEventsService` 在推 WS 之后，用同一事件查 `li_app_device_token` 并发送 FCM：

```
数据库变更 → 事件（含 id）
  ├─ WS: staff:<assigneeId> / staff:<fromAssigneeId>
  └─ FCM: tokensOf([assigneeId, fromAssigneeId])
```

- 无 token 直接跳过
- FCM 返回 `registration-token-not-registered` / `invalid-argument` 时自动删除该 token

## 注意

- iOS 后台静默推送是 best-effort，不保证送达；需要稳定通知时再改用带 `notification` 的消息
- 单设备登录：换设备后旧 token 会被删除，不会再推给旧手机
- 未指派工单（`act_staff` 为空）不会推送
