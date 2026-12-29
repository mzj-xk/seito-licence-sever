# 旧库枚举值待确认清单

> 目的：把后端用到的旧库枚举值集中列出，方便找旧系统同事确认。
> **包括目前代码已经在用的映射，也只是我们的理解，同样需要确认。**
> 数量来自 RDS `seitoLicence` 全量统计（2026-12-22），不是本地副本。
> 每张表最后一列「确认结果」留空，确认后填上即可。

## 0. 代码已在用 / 已确认

> `li_job_order.status`、`warranty_type` 已由桌面端界面确认；
> 其余两项（`li_client.type`、`provided_by`）仍是代码当前的假设，需要一并核对。

| 表.字段 | 值 | 含义 | 目标映射 | 确认结果 |
| --- | --- | --- | --- | --- |
| `li_job_order.status` | `O` / `S` / `F` / `C` | Open / Schedule / Following / Closed | `OPEN` / `SCHEDULE` / `FOLLOWING` / `CLOSED` | ✅ 桌面端确认 |
| `li_client.type` | `S` / `C` | 门店 / 客户 | 直接使用 | |
| `li_client_hardware.warranty_type` | `LP` / `LO` / `NO` | Labour & Part（人工及零件）/ Labour Only（只包人工）/ None（无保养） | `PARTS_AND_LABOUR` / `LABOUR_ONLY` / `NONE` | ✅ 桌面端确认 |
| `li_client_hardware.provided_by` | `SE` / `CL` | 公司设备 / 客户设备 | `SEITO_EQUIPMENT` / `CUSTOMER` | |

需要确认：

1. `li_client.type` 是否只有 `S`（门店）和 `C`（客户）
2. `provided_by` 是否只有 `SE` / `CL` 两种，其他值代表什么

> `warranty_type` 已由桌面端「Client Edit → Hardware → Warranty Type」列确认：
> 界面显示 `Labour & Part` / `Labour Only` / `None`，分别对应 `LP` / `LO` / `NO`，
> `None` 即「无保养」。

> ✅ 代码已按上述映射更新：`jobs.service.ts`、Web 状态筛选与标签均已使用
> `OPEN / SCHEDULE / FOLLOWING / CLOSED`。

---

## 1. `li_job_order.job_type`（工单大类）✅ 已由桌面端确认

> 来源：旧桌面端「Job Type / 工单大类」下拉，2026-12-22 确认。

| 值 | 数量 | 含义 | 确认结果 |
| --- | ---: | --- | --- |
| `SC` | 320,275 | Service Call 服务单 | ✅ |
| `TS` | 67 | Troubleshoot 故障排查 | ✅ |
| `IN` | 1,257 | Internal 内部工作 | ✅ |
| `RE` | 276 | Re-engineering 改造/重新工程 | ✅ |
| `PM` | 12,429 | SC Check & PM 保养检查 | ✅ |
| `DY` | 16,915 | Delivery 送收机 | ✅ |
| `RQ` | 201 | Request 请求 | ✅ |
| `FM` | 377 | Forum 论坛/客户留言 | ✅ |
| `TR` | 10 | Training 培训 | ✅ |
| `PJ` | 32 | Project Job 项目工单 | ✅ |
| PMD Job | 0（现有数据未出现） | PMD Job | ⚠️ 未确认对应码（可能 `PD`） |

说明：

- 桌面端下拉共有 11 项；前 10 项与现有数据一一对应
- **PMD Job** 在现有 `li_job_order` 中没有数据，无法从数据反推两位码，需旧系统确认
- App 工单列表按 `action_type='ON'` 过滤，`job_type` 只影响展示文案

---

## 2. `li_job_order.action_type`（执行类型）✅ 已由桌面端确认

> 来源：旧桌面端「Action Type / 执行类型」下拉，2026-12-22 确认这就是全部类型。

| 值 | 数量 | 含义 |
| --- | ---: | --- |
| `ON` | 145,199 | On Site 上门 |
| `PH` | 1,284 | Phone 电话 |
| `RM` | 170,236 | Remote 远程 |
| `IH` | 506 | In House 内修 |
| `TR` | 8 | Training 培训 |
| `CL` | 28,131 | Cancelled 取消 |
| `VD` | 6,463 | Voided 作废 |
| 空值 | 1 | — |

> ⚠️ 注意：`CL`（取消）和 `VD`（作废）的工单，`li_job_order.status` 通常也是 `C`。
> 现在 API 一律映射为 `CLOSED`；如果要区分「正常关闭 / 取消 / 作废」，需要同时看 `action_type`。

---

## 3. `li_client.status`（客户/门店状态）

