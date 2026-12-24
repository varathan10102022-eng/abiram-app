-- CreateEnum
CREATE TYPE "EnquirySource" AS ENUM ('GENERAL', 'OFFER_POPUP', 'SHOWROOM_VISIT');

-- AlterTable
ALTER TABLE "Branch" ADD COLUMN     "hours" TEXT,
ADD COLUMN     "mapUrl" TEXT;

-- AlterTable
ALTER TABLE "Category" ADD COLUMN     "room" TEXT;

-- AlterTable
ALTER TABLE "Enquiry" ADD COLUMN     "handledAt" TIMESTAMP(3),
ADD COLUMN     "handledById" TEXT,
ADD COLUMN     "source" "EnquirySource" NOT NULL DEFAULT 'GENERAL',
ADD COLUMN     "staffNote" TEXT,
ADD COLUMN     "visitDate" DATE,
ADD COLUMN     "visitSlot" TEXT;

-- CreateIndex
CREATE INDEX "Enquiry_branchId_status_idx" ON "Enquiry"("branchId", "status");

-- AddForeignKey
ALTER TABLE "Enquiry" ADD CONSTRAINT "Enquiry_handledById_fkey" FOREIGN KEY ("handledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

