-- CreateTable
CREATE TABLE "DesignFeedback" (
    "id" TEXT NOT NULL,
    "designId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "hiddenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DesignFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DesignFeedback_designId_idx" ON "DesignFeedback"("designId");

-- CreateIndex
CREATE INDEX "DesignFeedback_memberId_createdAt_idx" ON "DesignFeedback"("memberId", "createdAt");

-- AddForeignKey
ALTER TABLE "DesignFeedback" ADD CONSTRAINT "DesignFeedback_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DesignFeedback" ADD CONSTRAINT "DesignFeedback_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
