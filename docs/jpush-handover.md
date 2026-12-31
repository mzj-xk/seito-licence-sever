# 极光推送（JPush）接入交接

> 目标：App 在后台/被杀时通过系统通知横幅提醒工单变更；前台只走 WS（避免重复提示）。

## 1. 基本信息

| 项 | 值 |
| --- | --- |
| 极光 AppKey（公开） | `6d8f746c91f60482c550367b` |
| Master Secret | 仅后端持有（`seito-licence-server/.env` 的 `JPUSH_MASTER_SECRET`），**不要放进 App** |
| Android 包名 | `com.seito.licence.app`（极光控制台需一致） |
| 通知渠道 ID | `seito_push`（App 创建，`Importance.max`，系统横幅依赖它） |
| 后端配置 | `JPUSH_ENABLED=true`、`PUSH_DEFAULT_PROVIDER=jpush` |

## 2. 需要新增的库与配置

### 2.1 Flutter 依赖

```yaml
dependencies:
  jpush_flutter: ^3.6.4              # 极光推送 SDK
  flutter_local_notifications: ^22.3.3  # 创建高重要性通知渠道（横幅）
```

### 2.2 Android 配置

`android/app/build.gradle.kts`（`defaultConfig` 内）：

```kotlin
manifestPlaceholders["JPUSH_PKGNAME"] = "com.seito.licence.app"
manifestPlaceholders["JPUSH_APPKEY"] = "6d8f746c91f60482c550367b"
manifestPlaceholders["JPUSH_CHANNEL"] = "developer-default"
```

`android/build.gradle.kts`（`allprojects.repositories`）：

```kotlin
maven { url = uri("https://maven.jiguang.cn/nexus/content/repositories/releases/") }
```

`flutter_local_notifications` 需要开启 desugaring：

```kotlin
android {
    compileOptions {
        isCoreLibraryDesugaringEnabled = true
    }
}
dependencies {
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.4")
}
```

## 3. 接入步骤

### 3.1 初始化并获取 registrationId

```dart
final jpush = JPush.newJPush();
jpush.setup(
  appKey: '6d8f746c91f60482c550367b',
  channel: 'developer-default',
  production: false, // 正式包改 true
  debug: true,       // 正式包改 false
);

// 刚 setup 时 registrationId 可能为空，需要轮询（建议最多 20 秒）
String? registrationId;
for (var i = 0; i < 20; i++) {
  final id = await jpush.getRegistrationID();
  if (id.isNotEmpty) {
    registrationId = id;
    break;
  }
  await Future<void>.delayed(const Duration(seconds: 1));
}
```

iOS 额外要求：在极光控制台上传 **APNs 证书/密钥**，正式包 `production: true`（沙盒用 `false`）。

### 3.2 创建高重要性通知渠道（横幅必需）

```dart
final local = FlutterLocalNotificationsPlugin();
await local.initialize(
  settings: const InitializationSettings(
    android: AndroidInitializationSettings('@mipmap/ic_launcher'),
  ),
);

final androidImpl = local
    .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();

await androidImpl?.createNotificationChannel(const AndroidNotificationChannel(
  'seito_push', '工单提醒',
  importance: Importance.max,
  playSound: true,
));

// Android 13+ 需要运行时通知权限
await androidImpl?.requestNotificationsPermission();
```

后端推送时已指定 `channel_id=seito_push`；渠道不存在时系统会降级成静默通知。

### 3.3 上报 registrationId（登录后 + 自动登录后）

```
POST /api/devices/push-token
{ "token": "<registrationId>", "platform": "android", "provider": "jpush" }
```

**上报时机**（App 有本地有效 token 时会自动登录，不能只在手动登录时上报）：

- 手动登录成功（OTP 验证通过）后
- **启动时用本地 token 自动登录成功后**（即进入「已认证」状态时）
- registrationId 发生变化时（重装、清除数据、极光重新注册）

建议统一在「已认证」状态里上报，而不是绑定在登录页：

