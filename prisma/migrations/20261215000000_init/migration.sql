-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Region" AS ENUM ('HK', 'MO', 'CN');

-- CreateEnum
CREATE TYPE "JobType" AS ENUM ('FIELD_SUPPORT', 'REMOTE');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('OPEN', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "JobPriority" AS ENUM ('NORMAL', 'URGENT');

-- CreateEnum
CREATE TYPE "StaffJobStatus" AS ENUM ('PENDING', 'EN_ROUTE', 'ON_SITE', 'REPAIRING', 'AWAITING_SIGN', 'COMPLETED');

-- CreateTable
CREATE TABLE "li_staff" (
    "staffId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameEn" TEXT,
    "position" TEXT,
    "initials" TEXT,
    "email" TEXT,
    "entraOid" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "li_staff_pkey" PRIMARY KEY ("staffId")
);

-- CreateTable
CREATE TABLE "li_shop" (
    "clientCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "contact" TEXT,
    "tel" TEXT,
    "region" "Region" NOT NULL DEFAULT 'HK',
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "maActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "li_shop_pkey" PRIMARY KEY ("clientCode")
);

-- CreateTable
CREATE TABLE "li_job" (
    "jobId" TEXT NOT NULL,
    "jobNo" TEXT NOT NULL,
    "type" "JobType" NOT NULL DEFAULT 'FIELD_SUPPORT',
    "status" "JobStatus" NOT NULL DEFAULT 'OPEN',
    "staffJobStatus" "StaffJobStatus" NOT NULL DEFAULT 'PENDING',
    "priority" "JobPriority" NOT NULL DEFAULT 'NORMAL',
    "problem" TEXT NOT NULL,
    "maintenanceType" TEXT,
    "maintenanceNote" TEXT,
    "maintenanceAt" TIMESTAMP(3),
    "expectedArriveAt" TIMESTAMP(3),
    "assigneeId" TEXT NOT NULL,
    "shopCode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "li_job_pkey" PRIMARY KEY ("jobId")
);

-- CreateIndex
CREATE UNIQUE INDEX "li_staff_email_key" ON "li_staff"("email");

-- CreateIndex
CREATE UNIQUE INDEX "li_staff_entraOid_key" ON "li_staff"("entraOid");

-- CreateIndex
CREATE UNIQUE INDEX "li_job_jobNo_key" ON "li_job"("jobNo");

-- CreateIndex
CREATE INDEX "li_job_assigneeId_status_type_idx" ON "li_job"("assigneeId", "status", "type");

-- CreateIndex
CREATE INDEX "li_job_expectedArriveAt_idx" ON "li_job"("expectedArriveAt");

-- AddForeignKey
ALTER TABLE "li_job" ADD CONSTRAINT "li_job_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "li_staff"("staffId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "li_job" ADD CONSTRAINT "li_job_shopCode_fkey" FOREIGN KEY ("shopCode") REFERENCES "li_shop"("clientCode") ON DELETE RESTRICT ON UPDATE CASCADE;


-- CreateSequence (工单编号发号器)
CREATE SEQUENCE IF NOT EXISTS "li_job_seq" START WITH 1 INCREMENT BY 1;
