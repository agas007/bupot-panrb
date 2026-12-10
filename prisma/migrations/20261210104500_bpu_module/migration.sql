CREATE TABLE "BpuRecipient" (
    "id" SERIAL NOT NULL,
    "tin" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tkuId" TEXT,
    "defaultTaxObjectCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BpuRecipient_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BpuBatch" (
    "id" SERIAL NOT NULL,
    "recordId" INTEGER NOT NULL,
    "withholdingDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "issueNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BpuBatch_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BpuWithholding" (
    "id" SERIAL NOT NULL,
    "batchId" INTEGER NOT NULL,
    "recipientId" INTEGER NOT NULL,
    "recipientName" TEXT NOT NULL,
    "recipientTkuId" TEXT NOT NULL,
    "taxCertificate" TEXT NOT NULL DEFAULT 'N/A',
    "taxObjectCode" TEXT NOT NULL,
    "taxBase" DOUBLE PRECISION NOT NULL,
    "rate" DOUBLE PRECISION NOT NULL,
    "calculatedTax" DOUBLE PRECISION NOT NULL,
    "document" TEXT NOT NULL DEFAULT 'PaymentProof',
    "documentNumber" TEXT NOT NULL,
    "documentDate" TIMESTAMP(3) NOT NULL,
    "govTreasurerOpt" TEXT NOT NULL DEFAULT 'Direct',
    "sp2dNumber" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BpuWithholding_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BpuExport" (
    "id" SERIAL NOT NULL,
    "fileName" TEXT NOT NULL,
    "exportedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BpuExport_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BpuExportItem" (
    "id" SERIAL NOT NULL,
    "exportId" INTEGER NOT NULL,
    "batchId" INTEGER NOT NULL,
    CONSTRAINT "BpuExportItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BpuRecipient_tin_key" ON "BpuRecipient"("tin");
CREATE INDEX "BpuRecipient_name_idx" ON "BpuRecipient"("name");
CREATE UNIQUE INDEX "BpuBatch_recordId_key" ON "BpuBatch"("recordId");
CREATE INDEX "BpuBatch_status_idx" ON "BpuBatch"("status");
CREATE INDEX "BpuWithholding_batchId_idx" ON "BpuWithholding"("batchId");
CREATE INDEX "BpuWithholding_recipientId_idx" ON "BpuWithholding"("recipientId");
CREATE UNIQUE INDEX "BpuExportItem_exportId_batchId_key" ON "BpuExportItem"("exportId", "batchId");
CREATE INDEX "BpuExportItem_batchId_idx" ON "BpuExportItem"("batchId");

ALTER TABLE "BpuBatch" ADD CONSTRAINT "BpuBatch_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "SPMRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BpuWithholding" ADD CONSTRAINT "BpuWithholding_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "BpuBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BpuWithholding" ADD CONSTRAINT "BpuWithholding_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "BpuRecipient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BpuExport" ADD CONSTRAINT "BpuExport_exportedById_fkey" FOREIGN KEY ("exportedById") REFERENCES "Colleague"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BpuExportItem" ADD CONSTRAINT "BpuExportItem_exportId_fkey" FOREIGN KEY ("exportId") REFERENCES "BpuExport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BpuExportItem" ADD CONSTRAINT "BpuExportItem_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "BpuBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
