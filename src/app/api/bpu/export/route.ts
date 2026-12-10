import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  buildBpuExportFileName,
  buildBpuXml,
  BpuXmlBatch,
  calculateBpuTax,
  calculateBpuTaxBase,
  findBpuTaxObject,
  getDefaultBpuTaxObjectCode,
  isBpuAccountCode,
  normalizeRecipientTkuId,
} from "@/lib/bpu";
import { canManagePph21, getPph21User } from "@/lib/pph21-auth";

export const runtime = "nodejs";

type ExportRecord = Prisma.SPMRecordGetPayload<{
  include: { bpuBatch: { include: { withholdings: { include: { recipient: true } } } } };
}>;

export async function POST(req: NextRequest) {
  try {
    const user = await getPph21User(req);
    if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 403 });
    const body = await req.json();
    const recordIds: number[] = Array.from(
      new Set<number>(
        (Array.isArray(body.recordIds) ? body.recordIds : [])
          .map((value: unknown) => Number(value))
          .filter((value: number) => Number.isInteger(value)),
      ),
    );
    if (recordIds.length === 0) {
      return NextResponse.json({ error: "Pilih minimal satu SP2D" }, { status: 400 });
    }

    const records = (await prisma.sPMRecord.findMany({
      where: { id: { in: recordIds } },
      include: {
        bpuBatch: {
          include: {
            withholdings: { include: { recipient: true }, orderBy: { id: "asc" } },
          },
        },
      },
      orderBy: [{ sp2dDate: "asc" }, { sp2dNumber: "asc" }],
    })) as ExportRecord[];

    if (records.length !== recordIds.length) {
      throw new Error("Sebagian record tidak ditemukan.");
    }

    const resolvedBatches: Array<{ batchId: number; xmlBatch: BpuXmlBatch }> = [];

    for (const record of records) {
      if (!isBpuAccountCode(record.accountCode)) {
        throw new Error(`${record.spmNumber} (${record.accountCode}) bukan akun PPh 22, 23, atau Final 4(2).`);
      }
      if (!canManagePph21(user, record)) {
        throw new Error(`Tidak berhak mengekspor ${record.spmNumber}.`);
      }
      if (!record.sp2dNumber || !record.sp2dDate) {
        throw new Error(`${record.spmNumber} belum memiliki nomor/tanggal SP2D.`);
      }

      let batch = record.bpuBatch;

      // Auto-resolve from Master Rekanan BPU when the recipient name already has NPWP/NIK saved
      if (!batch || batch.withholdings.length === 0) {
        const recipientName = String(record.recipient || "").trim();
        const masterMatches = recipientName
          ? await prisma.bpuRecipient.findMany({
              where: { name: { equals: recipientName, mode: "insensitive" } },
            })
          : [];

        if (masterMatches.length !== 1 || !/^\d{15,16}$/.test(masterMatches[0].tin)) {
          throw new Error(
            `Rincian NPWP rekanan untuk ${record.sp2dNumber} (${recipientName || "tanpa nama"}) belum lengkap. Lengkapi rincian atau simpan NPWP di Master Rekanan BPU terlebih dahulu.`,
          );
        }

        const masterRecipient = masterMatches[0];
        const taxObjectCode =
          masterRecipient.defaultTaxObjectCode || getDefaultBpuTaxObjectCode(record.accountCode);
        const taxObject = findBpuTaxObject(taxObjectCode);
        const rate = taxObject?.rate ?? (record.accountCode === "411122" ? 1.5 : record.accountCode === "411124" ? 2 : 10);
        const taxBase = calculateBpuTaxBase(record.deductionAmount, rate);
        const calculatedTax = calculateBpuTax(taxBase, rate);
        const recipientTkuId = normalizeRecipientTkuId(masterRecipient.tkuId, masterRecipient.tin);

        batch = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
          const saved = await tx.bpuBatch.upsert({
            where: { recordId: record.id },
            create: {
              recordId: record.id,
              withholdingDate: record.sp2dDate!,
              status: "DATA_ENTERED",
            },
            update: {
              withholdingDate: record.sp2dDate!,
              status: "DATA_ENTERED",
              issueNotes: null,
            },
          });
          await tx.bpuWithholding.deleteMany({ where: { batchId: saved.id } });
          await tx.bpuWithholding.create({
            data: {
              batchId: saved.id,
              recipientId: masterRecipient.id,
              recipientName: masterRecipient.name,
              recipientTkuId,
              taxCertificate: "N/A",
              taxObjectCode,
              taxBase,
              rate,
              calculatedTax,
              document: "PaymentProof",
              documentNumber: record.sp2dNumber!,
              documentDate: record.sp2dDate!,
              govTreasurerOpt: "Direct",
              sp2dNumber: record.sp2dNumber!,
            },
          });
          return tx.bpuBatch.findUniqueOrThrow({
            where: { id: saved.id },
            include: { withholdings: { include: { recipient: true }, orderBy: { id: "asc" } } },
          });
        });
      }

      if (batch.status === "ISSUES") {
        throw new Error(`${record.sp2dNumber} masih berstatus ISSUES.`);
      }
      if (!batch.withholdingDate) {
        throw new Error(`Tanggal potong ${record.sp2dNumber} belum diisi.`);
      }

      const totalTax = batch.withholdings.reduce((sum, line) => sum + line.calculatedTax, 0);
      if (Math.abs(totalTax - record.deductionAmount) > 1) {
        throw new Error(
          `Total pajak ${record.sp2dNumber} (Rp${totalTax}) tidak sama dengan potongan (Rp${record.deductionAmount}).`,
        );
      }

      resolvedBatches.push({
        batchId: batch.id,
        xmlBatch: {
          withholdingDate: batch.withholdingDate,
          record: { sp2dNumber: record.sp2dNumber, sp2dDate: record.sp2dDate },
          withholdings: batch.withholdings,
        },
      });
    }

    const xml = buildBpuXml(resolvedBatches.map((item) => item.xmlBatch));
    const fileName = buildBpuExportFileName(
      records.map((record) => ({
        spmNumber: record.spmNumber,
        sp2dNumber: record.sp2dNumber,
        accountCode: record.accountCode,
      })),
      user.name,
    );

    await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const exportLog = await tx.bpuExport.create({
        data: { fileName, exportedById: user.id },
      });
      await tx.bpuExportItem.createMany({
        data: resolvedBatches.map((item) => ({ exportId: exportLog.id, batchId: item.batchId })),
      });
      await tx.bpuBatch.updateMany({
        where: { id: { in: resolvedBatches.map((item) => item.batchId) } },
        data: { status: "COMPLETED", issueNotes: null },
      });
      await tx.auditLog.create({
        data: {
          userName: user.name,
          username: user.username,
          action: "Exported BPU XML",
          target: `${records.length} SP2D - ${fileName}`,
          category: "DATA",
          type: "success",
        },
      });
    });

    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "X-Export-Filename": fileName,
      },
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal membuat XML BPU" },
      { status: 400 },
    );
  }
}
