-- SR 交付二维码（新表）：App 生成下载链接 → 客户扫码 → GET /d/<token> 拿 JPG
-- token：32 字节随机串，二维码内容 = PUBLIC_BASE_URL + /d/<token>（不可用 SR 号，防枚举）
-- imageUrl：服务端在客户签署提交（record.submit）时生成的 JPG（/uploads/...）
-- 有效期按天算（默认 7 天）：失效 = expiresAt < now() OR revokedAt IS NOT NULL
-- 重新生成 = 新增一条，不作废旧码（旧码自然过期）
CREATE TABLE IF NOT EXISTS "li_app_sr_delivery_token" (
  "token"     text PRIMARY KEY,
  "srNo"      char(8) NOT NULL
    REFERENCES "li_service_record"("sr_number") ON DELETE CASCADE,
  "imageUrl"  text,
  "createdBy" char(7) REFERENCES "mn_staff"("code"),
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "expiresAt" timestamptz NOT NULL,
  "revokedAt" timestamptz,
  "usedAt"    timestamptz
);

CREATE INDEX IF NOT EXISTS "li_app_sr_delivery_token_sr_idx"
  ON "li_app_sr_delivery_token" ("srNo");
