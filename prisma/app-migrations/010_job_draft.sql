-- 维修草稿（新表）：App 维修过程中「儲存」的整单草稿，断点续修用
-- payload 为整张草稿（设备/问题/零件/费用/照片URL/送货单号），由客户端定义结构，服务端不解析
-- record.submit 成功后删除；「取消維修」也删除
CREATE TABLE IF NOT EXISTS "li_app_job_draft" (
  "jobNumber" char(10) PRIMARY KEY
    REFERENCES "li_job_order"("job_number") ON DELETE CASCADE,
  "staffCode" char(7) NOT NULL
    REFERENCES "mn_staff"("code"),
  "payload"   jsonb NOT NULL,
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
