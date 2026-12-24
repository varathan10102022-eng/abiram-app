-- AlterTable
ALTER TABLE "MediaUpload" ADD COLUMN     "originalHeight" INTEGER,
ADD COLUMN     "originalMimeType" TEXT,
ADD COLUMN     "originalPath" TEXT,
ADD COLUMN     "originalSizeBytes" INTEGER,
ADD COLUMN     "originalWidth" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "MediaUpload_originalPath_key" ON "MediaUpload"("originalPath");

