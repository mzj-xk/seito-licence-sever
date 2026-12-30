-- 推送渠道：fcm（Firebase token）/ jpush（极光 registrationId）
ALTER TABLE "li_app_device_token"
  ADD COLUMN IF NOT EXISTS "provider" varchar(16) NOT NULL DEFAULT 'fcm';
