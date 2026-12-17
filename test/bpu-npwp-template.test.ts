import assert from "node:assert/strict";
import test from "node:test";
import * as XLSX from "xlsx";
import {
  buildMissingNpwpTemplateBuffer,
  deduplicateMissingNpwpVendors,
  parseOptionalNikNitku,
  parseStrictNpwp,
  parseVendorNpwpSpreadsheet,
  validateVendorNpwpRows,
} from "../src/lib/bpu-npwp-template.ts";
import { normalizeBpuLines } from "../src/lib/bpu.ts";

test("deduplicates missing NPWP vendors while preserving exact punctuation and stripping trailing hyphens", () => {
  const vendors = deduplicateMissingNpwpVendors([
    { recipient: "CV. Maju Jaya, Tbk-", accountCode: "411122" },
    { recipient: "CV. Maju Jaya, Tbk - ", accountCode: "411124" },
    { recipient: "CV Maju Jaya Tbk", accountCode: "411122" },
    { recipient: "   ", accountCode: "411124" },
    { recipient: null, accountCode: "411122" },
  ]);

  assert.equal(vendors.length, 2);
  assert.deepEqual(vendors[0], {
    vendorName: "CV Maju Jaya Tbk",
    taxTypes: ["PPh 22"],
    emptyTransactionCount: 1,
  });
  assert.deepEqual(vendors[1], {
    vendorName: "CV. Maju Jaya, Tbk",
    taxTypes: ["PPh 22", "PPh 23"],
    emptyTransactionCount: 2,
  });
});

test("strict NPWP validation accepts 15/16 digits and rejects invalid values without guessing", () => {
  assert.deepEqual(parseStrictNpwp("012345678901234"), { ok: true, value: "012345678901234" });
  assert.deepEqual(parseStrictNpwp("01.234.567.8-901.234"), { ok: true, value: "012345678901234" });
  assert.deepEqual(parseStrictNpwp("0038.0310.4304.2000"), { ok: true, value: "0038031043042000" });

  // Must NOT pad 14 digits with leading zero
  const fourteen = parseStrictNpwp("38031043042000");
  assert.equal(fourteen.ok, false);

  const seventeen = parseStrictNpwp("00380310430420001");
  assert.equal(seventeen.ok, false);

  const alpha = parseStrictNpwp("012345678901234A");
  assert.equal(alpha.ok, false);
});

test("optional NIK/NITKU parser handles empty, 16-digit NIK, 22-digit NITKU, and invalid input", () => {
  assert.deepEqual(parseOptionalNikNitku("", "0038031043042000"), {
    ok: true,
    tkuId: "0038031043042000000000",
  });
  assert.deepEqual(parseOptionalNikNitku("", "012345678901234"), {
    ok: true,
    tkuId: null,
  });
  assert.deepEqual(parseOptionalNikNitku("3171010101900001", "012345678901234"), {
    ok: true,
    tkuId: "3171010101900001000000",
  });
  assert.deepEqual(parseOptionalNikNitku("0038031043042000000001", "0038031043042000"), {
    ok: true,
    tkuId: "0038031043042000000001",
  });
  assert.equal(parseOptionalNikNitku("12345", "0038031043042000").ok, false);
});

test("exports and parses XLSX and CSV templates preserving leading zeros and validation states", () => {
  const vendors = [
    { vendorName: "CV. Sinar Abadi", taxTypes: ["PPh 22"], emptyTransactionCount: 3 },
    { vendorName: "PT Karya Mandiri", taxTypes: ["PPh 23"], emptyTransactionCount: 1 },
  ];

  const xlsxBuffer = buildMissingNpwpTemplateBuffer(vendors, "xlsx");
  const wbRead = XLSX.read(xlsxBuffer, { type: "buffer" });
  const sheetRows = XLSX.utils.sheet_to_json(wbRead.Sheets["Template NPWP PPh 22 23"], {
    header: 1,
  }) as unknown[][];
  assert.deepEqual(sheetRows[0], [
    "Nama Rekanan (Bupot)",
    "Jenis Pajak",
    "Jumlah Transaksi Kosong",
    "NPWP",
  ]);

  const parsedEmptyXlsx = parseVendorNpwpSpreadsheet(xlsxBuffer);
  assert.equal(parsedEmptyXlsx.length, 2);

  const csvBuffer = buildMissingNpwpTemplateBuffer(vendors, "csv");
  const parsedEmptyCsv = parseVendorNpwpSpreadsheet(csvBuffer);
  assert.equal(parsedEmptyCsv.length, 2);

  // Simulate filled workbook with valid 16-digit, valid 15-digit, invalid 14-digit, skipped blank, and duplicate
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ["Nama Rekanan (Bupot)", "Jenis Pajak", "Jumlah Transaksi Kosong", "NPWP"],
    ["CV. Sinar Abadi", "PPh 22", 3, "0038031043042000"],
    ["PT Karya Mandiri", "PPh 23", 1, "01.234.567.8-901.234"],
    ["CV. Salah Digit", "PPh 22", 1, "12345678901234"],
    ["CV. Belum Ada NPWP", "PPh 23", 2, ""],
    ["CV. Sinar Abadi", "PPh 22", 3, "0038031043042000"],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, "Template NPWP PPh 22 23");
  const filledBuffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

  const parsed = parseVendorNpwpSpreadsheet(filledBuffer);
  const validated = validateVendorNpwpRows(parsed);

  assert.equal(validated[0].status, "VALID");
  assert.equal(validated[0].npwp, "0038031043042000");
  assert.equal(validated[0].tkuId, "0038031043042000000000");
  assert.equal(validated[1].status, "VALID");
  assert.equal(validated[1].npwp, "012345678901234");
  assert.equal(validated[2].status, "INVALID");
  assert.equal(validated[3].status, "SKIPPED");
  assert.equal(validated[4].status, "DUPLICATE");
});

test("normalizeBpuLines accepts 15-digit NPWP", () => {
  const normalized = normalizeBpuLines(
    [
      {
        tin: "01.234.567.8-901.234",
        name: "PT Lima Belas Digit",
        taxObjectCode: "22-910-01",
        taxBase: 10_000_000,
        rate: 1.5,
      },
    ],
    { sp2dNumber: "SP2D-15", sp2dDate: "2026-06-15T00:00:00.000Z" },
  );
  assert.equal(normalized[0].tin, "012345678901234");
});
