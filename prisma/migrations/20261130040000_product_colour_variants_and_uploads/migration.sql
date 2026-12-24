-- CreateEnum
CREATE TYPE "ImageAngle" AS ENUM ('FRONT', 'SIDE', 'BACK', 'ANGLED', 'DETAIL', 'OTHER');

-- DropIndex
DROP INDEX "Stock_productId_branchId_key";

-- AlterTable
ALTER TABLE "BookingItem" ADD COLUMN     "variantId" TEXT;

-- AlterTable
ALTER TABLE "ProductImage" ADD COLUMN     "angle" "ImageAngle" NOT NULL DEFAULT 'OTHER',
ADD COLUMN     "uploadId" TEXT,
ADD COLUMN     "variantId" TEXT;

-- AlterTable
ALTER TABLE "ProductionOrder" ADD COLUMN     "variantId" TEXT;

-- AlterTable
ALTER TABLE "QuotationItem" ADD COLUMN     "variantId" TEXT;

-- AlterTable
ALTER TABLE "Stock" ADD COLUMN     "variantId" TEXT;

-- CreateTable
CREATE TABLE "ProductVariant" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "colorName" TEXT NOT NULL,
    "colorHex" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductVariant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MediaUpload" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "originalName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaUpload_pkey" PRIMARY KEY ("id")
);

-- Backfill: every existing product gets one colour variant from its old "color" column
INSERT INTO "ProductVariant" ("id", "productId", "sku", "colorName", "sortOrder")
SELECT
  'var_' || p."id",
  p."id",
  p."sku" || '-' || COALESCE(NULLIF(UPPER(LEFT(REGEXP_REPLACE(p."color", '[^A-Za-z]', '', 'g'), 3)), ''), 'STD'),
  COALESCE(NULLIF(TRIM(p."color"), ''), 'Standard'),
  0
FROM "Product" p;

-- Move existing stock and sales/production rows onto that variant
UPDATE "Stock"           SET "variantId" = 'var_' || "productId";
UPDATE "QuotationItem"   SET "variantId" = 'var_' || "productId";
UPDATE "BookingItem"     SET "variantId" = 'var_' || "productId";
UPDATE "ProductionOrder" SET "variantId" = 'var_' || "productId";
UPDATE "ProductImage"    SET "variantId" = 'var_' || "productId";

ALTER TABLE "Stock" ALTER COLUMN "variantId" SET NOT NULL;

-- Colour now lives on ProductVariant
ALTER TABLE "Product" DROP COLUMN "color";

-- CreateIndex
CREATE UNIQUE INDEX "ProductVariant_sku_key" ON "ProductVariant"("sku");

-- CreateIndex
CREATE UNIQUE INDEX "ProductVariant_productId_colorName_key" ON "ProductVariant"("productId", "colorName");

-- CreateIndex
CREATE UNIQUE INDEX "MediaUpload_path_key" ON "MediaUpload"("path");

-- CreateIndex
CREATE INDEX "MediaUpload_userId_createdAt_idx" ON "MediaUpload"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ProductImage_uploadId_key" ON "ProductImage"("uploadId");

-- CreateIndex
CREATE INDEX "Stock_productId_branchId_idx" ON "Stock"("productId", "branchId");

-- CreateIndex
CREATE UNIQUE INDEX "Stock_variantId_branchId_key" ON "Stock"("variantId", "branchId");

-- AddForeignKey
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductImage" ADD CONSTRAINT "ProductImage_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductImage" ADD CONSTRAINT "ProductImage_uploadId_fkey" FOREIGN KEY ("uploadId") REFERENCES "MediaUpload"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaUpload" ADD CONSTRAINT "MediaUpload_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Stock" ADD CONSTRAINT "Stock_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotationItem" ADD CONSTRAINT "QuotationItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingItem" ADD CONSTRAINT "BookingItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionOrder" ADD CONSTRAINT "ProductionOrder_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

