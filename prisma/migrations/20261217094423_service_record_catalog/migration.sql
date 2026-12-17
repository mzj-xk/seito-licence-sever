-- 维修单重构：目录表 + SR 明细 + 机器/借机/零件/相片/费用子表
--
-- 本迁移采用「开发库重建」方案（见 docs/service-record-migration-plan.md）：
-- 旧的维修单族表只有种子数据，直接重建，随后 `npm run db:seed` 重新灌入。
-- 执行前已 pg_dump 备份。

-- 1. 删除旧表（子表先删）
DROP TABLE IF EXISTS "li_service_record_part";
DROP TABLE IF EXISTS "li_service_record_photo";
DROP TABLE IF EXISTS "li_service_record_loan";
DROP TABLE IF EXISTS "li_service_record_fee";
DROP TABLE IF EXISTS "li_service_record_device";
DROP TABLE IF EXISTS "li_service_record";

-- 2. 枚举：LoanAction 语义调整（COLLECT/REPAIR/REPLACE → LOAN_OUT/COLLECT/REPLACE）
DROP TYPE IF EXISTS "LoanAction";
CREATE TYPE "LoanAction" AS ENUM ('LOAN_OUT', 'COLLECT', 'REPLACE');

CREATE TYPE "RecordDeviceOwnership" AS ENUM ('SEITO', 'CUSTOMER');
CREATE TYPE "RecordDeviceAction" AS ENUM ('NONE', 'COLLECTED', 'RETURNED');
CREATE TYPE "PaymentMethod" AS ENUM ('CHEQUE', 'CASH', 'NONE');
CREATE TYPE "PartCategory" AS ENUM ('PART', 'CONSUMABLE', 'LABOUR');

-- 3. 目录表：只关联单 ↔ 门店 / 客户 / call
CREATE TABLE "li_service_record" (
    "recordNo" VARCHAR(16) NOT NULL,
    "type" "RecordType" NOT NULL DEFAULT 'SR',
    "shopCode" VARCHAR(32),
    "clientCode" VARCHAR(32),
    "jobId" TEXT,
    "staffId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "li_service_record_pkey" PRIMARY KEY ("recordNo")
);

-- 4. SR 明细（纸质单字段 + App 签署/意见调查/办公室）
CREATE TABLE "li_sr" (
    "recordNo" VARCHAR(16) NOT NULL,
    "serviceDate" DATE,
    "arrivalAt" TIMESTAMP(3),
    "departureAt" TIMESTAMP(3),
    "problem" TEXT,
    "solution" TEXT,
    "deliveryNoteNo" VARCHAR(50),
    "paymentMethod" "PaymentMethod" NOT NULL DEFAULT 'NONE',
    "paymentReceived" BOOLEAN NOT NULL DEFAULT false,
    "totalAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "partsReturned" BOOLEAN NOT NULL DEFAULT false,
    "signerName" VARCHAR(100),
    "signerRole" VARCHAR(100),
    "signatureUrl" VARCHAR(500),
    "signedAt" TIMESTAMP(3),
    "signLat" DOUBLE PRECISION,
    "signLng" DOUBLE PRECISION,
    "surveyStaffPerformance" INTEGER,
    "surveyStaffAttitude" INTEGER,
    "surveyContactName" VARCHAR(100),
    "surveyContactTel" VARCHAR(100),
    "surveyComments" TEXT,
    "handledBy" VARCHAR(32),
    "inputBy" VARCHAR(32),
    "checkedBy" VARCHAR(32),
    "reviewedBy" VARCHAR(32),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "li_sr_pkey" PRIMARY KEY ("recordNo")
);

-- 5. 机器行
CREATE TABLE "li_service_record_device" (
    "id" TEXT NOT NULL,
    "recordNo" VARCHAR(16) NOT NULL,
    "ownership" "RecordDeviceOwnership" NOT NULL,
    "action" "RecordDeviceAction" NOT NULL DEFAULT 'NONE',
    "modelNo" VARCHAR(16),
    "serialNo" VARCHAR(100) NOT NULL,
    "position" VARCHAR(100),
    "equipmentNo" VARCHAR(50),
    "inhouseNo" VARCHAR(50),
    "remark" TEXT,
    "problem" TEXT NOT NULL DEFAULT '',
    "problemSet" TEXT,
    "problemCause" TEXT,
    "solution" TEXT,
    "problemRemark" TEXT,
    "status" "RecordDeviceStatus" NOT NULL DEFAULT 'COMPLETED',
    "line" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "li_service_record_device_pkey" PRIMARY KEY ("id")
);

-- 6. 借机
CREATE TABLE "li_service_record_loan" (
    "id" TEXT NOT NULL,
    "recordNo" VARCHAR(16) NOT NULL,
    "deviceId" TEXT,
    "deviceSn" VARCHAR(100),
    "action" "LoanAction" NOT NULL,
    "targetSn" VARCHAR(100),
    "remark" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "li_service_record_loan_pkey" PRIMARY KEY ("id")
);

