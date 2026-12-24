-- The labour card no longer carries a piece rate: piece rates are set by category / model on their own page.
ALTER TABLE "Labour" DROP COLUMN "pieceRate";

CREATE TYPE "ConsumableMoveKind" AS ENUM ('RECEIVED', 'USED', 'ADJUSTED');

CREATE TABLE "PieceRate" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "productId" TEXT,
    "amount" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PieceRate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ConsumableItem" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'pcs',
    "quantity" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "reorderLevel" DECIMAL(12,2),
    "note" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT NOT NULL,
    CONSTRAINT "ConsumableItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ConsumableMove" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "kind" "ConsumableMoveKind" NOT NULL,
    "change" DECIMAL(12,2) NOT NULL,
    "quantityAfter" DECIMAL(12,2) NOT NULL,
    "note" TEXT,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ConsumableMove_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PieceRate_categoryId_idx" ON "PieceRate"("categoryId");
CREATE INDEX "PieceRate_productId_idx" ON "PieceRate"("productId");
CREATE INDEX "ConsumableMove_itemId_createdAt_idx" ON "ConsumableMove"("itemId", "createdAt");

ALTER TABLE "PieceRate" ADD CONSTRAINT "PieceRate_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PieceRate" ADD CONSTRAINT "PieceRate_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ConsumableItem" ADD CONSTRAINT "ConsumableItem_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ConsumableMove" ADD CONSTRAINT "ConsumableMove_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "ConsumableItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ConsumableMove" ADD CONSTRAINT "ConsumableMove_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
