import * as XLSX from "xlsx";
import { normalizeRecipientName } from "./excel.ts";

export const BPU_MISSING_NPWP_ACCOUNT_CODES = ["411122", "411124"] as const;

export const BPU_TEMPLATE_SHEET_NAME = "Template NPWP PPh 22 23";

export type MissingVendorSummary = {
  vendorName: string;
  taxTypes: string[];
  emptyTransactionCount: number;
};

export type ParsedVendorNpwpRow = {
  rowNumber: number;
  vendorName: string;
  rawNpwp: string;
  rawNikNitku: string;
};

export type ValidatedVendorNpwpRow = ParsedVendorNpwpRow & {
  npwp: string;
  tkuId: string | null;
  status: "VALID" | "INVALID" | "SKIPPED" | "DUPLICATE";
  message?: string;
  matchingTransactionCount?: number;
};

/**
 * Normalizes a vendor name for exact-punctuation case-insensitive matching.
 * Preserves dots, commas, and abbreviations; only trims outer whitespace.
 */
export function normalizeVendorMatchKey(name: unknown): string {
  return normalizeRecipientName(name).toLowerCase();
}

/**
 * Checks whether a normalized TIN string is a valid 15- or 16-digit NPWP/NIK.
 */
export function isValidBpuTin(tin: string): boolean {
  return /^\d{15,16}$/.test(tin);
}

/**
 * Parses and validates an NPWP input without guessing or zero-padding.
 * Allows digits plus standard formatting characters (., -, whitespace).
 */
export function parseStrictNpwp(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const text = String(raw ?? "").trim();
  if (!text) {
    return { ok: false, error: "NPWP kosong" };
  }
  if (/[^0-9.\-\s]/.test(text)) {
    return { ok: false, error: "NPWP hanya boleh berisi angka (dan pemisah titik/strip)" };
  }
  const digits = text.replace(/[.\-\s]/g, "");
  if (!isValidBpuTin(digits)) {
    return {
      ok: false,
      error: `NPWP harus 15 atau 16 digit angka (ditemukan ${digits.length} digit)`,
    };
  }
  return { ok: true, value: digits };
}

/**
 * Parses and validates optional NIK (16 digit) or NITKU (22 digit) input.
 * Returns normalized 22-digit TKU ID when provided.
 */
export function parseOptionalNikNitku(
  raw: unknown,
  npwp: string,
): { ok: true; tkuId: string | null } | { ok: false; error: string } {
  const text = String(raw ?? "").trim();
  if (!text) {
    return {
      ok: true,
      tkuId: npwp.length === 16 ? `${npwp}000000` : null,
    };
  }
  if (/[^0-9.\-\s]/.test(text)) {
    return { ok: false, error: "NIK/NITKU hanya boleh berisi angka" };
  }
  const digits = text.replace(/[.\-\s]/g, "");
  if (digits.length === 22) {
    return { ok: true, tkuId: digits };
  }
  if (digits.length === 16) {
    return { ok: true, tkuId: `${digits}000000` };
  }
  return {
    ok: false,
    error: `NIK/NITKU opsional harus 16 digit (NIK) atau 22 digit (NITKU), ditemukan ${digits.length} digit`,
  };
}

/**
 * Deduplicates PPh 22 & 23 transactions with empty NPWP by trimmed vendor name.
 * Preserves exact punctuation and casing of the first occurrence.
 */
export function deduplicateMissingNpwpVendors(
  records: Array<{ recipient: string | null; accountCode: string }>,
): MissingVendorSummary[] {
  const byKey = new Map<string, { vendorName: string; taxTypes: Set<string>; count: number }>();

  for (const record of records) {
    const trimmed = normalizeRecipientName(record.recipient);
    if (!trimmed) continue;

    const key = normalizeVendorMatchKey(trimmed);
    const taxLabel = record.accountCode === "411122" ? "PPh 22" : record.accountCode === "411124" ? "PPh 23" : record.accountCode;
    const existing = byKey.get(key);
    if (existing) {
      existing.taxTypes.add(taxLabel);
      existing.count += 1;
    } else {
      byKey.set(key, {
        vendorName: trimmed,
        taxTypes: new Set([taxLabel]),
        count: 1,
      });
    }
  }

  return Array.from(byKey.values())
    .map((entry) => ({
      vendorName: entry.vendorName,
      taxTypes: Array.from(entry.taxTypes).sort(),
      emptyTransactionCount: entry.count,
    }))
    .sort((a, b) => a.vendorName.localeCompare(b.vendorName, "id-ID"));
}

/**
 * Builds an Excel (.xlsx) or CSV buffer for the missing-NPWP vendor template.
 */
