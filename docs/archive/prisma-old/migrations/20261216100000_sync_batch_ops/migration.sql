-- AlterTable
ALTER TABLE "li_job" ADD COLUMN     "arrivedAt" TIMESTAMP(3),
ADD COLUMN     "arrivedLat" DOUBLE PRECISION,
ADD COLUMN     "arrivedLng" DOUBLE PRECISION,
ADD COLUMN     "departedAt" TIMESTAMP(3),
ADD COLUMN     "offlineReported" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "li_sync_op" (
    "opId" VARCHAR(64) NOT NULL,
    "type" VARCHAR(32) NOT NULL,
    "payloadHash" VARCHAR(64) NOT NULL,
    "resultCode" INTEGER NOT NULL,
    "resultMessage" TEXT,
    "jobId" VARCHAR(16),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "li_sync_op_pkey" PRIMARY KEY ("opId")
);

-- CreateIndex
CREATE INDEX "li_sync_op_jobId_idx" ON "li_sync_op"("jobId");

