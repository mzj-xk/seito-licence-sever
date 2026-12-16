# OTP 驗證碼機制

> **作者**：Devin（AI Agent）
> **生成日期**：2026-12-16

## 模組作用

提供一套「生成 → 寄送 → 校驗 → 核銷」的一次性密碼（OTP）框架，目前落地於員工找回密碼場景。OTP 本體存放於 `mn_staff_otp` 表，寄送走 SQS 異步發郵件，校驗帶次數上限與時間窗，外層再疊加 `op_auth_lock` 的 OTP 獨立 lane 失敗鎖定，構成完整的防爆破鏈路。

## 業務場景

- 員工在後台登入頁選擇「忘記密碼」，輸入員工號後系統寄送 5 位數 OTP 到其登記郵箱（`POST /sendOTP`）。
- 前端拿 `uuid` + 用戶輸入的 OTP 先做一次試錯型校驗（`POST /validateOTP`），再連同新密碼一次性核銷（`POST /resetPassword`）。
- 連續輸錯觸發 OTP lane 的員工/IP 鎖定；管理員可透過 `POST /admin/unlockAuthLock` 手動解鎖。

三個 OTP 端點均在未登入白名單（`UNAUTH_URLID_PATHS`）內，不需要 token，但必須解析出租戶（`x-url-id` 頭 / body `urlId`）。見 `PosRequestInitFilter.java:90-93`。

## 1. API 接口

| 名稱 | 路徑 | 方法 | 用途 |
|---|---|---|---|
| `POST /sendOTP` | `/sendOTP` | POST | 生成 OTP、寫庫、投 SQS 發郵件；帶 5 分鐘重發冷卻 |
| `POST /validateOTP` | `/validateOTP` | POST | 校驗 `uuid`+`otp`，錯誤計 `attempt_count`，≥3 次鎖該碼 |
| `POST /resetPassword` | `/resetPassword` | POST | 核驗 `uuid`+`otp`+`userCode`，標記 `used` 並改密碼 |
| `POST /admin/unlockAuthLock` | `/admin/unlockAuthLock` | POST | 管理員解鎖 OTP lane（需 `MNResetPwd` 權限 + token） |

入口：`AuthResource.java:149-217`（sendOTP / validateOTP / resetPassword）、`AuthResource.java:261-282`（unlockAuthLock）。

### 請求 / 響應關鍵欄位

**`POST /sendOTP`** — 請求 `SendOtpReq`：`{ "userCode": "..." }`（`@NotNull`）。

響應 `data`：

| 欄位 | 含義 |
|---|---|
| `handleCode` | `opt.send.success`（成功）/ `opt.have.send`（冷卻中，未計失敗） |
| `uuid` | 本次 OTP 記錄 id，後續 validateOTP/resetPassword 必傳（僅成功時返回） |
| `expiredTime` | 過期時間 `yyyy-MM-dd HH:mm:ss`（= 生成時間 + 5 分鐘） |
| `remainingSeconds` | 距過期剩餘秒數（字串） |
| `isCooldown` | 是否處於重發冷卻中 |

**`POST /validateOTP`** — 請求 `ValidateOtpReq`：`{ "uuid": "...", "otp": "..." }`。

響應 `data`：`code`（`valid.otp` / `invalid.opt` / `opt.attempt.max` / `validate.fail`）、`success`（bool）、`message`、失敗時附 `attemptCount`。

**`POST /resetPassword`** — 請求 `ResetPasswordReq`：`{ "userCode", "newPassword", "otp", "uuid" }`。`newPassword` 走 `@ValidPassword`：8–20 位，必須含大小寫字母、數字與 `!@#$%&^*()` 中的特殊字符（`PasswordValidator.java:9-11`）。成功響應 `data=true`。

## 2. 存儲了什麼

### 2.1 數據庫表

