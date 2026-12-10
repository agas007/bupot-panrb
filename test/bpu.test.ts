import assert from "node:assert/strict";
import test from "node:test";
import {
  buildBpuExportFileName,
  buildBpuXml,
  calculateBpuTax,
  calculateBpuTaxBase,
  getDefaultBpuTaxObjectCode,
  isBpuAccountCode,
  normalizeBpuLines,
} from "../src/lib/bpu.ts";
import { normalizeRecipientName } from "../src/lib/excel.ts";

test("identifies BPU account codes and defaults", () => {
  assert.equal(isBpuAccountCode("411122"), true);
  assert.equal(isBpuAccountCode("411124"), true);
  assert.equal(isBpuAccountCode("411128"), true);
  assert.equal(isBpuAccountCode("411121"), false);
  assert.equal(getDefaultBpuTaxObjectCode("411122"), "22-910-01");
  assert.equal(getDefaultBpuTaxObjectCode("411124"), "24-104-65");
  assert.equal(getDefaultBpuTaxObjectCode("411128"), "28-403-02");
});

test("calculates DPP from deduction amount and rate accurately", () => {
  const taxBase22 = calculateBpuTaxBase(150_000, 1.5);
  assert.equal(taxBase22, 10_000_000);
  assert.equal(calculateBpuTax(taxBase22, 1.5), 150_000);

  const taxBase23 = calculateBpuTaxBase(408_203, 2);
  assert.equal(taxBase23, 20_410_150);
  assert.equal(calculateBpuTax(taxBase23, 2), 408_203);
});

test("normalizes BPU lines with defaults and validates Direct SP2D requirement", () => {
  const normalized = normalizeBpuLines(
    [
      {
        tin: "0038.0310.4304.2000",
        name: "PT Arjuna Raya Jayasena",
        taxObjectCode: "24-104-65",
        taxBase: 20_410_150,
        rate: 2,
      },
    ],
    { sp2dNumber: "260191303000123", sp2dDate: "2026-06-15T00:00:00.000Z" },
  );

  assert.equal(normalized[0].tin, "0038031043042000");
  assert.equal(normalized[0].recipientTkuId, "0038031043042000000000");
  assert.equal(normalized[0].taxCertificate, "N/A");
  assert.equal(normalized[0].document, "PaymentProof");
  assert.equal(normalized[0].govTreasurerOpt, "Direct");
  assert.equal(normalized[0].sp2dNumber, "260191303000123");
  assert.equal(normalized[0].calculatedTax, 408_203);

  assert.throws(() =>
    normalizeBpuLines(
      [
        {
          tin: "123",
          name: "Invalid TIN",
          taxObjectCode: "24-104-65",
          taxBase: 1_000_000,
          rate: 2,
        },
      ],
      { sp2dNumber: "SP2D-1", sp2dDate: "2026-06-15" },
    ),
  );
});

test("builds Coretax BpuBulk XML for multiple batches (bulk export)", () => {
  const xml = buildBpuXml([
    {
      withholdingDate: new Date("2026-06-15T00:00:00.000Z"),
      record: { sp2dNumber: "260191303000123", sp2dDate: new Date("2026-06-15T00:00:00.000Z") },
      withholdings: [
        {
          recipient: { tin: "0038031043042000", tkuId: "0038031043042000000000" },
          taxCertificate: "N/A",
          taxObjectCode: "22-910-01",
          taxBase: 10_000_000,
          rate: 1.5,
          document: "PaymentProof",
          documentNumber: "260191303000123",
          documentDate: new Date("2026-06-15T00:00:00.000Z"),
          govTreasurerOpt: "Direct",
          sp2dNumber: "260191303000123",
        },
      ],
    },
    {
      withholdingDate: new Date("2026-06-20T00:00:00.000Z"),
      record: { sp2dNumber: "260191303000456", sp2dDate: new Date("2026-06-20T00:00:00.000Z") },
      withholdings: [
        {
          recipient: { tin: "0724633243076000" },
          taxCertificate: "N/A",
          taxObjectCode: "24-104-65",
          taxBase: 47_600_000,
          rate: 2,
          document: "StatementLetter",
          documentNumber: "260191303000456",
          documentDate: new Date("2026-06-20T00:00:00.000Z"),
          govTreasurerOpt: "N/A",
          sp2dNumber: null,
        },
      ],
    },
  ]);

  assert.match(xml, /^<\?xml version="1\.0" encoding="utf-8"\?>/);
  assert.match(xml, /<BpuBulk xsi:noNamespaceSchemaLocation="schema\.xsd" xmlns:xsi="http:\/\/www\.w3\.org\/2001\/XMLSchema-instance">/);
  assert.match(xml, /<TIN>0001861061012000<\/TIN>/);
  assert.match(xml, /<IDPlaceOfBusinessActivity>0001861061012000000000<\/IDPlaceOfBusinessActivity>/);
  assert.match(xml, /<TaxObjectCode>22-910-01<\/TaxObjectCode>\s*<TaxBase>10000000<\/TaxBase>\s*<Rate>1\.5<\/Rate>/);
  assert.match(xml, /<SP2DNumber>260191303000123<\/SP2DNumber>/);
  assert.match(xml, /<SP2DNumber \/>/);
  assert.equal((xml.match(/<Bpu>/g) || []).length, 2);
});

test("builds export filenames for single-article and mixed BPU exports", () => {
  const now = new Date("2026-12-10T03:00:00.000Z");
  const pph22Name = buildBpuExportFileName(
    [{ spmNumber: "001/SPM", sp2dNumber: "260191", accountCode: "411122" }],
    "Agas",
    now,
  );
  assert.match(pph22Name, /^Bupot_PPh22_001-SPM_260191_Agas_2026-12-10T03-00-00-000Z\.xml$/);

  const mixedName = buildBpuExportFileName(
    [
      { spmNumber: "001/SPM", sp2dNumber: "260191", accountCode: "411122" },
      { spmNumber: "002/SPM", sp2dNumber: "260192", accountCode: "411124" },
    ],
    "Agas",
    now,
  );
  assert.match(mixedName, /^Bupot_BPU_001-SPM_260191_Agas_x2_2026-12-10T03-00-00-000Z\.xml$/);
});

test("trims trailing hyphens and whitespace from recipient names", () => {
  assert.equal(normalizeRecipientName("SUN PEMUDA OTOMOTIF-"), "SUN PEMUDA OTOMOTIF");
  assert.equal(normalizeRecipientName("PT. ASTRIDO JAYA MOBILINDO - "), "PT. ASTRIDO JAYA MOBILINDO");
  assert.equal(normalizeRecipientName("CV. MAJU-MUNDUR-"), "CV. MAJU-MUNDUR");
  assert.equal(normalizeRecipientName(null), "");
});
