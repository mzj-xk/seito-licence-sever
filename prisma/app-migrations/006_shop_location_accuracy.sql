-- 门店坐标增加 geocode 精度（高德 level），用于低精度时 fail-open
ALTER TABLE "li_app_shop_location"
  ADD COLUMN IF NOT EXISTS "accuracy" varchar(32);
