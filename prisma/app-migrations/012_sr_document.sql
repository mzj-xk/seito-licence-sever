-- SR 电子工单（新表）：客户扫码下载的 JPG，一张 SR 一份
-- 文件存私有目录（默认 <repo>/private/sr-docs，不静态暴露），只能经 GET /api/d/<token> 下载
-- imageUrl 存相对路径（如 sr-docs/<uuid>.jpg），由 SR_DOCUMENT_DIR 解析
-- JPG 是派生数据：丢失/清理后可随时按需重新渲染
CREATE TABLE IF NOT EXISTS "li_app_sr_document" (
  "srNo"        char(8) PRIMARY KEY
    REFERENCES "li_service_record"("sr_number") ON DELETE CASCADE,
  "imageUrl"    text NOT NULL,
  "generatedAt" timestamptz NOT NULL DEFAULT now(),
  "sizeBytes"   integer
);

-- 交付令牌不再自带 imageUrl：下载时经 srNo 关联 li_app_sr_document
ALTER TABLE "li_app_sr_delivery_token" DROP COLUMN IF EXISTS "imageUrl";
