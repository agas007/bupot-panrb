"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import type { SPMRecord } from "@/types";
import {
  BPU_ACCOUNT_LABELS,
  BPU_TAX_OBJECTS,
  buildBpuExportFileName,
  calculateBpuTax,
  calculateBpuTaxBase,
  findBpuRecipient,
  findBpuTaxObject,
  getBpuTaxObjectsForAccount,
  getDefaultBpuTaxObjectCode,
  isBpuAccountCode,
} from "@/lib/bpu";
import { formatDateOnly } from "@/lib/pph21";

type BpuRecipientOption = {
  id: number;
  tin: string;
  name: string;
  tkuId?: string | null;
  defaultTaxObjectCode?: string | null;
};

type BpuLineForm = {
  clientId: string;
  tin: string;
  name: string;
  taxObjectCode: string;
  taxBase: string;
  rate: string;
};

type BpuBatchDetail = {
  id: number;
  status: "PENDING" | "DATA_ENTERED" | "COMPLETED" | "ISSUES";
  withholdingDate: string | null;
  issueNotes?: string | null;
  withholdings: Array<{
    id: number;
    recipient: { id: number; tin: string; name: string; tkuId?: string | null };
    recipientName: string;
    recipientTkuId: string;
    taxCertificate: string;
    taxObjectCode: string;
    taxBase: number;
    rate: number;
    calculatedTax: number;
    document: string;
    documentNumber: string;
    documentDate: string;
    govTreasurerOpt: string;
    sp2dNumber: string | null;
  }>;
};

type Props = {
  isOpen: boolean;
  record: SPMRecord | null;
  authHeaders: Record<string, string>;
  exporterName: string;
  embedded?: boolean;
  onClose: () => void;
  onSaved: () => void;
};

const money = new Intl.NumberFormat("id-ID");

function formatNumericInput(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits ? Number(digits).toLocaleString("id-ID") : "";
}

function createEmptyBpuLine(record: SPMRecord): BpuLineForm {
  const defaultCode = getDefaultBpuTaxObjectCode(record.accountCode);
  const taxObj = findBpuTaxObject(defaultCode);
  const rate = taxObj?.rate ?? 2;
  const defaultTaxBase = calculateBpuTaxBase(record.deductionAmount, rate);

  return {
    clientId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    tin: "",
    name: record.recipient || "",
    taxObjectCode: defaultCode,
    taxBase: defaultTaxBase > 0 ? String(defaultTaxBase) : "",
    rate: String(rate),
  };
}

