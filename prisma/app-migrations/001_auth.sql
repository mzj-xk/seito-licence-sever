-- 登录鉴权新表：只新增，不改任何旧表字段
CREATE TABLE IF NOT EXISTS "li_app_otp" (
  "staffCode" char(7) PRIMARY KEY REFERENCES "mn_staff"("code") ON DELETE CASCADE,
  "codeHash"  char(64) NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "attempts"  smallint NOT NULL DEFAULT 0,
  "usedAt"    timestamptz,
  "sentAt"    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "li_app_session" (
  "token"      varchar(64) PRIMARY KEY,
  "staffCode"  char(7) NOT NULL REFERENCES "mn_staff"("code") ON DELETE CASCADE,
  "expiresAt"  timestamptz NOT NULL,
  "revokedAt"  timestamptz,
  "createdAt"  timestamptz NOT NULL DEFAULT now(),
  "lastSeenAt" timestamptz,
  "userAgent"  varchar(255),
  "ip"         varchar(64)
);

CREATE INDEX IF NOT EXISTS "li_app_session_staff_idx"
  ON "li_app_session" ("staffCode", "revokedAt");
CREATE INDEX IF NOT EXISTS "li_app_session_expiry_idx"
  ON "li_app_session" ("expiresAt");
