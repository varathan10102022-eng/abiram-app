-- CreateEnum
CREATE TYPE "MakeCheck" AS ENUM ('ASKED', 'YES', 'NO');

-- AlterEnum
ALTER TYPE "ImageAngle" ADD VALUE 'ROOM';

-- AlterTable
ALTER TABLE "QuotationItem" ADD COLUMN     "makeAnsweredAt" TIMESTAMP(3),
ADD COLUMN     "makeAnsweredBy" TEXT,
ADD COLUMN     "makeAskedAt" TIMESTAMP(3),
ADD COLUMN     "makeCheck" "MakeCheck",
ADD COLUMN     "makeDays" INTEGER,
ADD COLUMN     "makeNote" TEXT;

-- CreateIndex
CREATE INDEX "QuotationItem_makeCheck_idx" ON "QuotationItem"("makeCheck");

