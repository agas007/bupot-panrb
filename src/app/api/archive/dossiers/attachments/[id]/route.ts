import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestSessionUser } from "@/lib/session-cookie";
import { canAccessArchive } from "@/lib/roles";
import { getObjectStorageConfig, getObjectStorageObject } from "@/lib/object-storage";

export const runtime = "nodejs";

const assertAdmin = async (request: NextRequest) => {
  const sessionUser = getRequestSessionUser(request);
  if (!sessionUser) return null;

  const adminUser = await prisma.colleague.findUnique({
    where: { id: sessionUser.id },
    select: { id: true, role: true },
  });

  if (!adminUser || !canAccessArchive(adminUser.role)) {
    return null;
  }

  return adminUser;
};

const buildContentDisposition = (fileName: string, inline: boolean) => {
  const dispositionType = inline ? "inline" : "attachment";
  const asciiFallback = fileName.replace(/[^\x20-\x7E]+/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(fileName);
  return `${dispositionType}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
};

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const adminUser = await assertAdmin(request);
    if (!adminUser) {
      return NextResponse.json(
        { error: "Unauthorized access: Administrative level required" },
        { status: 403 },
      );
    }

    const { id } = await context.params;
    const attachmentId = Number(id);
    if (!Number.isInteger(attachmentId) || attachmentId <= 0) {
      return NextResponse.json({ error: "Invalid attachment ID" }, { status: 400 });
    }

    const storageConfig = getObjectStorageConfig();
    if (!storageConfig) {
      return NextResponse.json(
        { error: "Storage MinIO belum dikonfigurasi pada environment server" },
        { status: 503 },
      );
    }

    const attachment = await prisma.archiveDossierAttachment.findUnique({
      where: { id: attachmentId },
      select: {
        id: true,
        fileName: true,
        mimeType: true,
        size: true,
        storageKey: true,
      },
    });

    if (!attachment) {
      return NextResponse.json({ error: "Lampiran tidak ditemukan" }, { status: 404 });
    }

    const objectResult = await getObjectStorageObject(attachment.storageKey);
    if (!objectResult) {
      return NextResponse.json(
        { error: "File lampiran tidak ditemukan di object storage" },
        { status: 404 },
      );
    }

    const inline = request.nextUrl.searchParams.get("inline") === "1";
    const headers = new Headers({
      "Content-Type": attachment.mimeType || "application/octet-stream",
      "Content-Disposition": buildContentDisposition(attachment.fileName, inline),
      "Cache-Control": "private, no-store",
    });

    if (attachment.size > 0) {
      headers.set("Content-Length", String(attachment.size));
    }

    const body = objectResult.response.body ?? (await objectResult.response.arrayBuffer());
    return new NextResponse(body, { status: 200, headers });
  } catch (error) {
    console.error("Archive attachment download error:", error);
    return NextResponse.json(
      { error: "Failed to download archive attachment" },
      { status: 500 },
    );
  }
}
