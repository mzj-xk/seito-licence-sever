# 交接：定位围栏（Geofence）开发

> 本文给下一个接手的 AI / 开发者。只描述**当前状态**与**待做事项**，以代码为准。

## 项目与路径

| 项 | 值 |
| --- | --- |
| 后端 | `/Users/mzj/Desktop/seito/seito-licence/seito-licence-server`（NestJS 12 + Prisma 7 + PostgreSQL，ESM） |
| Web 调试端 | `/Users/mzj/Desktop/seito/seito-licence/seito-licence-web`（Vue 3，仅调试，不上生产） |
| App | Flutter，另一个仓库；本次只提供后端契约 |
| 旧库 | RDS `seitoLicence`，桌面端直连；本地副本 `seito_licence_legacy` |

## 当前已完成，不要重复做

- 登录 / 会话 / 单设备互踢、WS `session.revoked`
- 工单只读：`GET /jobs`（App：当前工号 + `action_type='ON'`）、`GET /jobs/all`（Web 调试）
- 工单状态四态：`OPEN / SCHEDULE / FOLLOWING / CLOSED`（旧库 `O / S / F / C`）
- 负责人进度：`PATCH /jobs/{jobNumber}/staff-status`
  - `PENDING / EN_ROUTE / ON_SITE`
  - 状态存新表 `li_app_job_staff_status`
  - 仅 App 可调用（Web 带 `Origin` 返回 `403 403100`）
- 数据库变更监听（逻辑复制）+ WS / FCM 推送
- 门店 / 客户地址已改为分别返回 `address1 / address2 / address3`，**后端不拼接**

## 本次任务

实现 PRD 3.4：到場確認 + 100 米 GPS 围栏（首发中国大陆）。

> **状态：已完成（2026-12-22）**。新表 `li_app_shop_location`（`005_shop_location.sql`）、
> `src/modules/geofence/`、`PATCH /jobs/{jobNumber}/staff-status` 的围栏校验、
> 工单与门店接口的 `lat/lng` 均已落地。上线前还需要：填 `AMAP_WEB_KEY`、
> 把 `GEOFENCE_ENABLED` 设为 `true`、按「验收」做一次手工联调。

### 关键约束

1. **不改旧表结构**；新表统一 `li_app_` 前缀，SQL 放 `prisma/app-migrations/`
2. 不执行 `prisma db push`；本地用 `psql -f prisma/app-migrations/00X_xxx.sql`
3. 坐标系要统一并写清楚；首发大陆建议 **GCJ-02**
4. App 用高德地图 / 定位 SDK；后端 geocode 也用高德，避免坐标系混用
5. 不要自动提交代码，除非用户明确要求

### 数据库

旧库 `li_client` **没有经纬度**，需要新表：

```sql
CREATE TABLE IF NOT EXISTS "li_app_shop_location" (
  "shopCode"    char(6) PRIMARY KEY REFERENCES "li_client"("code") ON DELETE CASCADE,
  "lat"         double precision NOT NULL,
  "lng"         double precision NOT NULL,
  "coordSystem" varchar(8) NOT NULL DEFAULT 'GCJ02',  -- GCJ02 / WGS84
  "accuracy"    varchar(32),                          -- 高德 level：门牌号 / 道路 / 城市…
  "addressHash" char(64) NOT NULL,
  "updatedAt"   timestamptz NOT NULL DEFAULT now()
);
```

Prisma model 加到 `prisma/schema.prisma`，然后 `npm run db:generate`。

### 地址与 geocode

- 门店地址：`li_client.address1 + address2 + address3`
- **仅在 geocode 时由后端拼接**；API 响应仍分别返回三行
- 首发大陆用高德 Web 服务 Geocoding：
  - `GET https://restapi.amap.com/v3/geocode/geo?key=...&address=...`
  - 返回 GCJ-02 坐标
- 缓存：同一门店 + `addressHash` 未变则直接读表，不再调 API
- 地址拼接用空格（港澳英文地址不能直接相连）
- 失败策略：**fail-open** —— 记录坐标、跳过距离校验并告警
- geocode 精度过粗（高德 `level` 为道路 / 城市 / 区县等）同样 fail-open

### 围栏校验

`PATCH /api/jobs/{jobNumber}/staff-status`，`status='ON_SITE'` 时：

```
1. 校验 lat/lng 必填
2. 取门店地址 → 缓存 / 高德 geocode
3. Haversine 计算距离
4. 距离 ≤ GEOFENCE_RADIUS_M（默认 100）→ 通过
5. 超过 → 403 + 403101，data: { distanceM, radiusM, shopLat, shopLng }
6. 缺少坐标 / 门店无坐标 → 400 + 400100
```

已有错误码：`403101 GEOFENCE_REJECT`、`400100 VALIDATION_FAILED`。

### 配置（`src/config/env.schema.ts`）

```env
GEOFENCE_ENABLED=false        # 开发默认关闭，生产开启
GEOFENCE_RADIUS_M=100
AMAP_WEB_KEY=
```

