import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canManagePph21, getPph21User } from "@/lib/pph21-auth";
import {
  BPU_ACCOUNT_CODES,
  isBpuAccountCode,
  normalizeBpuLines,
} from "@/lib/bpu";

export const runtime = "nodejs";

const batchInclude = {
  withholdings: { include: { recipient: true }, orderBy: { id: "asc" as const } },
  exportItems: { orderBy: { id: "desc" as const }, take: 1, include: { export: true } },
};

export async function GET(req: NextRequest) {
  const user = await getPph21User(req);
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 403 });
  const recordId = Number(req.nextUrl.searchParams.get("recordId"));

  if (recordId) {
    const record = await prisma.sPMRecord.findUnique({
      where: { id: recordId },
      include: { bpuBatch: { include: batchInclude } },
    });
    if (!record || !isBpuAccountCode(record.accountCode)) {
      return NextResponse.json({ error: "Record BPU (PPh 22/23/4(2)) tidak ditemukan" }, { status: 404 });
    }
    return NextResponse.json({ ...record, canManage: canManagePph21(user, record) });
  }

  const records = await prisma.sPMRecord.findMany({
    where: { accountCode: { in: [...BPU_ACCOUNT_CODES] } },
    select: {
      id: true,
      spmNumber: true,
      sp2dNumber: true,
      sp2dDate: true,
      accountCode: true,
      deductionAmount: true,
      totalValue: true,
      recipient: true,
      assigneeId: true,
      assignee: { select: { id: true, name: true } },
      bpuBatch: {
        select: {
          id: true,
          status: true,
          withholdingDate: true,
          issueNotes: true,
          _count: { select: { withholdings: true } },
        },
      },
    },
    orderBy: [{ sp2dDate: "desc" }, { spmNumber: "asc" }],
    take: 500,
  });

  return NextResponse.json(
    records.map((record: { assigneeId: number | null } & Record<string, unknown>) => ({
      ...record,
      canManage: canManagePph21(user, record),
    })),
  );
}

