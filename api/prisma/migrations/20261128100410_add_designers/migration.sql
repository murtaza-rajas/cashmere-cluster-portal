-- CreateEnum
CREATE TYPE "DesignerStatus" AS ENUM ('APPLIED', 'ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "DesignReviewStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'CHANGES_REQUESTED', 'APPROVED');

-- AlterTable
ALTER TABLE "Design" ADD COLUMN     "designerId" TEXT,
ADD COLUMN     "reviewNote" TEXT,
ADD COLUMN     "reviewStatus" "DesignReviewStatus" NOT NULL DEFAULT 'APPROVED',
ADD COLUMN     "submittedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Designer" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "studioName" TEXT,
    "bio" TEXT,
    "country" TEXT,
    "website" TEXT,
    "instagram" TEXT,
    "status" "DesignerStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "invitedById" TEXT,

    CONSTRAINT "Designer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Designer_email_key" ON "Designer"("email");

-- CreateIndex
CREATE INDEX "Designer_status_idx" ON "Designer"("status");

-- CreateIndex
CREATE INDEX "Design_designerId_idx" ON "Design"("designerId");

-- CreateIndex
CREATE INDEX "Design_reviewStatus_idx" ON "Design"("reviewStatus");

-- AddForeignKey
ALTER TABLE "Designer" ADD CONSTRAINT "Designer_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Design" ADD CONSTRAINT "Design_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "Designer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
