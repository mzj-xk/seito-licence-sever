-- 工单负责人进度（App 专用新表）：只新增，不改 li_job_order
CREATE TABLE IF NOT EXISTS "li_app_job_staff_status" (
  "jobNumber"  char(10) PRIMARY KEY
    REFERENCES "li_job_order"("job_number") ON DELETE CASCADE,
  "staffCode"  char(7) NOT NULL
    REFERENCES "mn_staff"("code") ON DELETE CASCADE,
  "status"     varchar(16) NOT NULL DEFAULT 'PENDING',
  "departedAt" timestamptz,
  "arrivedAt"  timestamptz,
  "arrivedLat" double precision,
  "arrivedLng" double precision,
  "updatedAt"  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "li_app_job_staff_status_staff_idx"
  ON "li_app_job_staff_status" ("staffCode", "status");
