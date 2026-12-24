-- DropForeignKey
ALTER TABLE "ProductionOrder" DROP CONSTRAINT "ProductionOrder_bookingId_fkey";

-- AlterTable
ALTER TABLE "ProductionOrder" ADD COLUMN     "quotationId" TEXT,
ALTER COLUMN "bookingId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Quotation" ADD COLUMN     "customerAddress" TEXT,
ADD COLUMN     "customerMobile" TEXT,
ADD COLUMN     "customerName" TEXT,
ADD COLUMN     "pricesEditedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "QuotationItem" ADD COLUMN     "fromStock" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "productName" TEXT,
ADD COLUMN     "sku" TEXT,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "toProduction" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "variantLabel" TEXT;

-- AddForeignKey
ALTER TABLE "ProductionOrder" ADD CONSTRAINT "ProductionOrder_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionOrder" ADD CONSTRAINT "ProductionOrder_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