export async function POST(req: NextRequest) {
  try {
    const user = await getPph21User(req);
    if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 403 });
    const body = await req.json();
    const recordId = Number(body.recordId);
    const record = await prisma.sPMRecord.findUnique({ where: { id: recordId } });
    if (!record || !isBpuAccountCode(record.accountCode)) {
      return NextResponse.json({ error: "Record BPU (PPh 22/23/4(2)) tidak ditemukan" }, { status: 404 });
    }
    if (!canManagePph21(user, record)) {
      return NextResponse.json({ error: "Anda bukan admin atau assignee record ini" }, { status: 403 });
    }

    const rawWithholdingDate = body.withholdingDate || record.sp2dDate;
    const withholdingDate = new Date(String(rawWithholdingDate || ""));
    if (Number.isNaN(withholdingDate.getTime())) {
      return NextResponse.json({ error: "WithholdingDate wajib valid" }, { status: 400 });
    }

    const lines = normalizeBpuLines(body.lines, {
      sp2dNumber: record.sp2dNumber,
      sp2dDate: record.sp2dDate,
    });
    const totalTax = lines.reduce((sum, line) => sum + line.calculatedTax, 0);

    const savedBatchId = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const savedBatch = await tx.bpuBatch.upsert({
        where: { recordId },
        create: { recordId, withholdingDate, status: "DATA_ENTERED" },
        update: { withholdingDate, status: "DATA_ENTERED", issueNotes: null },
      });

      await tx.bpuWithholding.deleteMany({ where: { batchId: savedBatch.id } });

      const uniqueTins = [...new Set(lines.map((line) => line.tin).filter(Boolean))];
      const existingRecipients = uniqueTins.length
        ? await tx.bpuRecipient.findMany({ where: { tin: { in: uniqueTins } } })
        : [];
      const existingByTin = new Map(existingRecipients.map((r) => [r.tin, r]));

      const missingRecipients = lines
        .filter((line) => line.tin && !existingByTin.has(line.tin))
        .map((line) => ({
          tin: line.tin,
          name: line.name,
          tkuId: line.recipientTkuId,
          defaultTaxObjectCode: line.taxObjectCode,
        }));

      if (missingRecipients.length > 0) {
        await tx.bpuRecipient.createMany({ data: missingRecipients, skipDuplicates: true });
      }

      const recipients = uniqueTins.length
        ? await tx.bpuRecipient.findMany({ where: { tin: { in: uniqueTins } } })
        : [];
      const recipientsByTin = new Map(recipients.map((r) => [r.tin, r]));

      const withholdingData: Prisma.BpuWithholdingCreateManyInput[] = [];

      for (const [index, line] of lines.entries()) {
        let recipient = line.tin ? recipientsByTin.get(line.tin) ?? null : null;

        if (!recipient) {
          const trimmedName = line.name.trim();
          const nameMatches = await tx.bpuRecipient.findMany({
            where: { name: { equals: trimmedName, mode: "insensitive" } },
          });
          if (nameMatches.length === 1) {
            recipient = nameMatches[0];
          }
        }

        if (!recipient) {
          throw new Error(`Rekanan baris ${index + 1} tidak ditemukan di master data. Isi NPWP/NIK 16 digit.`);
        }

        if (
          line.tin &&
          (/^NPWP\s+\d+$/i.test(recipient.name.trim()) || !recipient.defaultTaxObjectCode)
        ) {
          recipient = await tx.bpuRecipient.update({
            where: { id: recipient.id },
            data: {
              name: /^NPWP\s+\d+$/i.test(recipient.name.trim()) ? line.name : recipient.name,
              tkuId: line.recipientTkuId || recipient.tkuId,
              defaultTaxObjectCode: recipient.defaultTaxObjectCode || line.taxObjectCode,
            },
          });
          recipientsByTin.set(recipient.tin, recipient);
        }

        withholdingData.push({
          batchId: savedBatch.id,
          recipientId: recipient.id,
          recipientName: line.name,
          recipientTkuId: line.recipientTkuId,
          taxCertificate: line.taxCertificate,
          taxObjectCode: line.taxObjectCode,
          taxBase: line.taxBase,
          rate: line.rate,
          calculatedTax: line.calculatedTax,
          document: line.document,
          documentNumber: line.documentNumber,
          documentDate: line.documentDate,
          govTreasurerOpt: line.govTreasurerOpt,
          sp2dNumber: line.sp2dNumber,
        });
      }

      await tx.bpuWithholding.createMany({ data: withholdingData });
      await tx.auditLog.create({
        data: {
          userName: user.name,
          username: user.username,
          action: "Saved BPU Details",
          target: record.sp2dNumber || record.spmNumber,
          category: "DATA",
          type: "success",
        },
      });
      return savedBatch.id;
    }, { timeout: 15000, maxWait: 5000 });

    const batch = await prisma.bpuBatch.findUnique({ where: { id: savedBatchId }, include: batchInclude });
    return NextResponse.json({
      batch,
      totalTax,
      expectedTax: record.deductionAmount,
      isBalanced: Math.abs(totalTax - record.deductionAmount) <= 1,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal menyimpan rincian BPU" },
      { status: 400 },
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getPph21User(req);
    if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 403 });
    const body = await req.json();
    const record = await prisma.sPMRecord.findUnique({
      where: { id: Number(body.recordId) },
      include: { bpuBatch: true },
    });
    if (!record?.bpuBatch) return NextResponse.json({ error: "Rincian BPU belum tersedia" }, { status: 404 });
    if (!canManagePph21(user, record)) return NextResponse.json({ error: "Access denied" }, { status: 403 });
    if (body.status !== "ISSUES" && body.status !== "DATA_ENTERED") {
      return NextResponse.json({ error: "Status tidak didukung" }, { status: 400 });
    }
    const issueNotes = String(body.issueNotes || "").trim();
    if (body.status === "ISSUES" && !issueNotes) {
      return NextResponse.json({ error: "Catatan issue wajib diisi" }, { status: 400 });
    }
    const batch = await prisma.bpuBatch.update({
      where: { id: record.bpuBatch.id },
      data: { status: body.status, issueNotes: body.status === "ISSUES" ? issueNotes : null },
    });
    await prisma.auditLog.create({
      data: {
        userName: user.name,
        username: user.username,
        action: `Set BPU Status ${body.status}`,
        target: record.sp2dNumber || record.spmNumber,
        category: "DATA",
        type: body.status === "ISSUES" ? "warning" : "success",
      },
    });
    return NextResponse.json(batch);
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal mengubah status BPU" },
      { status: 400 },
    );
  }
}