| 表名 | 用途 | 關鍵欄位 | 讀/寫 |
|---|---|---|---|
| `mn_staff_otp` | OTP 記錄本體（每員工可多行，按 `created_at` 取最新） | `id`(uuid, PK)、`staff_code`、`otp`(varchar32)、`expires_at`、`created_at`、`used`、`attempt_count`(int2) | 讀：sendOTP 冷卻檢查 / validateOTP / resetPassword；寫：insert、`updateAttemptCount`、`updateUsed` |
| `mn_staff` | 員工存在性、`email` 收件地址、`password`/`reset_pwd` 更新 | `code`、`email`、`password`、`reset_pwd` | 讀 + 改密寫 |
| `op_auth_lock` | OTP lane 失敗鎖定 | `scope`(STAFF/IP)、`channel`=OTP、`subject`、`fail_count`、`window_start`、`locked_until` | upsert / select / unlock |

`mn_staff_otp` 定義：`POS910.xml:788-810`；`op_auth_lock` 定義：`POS910.xml:8456-8478`。
Mapper：`StaffOptMapper.java`（`@MqttSync(enable=false)`，OTP 表不走 MQTT 同步）。

### 2.2 Key-Value 存儲

本功能不涉及 Key-Value 存儲。

## 3. MQTT

本功能不涉及 MQTT（`StaffOptMapper` 顯式關閉 `@MqttSync`；`resetPasswordByOtp` 日誌中「Send MQTT Message」僅為歷史日誌文案，無實際 MQTT 發送）。

## 4. 配置參數

### 4.1 代碼內硬編碼

| 參數 | 值 | 位置 | 說明 |
|---|---|---|---|
| OTP 有效期 | 5 分鐘 | `StaffService.java:133`（`otpExpireMinutes`） | 決定 `expires_at`；非環境變量，改值需改碼 |
| OTP 長度 | 5 位純數字 | `StaffService.java:393` + `RandomUtil.java:8-18` | `ThreadLocalRandom` 生成（非 CSPRNG） |
| 校驗嘗試上限 | 3 次 | `StaffService.java:330` | `attempt_count >= 3` 返回 `opt.attempt.max` |
| 重發冷卻窗 | 5 分鐘 | `StaffOptMapper.java:21`（`INTERVAL '5 minutes'` + `used=false`） | 同一 `staff_code` 有未用且 5 分鐘內的記錄即冷卻 |
| OTP 記錄保留 | 7 天 | `MnOtpMapper.java:6-9` | `ClearOtpTask` 定時清除 |
| 郵件標題 | `世通銷售點系統 Seito POS System` | `EmailEnvConstants.java:21` | `EMAIL_TITLE` 常量 |
| 郵件正文 | 中英雙語模板 | `StaffService.java:406-407` | 硬編碼 `String.format`，OTP 內嵌 |

### 4.2 環境變量

| 環境變量 | 用途 | 讀取處 |
|---|---|---|
| `SQS_QUEUE_URL` | 郵件隊列 URL（優先） | `EmailEnvConstants.java:7,39-92` |
| `SQS_NAME` | 隊列名（無 URL 時與 region/account 拼 URL） | 同上 |
| `AWS_REGION` / `AWS_ACCOUNT_ID` / `SQS_QUEUE_URL_PREFIX` | 拼 URL 的後備來源 | 同上 |
| `EMAIL_HOST`/`EMAIL_PORT`/`EMAIL_TRANSPORT_PROTOCOL`/`EMAIL_USER`/`EMAIL_PASSWORD`/`EMAIL_AUTHENTICATION`/`EMAIL_ENABLE_SSL`/`EMAIL_ENABLE_TLS`/`EMAIL_SSL_PROTOCOLS`/`EMAIL_FROM` | 打包進 SQS 消息體，由下游郵件消費者使用 | `EmailEnvConstants.java:9-18` |
| `API_URL` | 回調地址前綴（+`/handleEmailMessageCallBack`） | `EmailEnvConstants.java:19-20` |
| `LOCK_STAFF_WINDOW_MINUTES`（默 5）/`LOCK_STAFF_MAX_FAILS`（默 5）/`LOCK_STAFF_LOCK_MINUTES`（默 5） | OTP lane 員工維度鎖定策略 | `AuthLockConfig.java:29-34,44-46` |
| `LOCK_IP_WINDOW_MINUTES`（默 5）/`LOCK_IP_MAX_FAILS`（默 30）/`LOCK_IP_LOCK_MINUTES`（默 30） | OTP lane IP 維度鎖定策略 | `AuthLockConfig.java:47-49` |

