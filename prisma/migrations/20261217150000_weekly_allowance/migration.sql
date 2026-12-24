-- Weekly allowance: an amount per day present on each staff member (empty = not applicable),
-- and a record of each week's allowance once the accountant has paid it.
ALTER TABLE "User" ADD COLUMN "dailyAllowance" INTEGER;

CREATE TABLE "AllowancePayout" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "weekStart" TEXT NOT NULL,
    "days" INTEGER NOT NULL,
    "perDay" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidById" TEXT NOT NULL,

    CONSTRAINT "AllowancePayout_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AllowancePayout_userId_weekStart_key" ON "AllowancePayout"("userId", "weekStart");

ALTER TABLE "AllowancePayout" ADD CONSTRAINT "AllowancePayout_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AllowancePayout" ADD CONSTRAINT "AllowancePayout_paidById_fkey" FOREIGN KEY ("paidById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
