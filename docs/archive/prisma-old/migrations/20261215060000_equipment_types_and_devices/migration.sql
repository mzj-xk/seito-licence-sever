-- CreateEnum
CREATE TYPE "WarrantyScope" AS ENUM ('PARTS_AND_LABOUR', 'LABOUR_ONLY');

-- CreateEnum
CREATE TYPE "EquipmentStatus" AS ENUM ('CUSTOMER', 'SEITO_EQUIPMENT');

-- AlterTable
ALTER TABLE "li_model" ADD COLUMN     "equipmentTypeCode" VARCHAR(16),
ADD COLUMN     "warrantyScope" "WarrantyScope";

-- CreateTable
CREATE TABLE "li_equipment_type" (
    "code" VARCHAR(16) NOT NULL,
    "nameZh" VARCHAR(100) NOT NULL,
    "nameEn" VARCHAR(100),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "li_equipment_type_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "li_device" (
    "id" TEXT NOT NULL,
    "sn" VARCHAR(100) NOT NULL,
    "shopCode" TEXT NOT NULL,
    "modelCode" TEXT NOT NULL,
    "warrantyScope" "WarrantyScope" NOT NULL,
    "equipmentStatus" "EquipmentStatus" NOT NULL DEFAULT 'CUSTOMER',
    "warrantyStart" TIMESTAMP(3),
    "warrantyEnd" TIMESTAMP(3),
    "location" VARCHAR(100),
    "installedAt" TIMESTAMP(3),
    "remark" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "li_device_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "li_device_sn_key" ON "li_device"("sn");

-- CreateIndex
CREATE INDEX "li_device_shopCode_idx" ON "li_device"("shopCode");

-- CreateIndex
CREATE INDEX "li_device_modelCode_idx" ON "li_device"("modelCode");

-- AddForeignKey
ALTER TABLE "li_device" ADD CONSTRAINT "li_device_shopCode_fkey" FOREIGN KEY ("shopCode") REFERENCES "li_shop"("clientCode") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "li_device" ADD CONSTRAINT "li_device_modelCode_fkey" FOREIGN KEY ("modelCode") REFERENCES "li_model"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "li_model" ADD CONSTRAINT "li_model_equipmentTypeCode_fkey" FOREIGN KEY ("equipmentTypeCode") REFERENCES "li_equipment_type"("code") ON DELETE SET NULL ON UPDATE CASCADE;