`AuthLockConfig.getInstance()` 每次重讀 env，不緩存（`AuthLockConfig.java:55-57`）。

## 5. 涉及權限

| 權限碼 | 含義 | 控制範圍 |
|---|---|---|
| 無 | OTP 三端點為未登入白名單，不檢 token/權限 | `POST /sendOTP`、`/validateOTP`、`/resetPassword` |
| `MNResetPwd` | 管理員重置密碼/解鎖權 | `POST /admin/unlockAuthLock`（`AuthResource.java:263-265`） |

## 6. 公式 / 計算邏輯

### 6.1 OTP 生命週期

```
sendOTP(userCode)
  ├─ 冷卻檢查：mn_staff_otp 中同 staff_code 且 used=false 且 created_at > now-5min？
  │    └─ 是 → 返回 isCooldown=true + remainingSeconds（handleCode=opt.have.send，不計失敗）
  ├─ staff 不存在 → user.not.found（計 OTP lane 失敗：staff+IP）
  ├─ staff.email 空白 → user.email.err（不計失敗）
  ├─ 生成 5 位數 OTP → 寫 EmailDetailMessage → SQS（失敗僅 log，不中斷）
  └─ insert mn_staff_otp（expires_at=now+5min, used=false, attempt_count=0）→ 返回 uuid

validateOTP(uuid, otp)
  ├─ 查 id=uuid 且 created_at > now-5min → 無 → invalid.opt（計 IP lane 失敗）
  ├─ attempt_count >= 3 → opt.attempt.max（計 IP lane 失敗）
  ├─ otp 匹配 → valid.otp / success=true（不標 used）
  └─ 不匹配 → attempt_count+1 落庫 → validate.fail（計 IP lane 失敗）

resetPassword(userCode, uuid, otp, newPassword)
  ├─ staff 不存在 → user.not.found（計 staff+IP lane）
  ├─ selectById(uuid)：記錄不存在 / used=true / staff_code 不符 / otp 不符 → err.uuid（計 staff+IP lane）
  ├─ updateUsed(uuid,true) → BCrypt 加密新密碼 → reset_pwd=false → commit
  └─ 返回 true
```

### 6.2 失敗鎖定（OTP lane）

- 計數主鍵 `(scope, channel, subject)`：`STAFF` 行記 `userCode`，`IP` 行記 `requestContext.http.sourceIp`（`PosFx.java:97-98`）。
- 窗口內失敗達閾值 → `locked_until = now + lockMinutes`；命中鎖定時所有入口統一返回 `username.or.password.error` + `data.retryAfterSeconds`，外部無法區分鎖與密碼錯（`AuthResource.java:76-79`）。
- validateOTP 只計 IP（請求無 `userCode`）；sendOTP / resetPassword 計 staff+IP（`AuthResource.java:158-168,182-190,200-216`）。
- 計失敗的錯誤：`user.not.found`、`err.uuid`、validateOTP `success=false`。不計：冷卻（`opt.have.send`）、`user.email.err`、參數校驗失敗。
- fail-open：`op_auth_lock` 讀寫異常僅 warn 放行（`AuthLockService.java:55-60,88-92`）。

### 6.3 已知行為細節（維護時注意）

