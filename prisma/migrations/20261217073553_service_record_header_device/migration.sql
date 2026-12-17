-- 维修单拆分：li_service_record 从「一台设备一行」改为「单头 + 设备行」
--
-- 旧行里的 deviceSn 与 5 个问题字段搬到 li_service_record_device；
-- repairedAt（维修完成时间）变成单头的 leftAt（离场时间）；
-- 门店 / 客户按设备反查后写成快照，设备以后换店不影响历史。

-- CreateEnum
CREATE TYPE "RecordDeviceStatus" AS ENUM ('COMPLETED', 'INCOMPLETE');

-- CreateEnum
CREATE TYPE "RecordPhotoCategory" AS ENUM ('MACHINE', 'BEFORE', 'AFTER', 'REMARK');

-- CreateEnum
CREATE TYPE "LoanAction" AS ENUM ('COLLECT', 'REPAIR', 'REPLACE');

-- CreateEnum
CREATE TYPE "FeeType" AS ENUM ('NON_MA_CLIENT', 'NON_MA_TIME', 'TRANSPORT', 'LOAN', 'OTHER');

-- 1. 新表（此时旧列还在，稍后再搬数据）
CREATE TABLE "li_service_record_device" (
    "srNo" VARCHAR(16) NOT NULL,
    "deviceSn" VARCHAR(100) NOT NULL,
    "modelCode" VARCHAR(16),
    "equipmentStatus" "EquipmentStatus",
    "problem" TEXT NOT NULL DEFAULT '',
    "problemSet" TEXT,
    "problemCause" TEXT,
    "solution" TEXT,
    "remark" TEXT,
    "status" "RecordDeviceStatus" NOT NULL DEFAULT 'COMPLETED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "li_service_record_device_pkey" PRIMARY KEY ("srNo","deviceSn")
);

