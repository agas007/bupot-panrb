import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPph21User } from "@/lib/pph21-auth";
import { normalizeRecipientTkuId, normalizeTin } from "@/lib/bpu";
import { normalizeRecipientName } from "@/lib/excel";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const user = await getPph21User(req);
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 403 });
  const q = String(req.nextUrl.searchParams.get("q") || "").trim();

  if (req.nextUrl.searchParams.get("lookup") === "1") {
    const recipients = await prisma.bpuRecipient.findMany({
      where: q ? { OR: [{ tin: { contains: q } }, { name: { contains: q, mode: "insensitive" } }] } : undefined,
      select: { id: true, tin: true, name: true, tkuId: true, defaultTaxObjectCode: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    return NextResponse.json(recipients);
  }

  const recipients = await prisma.bpuRecipient.findMany({
    where: q ? { OR: [{ tin: { contains: q } }, { name: { contains: q, mode: "insensitive" } }] } : undefined,
    include: {
      _count: { select: { withholdings: true } },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: 500,
  });

  return NextResponse.json(recipients);
}

export async function POST(req: NextRequest) {
  try {
    const user = await getPph21User(req);
    if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 403 });
    const body = await req.json();
    const tin = normalizeTin(body.tin);
    const name = normalizeRecipientName(body.name);
    const tkuId = normalizeRecipientTkuId(body.tkuId, tin);
    const defaultTaxObjectCode = String(body.defaultTaxObjectCode || "").trim() || null;

    if (!/^\d{15,16}$/.test(tin)) {
      return NextResponse.json({ error: "NPWP/NIK rekanan harus 15 atau 16 digit." }, { status: 400 });
    }
    if (!name) {
      return NextResponse.json({ error: "Nama rekanan wajib diisi." }, { status: 400 });
    }
    if (defaultTaxObjectCode && !/^\d{2}-\d{3}-\d{2}$/.test(defaultTaxObjectCode)) {
      return NextResponse.json({ error: "Kode objek pajak harus berformat XX-XXX-XX." }, { status: 400 });
    }

    const recipient = await prisma.bpuRecipient.upsert({
      where: { tin },
      create: { tin, name, tkuId, defaultTaxObjectCode },
      update: { name, tkuId, defaultTaxObjectCode },
    });

    return NextResponse.json(recipient);
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal menyimpan rekanan BPU" },
      { status: 400 },
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getPph21User(req);
    if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 403 });
    const body = await req.json();
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "ID rekanan tidak valid." }, { status: 400 });
    }

    const existing = await prisma.bpuRecipient.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Rekanan tidak ditemukan." }, { status: 404 });
    }

    const tin = body.tin !== undefined ? normalizeTin(body.tin) : existing.tin;
    const name = body.name !== undefined ? normalizeRecipientName(body.name) : existing.name;
    const tkuId = body.tkuId !== undefined ? normalizeRecipientTkuId(body.tkuId, tin) : existing.tkuId;
    const defaultTaxObjectCode =
      body.defaultTaxObjectCode !== undefined
        ? String(body.defaultTaxObjectCode || "").trim() || null
        : existing.defaultTaxObjectCode;

    if (!/^\d{15,16}$/.test(tin)) {
      return NextResponse.json({ error: "NPWP/NIK rekanan harus 15 atau 16 digit." }, { status: 400 });
    }
    if (!name) {
      return NextResponse.json({ error: "Nama rekanan wajib diisi." }, { status: 400 });
    }

    const updated = await prisma.bpuRecipient.update({
      where: { id },
      data: { tin, name, tkuId, defaultTaxObjectCode },
    });
    return NextResponse.json(updated);
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal mengubah rekanan BPU" },
      { status: 400 },
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getPph21User(req);
    if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 403 });
    const id = Number(req.nextUrl.searchParams.get("id"));
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "ID rekanan tidak valid." }, { status: 400 });
    }

    const usageCount = await prisma.bpuWithholding.count({ where: { recipientId: id } });
    if (usageCount > 0) {
      return NextResponse.json(
        { error: "Rekanan sudah digunakan di rincian BPU dan tidak dapat dihapus." },
        { status: 400 },
      );
    }

    await prisma.bpuRecipient.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal menghapus rekanan BPU" },
      { status: 400 },
    );
  }
}