-- 7. 零件 / 人工收费行
CREATE TABLE "li_service_record_part" (
    "id" TEXT NOT NULL,
    "recordNo" VARCHAR(16) NOT NULL,
    "deviceId" TEXT,
    "partsName" VARCHAR(200) NOT NULL,
    "partCode" VARCHAR(16),
    "modelNo" VARCHAR(16),
    "serialNo" VARCHAR(100),
    "qty" INTEGER NOT NULL DEFAULT 1,
    "unitPrice" DECIMAL(12,2),
    "amount" DECIMAL(12,2),
    "category" "PartCategory" NOT NULL DEFAULT 'PART',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "li_service_record_part_pkey" PRIMARY KEY ("id")
);

-- 8. 相片
CREATE TABLE "li_service_record_photo" (
    "id" TEXT NOT NULL,
    "recordNo" VARCHAR(16) NOT NULL,
    "deviceId" TEXT,
    "category" "RecordPhotoCategory" NOT NULL,
    "url" VARCHAR(500) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "li_service_record_photo_pkey" PRIMARY KEY ("id")
);

-- 9. 特别费用
CREATE TABLE "li_service_record_fee" (
    "id" TEXT NOT NULL,
    "recordNo" VARCHAR(16) NOT NULL,
    "type" "FeeType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'HKD',
    "remark" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "li_service_record_fee_pkey" PRIMARY KEY ("id")
);

-- 10. 索引
CREATE INDEX "li_service_record_jobId_idx" ON "li_service_record"("jobId");
CREATE INDEX "li_service_record_staffId_idx" ON "li_service_record"("staffId");
CREATE INDEX "li_service_record_shopCode_type_createdAt_idx" ON "li_service_record"("shopCode", "type", "createdAt");
CREATE INDEX "li_service_record_device_recordNo_idx" ON "li_service_record_device"("recordNo");
CREATE INDEX "li_service_record_device_serialNo_idx" ON "li_service_record_device"("serialNo");
CREATE INDEX "li_service_record_loan_recordNo_idx" ON "li_service_record_loan"("recordNo");
CREATE INDEX "li_service_record_part_recordNo_idx" ON "li_service_record_part"("recordNo");
CREATE INDEX "li_service_record_part_partCode_idx" ON "li_service_record_part"("partCode");
CREATE INDEX "li_service_record_photo_recordNo_idx" ON "li_service_record_photo"("recordNo");
CREATE INDEX "li_service_record_fee_recordNo_idx" ON "li_service_record_fee"("recordNo");

-- 11. 外键
ALTER TABLE "li_service_record" ADD CONSTRAINT "li_service_record_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "li_job"("jobId") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "li_service_record" ADD CONSTRAINT "li_service_record_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "li_staff"("staffId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "li_sr" ADD CONSTRAINT "li_sr_recordNo_fkey" FOREIGN KEY ("recordNo") REFERENCES "li_service_record"("recordNo") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "li_service_record_device" ADD CONSTRAINT "li_service_record_device_recordNo_fkey" FOREIGN KEY ("recordNo") REFERENCES "li_service_record"("recordNo") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "li_service_record_loan" ADD CONSTRAINT "li_service_record_loan_recordNo_fkey" FOREIGN KEY ("recordNo") REFERENCES "li_service_record"("recordNo") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "li_service_record_loan" ADD CONSTRAINT "li_service_record_loan_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "li_service_record_device"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "li_service_record_part" ADD CONSTRAINT "li_service_record_part_recordNo_fkey" FOREIGN KEY ("recordNo") REFERENCES "li_service_record"("recordNo") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "li_service_record_part" ADD CONSTRAINT "li_service_record_part_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "li_service_record_device"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "li_service_record_part" ADD CONSTRAINT "li_service_record_part_partCode_fkey" FOREIGN KEY ("partCode") REFERENCES "li_part"("code") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "li_service_record_photo" ADD CONSTRAINT "li_service_record_photo_recordNo_fkey" FOREIGN KEY ("recordNo") REFERENCES "li_service_record"("recordNo") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "li_service_record_photo" ADD CONSTRAINT "li_service_record_photo_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "li_service_record_device"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "li_service_record_fee" ADD CONSTRAINT "li_service_record_fee_recordNo_fkey" FOREIGN KEY ("recordNo") REFERENCES "li_service_record"("recordNo") ON DELETE CASCADE ON UPDATE CASCADE;

-- 12. 表注释
COMMENT ON TABLE "li_service_record" IS '维修单目录：单号 + 类型 + 门店/客户/call';
COMMENT ON TABLE "li_sr" IS '现场维修单（SR）明细：纸质单字段 + 签署/意见调查/办公室';
COMMENT ON TABLE "li_service_record_device" IS '维修单机器行：世通机器 / 客户机器';
COMMENT ON TABLE "li_service_record_loan" IS '维修单借机记录：借機 / 收回 / 替換';
COMMENT ON TABLE "li_service_record_part" IS '维修单零件/消耗品/人工收费行';
COMMENT ON TABLE "li_service_record_photo" IS '维修单相片：机器 / 维修前 / 维修后 / 备注';
COMMENT ON TABLE "li_service_record_fee" IS '维修单特别费用（运输费、借机费等）';