export default function BpuDetailModal({
  isOpen,
  record,
  authHeaders,
  exporterName,
  embedded = false,
  onClose,
  onSaved,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [recipients, setRecipients] = useState<BpuRecipientOption[]>([]);
  const [batch, setBatch] = useState<BpuBatchDetail | null>(null);
  const [canManage, setCanManage] = useState(true);
  const [withholdingDate, setWithholdingDate] = useState("");
  const [issueNotes, setIssueNotes] = useState("");
  const [showAllTaxCodes, setShowAllTaxCodes] = useState(false);
  const [lines, setLines] = useState<BpuLineForm[]>([]);

  useEffect(() => {
    if (!isOpen || embedded) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, embedded, onClose]);

  useEffect(() => {
    if (!isOpen || !record) return;
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const [detailRes, recipientRes] = await Promise.all([
          fetch(`/api/bpu?recordId=${record.id}`, { headers: authHeaders }),
          fetch("/api/bpu/recipients?lookup=1", { headers: authHeaders }),
        ]);

        const detailData = detailRes.ok ? await detailRes.json() : null;
        const recipientData: BpuRecipientOption[] = recipientRes.ok ? await recipientRes.json() : [];

        if (cancelled) return;
        setRecipients(recipientData);
        setCanManage(detailData?.canManage ?? true);
        const loadedBatch: BpuBatchDetail | null = detailData?.bpuBatch ?? null;
        setBatch(loadedBatch);
        setIssueNotes(loadedBatch?.issueNotes || "");

        const defaultWhDate = loadedBatch?.withholdingDate
          ? formatDateOnly(loadedBatch.withholdingDate)
          : record.sp2dDate
            ? formatDateOnly(record.sp2dDate)
            : "";
        setWithholdingDate(defaultWhDate);

        if (loadedBatch?.withholdings?.length) {
          setLines(
            loadedBatch.withholdings.map((item) => ({
              clientId: String(item.id),
              tin: item.recipient.tin,
              name: item.recipientName,
              taxObjectCode: item.taxObjectCode,
              taxBase: String(Math.round(item.taxBase)),
              rate: String(item.rate),
            })),
          );
        } else {
          const initialLine = createEmptyBpuLine(record);
          const matched = record.recipient
            ? findBpuRecipient(recipientData, record.recipient, "name")
            : undefined;
          if (matched) {
            initialLine.tin = matched.tin;
            initialLine.name = matched.name;
            if (matched.defaultTaxObjectCode) {
              initialLine.taxObjectCode = matched.defaultTaxObjectCode;
              const obj = findBpuTaxObject(matched.defaultTaxObjectCode);
              if (obj) {
                initialLine.rate = String(obj.rate);
                const dpp = calculateBpuTaxBase(record.deductionAmount, obj.rate);
                initialLine.taxBase = dpp > 0 ? String(dpp) : "";
              }
            }
          }
          setLines([initialLine]);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Gagal memuat rincian BPU.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [isOpen, record, authHeaders]);

  const taxOptions = useMemo(() => {
    if (!record) return BPU_TAX_OBJECTS;
    return showAllTaxCodes ? BPU_TAX_OBJECTS : getBpuTaxObjectsForAccount(record.accountCode);
  }, [record, showAllTaxCodes]);

  const totalCalculatedTax = useMemo(() => {
    return lines.reduce((sum, line) => {
      const base = Number(line.taxBase || 0);
      const rate = Number(line.rate || 0);
      return sum + calculateBpuTax(base, rate);
    }, 0);
  }, [lines]);

  if (!isOpen || !record) return null;

  const isBalanced = Math.abs(totalCalculatedTax - record.deductionAmount) <= 1;
  const isXmlReady = Boolean(
    record.sp2dNumber &&
      record.sp2dDate &&
      batch &&
      batch.withholdings.length > 0 &&
      batch.status !== "ISSUES" &&
      Math.abs(
        batch.withholdings.reduce((sum, item) => sum + item.calculatedTax, 0) - record.deductionAmount,
      ) <= 1,
  );

  const handleChooseRecipient = (index: number, value: string, field: "tin" | "name") => {
    const matched = findBpuRecipient(recipients, value, field);
    setLines((current) =>
      current.map((line, i) => {
        if (i !== index) return line;
        if (!matched) {
          const updatedTin = field === "tin" ? value.replace(/\D/g, "").slice(0, 16) : line.tin;
          return {
            ...line,
            [field]: field === "tin" ? updatedTin : value,
          };
        }
        const nextCode = matched.defaultTaxObjectCode || line.taxObjectCode;
        const taxObj = findBpuTaxObject(nextCode);
        const nextRate = taxObj ? taxObj.rate : Number(line.rate || 0);
        const nextTaxBase =
          lines.length === 1 && nextRate > 0
            ? String(calculateBpuTaxBase(record.deductionAmount, nextRate))
            : line.taxBase;
        return {
          ...line,
          tin: matched.tin,
          name: matched.name,
          taxObjectCode: nextCode,
          rate: String(nextRate),
          taxBase: nextTaxBase,
        };
      }),
    );
  };

  const handleSelectTaxObject = (index: number, code: string) => {
    const obj = findBpuTaxObject(code);
    setLines((current) =>
      current.map((line, i) => {
        if (i !== index) return line;
        const nextRate = obj ? obj.rate : Number(line.rate || 0);
        const nextTaxBase =
          current.length === 1 && nextRate > 0
            ? String(calculateBpuTaxBase(record.deductionAmount, nextRate))
            : line.taxBase;
        return {
          ...line,
          taxObjectCode: code,
          rate: String(nextRate),
          taxBase: nextTaxBase,
        };
      }),
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setError("");
    const sp2dDateFormatted = record.sp2dDate ? formatDateOnly(record.sp2dDate) : "";
    try {
      const res = await fetch("/api/bpu", {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          recordId: record.id,
          withholdingDate: withholdingDate || sp2dDateFormatted,
          lines: lines.map((line) => ({
            tin: line.tin,
            name: line.name,
            recipientTkuId: line.tin ? `${line.tin}000000` : "",
            taxCertificate: "N/A",
            taxObjectCode: line.taxObjectCode,
            taxBase: Number(line.taxBase || 0),
            rate: Number(line.rate || 0),
            document: "PaymentProof",
            documentNumber: record.sp2dNumber || "",
            documentDate: sp2dDateFormatted,
            govTreasurerOpt: "Direct",
            sp2dNumber: record.sp2dNumber || "",
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan rincian BPU");
      setBatch(data.batch);
      setIssueNotes("");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan rincian BPU");
    } finally {
      setSaving(false);
    }
  };

  const handleMarkIssue = async () => {
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/bpu", {
        method: "PATCH",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ recordId: record.id, status: "ISSUES", issueNotes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menandai issues");
      setBatch((prev) => (prev ? { ...prev, status: "ISSUES", issueNotes } : prev));
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menandai issues");
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadXml = async () => {
    setDownloading(true);
    setError("");
    try {
      const res = await fetch("/api/bpu/export", {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ recordIds: [record.id] }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || "Gagal mengunduh XML BPU");
      }
      const blob = await res.blob();
      const fallback = buildBpuExportFileName(
        [{ spmNumber: record.spmNumber, sp2dNumber: record.sp2dNumber, accountCode: record.accountCode }],
        exporterName || "petugas",
      );
      const fileName = res.headers.get("X-Export-Filename") || fallback;
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengunduh XML BPU");
    } finally {
      setDownloading(false);
    }
  };

  const accountTitle = isBpuAccountCode(record.accountCode)
    ? BPU_ACCOUNT_LABELS[record.accountCode]
    : record.accountCode;

  const content = (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="badge bg-accent/10 text-accent font-mono">{record.accountCode}</span>
            <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
              {accountTitle} · BPU Coretax XML
            </span>
          </div>
          {!embedded && (
            <h2 className="text-xl font-black mt-1">
              {record.sp2dNumber || record.spmNumber}
            </h2>
          )}
          <p className="text-xs text-muted-foreground mt-0.5">
            SPM {record.spmNumber} · Potongan: <span className="font-bold text-foreground">Rp{money.format(record.deductionAmount)}</span> · Penerima SPM: {record.recipient || "-"}
          </p>
        </div>
        {!embedded && (
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-muted text-muted-foreground"
            aria-label="Tutup modal BPU"
          >
            <X size={20} />
          </button>
        )}
      </div>

      {loading ? (
        <div className="py-8 flex items-center justify-center gap-3 text-sm text-muted-foreground">
          <Loader2 size={18} className="animate-spin" /> Memuat rincian BPU...
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          {error && (
            <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-sm text-rose-500 font-medium flex items-start gap-2">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div>
              <label className="text-xs font-bold uppercase text-muted-foreground">
                Withholding Date (Default: Tanggal SP2D)
              </label>
              <input
                type="date"
                value={withholdingDate}
                onChange={(e) => setWithholdingDate(e.target.value)}
                disabled={!canManage}
                className="w-full mt-1 rounded-xl bg-muted px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-accent"
              />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/40 px-4 py-2.5 text-xs">
              <label className="flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={showAllTaxCodes}
                  onChange={(e) => setShowAllTaxCodes(e.target.checked)}
                  className="accent-accent"
                />
                Tampilkan semua Kode Objek Pajak (PPh 22, 23, & 4(2))
              </label>
              <a
                href="/master-rekanan-bpu"
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent font-bold hover:underline shrink-0"
              >
                Master Rekanan ↗
              </a>
            </div>
          </div>

          <div className="rounded-xl bg-background/60 border border-border/60 px-3.5 py-2 text-[11px] text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
            <span>Fasilitas: <strong className="text-foreground">N/A</strong></span>
            <span>Dokumen: <strong className="text-foreground">PaymentProof</strong> ({record.sp2dNumber || "-"})</span>
            <span>Opsi IP: <strong className="text-foreground">Direct</strong></span>
            <span>ID TKU Penerima: <strong className="text-foreground">Otomatis (NPWP + 000000)</strong></span>
          </div>

          <datalist id="bpu-recipient-tins">
            {recipients.map((r) => (
              <option key={r.id} value={r.tin}>
                {r.name}
              </option>
            ))}
          </datalist>
          <datalist id="bpu-recipient-names">
            {recipients.map((r) => (
              <option key={r.id} value={r.name}>
                {r.tin}
              </option>
            ))}
          </datalist>

          <div className="flex flex-col gap-3">
            {lines.map((line, index) => {
              const lineTax = calculateBpuTax(Number(line.taxBase || 0), Number(line.rate || 0));
              return (
                <div
                  key={line.clientId}
                  className="rounded-2xl border border-border bg-muted/25 p-4 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                      Baris BPU #{index + 1} · Pajak terhitung: Rp{money.format(lineTax)}
                    </span>
                    {lines.length > 1 && canManage && (
                      <button
                        type="button"
                        onClick={() => setLines((prev) => prev.filter((_, i) => i !== index))}
                        className="text-rose-500 hover:bg-rose-500/10 p-1.5 rounded-lg"
                        title="Hapus baris"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold uppercase text-muted-foreground">
                        NPWP / NIK (16 digit) *
                      </label>
                      <input
                        list="bpu-recipient-tins"
                        value={line.tin}
                        onChange={(e) => handleChooseRecipient(index, e.target.value, "tin")}
                        disabled={!canManage}
                        placeholder="0000000000000000"
                        className="w-full mt-1 rounded-xl bg-background border border-border px-3 py-2 text-sm font-mono outline-none focus:ring-2 focus:ring-accent"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold uppercase text-muted-foreground">
                        Nama Rekanan *
                      </label>
                      <input
                        list="bpu-recipient-names"
                        value={line.name}
                        onChange={(e) => handleChooseRecipient(index, e.target.value, "name")}
                        disabled={!canManage}
                        placeholder="PT / CV / Nama Rekanan"
                        className="w-full mt-1 rounded-xl bg-background border border-border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div className="md:col-span-2">
                      <label className="text-[11px] font-bold uppercase text-muted-foreground">
                        Kode Objek Pajak *
                      </label>
                      <select
                        value={line.taxObjectCode}
                        onChange={(e) => handleSelectTaxObject(index, e.target.value)}
                        disabled={!canManage}
                        className="w-full mt-1 rounded-xl bg-background border border-border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent"
                      >
                        {taxOptions.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.code} ({opt.rate}%) — {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold uppercase text-muted-foreground">
                        DPP / TaxBase (Rp) *
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={formatNumericInput(line.taxBase)}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((item, i) =>
                              i === index ? { ...item, taxBase: e.target.value.replace(/\D/g, "") } : item,
                            ),
                          )
                        }
                        disabled={!canManage}
                        className="w-full mt-1 rounded-xl bg-background border border-border px-3 py-2 text-sm font-mono outline-none focus:ring-2 focus:ring-accent"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold uppercase text-muted-foreground">
                        Tarif / Rate (%) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        value={line.rate}
                        onChange={(e) => {
                          const nextRateStr = e.target.value;
                          const nextRate = Number(nextRateStr);
                          setLines((prev) =>
                            prev.map((item, i) => {
                              if (i !== index) return item;
                              const autoBase =
                                prev.length === 1 && Number.isFinite(nextRate) && nextRate > 0
                                  ? String(calculateBpuTaxBase(record.deductionAmount, nextRate))
                                  : item.taxBase;
                              return { ...item, rate: nextRateStr, taxBase: autoBase };
                            }),
                          );
                        }}
                        disabled={!canManage}
                        className="w-full mt-1 rounded-xl bg-background border border-border px-3 py-2 text-sm font-mono outline-none focus:ring-2 focus:ring-accent"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {canManage && (
            <button
              type="button"
              onClick={() => setLines((prev) => [...prev, createEmptyBpuLine(record)])}
              className="self-start text-accent text-sm font-bold flex items-center gap-2 hover:underline"
            >
              <Plus size={16} /> Tambah baris rekanan
            </button>
          )}

          <div
            className={`rounded-2xl p-4 flex items-center justify-between gap-4 text-sm font-bold ${
              isBalanced
                ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                : "bg-amber-500/10 text-amber-600 border border-amber-500/20"
            }`}
          >
            <div className="flex items-center gap-2">
              {isBalanced ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
              <span>
                Total kalkulasi Rp{money.format(totalCalculatedTax)} / potongan SPM Rp
                {money.format(record.deductionAmount)}
              </span>
            </div>
            <span className="text-xs uppercase">{isBalanced ? "Sesuai" : "Selisih"}</span>
          </div>

          {canManage && (
            <div>
              <label className="text-xs font-bold uppercase text-muted-foreground">
                Catatan Issue (opsional)
              </label>
              <textarea
                value={issueNotes}
                onChange={(e) => setIssueNotes(e.target.value)}
                className="w-full mt-1 rounded-xl bg-muted p-3 text-sm outline-none focus:ring-2 focus:ring-accent"
                placeholder="Wajib diisi bila menandai ISSUES"
                rows={2}
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-border">
            {canManage && batch && (
              <button
                type="button"
                onClick={handleMarkIssue}
                disabled={saving}
                className="px-4 py-2.5 rounded-xl bg-amber-500/10 text-amber-600 font-bold text-sm hover:bg-amber-500/20"
              >
                <AlertCircle size={15} className="inline mr-1.5" />
                Tandai Issues
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadXml}
              disabled={!isXmlReady || downloading}
              title={
                isXmlReady
                  ? "Unduh XML BPU Coretax"
                  : "Simpan rincian yang sesuai potongan terlebih dahulu"
              }
              className="px-4 py-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 font-bold text-sm hover:bg-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {downloading ? (
                <Loader2 size={15} className="inline mr-1.5 animate-spin" />
              ) : (
                <Download size={15} className="inline mr-1.5" />
              )}
              Download XML
            </button>
            {canManage && (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="premium-button px-5 py-2.5 text-sm flex items-center gap-2"
              >
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                Simpan Rincian BPU
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );

  if (embedded) {
    return (
      <div className="rounded-2xl border border-accent/10 bg-accent/5 p-4 flex flex-col gap-3">
        {content}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-110 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
      <div className="glass-card w-full max-w-5xl max-h-[92vh] overflow-y-auto p-6 md:p-8 shadow-2xl border-border">
        {content}
      </div>
    </div>
  );
}
