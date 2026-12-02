-- AlterEnum
ALTER TYPE "DesignerStatus" ADD VALUE 'IN_REVIEW';
ALTER TYPE "DesignerStatus" ADD VALUE 'MEETING';
ALTER TYPE "DesignerStatus" ADD VALUE 'ASSESSMENT';
ALTER TYPE "DesignerStatus" ADD VALUE 'AGREEMENT';
ALTER TYPE "DesignerStatus" ADD VALUE 'DECLINED';

-- AlterTable
ALTER TABLE "Designer" ADD COLUMN "designFocus" TEXT;
