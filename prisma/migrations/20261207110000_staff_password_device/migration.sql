-- AlterTable
ALTER TABLE "User" ADD COLUMN     "attendanceDeviceId" TEXT,
ADD COLUMN     "passwordHash" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_attendanceDeviceId_key" ON "User"("attendanceDeviceId");

