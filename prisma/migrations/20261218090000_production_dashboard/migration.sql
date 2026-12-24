-- Production dashboard: contract labours (with a weekly allowance paid by the accountant) and
-- semi-finished stock (half-made pieces) that can be converted into normal stock.
CREATE TYPE "SemiMoveKind" AS ENUM ('ADDED', 'ADJUSTED', 'CONVERTED');

CREATE TABLE "Labour" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "weeklyAllowance" INTEGER NOT NULL,
    "pieceRate" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL,
    CONSTRAINT "Labour_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LabourPayout" (
    "id" TEXT NOT NULL,
    "labourId" TEXT NOT NULL,
    "weekStart" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidById" TEXT NOT NULL,
    CONSTRAINT "LabourPayout_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SemiFinishedItem" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "note" TEXT,
    "imageUrl" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT NOT NULL,
    CONSTRAINT "SemiFinishedItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SemiFinishedMove" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "kind" "SemiMoveKind" NOT NULL,
    "change" INTEGER NOT NULL,
    "quantityAfter" INTEGER NOT NULL,
    "note" TEXT,
    "variantId" TEXT,
    "branchId" TEXT,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SemiFinishedMove_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LabourPayout_labourId_weekStart_key" ON "LabourPayout"("labourId", "weekStart");
CREATE INDEX "SemiFinishedMove_itemId_createdAt_idx" ON "SemiFinishedMove"("itemId", "createdAt");
CREATE INDEX "SemiFinishedMove_createdAt_idx" ON "SemiFinishedMove"("createdAt");

ALTER TABLE "Labour" ADD CONSTRAINT "Labour_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabourPayout" ADD CONSTRAINT "LabourPayout_labourId_fkey" FOREIGN KEY ("labourId") REFERENCES "Labour"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabourPayout" ADD CONSTRAINT "LabourPayout_paidById_fkey" FOREIGN KEY ("paidById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SemiFinishedItem" ADD CONSTRAINT "SemiFinishedItem_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SemiFinishedMove" ADD CONSTRAINT "SemiFinishedMove_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "SemiFinishedItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SemiFinishedMove" ADD CONSTRAINT "SemiFinishedMove_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