export function buildMissingNpwpTemplateBuffer(
  vendors: MissingVendorSummary[],
  format: "xlsx" | "csv" = "xlsx",
): Buffer {
  const headers = [
    "Nama Rekanan (Bupot)",
    "Jenis Pajak",
    "Jumlah Transaksi Kosong",
    "NPWP",
  ];

  const aoa: (string | number)[][] = [
    headers,
    ...vendors.map((v) => [
      v.vendorName,
      v.taxTypes.join(", "),
      v.emptyTransactionCount,
      "",
    ]),
  ];

  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  sheet["!cols"] = [
    { wch: 42 },
    { wch: 18 },
    { wch: 24 },
    { wch: 22 },
  ];

  // Format NPWP column as Text (@) so Excel preserves leading zeros
  for (let r = 1; r <= Math.max(vendors.length, 1); r += 1) {
    const ref = `D${r + 1}`;
    if (!sheet[ref]) {
      sheet[ref] = { t: "s", v: "" };
    }
    sheet[ref].z = "@";
  }

  if (format === "csv") {
    const csv = XLSX.utils.sheet_to_csv(sheet);
    return Buffer.from(`\uFEFF${csv}`, "utf8");
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, BPU_TEMPLATE_SHEET_NAME);
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

function normalizeHeaderCell(value: unknown): string {
  return String(value ?? "").trim().toUpperCase().replace(/\s+/g, " ");
}

const VENDOR_HEADER_ALIASES = new Set([
  "NAMA REKANAN (BUPOT)",
  "NAMA REKANAN",
  "NAMA VENDOR",
  "NAMA VENDOR/CV",
  "NAMA CV",
  "NAMA",
  "RECIPIENT",
]);

const NPWP_HEADER_ALIASES = new Set(["NPWP", "NPWP / NIK", "NPWP/NIK", "TIN"]);

const NIK_NITKU_HEADER_ALIASES = new Set([
  "NIK / NITKU (OPSIONAL)",
  "NIK / NITKU",
  "NIK/NITKU",
  "NIK/NITKU (OPSIONAL)",
  "NITKU",
  "ID TKU",
  "NIK",
]);

/**
 * Parses rows from an uploaded Excel or CSV file into raw vendor NPWP rows.
 */
export function parseVendorNpwpSpreadsheet(buffer: ArrayBuffer | Buffer): ParsedVendorNpwpRow[] {
  const workbook = XLSX.read(buffer, { type: "array", raw: false });
  const sheetName =
    workbook.SheetNames.find((name) => name === BPU_TEMPLATE_SHEET_NAME) || workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error("File tidak memiliki sheet yang dapat dibaca.");
  }

  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false }) as unknown[][];

  const headerIndex = rows.findIndex(
    (row) =>
      row.some((cell) => VENDOR_HEADER_ALIASES.has(normalizeHeaderCell(cell))) &&
      row.some((cell) => NPWP_HEADER_ALIASES.has(normalizeHeaderCell(cell))),
  );

  if (headerIndex < 0) {
    throw new Error(
      'Header kolom wajib ("Nama Rekanan (Bupot)" dan "NPWP") tidak ditemukan. Gunakan template dari Bupot.',
    );
  }

  const headerRow = rows[headerIndex];
  let vendorCol = -1;
  let npwpCol = -1;
  let nikNitkuCol = -1;

  headerRow.forEach((cell, idx) => {
    const h = normalizeHeaderCell(cell);
    if (vendorCol < 0 && VENDOR_HEADER_ALIASES.has(h)) vendorCol = idx;
    else if (npwpCol < 0 && NPWP_HEADER_ALIASES.has(h)) npwpCol = idx;
    else if (nikNitkuCol < 0 && NIK_NITKU_HEADER_ALIASES.has(h)) nikNitkuCol = idx;
  });

  if (vendorCol < 0 || npwpCol < 0) {
    throw new Error('Kolom "Nama Rekanan (Bupot)" dan "NPWP" wajib ada.');
  }

  const parsed: ParsedVendorNpwpRow[] = [];
  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i];
    const vendorName = String(row[vendorCol] ?? "").trim();
    const rawNpwp = String(row[npwpCol] ?? "").trim();
    const rawNikNitku = nikNitkuCol >= 0 ? String(row[nikNitkuCol] ?? "").trim() : "";

    if (!vendorName && !rawNpwp && !rawNikNitku) continue;

    parsed.push({
      rowNumber: i + 1,
      vendorName,
      rawNpwp,
      rawNikNitku,
    });
  }

  return parsed;
}

/**
 * Validates parsed vendor NPWP rows without guessing or mutating invalid values.
 */
export function validateVendorNpwpRows(rows: ParsedVendorNpwpRow[]): ValidatedVendorNpwpRow[] {
  const seenVendorKeys = new Set<string>();
  const results: ValidatedVendorNpwpRow[] = [];

  for (const row of rows) {
    if (!row.vendorName) {
      results.push({
        ...row,
        npwp: "",
        tkuId: null,
        status: "INVALID",
        message: "Nama rekanan/vendor wajib diisi",
      });
      continue;
    }

    if (!row.rawNpwp) {
      results.push({
        ...row,
        npwp: "",
        tkuId: null,
        status: "SKIPPED",
        message: "NPWP masih kosong (dilewati)",
      });
      continue;
    }

    const vendorKey = normalizeVendorMatchKey(row.vendorName);
    if (seenVendorKeys.has(vendorKey)) {
      results.push({
        ...row,
        npwp: "",
        tkuId: null,
        status: "DUPLICATE",
        message: "Duplikat nama vendor di file yang sama",
      });
      continue;
    }

    const npwpResult = parseStrictNpwp(row.rawNpwp);
    if (!npwpResult.ok) {
      results.push({
        ...row,
        npwp: "",
        tkuId: null,
        status: "INVALID",
        message: npwpResult.error,
      });
      continue;
    }

    const nikResult = parseOptionalNikNitku(row.rawNikNitku, npwpResult.value);
    if (!nikResult.ok) {
      results.push({
        ...row,
        npwp: npwpResult.value,
        tkuId: null,
        status: "INVALID",
        message: nikResult.error,
      });
      continue;
    }

    seenVendorKeys.add(vendorKey);
    results.push({
      ...row,
      npwp: npwpResult.value,
      tkuId: nikResult.tkuId,
      status: "VALID",
    });
  }

  return results;
}