- **過期只在查詢端生效**：`validateOTP` 的 SQL 用 `created_at > now - INTERVAL '5 minutes'` 過濾；`resetPasswordByOtp` 的 `selectById` **不檢查 `expires_at`**（`StaffOptMapper.java:19-20`），理論上超過 5 分鐘、未被 `validateOTP` 攔下的 OTP 仍可直接調 `/resetPassword` 核銷。
- `validateOTP` 成功不標 `used`，同一碼在有效期內可重複通過校驗；`used` 僅在 `resetPasswordByOtp` 置位。
- `attempt_count` 是先讀後寫（`StaffService.java:344-350`），源碼已標 `//TODO concurrency`，併發下可能少計。
- SQS 發送失敗被 catch 吞掉（`StaffService.java:415-418`），OTP 記錄照樣落庫——用戶收不到郵件但接口返回成功。
- OTP 用 `ThreadLocalRandom`（非 `SecureRandom`），5 位數字共 10^5 空間；防爆破主要靠 3 次嘗試上限 + OTP lane 鎖定 + 5 分鐘窗口共同兜底。

## 7. 觸發入口

| 觸發方式 | 入口 | 條件 |
|---|---|---|
| HTTP | `POST /sendOTP` 等三端點 | 白名單；需 `x-url-id`/`urlId` 解析出租戶 |
| 定時任務 | `ClearOtpTask.handleRequest`（Lambda handler，`ClearOtpTask.java:18-25`） | 由外部調度（EventBridge 等）觸發，清 7 天前記錄 |
| 郵件回調 | `POST /handleEmailMessageCallBack`（`FnBResource.java:2638-2640`） | 下游郵件服務回調寫 `OPSqsLog` |

## 8. 可能出現的錯誤情況

| 錯誤場景 | 錯誤碼/標識 | 觸發條件 | 處理方式 | 用戶影響 |
|---|---|---|---|---|
| 重發冷卻 | `handleCode=opt.have.send` | 5 分鐘內已有未用 OTP | 正常返回 `isCooldown=true`+`remainingSeconds`，不計失敗 | 需等待冷卻結束 |
| 員工不存在 | `user.not.found` | sendOTP / resetPassword 查無員工 | `BizException` + OTP lane 計失敗 | 接口報錯 |
| 郵箱為空 | `user.email.err` | staff.email 空白 | `BizException`，不計失敗 | 無法寄送，需後台補郵箱 |
| OTP 記錄不存在/過期 | `invalid.opt` | validateOTP 查無 uuid 或超 5 分鐘 | success=false + IP 計失敗 | 需重新 sendOTP |
| 嘗試超上限 | `opt.attempt.max` | attempt_count ≥ 3 | success=false + IP 計失敗 | 該碼作廢，需重發 |
| OTP 不匹配 | `validate.fail` | otp 錯誤 | attempt_count+1 落庫 + IP 計失敗 | 返回已嘗試次數 |
| uuid/otp/員工不符或已核銷 | `err.uuid` | resetPassword 核驗失敗 | `BizException` + staff+IP 計失敗 | 重置失敗 |
| lane 鎖定 | `username.or.password.error` | 失敗達閾值 | 統一錯誤碼 + `data.retryAfterSeconds` | 鎖定期內全入口拒絕 |
| SQS 發送失敗 | 僅 log | 隊列不可達/配置缺失 | catch 吞掉，OTP 照樣入庫 | 接口成功但收不到郵件 |
| 寫庫失敗 | `add.fail` / `update.fail` | insert/update 影響行數=0 | `BizException` | 流程中斷 |
| op_auth_lock 故障 | warn log | 表缺失/庫異常 | fail-open 放行 | 鎖定保護暫時失效 |

## 9. 關鍵日誌

