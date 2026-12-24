-- AlterTable
ALTER TABLE "User" ADD COLUMN     "accessCodeHash" TEXT,
ADD COLUMN     "failedLogins" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lockedUntil" TIMESTAMP(3);