`GEOFENCE_ENABLED`、`GEOFENCE_RADIUS_M`（默认 100）、`AMAP_WEB_KEY` 已接入
`GeofenceService`；`GEOFENCE_ENABLED` 默认 `false`，生产开启。

### 需要暴露给 App 的坐标

现在 `shop.lat/lng` 恒为 `null`。需要从 `li_app_shop_location` 读取并返回：

- `GET /jobs` 的 `shop.lat/lng`
- `GET /jobs/{jobNumber}` 的 `shop.lat/lng`
- `GET /shops/{shopCode}` 的 `lat/lng`

App 用这些坐标画店舖 Pin，并用高德定位返回的 GCJ-02 坐标算距离。

### App 契约（写进 `docs/app-api-guide.md`）

```
PATCH /api/jobs/{jobNumber}/staff-status
{ "status": "ON_SITE", "lat": 22.5431, "lng": 114.0579 }   // GCJ-02

200 → 记录 arrivedAt / arrivedLat / arrivedLng
403 + 403101 → { distanceM, radiusM, shopLat, shopLng }
400 + 400100 → 缺少坐标 / 门店无法定位
```

## 代码位置

| 文件 | 说明 |
| --- | --- |
| `src/modules/jobs/jobs.service.ts` | `updateStaffStatus()`：`EN_ROUTE → ON_SITE` 时调用围栏 |
| `src/modules/geofence/geofence.service.ts` | 坐标缓存 / 惰性 geocode / 距离校验（fail-open） |
| `src/modules/geofence/amap-geocoding.client.ts` | 高德 Web 服务 Geocoding（5s 超时，失败返回 null） |
| `src/modules/geofence/geo.ts` | Haversine 距离 |
| `src/modules/hardware/hardware.service.ts` | 门店资料、`ShopDetail`（`lat/lng`） |
| `src/common/http/error-codes.ts` | `GEOFENCE_REJECT: 403101` |
| `src/common/http/business.exception.ts` | `GeofenceRejectedException` / `GeofenceLocationRequiredException` |
| `src/config/env.schema.ts` | `GEOFENCE_ENABLED` / `GEOFENCE_RADIUS_M` / `AMAP_WEB_KEY` |
| `docs/app-api-guide.md` §6.3 | 负责人进度接口与围栏契约 |
| `docs/legacy-enums.md` | 旧库枚举（status / action_type 等） |
| `prisma/app-migrations/` | 新表 SQL（现有 001–006） |

## 已确认的决策

1. 高德 Web 服务 Key：用户稍后自己填 `.env`，代码里 `AMAP_WEB_KEY` 为可选
2. geocode 失败：**fail-open** —— 记录坐标、跳过距离校验并打 warn
3. 门店坐标：允许**惰性 geocode**，首次到場时写入 `li_app_shop_location`
4. 半径：**可配置**，`GEOFENCE_RADIUS_M` 默认 100

## 验收

已完成：

- 单测：Haversine 边界（99m / 101m）、geocode 缓存命中、地址变更重新 geocode、
  geocode 失败 fail-open、缺坐标 400、超距 403101、半径可配
- 门禁（2026-12-22 全部通过）：

```bash
cd seito-licence-server
npm run lint && npx tsc --noEmit && npm test && npm run test:e2e && npm run build
```

- 本地已执行 `psql -f prisma/app-migrations/005_shop_location.sql`

待手工联调（需要真实高德 Key）：

1. 填 `.env`：`AMAP_WEB_KEY=...`、`GEOFENCE_ENABLED=true`
2. 选一个门店，先不写坐标，调 `PATCH /api/jobs/{jobNo}/staff-status`（`EN_ROUTE → ON_SITE`），
   确认 `li_app_shop_location` 自动写入 GCJ-02 坐标
3. 用门店坐标 ±50m / ±150m 各调一次，确认 200 与 `403 + 403101`
4. 确认 `GET /jobs`、`GET /jobs/{jobNo}`、`GET /shops/{shopCode}` 都返回 `lat/lng`

## TODO（港澳 / 精度改进）

- [ ] 请求增加 `coordSystem`（**已加，默认 GCJ02**）
- [ ] 加 WGS84 ↔ GCJ02 转换，按统一坐标系算距离；当前坐标系不一致时 fail-open
- [ ] `resolveShopLocation` 不再硬编码 `GCJ02`，由 provider 决定
- [ ] `addressHash` 加入 provider / coordSystem，切换 geocoder 时缓存失效
- [ ] 港澳门店改用 Google Geocoding（WGS84），按地区选择 provider
- [ ] 高德 geocode 传 `city`，减少同名地址误定位
- [ ] 记录 provider / accuracy（accuracy 已加；provider 待加）

## 不要做

- 不要改 `li_client` / `li_job_order` 等旧表
- 不要把 Google Maps 用在大陆 App
- 不要在 API 里把三行地址拼成一个字段返回
- 不要自动 commit
