-- CreateEnum
CREATE TYPE "DesignerProfileStatus" AS ENUM ('NOT_SUBMITTED', 'SUBMITTED', 'APPROVED', 'CHANGES_REQUESTED');

-- AlterTable
ALTER TABLE "Designer" ADD COLUMN     "photoUrl" TEXT,
ADD COLUMN     "publicFields" TEXT[],
ADD COLUMN     "profileReviewStatus" "DesignerProfileStatus" NOT NULL DEFAULT 'NOT_SUBMITTED',
ADD COLUMN     "profileReviewNote" TEXT,
ADD COLUMN     "pendingProfile" JSONB,
ADD COLUMN     "profileSubmittedAt" TIMESTAMP(3),
ADD COLUMN     "publicProfile" JSONB,
ADD COLUMN     "publicProfileApprovedAt" TIMESTAMP(3);
