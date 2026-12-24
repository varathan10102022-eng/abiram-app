-- CreateEnum
CREATE TYPE "CustomOrderStatus" AS ENUM ('PRODUCTION_REVIEW', 'CATALOG_REVIEW', 'APPROVED', 'RETURNED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CustomPhotoKind" AS ENUM ('REFERENCE', 'MEASUREMENT');

-- CreateTable
CREATE TABLE "Subcategory" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Subcategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomOrder" (
    "id" TEXT NOT NULL,
    "orderNo" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerMobile" TEXT NOT NULL,
    "customerAddress" TEXT,
    "categoryId" TEXT NOT NULL,
    "size" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,
    "notes" TEXT,
    "status" "CustomOrderStatus" NOT NULL DEFAULT 'PRODUCTION_REVIEW',
    "productionBy" TEXT,
    "productionById" TEXT,
    "productionAt" TIMESTAMP(3),
    "productionDays" INTEGER,
    "productionNote" TEXT,
    "catalogBy" TEXT,
    "catalogAt" TIMESTAMP(3),
    "returnedBy" TEXT,
    "returnReason" TEXT,
    "productId" TEXT,
    "quotationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomOrderPhoto" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "uploadId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "kind" "CustomPhotoKind" NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CustomOrderPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Subcategory_categoryId_name_key" ON "Subcategory"("categoryId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "CustomOrder_orderNo_key" ON "CustomOrder"("orderNo");

-- CreateIndex
CREATE UNIQUE INDEX "CustomOrder_productId_key" ON "CustomOrder"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomOrder_quotationId_key" ON "CustomOrder"("quotationId");

-- CreateIndex
CREATE INDEX "CustomOrder_status_createdAt_idx" ON "CustomOrder"("status", "createdAt");

-- CreateIndex
CREATE INDEX "CustomOrder_branchId_createdAt_idx" ON "CustomOrder"("branchId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CustomOrderPhoto_uploadId_key" ON "CustomOrderPhoto"("uploadId");

-- CreateIndex
CREATE INDEX "CustomOrderPhoto_orderId_idx" ON "CustomOrderPhoto"("orderId");

-- AddForeignKey
ALTER TABLE "Subcategory" ADD CONSTRAINT "Subcategory_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomOrder" ADD CONSTRAINT "CustomOrder_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomOrder" ADD CONSTRAINT "CustomOrder_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomOrder" ADD CONSTRAINT "CustomOrder_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomOrder" ADD CONSTRAINT "CustomOrder_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomOrder" ADD CONSTRAINT "CustomOrder_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomOrderPhoto" ADD CONSTRAINT "CustomOrderPhoto_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "CustomOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomOrderPhoto" ADD CONSTRAINT "CustomOrderPhoto_uploadId_fkey" FOREIGN KEY ("uploadId") REFERENCES "MediaUpload"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Starting sizes for the categories the shop already has. The master admin changes them on Category photos & sizes.
INSERT INTO "Subcategory" ("id", "categoryId", "name", "sortOrder")
SELECT gen_random_uuid()::text, c."id", s.name, s.ord::int - 1
FROM (VALUES
  (ARRAY['sofas','cushion-sofas','wooden-sofas'], ARRAY['1 seater','2 seater','3 seater','3+1+1 set','L shape']),
  (ARRAY['corner-sofas'], ARRAY['5 seater','6 seater','7 seater']),
  (ARRAY['cots','beds'], ARRAY['Single 3 x 6½ ft','Single 4 x 6½ ft','Queen 5 x 6½ ft','King 6 x 6½ ft','Bunk']),
  (ARRAY['mattresses'], ARRAY['Single 3 x 6½ ft','Single 4 x 6½ ft','Queen 5 x 6½ ft','King 6 x 6½ ft']),
  (ARRAY['wardrobes','beros'], ARRAY['1 door','2 door','3 door','4 door','Sliding']),
  (ARRAY['dining-sets'], ARRAY['4 seater','6 seater','8 seater']),
  (ARRAY['tv-units'], ARRAY['4 ft','5 ft','6 ft','7 ft']),
  (ARRAY['office-furniture','computer-tables'], ARRAY['3 ft','4 ft','5 ft','6 ft']),
  (ARRAY['pooja-units'], ARRAY['2 ft','3 ft','4 ft']),
  (ARRAY['shoe-racks'], ARRAY['2 door','3 door','4 door']),
  (ARRAY['teapoys','side-tables','dressing-tables'], ARRAY['Small','Medium','Large']),
  (ARRAY['doors'], ARRAY['Single door','Double door'])
) AS d(slugs, names)
JOIN "Category" c ON c."slug" = ANY (d.slugs)
CROSS JOIN LATERAL unnest(d.names) WITH ORDINALITY AS s(name, ord);
