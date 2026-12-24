-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "invoiceNo" TEXT,
ADD COLUMN     "pricesEditedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "BookingItem" ADD COLUMN     "originalPrice" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "QuotationItem" ADD COLUMN     "originalPrice" DECIMAL(12,2);

-- CreateTable
CREATE TABLE "ShopSetting" (
    "id" TEXT NOT NULL DEFAULT 'main',
    "maxDiscountPercent" INTEGER NOT NULL DEFAULT 10,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShopSetting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Booking_invoiceNo_key" ON "Booking"("invoiceNo");


-- The default discount limit row
INSERT INTO "ShopSetting" ("id", "maxDiscountPercent", "updatedAt") VALUES ('main', 10, CURRENT_TIMESTAMP) ON CONFLICT ("id") DO NOTHING;
