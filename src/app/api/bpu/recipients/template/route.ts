import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPph21User } from "@/lib/pph21-auth";
import {
  BPU_MISSING_NPWP_ACCOUNT_CODES,
  buildMissingNpwpTemplateBuffer,
  deduplicateMissingNpwpVendors,
} from "@/lib/bpu-npwp-template";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const user = await getPph21User(req);
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 403 });
    }

    const records = await prisma.sPMRecord.findMany({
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
        recipient: true,
        accountCode: true,
      },
    });

    const vendors = deduplicateMissingNpwpVendors(records);

    if (req.nextUrl.searchParams.get("summary") === "1") {
      const transactionCount = vendors.reduce((sum, item) => sum + item.emptyTransactionCount, 0);
      return NextResponse.json({
        vendorCount: vendors.length,
        transactionCount,
        vendors,
      });
    }

    const formatParam = String(req.nextUrl.searchParams.get("format") || "xlsx").toLowerCase();
    const format = formatParam === "csv" ? "csv" : "xlsx";
    const buffer = buildMissingNpwpTemplateBuffer(vendors, format);
    const fileName = `Template_NPWP_Rekanan_PPh22_23.${format}`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          format === "csv"
            ? "text/csv; charset=utf-8"
            : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal mengekspor template NPWP rekanan" },
      { status: 500 },
    );
  }
}
