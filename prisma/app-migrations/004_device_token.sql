-- App 推送 token（FCM）：只新增，不改旧表
CREATE TABLE IF NOT EXISTS "li_app_device_token" (
  "token"     text PRIMARY KEY,
  "staffCode" char(7) NOT NULL REFERENCES "mn_staff"("code") ON DELETE CASCADE,
  "platform"  varchar(10) NOT NULL DEFAULT 'android',
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "li_app_device_token_staff_idx"
  ON "li_app_device_token" ("staffCode");
