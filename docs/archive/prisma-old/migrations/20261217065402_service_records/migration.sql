-- CreateEnum
CREATE TYPE "RecordType" AS ENUM ('SR', 'RM');

-- CreateTable
CREATE TABLE "li_service_record" (
    "srNo" VARCHAR(16) NOT NULL,
    "type" "RecordType" NOT NULL DEFAULT 'SR',
    "deviceSn" VARCHAR(100) NOT NULL,
    "jobId" TEXT,
    "staffId" TEXT NOT NULL,
    "repairedAt" TIMESTAMP(3) NOT NULL,
    "problem" TEXT NOT NULL,
    "problemSet" TEXT,
    "problemCause" TEXT,
    "solution" TEXT,
    "remark" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "li_service_record_pkey" PRIMARY KEY ("srNo")
);

-- CreateIndex
CREATE INDEX "li_service_record_deviceSn_repairedAt_idx" ON "li_service_record"("deviceSn", "repairedAt");

-- CreateIndex
CREATE INDEX "li_service_record_jobId_idx" ON "li_service_record"("jobId");

-- CreateIndex
CREATE INDEX "li_service_record_staffId_idx" ON "li_service_record"("staffId");

-- AddForeignKey
ALTER TABLE "li_service_record" ADD CONSTRAINT "li_service_record_deviceSn_fkey" FOREIGN KEY ("deviceSn") REFERENCES "li_device"("sn") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "li_service_record" ADD CONSTRAINT "li_service_record_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "li_job"("jobId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "li_service_record" ADD CONSTRAINT "li_service_record_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "li_staff"("staffId") ON DELETE RESTRICT ON UPDATE CASCADE;
