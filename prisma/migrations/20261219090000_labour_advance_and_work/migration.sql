-- Labour advances (money given ahead of pay, on a date) and work done (pieces completed, priced at the
-- piece rate when entered). The month's statement is earned minus advances.
CREATE TABLE "LabourAdvance" (
    "id" TEXT NOT NULL,
    "labourId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL,
    CONSTRAINT "LabourAdvance_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LabourWork" (
    "id" TEXT NOT NULL,
    "labourId" TEXT NOT NULL,
    "productId" TEXT,
    "description" TEXT NOT NULL,
    "pieces" INTEGER NOT NULL,
    "rate" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL,
    CONSTRAINT "LabourWork_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LabourAdvance_labourId_date_idx" ON "LabourAdvance"("labourId", "date");
CREATE INDEX "LabourWork_labourId_date_idx" ON "LabourWork"("labourId", "date");

ALTER TABLE "LabourAdvance" ADD CONSTRAINT "LabourAdvance_labourId_fkey" FOREIGN KEY ("labourId") REFERENCES "Labour"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LabourAdvance" ADD CONSTRAINT "LabourAdvance_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabourWork" ADD CONSTRAINT "LabourWork_labourId_fkey" FOREIGN KEY ("labourId") REFERENCES "Labour"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LabourWork" ADD CONSTRAINT "LabourWork_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
