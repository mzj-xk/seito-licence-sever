-- 维修服务特别收费表（新表）：大陆 / 香港共用一张，region + currency 区分
-- 价格版本化：effectiveFrom 生效、effectiveTo 为空表示现行
-- 维度列均可空：timeBand（时段）、area（地区分层，仅大陆）、deviceClass（设备等级）
-- ⚠️ 仅供 Web 端查看参考，不参与任何业务逻辑（SR 特别费用由 App 手输金额）
-- 设计说明见 docs/per-call-charge-rate.md
CREATE TABLE IF NOT EXISTS "li_app_per_call_charge_rate" (
  "id"            bigserial PRIMARY KEY,
  "region"        varchar(8)    NOT NULL,
  "currency"      char(3)       NOT NULL,
  "category"      varchar(24)   NOT NULL,
  "timeBand"      varchar(16),
  "area"          varchar(16),
  "deviceClass"   varchar(24),
  "unit"          varchar(8)    NOT NULL,
  "amount"        numeric(10,2) NOT NULL,
  "minQty"        numeric(6,2),
  "minAmount"     numeric(10,2),
  "note"          text,
  "effectiveFrom" date          NOT NULL,
  "effectiveTo"   date,
  "createdAt"     timestamptz   NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "li_app_per_call_charge_rate_lookup_idx"
  ON "li_app_per_call_charge_rate" ("region", "category", "timeBand", "area", "deviceClass");

-- 自然键唯一（维度可空，需 NULLS NOT DISTINCT 才能保证 seed 幂等）
CREATE UNIQUE INDEX IF NOT EXISTS "li_app_per_call_charge_rate_key_idx"
  ON "li_app_per_call_charge_rate"
    ("region", "currency", "category", "timeBand", "area", "deviceClass", "effectiveFrom")
  NULLS NOT DISTINCT;

-- 现行价唯一：同一自然键只能有一条 effectiveTo 为空的行
-- 改价时忘了回填旧行的 effectiveTo 会在这里报错，而不是留下两条「现行」
CREATE UNIQUE INDEX IF NOT EXISTS "li_app_per_call_charge_rate_current_idx"
  ON "li_app_per_call_charge_rate"
    ("region", "currency", "category", "timeBand", "area", "deviceClass")
  NULLS NOT DISTINCT
  WHERE "effectiveTo" IS NULL;