| 值 | 数量 | 含义 | 确认结果 |
| --- | ---: | --- | --- |
| `N` | 7,106 | 正常 | ✅ 已确认 |
| `C` | 3,176 | 结业 | ✅ 已确认 |
| `U` | 1,698 | 非用户 | ✅ 已确认 |

说明：后端**目前完全没用这个字段**，不返回也不过滤。

三个值已全部确认：`N` 正常 / `C` 结业 / `U` 非用户。

待业务决定（不是含义问题）：

1. 客户 / 门店列表是否要排除 `C`（结业）和 `U`（非用户）
2. 结业客户是否还允许建单 / 派单

---

## 4. `li_item.status`（设备状态）⚠️ 影响最大

| 值 | 数量 | 后端现在 | 确认结果 |
| --- | ---: | --- | --- |
| `IU` | 53,327 | `IN_USE` | ✅ `IN_USE`：在客户处（用户确认 2026-12-29） |
| `WO` | 14,756 | `WRITTEN_OFF`（待确认） | |
| `DE` | 2,685 | **`IDLE`（可能不对）** | |
| `IN` | 403 | `IDLE` | |
| `UD` | 168 | `IDLE` | |
| `IH` | 124 | `UNDER_REPAIR`（待确认） | |
| `OL` | 117 | `ON_LOAN`（待确认） | |
| `IP` | 108 | `IDLE` | |
| `IO` | 38 | `IDLE` | |
| `IS` | 21 | `IDLE` | |
| `CD` | 20 | `IDLE` | |
| `IY` | 14 | `IDLE` | |
| `PU` | 12 | `IDLE` | |
| `IM` | 1 | `IDLE` | |

需要确认：`DE / IN / UD / IP / IO / IS / CD / IY / PU / IM` 的含义。
尤其是 `DE`（2,685 台），现在全部显示「闲置」。

### 4.1 `li_item.item_type`（设备归属）

| 值 | 数量 | 含义 | 后端映射 |
| --- | ---: | --- | --- |
| `SA` | 793 | 客户设备（都有客户登记） | `ownership: "customer"` |
| `SE` | 3 | 公司设备/借机库存（2 台无客户、1 台 `OL` 借出中） | `ownership: "seito"` |

> `SE` 的含义由数据推断（公司库存、无客户登记、其中一台状态 `OL`），**待业务确认**；PRD §5.3 的「Seito Equipment」目前按 `item_type = 'SE'` 识别。

---

## 5. `mn_staff.status`（员工状态）

| 值 | 数量 | 后端现在 | 确认结果 |
| --- | ---: | --- | --- |
| `R` | 586 | 允许登录（待确认） | |
| `N` | 168 | 允许登录（待确认） | |
| `S` | 6 | **拒绝登录（403103）** | |
| `B` | 2 | **拒绝登录（403103）** | |

需要确认：`S` / `B` 是什么（离职？停职？黑名单？），以及 `N` 是否也应该允许登录。

---

## 6. `li_service_record.approval`（维修单审批）

| 值 | 数量 | 目前推测 | 确认结果 |
| --- | ---: | --- | --- |
| `NO` | 304,795 | Not approved / Normal？ | |
| `PA` | 25,627 | Pending Approval？ | |
| `NC` | 4,252 | Not Charged？ | |
| `PC` | 941 | Partially Charged？ | |

后端目前**没有暴露这个字段**。

---

## 7. `li_service_record.charge_type`（收费类型）

| 值 | 数量 | 目前推测 | 确认结果 |
| --- | ---: | --- | --- |
| `HR` | 333,827 | Hourly Rate 按小时？ | |
| `CC` | 1,300 | Contract Charge 合约收费？ | |
| `RC` | 488 | ？ | |

后端目前**没有暴露这个字段**。

---

## 其他（暂未使用，确认优先级低）

| 表.字段 | 值 | 说明 |
| --- | --- | --- |
| `li_item_status_history.document_type` | `SN` / `SO` / `DN` / `SE` / `SR` / `IH` / `ST` / `IC` / `IS` / `DI` / `EO` / `ET` / `OT` | 设备状态变更来源单据类型 |
| `li_service_record_problem.incentive_type` | `PR` 等 | 提成类型 |
| `li_job_order.urgent` | `true` / `false` | 是否紧急（已使用，含义明确） |

---

## 建议确认顺序

1. 第 0 节剩余的 `li_client.type` / `provided_by`（代码已在用，确认后可能要改）
2. `li_item.status` 的 `DE`（2,685 台显示错误）
3. `li_client.status`：含义已确认，待定是否过滤 `C`（结业）/ `U`（非用户）
4. `li_job_order.job_type` 全码表（App 已改为按 `action_type='ON'` 过滤）
5. `mn_staff.status` 的 `S/B`
6. `approval` / `charge_type`（目前未暴露，影响小）
