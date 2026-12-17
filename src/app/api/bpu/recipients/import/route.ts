import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getPph21User } from "@/lib/pph21-auth";
import {
  calculateBpuTax,
  calculateBpuTaxBase,
  findBpuTaxObject,
  getDefaultBpuTaxObjectCode,
  normalizeRecipientTkuId,
} from "@/lib/bpu";
import {
  BPU_MISSING_NPWP_ACCOUNT_CODES,
  normalizeVendorMatchKey,
  parseVendorNpwpSpreadsheet,
  validateVendorNpwpRows,
} from "@/lib/bpu-npwp-template";
import { normalizeRecipientName } from "@/lib/excel";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const user = await getPph21User(req);
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 403 });
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "File Excel atau CSV wajib dipilih" }, { status: 400 });
    }
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      return NextResponse.json({ error: "File harus berformat .xlsx, .xls, atau .csv" }, { status: 400 });
    }
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "Ukuran file maksimal 5 MB" }, { status: 400 });
    }

    const previewOnly = new URL(req.url).searchParams.get("preview") === "true";
    const parsedRows = parseVendorNpwpSpreadsheet(await file.arrayBuffer());
    if (parsedRows.length === 0) {
      return NextResponse.json({ error: "Tidak ada baris data vendor yang ditemukan" }, { status: 400 });
    }

    const validatedRows = validateVendorNpwpRows(parsedRows);

    const emptyRecords = await prisma.sPMRecord.findMany({
      where: {
        accountCode: { in: [...BPU_MISSING_NPWP_ACCOUNT_CODES] },
        archiveStatus: "ACTIVE",
        recipient: { not: null },
        OR: [
          { bpuBatch: { is: null } },
          { bpuBatch: { withholdings: { none: {} } } },
        ],
      },
      select: {
        id: true,
        spmNumber: true,
        spmDate: true,
        sp2dNumber: true,
        sp2dDate: true,
        accountCode: true,
        deductionAmount: true,
        recipient: true,
      },
    });

    const recordsByVendorKey = new Map<string, typeof emptyRecords>();
    for (const record of emptyRecords) {
      const key = normalizeVendorMatchKey(record.recipient);
      if (!key) continue;
      const list = recordsByVendorKey.get(key) ?? [];
      list.push(record);
      recordsByVendorKey.set(key, list);
    }

    const rowsWithMatchCount = validatedRows.map((row) => {
      if (row.status !== "VALID") return row;
      const matched = recordsByVendorKey.get(normalizeVendorMatchKey(row.vendorName)) ?? [];
      return {
        ...row,
        matchingTransactionCount: matched.length,
      };
    });

    const validRows = rowsWithMatchCount.filter((row) => row.status === "VALID");
    const invalidCount = rowsWithMatchCount.filter((row) => row.status === "INVALID").length;
    const skippedCount = rowsWithMatchCount.filter((row) => row.status === "SKIPPED").length;
    const duplicateCount = rowsWithMatchCount.filter((row) => row.status === "DUPLICATE").length;
    const matchedTransactionCount = validRows.reduce(
      (sum, row) => sum + (row.matchingTransactionCount ?? 0),
      0,
    );

    if (previewOnly) {
      return NextResponse.json({
        fileName: file.name,
        totalRows: parsedRows.length,
        validCount: validRows.length,
        invalidCount,
        skippedCount,
        duplicateCount,
        matchedTransactionCount,
        savedVendorCount: 0,
        updatedTransactionCount: 0,
        previewOnly: true,
        rows: rowsWithMatchCount,
      });
    }

    let savedVendorCount = 0;
    let updatedTransactionCount = 0;

    if (validRows.length > 0) {
      await prisma.$transaction(
        async (tx: Prisma.TransactionClient) => {
          for (const row of validRows) {
            const existingRecipient = await tx.bpuRecipient.findUnique({
              where: { tin: row.npwp },
            });

            const recipient = existingRecipient
              ? await tx.bpuRecipient.update({
                  where: { id: existingRecipient.id },
                  data: {
                    name: /^NPWP\s+\d+$/i.test(existingRecipient.name.trim())
                      ? row.vendorName
                      : existingRecipient.name,
                    ...(row.tkuId ? { tkuId: row.tkuId } : {}),
                  },
                })
              : await tx.bpuRecipient.create({
                  data: {
                    tin: row.npwp,
                    name: row.vendorName,
                    tkuId: row.tkuId,
                  },
                });

            savedVendorCount += 1;

            const matchingRecords = recordsByVendorKey.get(normalizeVendorMatchKey(row.vendorName)) ?? [];
            for (const record of matchingRecords) {
              // Guard: never overwrite transactions that already have withholdings
              const existingWithholdingCount = await tx.bpuWithholding.count({
                where: { batch: { recordId: record.id } },
              });
              if (existingWithholdingCount > 0) continue;

              const taxObjectCode =
                recipient.defaultTaxObjectCode || getDefaultBpuTaxObjectCode(record.accountCode);
              const taxObject = findBpuTaxObject(taxObjectCode);
              const rate = taxObject?.rate ?? (record.accountCode === "411122" ? 1.5 : 2);
              const taxBase = calculateBpuTaxBase(record.deductionAmount, rate);
              const calculatedTax = calculateBpuTax(taxBase, rate);
              const recipientTkuId = normalizeRecipientTkuId(
                row.tkuId || recipient.tkuId,
                recipient.tin,
              );
              const docNumber = record.sp2dNumber || record.spmNumber;
              const docDate = record.sp2dDate || record.spmDate;

              const savedBatch = await tx.bpuBatch.upsert({
                where: { recordId: record.id },
                create: {
                  recordId: record.id,
                  withholdingDate: docDate,
                  status: "DATA_ENTERED",
                },
                update: {
                  withholdingDate: docDate,
                  status: "DATA_ENTERED",
                  issueNotes: null,
                },
              });

              await tx.bpuWithholding.create({
                data: {
                  batchId: savedBatch.id,
                  recipientId: recipient.id,
                  recipientName: normalizeRecipientName(record.recipient) || normalizeRecipientName(row.vendorName),
                  recipientTkuId,
                  taxCertificate: "N/A",
                  taxObjectCode,
                  taxBase,
                  rate,
                  calculatedTax,
                  document: "PaymentProof",
                  documentNumber: docNumber,
                  documentDate: docDate,
                  govTreasurerOpt: record.sp2dNumber ? "Direct" : "N/A",
                  sp2dNumber: record.sp2dNumber || null,
                },
              });

              updatedTransactionCount += 1;
            }
          }

          await tx.auditLog.create({
            data: {
              userName: user.name,
              username: user.username,
              action: "Imported BPU Vendor NPWP Template",
              target: `${file.name} - ${savedVendorCount} vendors, ${updatedTransactionCount} tx`,
              category: "DATA",
              type: "success",
            },
          });
        },
        { timeout: 30_000, maxWait: 5_000 },
      );
    }

    return NextResponse.json({
      fileName: file.name,
      totalRows: parsedRows.length,
      validCount: validRows.length,
      invalidCount,
      skippedCount,
      duplicateCount,
      matchedTransactionCount,
      savedVendorCount,
      updatedTransactionCount,
      previewOnly: false,
      rows: rowsWithMatchCount,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal mengimpor template NPWP rekanan" },
      { status: 400 },
    );
  }
}
