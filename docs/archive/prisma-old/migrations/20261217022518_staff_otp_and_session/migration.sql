-- CreateTable
CREATE TABLE "li_staff_otp" (
    "staffId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "li_staff_otp_pkey" PRIMARY KEY ("staffId")
);

-- CreateTable
CREATE TABLE "li_session" (
    "token" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "li_session_pkey" PRIMARY KEY ("token")
);

-- CreateIndex
CREATE INDEX "li_staff_otp_expiresAt_idx" ON "li_staff_otp"("expiresAt");

-- CreateIndex
CREATE INDEX "li_session_staffId_idx" ON "li_session"("staffId");

-- CreateIndex
CREATE INDEX "li_session_expiresAt_idx" ON "li_session"("expiresAt");

-- AddForeignKey
ALTER TABLE "li_staff_otp" ADD CONSTRAINT "li_staff_otp_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "li_staff"("staffId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "li_session" ADD CONSTRAINT "li_session_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "li_staff"("staffId") ON DELETE CASCADE ON UPDATE CASCADE;
