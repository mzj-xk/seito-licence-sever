-- 门店坐标（新表）：旧库 li_client 没有经纬度，只新增，不改旧表
-- coordSystem: GCJ02（高德 / 大陆 App 默认）/ WGS84
-- addressHash: geocode 时使用的地址（address1+2+3）SHA-256，地址变了才重新 geocode
CREATE TABLE IF NOT EXISTS "li_app_shop_location" (
  "shopCode"    char(6) PRIMARY KEY
    REFERENCES "li_client"("code") ON DELETE CASCADE,
  "lat"         double precision NOT NULL,
  "lng"         double precision NOT NULL,
  "coordSystem" varchar(8) NOT NULL DEFAULT 'GCJ02',
  "addressHash" char(64) NOT NULL,
  "updatedAt"   timestamptz NOT NULL DEFAULT now()
);