CREATE TABLE "li_service_record_part" (
    "srNo" VARCHAR(16) NOT NULL,
    "deviceSn" VARCHAR(100) NOT NULL,
    "partCode" VARCHAR(16) NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,
    "price" DECIMAL(12,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "li_service_record_part_pkey" PRIMARY KEY ("srNo","deviceSn","partCode")
);

CREATE TABLE "li_service_record_photo" (
    "id" TEXT NOT NULL,
    "srNo" VARCHAR(16) NOT NULL,
    "deviceSn" VARCHAR(100) NOT NULL,
    "category" "RecordPhotoCategory" NOT NULL,
    "url" VARCHAR(500) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "li_service_record_photo_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "li_service_record_loan" (
    "id" TEXT NOT NULL,
    "srNo" VARCHAR(16) NOT NULL,
    "deviceSn" VARCHAR(100) NOT NULL,
    "action" "LoanAction" NOT NULL,
    "targetSn" VARCHAR(100),
    "remark" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "li_service_record_loan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "li_service_record_fee" (
    "id" TEXT NOT NULL,
    "srNo" VARCHAR(16) NOT NULL,
    "type" "FeeType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'HKD',
    "remark" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "li_service_record_fee_pkey" PRIMARY KEY ("id")
);

-- 2. 单头补字段；updatedAt 先给默认值回填，回填后再去掉默认（与 schema 对齐）
ALTER TABLE "li_service_record"
  ADD COLUMN     "arrivedAt" TIMESTAMP(3),
  ADD COLUMN     "clientCode" VARCHAR(32),
  ADD COLUMN     "deliveryNoteNo" VARCHAR(50),
  ADD COLUMN     "leftAt" TIMESTAMP(3),
  ADD COLUMN     "shopCode" VARCHAR(32),
  ADD COLUMN     "signLat" DOUBLE PRECISION,
  ADD COLUMN     "signLng" DOUBLE PRECISION,
  ADD COLUMN     "signatureUrl" VARCHAR(500),
  ADD COLUMN     "signedAt" TIMESTAMP(3),
  ADD COLUMN     "signerName" VARCHAR(100),
  ADD COLUMN     "signerRole" VARCHAR(100),
  ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- 3. 搬迁：维修完成时间 → 离场时间；门店 / 客户快照从设备反查
UPDATE "li_service_record" SET "leftAt" = "repairedAt";

UPDATE "li_service_record" r
SET "shopCode" = d."shopCode", "clientCode" = s."clientCode"
FROM "li_device" d
JOIN "li_shop" s ON s."shopCode" = d."shopCode"
WHERE d."sn" = r."deviceSn";

-- 4. 旧行的设备与 5 个问题字段 → 设备行
INSERT INTO "li_service_record_device" (
  "srNo", "deviceSn", "modelCode", "equipmentStatus",
  "problem", "problemSet", "problemCause", "solution", "remark",
  "status", "createdAt"
)
SELECT
  r."srNo", r."deviceSn", d."modelCode", d."equipmentStatus",
  r."problem", r."problemSet", r."problemCause", r."solution", r."remark",
  'COMPLETED', r."createdAt"
FROM "li_service_record" r
LEFT JOIN "li_device" d ON d."sn" = r."deviceSn";

-- 5. 去掉旧列与旧外键 / 索引
ALTER TABLE "li_service_record" DROP CONSTRAINT "li_service_record_deviceSn_fkey";

DROP INDEX "li_service_record_deviceSn_repairedAt_idx";

ALTER TABLE "li_service_record"
  DROP COLUMN "deviceSn",
  DROP COLUMN "problem",
  DROP COLUMN "problemCause",
  DROP COLUMN "problemSet",
  DROP COLUMN "remark",
  DROP COLUMN "repairedAt",
  DROP COLUMN "solution";

ALTER TABLE "li_service_record" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- 6. 索引与外键
CREATE INDEX "li_service_record_device_deviceSn_idx" ON "li_service_record_device"("deviceSn");

CREATE INDEX "li_service_record_part_partCode_idx" ON "li_service_record_part"("partCode");

CREATE INDEX "li_service_record_photo_srNo_deviceSn_idx" ON "li_service_record_photo"("srNo", "deviceSn");

CREATE INDEX "li_service_record_loan_srNo_deviceSn_idx" ON "li_service_record_loan"("srNo", "deviceSn");

CREATE INDEX "li_service_record_fee_srNo_idx" ON "li_service_record_fee"("srNo");

CREATE INDEX "li_service_record_shopCode_type_leftAt_idx" ON "li_service_record"("shopCode", "type", "leftAt");

ALTER TABLE "li_service_record_device" ADD CONSTRAINT "li_service_record_device_srNo_fkey" FOREIGN KEY ("srNo") REFERENCES "li_service_record"("srNo") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "li_service_record_part" ADD CONSTRAINT "li_service_record_part_srNo_deviceSn_fkey" FOREIGN KEY ("srNo", "deviceSn") REFERENCES "li_service_record_device"("srNo", "deviceSn") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "li_service_record_part" ADD CONSTRAINT "li_service_record_part_partCode_fkey" FOREIGN KEY ("partCode") REFERENCES "li_part"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "li_service_record_photo" ADD CONSTRAINT "li_service_record_photo_srNo_deviceSn_fkey" FOREIGN KEY ("srNo", "deviceSn") REFERENCES "li_service_record_device"("srNo", "deviceSn") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "li_service_record_loan" ADD CONSTRAINT "li_service_record_loan_srNo_deviceSn_fkey" FOREIGN KEY ("srNo", "deviceSn") REFERENCES "li_service_record_device"("srNo", "deviceSn") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "li_service_record_fee" ADD CONSTRAINT "li_service_record_fee_srNo_fkey" FOREIGN KEY ("srNo") REFERENCES "li_service_record"("srNo") ON DELETE CASCADE ON UPDATE CASCADE;

-- 7. 表注释（Web「数据库」页会显示）
COMMENT ON TABLE "li_service_record" IS '维修单（SR 现场 / RM 遥控）：一张单可覆盖多台设备';
COMMENT ON TABLE "li_service_record_device" IS '维修单设备明细：每台设备一行，含 5 个问题字段';
COMMENT ON TABLE "li_service_record_part" IS '维修单使用的零件（挂在设备行上）';
COMMENT ON TABLE "li_service_record_photo" IS '维修单相片：机器 / 维修前 / 维修后 / 备注';
COMMENT ON TABLE "li_service_record_loan" IS '维修单借机记录：收回 / 暂借维修 / 替换借机';
COMMENT ON TABLE "li_service_record_fee" IS '维修单特别费用（运输费、借机费等）';
