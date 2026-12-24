-- DropIndex
DROP INDEX "ProductVariant_productId_colorName_key";

-- AlterTable
ALTER TABLE "ProductVariant" ADD COLUMN     "mrp" DECIMAL(12,2),
ADD COLUMN     "sellingPrice" DECIMAL(12,2),
ADD COLUMN     "sizeLabel" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE UNIQUE INDEX "ProductVariant_productId_colorName_sizeLabel_key" ON "ProductVariant"("productId", "colorName", "sizeLabel");

