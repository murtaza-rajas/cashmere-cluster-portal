-- CreateEnum
CREATE TYPE "ProducerStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateTable
CREATE TABLE "Producer" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "contactName" TEXT,
    "country" TEXT,
    "city" TEXT,
    "website" TEXT,
    "about" TEXT,
    "products" TEXT,
    "materials" TEXT,
    "minimumOrder" TEXT,
    "leadTime" TEXT,
    "monthlyCapacity" TEXT,
    "certifications" TEXT,
    "status" "ProducerStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "invitedById" TEXT,

    CONSTRAINT "Producer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Producer_email_key" ON "Producer"("email");

-- CreateIndex
CREATE INDEX "Producer_status_idx" ON "Producer"("status");

-- AddForeignKey
ALTER TABLE "Producer" ADD CONSTRAINT "Producer_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;