```dart
// 伪代码：AuthAuthenticated 时统一上报
if (state is AuthAuthenticated) {
  final id = await jpush.getRegistrationID();
  if (id.isNotEmpty) {
    await api.post('/devices/push-token', body: {
      'token': id,
      'platform': Platform.isIOS ? 'ios' : 'android',
      'provider': 'jpush',
    });
  }
}
```

- 上报是**幂等**的：同一 registrationId 重复上报只会刷新归属，可以放心多次调用
- 一个工号只保留一个 token（单设备登录）
- 登出时后端会自动清理 token，App 无需处理（离线登出由下一次登录/过期清理兜底）
- **会话过期**（每日 02:00 或收到 `session.expired` / `401102`）后：后端会在下一次请求时自动清除该工号的 push token，App 无需额外处理

### 3.4 前后台上报（后端推送决策依赖）

```dart
class _X extends State<X> with WidgetsBindingObserver {
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      socket.emit('app.foreground'); // 回到前台
    } else {
      socket.emit('app.background'); // 后台 / 锁屏 / 划走
    }
  }
}
```

- 后端逻辑：**前台只发 WS**（App 内已有提示）；**后台/离线才发推送**
- 断线（App 被杀）由 socket `disconnect` 自动视为离线，无需额外上报
- 多实例部署时后端可能查不到前台状态，会默认发推送（安全兜底）

### 3.5 消息类型映射

推送 `extras.type` 取值：

| type | 含义 |
| --- | --- |
| `job.created` | 新工单派给我 |
| `job.updated` | 工单内容变更 |
| `job.reassigned` | 工单转派（带 `fromAssigneeId` / `toAssigneeId`） |
| `job.deleted` | 工单取消/删除 |

收到推送后建议 `GET /api/jobs` 重拉列表（推送只作唤醒信号，不承载业务数据）。

### 3.6 通知点击

`onOpenNotification` 里取 `extras.jobId` / `extras.jobNo`，跳转对应工单详情。

## 4. 后端接口（已实现）

| 接口 | 说明 |
| --- | --- |
| `POST /api/devices/push-token` | 上报 token（`provider: jpush`） |
| WS `/ws` | 工单事件 + `app.foreground` / `app.background` |

推送 payload（JPush `extras`，无展示文案）：

```json
{
  "eventId": "…",
  "type": "job.created",
  "jobId": "2612-01017",
  "jobNo": "2612-01017",
  "assigneeId": "1001018",
  "category": "normal"
}
```

通知栏文案由服务端按类型给通用文案（`job.created` → 「您有新的工单」等），App 打开后以 `extras` 为准。

## 5. 联调步骤

1. 后端 `.env`：`JPUSH_ENABLED=true`、`JPUSH_APP_KEY`、`JPUSH_MASTER_SECRET`、`PUSH_DEFAULT_PROVIDER=jpush`
2. App 启动后拿到 registrationId 并上报（见 3.1–3.3）
3. 在桌面端或后台修改一张该工号的工单（新建/改派），验证：
   - App 在后台或划掉任务 → 收到系统横幅
   - App 在前台 → 只有 WS 实时更新，无系统通知
4. 正式接入后按 3.3 的时机自动上报即可，无需手动触发

## 6. 送达能力与限制

| 场景 | 能否收到 |
| --- | --- |
| App 前台 | WS 实时（不发推送） |
| App 后台 / 划掉任务 | ✅ 推送横幅（依赖极光保活，Android 13 不保证 100%） |
| 设置里「强行停止」 | ❌ 任何推送都收不到，需手动打开 App |
| 厂商通道（华为/小米等） | 需要应用上架对应商店后配置，才能保证「被杀也能收到」 |

## 7. 常见问题

| 现象 | 原因/处理 |
| --- | --- |
| registrationId 为空 | 极光控制台包名与 `com.seito.licence.app` 不一致，或网络不通 |
| 收到推送但没有横幅 | 通知渠道不是 `seito_push`，或渠道 importance 不是 max |
| 同一条推送处理两次 | `onReceiveNotification` 与 `onReceiveMessage` 都订阅了，只订阅前者 |
| 覆盖安装后收不到 | ROM 把 `:pushcore` 标记 `process is bad`，重启设备或卸载重装 |
