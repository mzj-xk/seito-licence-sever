-- AlterTable
-- 改 li_shop 的列类型前要先摘掉引用它的外键（它们依赖 li_shop_pkey）。
ALTER TABLE "li_job" DROP CONSTRAINT "li_job_shopCode_fkey";
ALTER TABLE "li_device" DROP CONSTRAINT "li_device_shopCode_fkey";

ALTER TABLE "li_shop" DROP CONSTRAINT "li_shop_pkey",
ALTER COLUMN "shopCode" SET DATA TYPE VARCHAR(32),
ALTER COLUMN "name" SET DATA TYPE VARCHAR(200),
ADD CONSTRAINT "li_shop_pkey" PRIMARY KEY ("shopCode");

ALTER TABLE "li_job" ADD CONSTRAINT "li_job_shopCode_fkey" FOREIGN KEY ("shopCode") REFERENCES "li_shop"("shopCode") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "li_device" ADD CONSTRAINT "li_device_shopCode_fkey" FOREIGN KEY ("shopCode") REFERENCES "li_shop"("shopCode") ON DELETE RESTRICT ON UPDATE CASCADE;
