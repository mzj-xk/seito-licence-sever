-- CreateEnum
CREATE TYPE "PartStatus" AS ENUM ('ACTIVE', 'DISCONTINUED');

-- CreateTable
CREATE TABLE "li_model" (
    "code" VARCHAR(16) NOT NULL,
    "nameZh" VARCHAR(200) NOT NULL,
    "nameEn" VARCHAR(200),
    "brand" VARCHAR(100),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "li_model_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "li_part" (
    "code" VARCHAR(16) NOT NULL,
    "nameZh" VARCHAR(200) NOT NULL,
    "nameEn" VARCHAR(200),
    "stock" INTEGER NOT NULL DEFAULT 0,
    "minStock" INTEGER NOT NULL DEFAULT 0,
    "maxStock" INTEGER,
    "price" DECIMAL(12,2) NOT NULL,
    "cost" DECIMAL(12,2),
    "maxDiscount" DECIMAL(5,2),
    "currency" CHAR(3) NOT NULL DEFAULT 'HKD',
    "iconUrl" VARCHAR(500),
    "status" "PartStatus" NOT NULL DEFAULT 'ACTIVE',
    "discontinueAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "li_part_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "li_part_model" (
    "partCode" VARCHAR(16) NOT NULL,
    "modelCode" VARCHAR(16) NOT NULL,

    CONSTRAINT "li_part_model_pkey" PRIMARY KEY ("partCode","modelCode")
);

-- CreateIndex
CREATE INDEX "li_part_minStock_idx" ON "li_part"("minStock");

-- CreateIndex
CREATE INDEX "li_part_status_deletedAt_idx" ON "li_part"("status", "deletedAt");

-- CreateIndex
CREATE INDEX "li_part_model_modelCode_idx" ON "li_part_model"("modelCode");

-- AddForeignKey
ALTER TABLE "li_part_model" ADD CONSTRAINT "li_part_model_partCode_fkey" FOREIGN KEY ("partCode") REFERENCES "li_part"("code") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "li_part_model" ADD CONSTRAINT "li_part_model_modelCode_fkey" FOREIGN KEY ("modelCode") REFERENCES "li_model"("code") ON DELETE CASCADE ON UPDATE CASCADE;

