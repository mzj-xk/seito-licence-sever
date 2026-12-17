-- DropIndex
DROP INDEX "li_session_staffId_idx";

-- AlterTable
ALTER TABLE "li_session" ADD COLUMN     "revokedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "li_session_staffId_revokedAt_idx" ON "li_session"("staffId", "revokedAt");
