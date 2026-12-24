-- CreateEnum
CREATE TYPE "HomeSection" AS ENUM ('TOP', 'LOVED');

-- CreateTable
CREATE TABLE "HomePick" (
    "id" TEXT NOT NULL,
    "section" "HomeSection" NOT NULL,
    "productId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HomePick_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HomePick_section_sortOrder_idx" ON "HomePick"("section", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "HomePick_section_productId_key" ON "HomePick"("section", "productId");

-- AddForeignKey
ALTER TABLE "HomePick" ADD CONSTRAINT "HomePick_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

