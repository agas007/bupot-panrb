"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Building2, CheckCircle2, Download, FileSpreadsheet, Loader2, Plus, Save, Search, Trash2, Upload } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { BPU_TAX_OBJECTS } from "@/lib/bpu";

type BpuRecipientRow = {
  id: number;
  tin: string;
  name: string;
  tkuId: string | null;
  defaultTaxObjectCode: string | null;
  _count?: { withholdings: number };
};

type TemplateSummary = {
  vendorCount: number;
  transactionCount: number;
};

type ImportRowPreview = {
  rowNumber: number;
  vendorName: string;
  rawNpwp: string;
  rawNikNitku: string;
  npwp: string;
  tkuId: string | null;
  status: "VALID" | "INVALID" | "SKIPPED" | "DUPLICATE";
  message?: string;
  matchingTransactionCount?: number;
};

type ImportReport = {
  fileName: string;
  totalRows: number;
  validCount: number;
  invalidCount: number;
  skippedCount: number;
  duplicateCount: number;
  matchedTransactionCount: number;
  savedVendorCount: number;
  updatedTransactionCount: number;
  previewOnly: boolean;
  rows: ImportRowPreview[];
};

export default function MasterRekananBpuPage() {
  const { getAuthHeaders, isLoading: authLoading } = useAuth();
  const [rows, setRows] = useState<BpuRecipientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  const [newTin, setNewTin] = useState("");
  const [newName, setNewName] = useState("");
  const [newTkuId, setNewTkuId] = useState("");
  const [newCode, setNewCode] = useState("24-104-65");

  const [templateSummary, setTemplateSummary] = useState<TemplateSummary | null>(null);
  const [exportingFormat, setExportingFormat] = useState<"xlsx" | "csv" | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importReport, setImportReport] = useState<ImportReport | null>(null);
  const [importSuccess, setImportSuccess] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadTemplateSummary = useCallback(async () => {
    try {
      const res = await fetch("/api/bpu/recipients/template?summary=1", { headers: getAuthHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      setTemplateSummary({
        vendorCount: Number(data.vendorCount || 0),
        transactionCount: Number(data.transactionCount || 0),
      });
    } catch {
      // Ignore summary fetch error on initial load
    }
  }, [getAuthHeaders]);

  const loadRows = useCallback(async (search = "") => {
    setLoading(true);
    setError("");
    try {
      const url = search.trim()
        ? `/api/bpu/recipients?q=${encodeURIComponent(search.trim())}`
        : "/api/bpu/recipients";
      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat master rekanan BPU");
      setRows(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat master rekanan BPU");
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    if (!authLoading) {
      void loadRows();
      void loadTemplateSummary();
    }
  }, [authLoading, loadRows, loadTemplateSummary]);

  const handleExportTemplate = async (format: "xlsx" | "csv") => {
    setExportingFormat(format);
    setError("");
    try {
      const res = await fetch(`/api/bpu/recipients/template?format=${format}`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Gagal mengekspor template NPWP");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `Template_NPWP_Rekanan_PPh22_23.${format}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengekspor template NPWP");
    } finally {
      setExportingFormat(null);
    }
  };

  const runImportRequest = async (file: File, previewOnly: boolean) => {
    setImportBusy(true);
    setError("");
    setImportSuccess("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(
        `/api/bpu/recipients/import${previewOnly ? "?preview=true" : ""}`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: formData,
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memproses file template NPWP");
      setImportReport(data);
      if (!previewOnly) {
        setImportSuccess(
          `${data.savedVendorCount} rekanan disimpan ke Master Rekanan dan ${data.updatedTransactionCount} transaksi PPh 22 & 23 yang kosong berhasil diperbarui.`,
        );
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        await Promise.all([loadRows(query), loadTemplateSummary()]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memproses file template NPWP");
    } finally {
      setImportBusy(false);
    }
  };

  const handleSelectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    setImportReport(null);
    setImportSuccess("");
    if (file) {
      await runImportRequest(file, true);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError("");
    try {
      const res = await fetch("/api/bpu/recipients", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          tin: newTin,
          name: newName,
          tkuId: newTkuId || (newTin ? `${newTin.replace(/\D/g, "")}000000` : ""),
          defaultTaxObjectCode: newCode || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menambah rekanan BPU");
      setNewTin("");
      setNewName("");
      setNewTkuId("");
      await loadRows(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menambah rekanan BPU");
    } finally {
      setCreating(false);
    }
  };

  const handleUpdate = async (row: BpuRecipientRow) => {
    setBusyId(row.id);
    setError("");
    try {
      const res = await fetch("/api/bpu/recipients", {
        method: "PATCH",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          id: row.id,
          tin: row.tin,
          name: row.name,
          tkuId: row.tkuId || `${row.tin}000000`,
          defaultTaxObjectCode: row.defaultTaxObjectCode || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan perubahan");
      await loadRows(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan perubahan");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: number) => {
    setBusyId(id);
    setError("");
    try {
      const res = await fetch(`/api/bpu/recipients?id=${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus rekanan");
      await loadRows(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus rekanan");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6 pb-16">
      <header className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-accent/10 text-accent flex items-center justify-center">
            <Building2 size={20} />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight">Master Rekanan BPU (PPh 22, 23 & 4(2))</h1>
            <p className="text-sm text-muted-foreground">
              Simpan NPWP/NIK 16 digit dan default kode objek pajak rekanan agar ekspor XML BPU bisa diproses otomatis.
            </p>
          </div>
        </div>
      </header>

      {error && (
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-500 font-medium">
          {error}
        </div>
      )}

      {importSuccess && (
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 font-medium flex items-center gap-2">
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{importSuccess}</span>
        </div>
      )}

      <section className="glass-card p-5 flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold">Export & Upload Template NPWP Rekanan (PPh 22 & 23)</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Unduh daftar unik vendor/CV dari transaksi PPh 22 & 23 yang NPWP-nya masih kosong (nama 100% sama persis dengan Bupot), isi NPWP 15/16 digit, lalu unggah kembali untuk menyimpan ke Master Rekanan dan mengisi transaksi yang masih kosong secara otomatis.
              </p>
              {templateSummary && (
                <p className="text-xs font-semibold text-accent mt-1.5">
                  Saat ini: {templateSummary.vendorCount} vendor/CV unik ({templateSummary.transactionCount} transaksi PPh 22 & 23) belum memiliki NPWP.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExportTemplate("xlsx")}
              className="px-3.5 py-2 rounded-xl bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 text-xs font-bold flex items-center gap-1.5"
            >
              {exportingFormat === "xlsx" ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              Export Excel (.xlsx)
            </button>
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExportTemplate("csv")}
              className="px-3.5 py-2 rounded-xl bg-muted hover:bg-muted/80 text-xs font-bold flex items-center gap-1.5"
            >
              {exportingFormat === "csv" ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              Export CSV
            </button>
            <label className="premium-button px-3.5 py-2 text-xs flex items-center gap-1.5 cursor-pointer">
              {importBusy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
              Upload Template
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => void handleSelectFile(e)}
                className="hidden"
                disabled={importBusy}
              />
            </label>
          </div>
        </div>

        {importReport && (
          <div className="border-t border-border pt-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="px-2.5 py-1 rounded-lg bg-muted">File: {importReport.fileName}</span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600">
                  Valid: {importReport.validCount}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-500">
                  Tidak Valid: {importReport.invalidCount}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-600">
                  Dilewati (kosong): {importReport.skippedCount}
                </span>
                {importReport.duplicateCount > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-600">
                    Duplikat: {importReport.duplicateCount}
                  </span>
                )}
                <span className="px-2.5 py-1 rounded-lg bg-accent/10 text-accent">
                  Transaksi PPh 22 & 23 cocok: {importReport.matchedTransactionCount}
                </span>
              </div>

              {importReport.previewOnly && selectedFile && (
                <button
                  type="button"
                  disabled={importBusy || importReport.validCount === 0}
                  onClick={() => void runImportRequest(selectedFile, false)}
                  className="premium-button px-4 py-2 text-xs flex items-center gap-1.5 disabled:opacity-40"
                >
                  {importBusy ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                  Simpan & Auto-Backfill ({importReport.validCount} vendor)
                </button>
              )}
            </div>

            <div className="max-h-72 overflow-auto rounded-xl border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/60 text-muted-foreground uppercase">
                  <tr>
                    <th className="px-3 py-2">Baris</th>
                    <th className="px-3 py-2">Nama Rekanan (Bupot)</th>
                    <th className="px-3 py-2">NPWP</th>
                    <th className="px-3 py-2 text-right">Transaksi Kosong</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {importReport.rows.map((row) => (
                    <tr key={`${row.rowNumber}-${row.vendorName}`}>
                      <td className="px-3 py-2 font-mono">{row.rowNumber}</td>
                      <td className="px-3 py-2 font-medium">{row.vendorName || "-"}</td>
                      <td className="px-3 py-2 font-mono">{row.npwp || row.rawNpwp || "-"}</td>
                      <td className="px-3 py-2 text-right font-mono">
                        {row.matchingTransactionCount ?? 0}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md font-bold ${
                            row.status === "VALID"
                              ? "bg-emerald-500/10 text-emerald-600"
                              : row.status === "INVALID"
                                ? "bg-rose-500/10 text-rose-500"
                                : "bg-amber-500/10 text-amber-600"
                          }`}
                        >
                          {row.status}
                        </span>
                        {row.message && (
                          <span className="ml-2 text-muted-foreground">{row.message}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <form onSubmit={handleCreate} className="glass-card p-5 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
        <div>
          <label className="text-xs font-bold uppercase text-muted-foreground">NPWP / NIK (15/16 digit)</label>
          <input
            value={newTin}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 16);
              setNewTin(digits);
              if (digits.length === 16 && !newTkuId) setNewTkuId(`${digits}000000`);
            }}
            placeholder="0000000000000000"
            className="w-full mt-1 rounded-xl bg-muted px-3 py-2.5 text-sm font-mono outline-none focus:ring-2 focus:ring-accent"
            required
          />
        </div>
        <div>
          <label className="text-xs font-bold uppercase text-muted-foreground">Nama Rekanan</label>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="PT Contoh Sejahtera"
            className="w-full mt-1 rounded-xl bg-muted px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-accent"
            required
          />
        </div>
        <div>
          <label className="text-xs font-bold uppercase text-muted-foreground">ID TKU (22 digit)</label>
          <input
            value={newTkuId}
            onChange={(e) => setNewTkuId(e.target.value.replace(/\D/g, "").slice(0, 22))}
            placeholder="NPWP + 000000"
            className="w-full mt-1 rounded-xl bg-muted px-3 py-2.5 text-sm font-mono outline-none focus:ring-2 focus:ring-accent"
          />
        </div>
        <div>
          <label className="text-xs font-bold uppercase text-muted-foreground">Default Objek Pajak</label>
          <select
            value={newCode}
            onChange={(e) => setNewCode(e.target.value)}
            className="w-full mt-1 rounded-xl bg-muted px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-accent"
          >
            {BPU_TAX_OBJECTS.map((obj) => (
              <option key={obj.code} value={obj.code}>
                {obj.code} ({obj.rate}%) — {obj.label}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" disabled={creating} className="premium-button px-4 py-2.5 text-sm flex items-center justify-center gap-2">
          {creating ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
          Tambah Rekanan
        </button>
      </form>

      <div className="glass-card p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-md">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void loadRows(query);
              }}
              placeholder="Cari NPWP atau nama rekanan..."
              className="w-full rounded-xl bg-muted pl-10 pr-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadRows(query)}
            className="px-4 py-2.5 rounded-xl bg-accent/10 text-accent text-sm font-bold hover:bg-accent/20"
          >
            Cari
          </button>
        </div>

        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 size={16} className="animate-spin" /> Memuat data...
          </div>
        ) : rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            Belum ada data rekanan BPU.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {rows.map((row) => (
              <div key={row.id} className="py-3 grid grid-cols-1 md:grid-cols-[1.1fr_1.4fr_1.2fr_1.5fr_auto] gap-3 items-center">
                <input
                  value={row.tin}
                  onChange={(e) =>
                    setRows((prev) =>
                      prev.map((item) =>
                        item.id === row.id ? { ...item, tin: e.target.value.replace(/\D/g, "").slice(0, 16) } : item,
                      ),
                    )
                  }
                  className="rounded-xl bg-muted px-3 py-2 text-xs font-mono outline-none"
                />
                <input
                  value={row.name}
                  onChange={(e) =>
                    setRows((prev) => prev.map((item) => (item.id === row.id ? { ...item, name: e.target.value } : item)))
                  }
                  className="rounded-xl bg-muted px-3 py-2 text-sm font-semibold outline-none"
                />
                <input
                  value={row.tkuId || ""}
                  onChange={(e) =>
                    setRows((prev) =>
                      prev.map((item) =>
                        item.id === row.id ? { ...item, tkuId: e.target.value.replace(/\D/g, "").slice(0, 22) } : item,
                      ),
                    )
                  }
                  placeholder="ID TKU"
                  className="rounded-xl bg-muted px-3 py-2 text-xs font-mono outline-none"
                />
                <select
                  value={row.defaultTaxObjectCode || ""}
                  onChange={(e) =>
                    setRows((prev) =>
                      prev.map((item) =>
                        item.id === row.id ? { ...item, defaultTaxObjectCode: e.target.value } : item,
                      ),
                    )
                  }
                  className="rounded-xl bg-muted px-3 py-2 text-xs outline-none"
                >
                  <option value="">-- Pilih default --</option>
                  {BPU_TAX_OBJECTS.map((obj) => (
                    <option key={obj.code} value={obj.code}>
                      {obj.code} ({obj.rate}%) — {obj.label}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyId === row.id}
                    onClick={() => void handleUpdate(row)}
                    className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20"
                    title="Simpan"
                  >
                    <Save size={15} />
                  </button>
                  <button
                    type="button"
                    disabled={busyId === row.id || (row._count?.withholdings ?? 0) > 0}
                    onClick={() => void handleDelete(row.id)}
                    className="p-2 rounded-xl bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 disabled:opacity-30"
                    title="Hapus"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
