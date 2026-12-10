-- AlterTable
ALTER TABLE "ArchiveDossierAttachment"
DROP COLUMN "fileData",
ADD COLUMN "storageBucket" TEXT,
ADD COLUMN "storageKey" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "ArchiveDossierAttachment_storageKey_idx" ON "ArchiveDossierAttachment"("storageKey");
