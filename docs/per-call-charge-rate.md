# 按次收费（Per Call）维修服务标准收费（`li_app_per_call_charge_rate`）

> 数据来源：`China - Per Call Charge_2018Jan_V2.pdf`（2018-01-01 生效，只适用于中国内地）。
> **已确认（2026-12-23）：该价目至今仍是现行价，2018 年至今未调价。**
> **适用范围：按次收费（Per Call）客户。保养（MA）客户的服务不收费，不适用本表**；设备是否在保养期内绑定在设备上，由设备侧判定，不在本表范围。
> ⚠️ **本表仅供 Web 端查看参考，不参与任何业务逻辑**：SR 特别费用（`li_app_sr_fee`）由 App 人工输入金额，服务端不查本表做校验、不自动带出、不参与计价。
> 香港收费标准后续提供，**同一张表加数据行即可，不需要改表结构**。
> 迁移：`prisma/app-migrations/007_per_call_charge_rate.sql`；大陆数据：`prisma/seeds/seed_per_call_charge_rate_cn.sql`。

## 1. 设计决策

**一张表，地区做维度**（`region` + `currency`），不按地区分表：

- 大陆和香港的标准形状相同——「类别 × 时段 × 地区 × 设备等级 → 价格」，只是数值、时段窗口、币种不同
- 香港落地 = 只插数据行，零 DDL；将来第三个地区同理
- 两张表的代价：schema 重复、查询按地区分支、版本化逻辑写两遍
- 香港若无地区分层（如不区分「广东省」），`area` 留空即可——维度列全部可空

**版本化**：`effectiveFrom` 生效、`effectiveTo` 为空表示现行。改价时插入新行、把旧行 `effectiveTo` 填上，历史单可查当时价格。2018 V2 的「V2」说明这类表会被修订。

改价是两步，顺序不能反（先插新行会被现行价唯一索引挡住）：

1. 关闭旧价：`UPDATE ... SET "effectiveTo" = DATE '2026-12-31' WHERE <自然键> AND "effectiveTo" IS NULL`
2. 插入新价：`INSERT ... "effectiveFrom" = DATE '2027-01-01'`

漏做第 1 步会直接报唯一冲突，不会留下两条「现行」。

**旧库不动的部分**：`li_service_record.charge_hours` / `charge_amt` / `charge_type` 等是「实际收了多少」的结果字段，本表是「标准价目」，两者互不替代。

## 2. 表结构

```sql
li_app_per_call_charge_rate
  id            bigserial PK
  region        varchar(8)    CN / HK
  currency      char(3)       CNY / HKD（ISO 4217）
  category      varchar(24)   ON_SITE_LABOR / REMOTE / LOAN / TRANSPORT /
                              HARDWARE_REPAIR / INSPECTION_FEE / COLLECT_FEE /
                              DELIVERY_FEE / PARTS_SURCHARGE
  timeBand      varchar(16)   OFFICE / NON_OFFICE / MIDNIGHT（可空）
  area          varchar(16)   CORE4 / GUANGDONG / OTHER（可空，仅大陆）
  deviceClass   varchar(24)   MAIN / TOUCH_PC / PRINTER_OTHER（可空）
  unit          varchar(8)    HOUR / CALL / PIECE / TRIP / 3W / PERCENT
  amount        numeric(10,2)
  minQty        numeric(6,2)  最低计费小时数
  minAmount     numeric(10,2) 最低收费金额
  note          text
  effectiveFrom date
  effectiveTo   date          空 = 现行
  createdAt     timestamptz
```

- 唯一索引：自然键 `(region, currency, category, timeBand, area, deviceClass, effectiveFrom)` + `NULLS NOT DISTINCT`（PG 15+），保证 seed 幂等
- 现行价唯一：自然键 + `WHERE effectiveTo IS NULL` + `NULLS NOT DISTINCT`，每个价只能有一条现行
- 查询索引：`(region, category, timeBand, area, deviceClass)`
- 币种统一用 ISO 4217 代码：`CNY` / `HKD`（PDF 原文写的「RMB」即 `CNY`，展示也用 `CNY`）
- 计费规则（5 分钟进位、交通时间等）**不进表**，见 §5

## 3. 大陆价目（2018-01-01 起，CNY）

### 3.1 现场维修人工费（`ON_SITE_LABOR`，单位：小时）

| 时段 | 深圳/广州/上海/北京（`CORE4`） | 广东省（`GUANGDONG`） | 其它地区（`OTHER`） |
|---|---|---|---|
| 办公（`OFFICE`） | 450，最低 2h | 450，最低 3h ＋交通住宿 | 450，最低 1,800 |
| 非办公（`NON_OFFICE`） | 650，最低 2h | 650，最低 3h ＋交通住宿 | 650，最低 1,800 |
| 深宵（`MIDNIGHT`） | 750，最低 2h | 750，最低 3h ＋交通住宿 | 750，最低 1,800 |

### 3.2 遥距维修（`REMOTE`，单位：次/每个问题）

