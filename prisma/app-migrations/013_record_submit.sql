-- record.submit（App 一次提交维修记录）配套表结构
-- 1) li_app_sr_device：每台设备一行，存 5 个文本问题字段（含 solution）与照片引用
-- 2) li_app_sr_document：新增 submissionId（幂等键）与 pages（分页页数）

CREATE TABLE IF NOT EXISTS "li_app_sr_device" (
  "id"           text PRIMARY KEY DEFAULT gen_random_uuid(),
  "srNo"         char(8) NOT NULL
    REFERENCES "li_service_record"("sr_number") ON DELETE CASCADE,
  "line"         smallint,
  "localId"      varchar(64),
  "modelNo"      varchar(32),
  "name"         varchar(100),
  "sn"           varchar(100),
  "ownership"    varchar(16),
  "finished"     boolean NOT NULL DEFAULT false,
  "problem"      text,
  "problemSet"   text,
  "problemCause" text,
  "solution"     text,
  "remark"       text,
  "note"         text,
  "photos"       jsonb,
  "createdAt"    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "li_app_sr_device_srNo_idx"
  ON "li_app_sr_device" ("srNo");

ALTER TABLE "li_app_sr_document"
  ADD COLUMN IF NOT EXISTS "submissionId" varchar(64);

CREATE UNIQUE INDEX IF NOT EXISTS "li_app_sr_document_submissionId_key"
  ON "li_app_sr_document" ("submissionId")
  WHERE "submissionId" IS NOT NULL;

ALTER TABLE "li_app_sr_document"
  ADD COLUMN IF NOT EXISTS "pages" integer;