| Tag | 日誌示例 | 位置 | 觸發時機 | 排查用途 |
|---|---|---|---|---|
| `StaffService` | `Start send OTP, Code: xxx` | `StaffService.java:365` | sendOTP 入口 | 確認請求到達、定位員工 |
| `StaffService` | `This has already been sent within the last 5 minutes...` | `StaffService.java:375` | 命中冷卻 | 排查重發被拒 |
| `StaffService` | `Start send OTP, Content: ... startTime:...` / `End send OTP,endTime:...` | `StaffService.java:411-414` | SQS 投遞前後 | 郵件鏈路耗時與內容（含 OTP 明文，注意日誌脫敏） |
| `StaffService` | `OTP feature  Send Message to SQS error: ...` | `StaffService.java:416` | SQS 發送失敗 | 「接口成功但收不到郵件」的唯一線索 |
| `StaffService` | `Start validate OTP` / `UUID or OTP invalid` / `End validate OTP, Attempt Count: N` | `StaffService.java:319-351` | validateOTP 各分支 | 判定是過期、錯碼還是超次數 |
| `StaffService` | `Start reset password, Code: xxx` / `UUID or OTP invalid` | `StaffService.java:507-521` | resetPassword | 排查核銷失敗原因 |
| `AuthLockService` | `checkLocked fail-open, staff=.. ip=.. channel=OTP err=..` | `AuthLockService.java:57-58` | 鎖定讀寫異常 | 確認鎖定保護是否失效 |
| `AuthResource` | 拋 `username.or.password.error` + `retryAfterSeconds` | `AuthResource.java:76-79` | 命中鎖定 | 區分真密碼錯與鎖定（看 data） |

## 10. 新場景接入指引

現實現與「員工找回密碼」耦合點：表名 `mn_staff_otp`/`staff_code` 欄位、郵件走員工 `mn_staff.email`、錯誤碼與文案硬編碼。若新業務（如線上訂單取餐碼）要接入，按複用深度有三種做法：

1. **直接復用（同主體=員工）**：調 `StaffService.sendOTP/validateOTP/resetPasswordByOtp`，在 `AuthResource` 加新 `@Path`，復用 OTP lane 與白名單邏輯。
2. **複製改表（不同主體，如顧客手機/訂單號）**：先在 `POS910.xml` 新增 `<場景>_otp` 表（遵守 AGENTS.md 的 single source of truth 規則），複刻 `StaffOptMapper` 六條 SQL + `StaffOtp` entity；冷卻窗、嘗試上限、保留期建議保持現值或參數化。
3. **僅復用外圍**：郵件通道（`generateSqsEmailBody` + `sendMessageToSQS` + `resolveSqsQueueUrl`）與失敗鎖定（`AuthLockStore` 接口，`channel` 可加新 lane 值）可直接復用，OTP 存儲自管。

接入時的強制約束（現框架既有的不變量）：OTP 記錄必須帶 `uuid` 返回給前端作後續憑證；核銷端點必須置 `used=true`；新入口若屬未登入白名單需加入 `UNAUTH_URLID_PATHS` 並接 OTP lane 鎖定；錯誤碼新增須進 `AuthErrorCode`（其為唯一事實來源）。

## 速查表

| 配置類型 | 關鍵值 |
|---|---|
| OTP 格式 | 5 位數字（ThreadLocalRandom） |
| 有效期 | 5 分鐘（`otpExpireMinutes`，硬編碼） |
| 重發冷卻 | 5 分鐘（同 staff_code 有未用記錄即攔） |
| 校驗上限 | 3 次（`attempt_count`） |
| 記錄保留 | 7 天（`ClearOtpTask`） |
| 失敗鎖定 | staff：5 次/5 分窗/鎖 5 分；IP：30 次/5 分窗/鎖 30 分（`LOCK_*` env 可調） |
| 表 | `mn_staff_otp`、`op_auth_lock` |
| 寄送通道 | SQS（`SQS_QUEUE_URL`/`SQS_NAME`）→ 郵件消費者 → 回調 `/handleEmailMessageCallBack` |
| 入口類 | `AuthResource`（qs）→ `StaffService` → `StaffOptMapper` |
| 白名單 | `UNAUTH_URLID_PATHS`（`PosRequestInitFilter.java:90-93`） |