| 时段 | 价格 |
|---|---|
| 办公（`OFFICE`） | 500 |
| 非办公（`NON_OFFICE`） | 750 |
| 深宵（`MIDNIGHT`） | 1,000 |

### 3.3 借机（`LOAN`，单位：件/三星期）

| 设备等级 | 价格 |
|---|---|
| 主机（`MAIN`） | 2,500 |
| 轻触式点菜机及普通计算机（`TOUCH_PC`） | 1,500 |
| 印机及其它硬件（`PRINTER_OTHER`） | 500 |

续借按每三星期计；运费 `TRANSPORT` 300（来回各 150）。

### 3.4 硬件维修人工费 / 检查费（`HARDWARE_REPAIR` / `INSPECTION_FEE`，单位：件）

| 设备等级 | 硬件维修人工费 | 检查费 |
|---|---|---|
| 主机（`MAIN`） | 500 | 500 |
| 轻触式点菜机及普通计算机（`TOUCH_PC`） | 350 | 350 |
| 印机及其它硬件（`PRINTER_OTHER`） | 250 | 250 |

- 检查费：客户取消维修亦须缴付。
- 两者目前同价，但**分成两个 category 各存一份**：业务查价、App 开费用项都要能按名取到「检查费」。
- 代价是调价时两组必须一起改——没有约束能保证两边一致，改价时记得同时看 `HARDWARE_REPAIR` 和 `INSPECTION_FEE`。

### 3.5 其它

| 类别 | 价格 | 说明 |
|---|---|---|
| `COLLECT_FEE` 收机费 | 150/件 | 不能现场完成、需取走维修 |
| `DELIVERY_FEE` 送机费 | 150/件 | 送回已维修硬件及现场安装 |
| `PARTS_SURCHARGE` 零件加价 | 30%（`PERCENT`） | 非保养价 = 保养价 +30% |

## 4. 时段窗口（`timeBand` 枚举的语义）

同一枚举在不同类别下窗口不同——**取价时必须按类别选窗口**：

| 类别 | `OFFICE` | `NON_OFFICE` | `MIDNIGHT` |
|---|---|---|---|
| `ON_SITE_LABOR` | Mon-Sat 10:00-18:00（不含周日及法定假期） | Mon-Sat 06:00-10:00 & 18:00-22:00；周日及法定假期 06:00-22:00 | 所有日子 22:00-06:00 |
| `REMOTE` | Mon-Sat 09:00-18:00（法定假期除外） | Mon-Sat 18:00-22:00；周日及法定假期 09:00-22:00 | 所有日子 22:00-09:00 |

> 窗口暂存文档、不进表：现场「非办公」是两个不连续窗口，单行存不下；且目前没有程序消费方。
> 将来 App 需要程序化取时段时，再补一张 `li_app_charge_band`（region + category + band + 星期 + 起止时间）。

## 5. 计费规则（算法，不进表）

- **计时**：以维修员到场开始计算工时，按整小时收费
  - 工时**先加 30 分钟交通时间**，再判断进位
  - 超出整小时 ≤ 5 分钟不计；超过 5 分钟即作下一个整小时（未达 1 小时也算 1 小时）
  - 例：工时 1h35 ＋ 30m 交通 = 2h05 → 按 2 小时；工时 1h36 ＋ 30m 交通 = 2h06 → 按 3 小时
  - 因此「首 2 小时」里实际只有 1.5 小时是工作时间
- **住宿判定**：以当天最后一班大巴/火车/飞机计算（广东及以外地区需另加交通费及住宿）
- **零件**：非保养客户 = 保养价 +30%（`PARTS_SURCHARGE`）
- **付款**：现场维修费用必须即场收现金；遥距维修须在维修前付款

## 6. 香港标准接入方式

新增 `prisma/seeds/seed_per_call_charge_rate_hk.sql`，`region='HK'`、`currency='HKD'`，其余按香港标准填。若香港：

- 时段窗口不同 → 复用同一枚举，在本文件 §4 加一行说明
- 没有地区分层 → `area` 留空
- 出现新收费类别 → `category` 加枚举值并在此文件补一节

## 7. TODO

- **「保养价」基准字段未确认**：`li_part` 只有 `standard_selling_price` / `max_discount` / `cost` 三个价格列，没有独立的保养价。`PARTS_SURCHARGE`（+30%）的计算基准推断为 `standard_selling_price`，需向业务确认后才能落地计算逻辑。
- 查询 API：`GET /api/charge-rates`（只返回今天生效的版本），Web 端「收费表」页已接入；App 侧将来按需接入。
- **与 `li_app_sr_fee` 无映射**：SR 特别费用由 App 人工输入金额，**不查本表、不自动带出、不做金额校验**；本表纯参考展示，两者只在「类别名称」上语义相近（`NON_MA_CLIENT` / `NON_MA_TIME` / `TRANSPORT` / `LOAN` / `OTHER`），不建立数据关联。
