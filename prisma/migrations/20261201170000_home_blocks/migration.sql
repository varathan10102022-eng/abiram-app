-- CreateEnum
CREATE TYPE "HomeBlockKey" AS ENUM ('HERO', 'CATEGORIES', 'TOP', 'LOVED', 'BROWSE', 'SHOWROOMS');

-- AlterTable
ALTER TABLE "Offer" ADD COLUMN     "buttonText" TEXT;

-- CreateTable
CREATE TABLE "HomeBlock" (
    "key" "HomeBlockKey" NOT NULL,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "title" TEXT,
    "subtitle" TEXT,
    "buttonText" TEXT,
    "itemCount" INTEGER,
    "autoFill" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HomeBlock_pkey" PRIMARY KEY ("key")
);

