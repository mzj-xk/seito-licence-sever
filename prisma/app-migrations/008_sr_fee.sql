-- SR 特别费用（新表）：整单维度，对应 PRD 5.1「特別費用」标签
-- type: NON_MA_CLIENT / NON_MA_TIME / TRANSPORT / LOAN / OTHER
-- currency: ISO 4217（CNY / HKD），默认 HKD（旧库单币种口径）
-- 金额用定点数，不要 double；旧库 li_service_record.charge_amt 是汇总，本表是明细
CREATE TABLE IF NOT EXISTS "li_app_sr_fee" (
  "id"        text PRIMARY KEY DEFAULT gen_random_uuid(),
  "srNo"      char(8) NOT NULL
    REFERENCES "li_service_record"("sr_number") ON DELETE CASCADE,
  "type"      varchar(24) NOT NULL,
  "price"     numeric(10,2) NOT NULL,
  "currency"  char(3) NOT NULL DEFAULT 'HKD',
  "remark"    text,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "li_app_sr_fee_sr_idx"
  ON "li_app_sr_fee" ("srNo");
