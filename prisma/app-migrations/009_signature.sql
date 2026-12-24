-- SR 客户签名（新表）：一张 SR 一条，签署后不可修改（PRD P21/P26）
-- 图片存 /uploads/... URL（POST /api/uploads 上传，手写签名 PNG）
-- 坐标只做审计：与 li_app_job_staff_status.arrivedLat/Lng 同口径
--   （double precision；不存 GPS 精度/坐标系，校验过程不入库）
-- signedAt 为客户实际签名时间（离线补传时由客户端提供），createdAt 为服务端收到时间
CREATE TABLE IF NOT EXISTS "li_app_signature" (
  "srNo"       char(8) PRIMARY KEY
    REFERENCES "li_service_record"("sr_number") ON DELETE CASCADE,
  "signerName" varchar(100) NOT NULL,
  "signerRole" varchar(100) NOT NULL,
  "imageUrl"   text         NOT NULL,
  "staffCode"  char(7)      REFERENCES "mn_staff"("code"),
  "lat"        double precision NOT NULL,
  "lng"        double precision NOT NULL,
  "signedAt"   timestamptz  NOT NULL DEFAULT now(),
  "createdAt"  timestamptz  NOT NULL DEFAULT now()
);
