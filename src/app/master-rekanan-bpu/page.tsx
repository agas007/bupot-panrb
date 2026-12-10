"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, Loader2, Plus, Search, Trash2, Save } from "lucide-react";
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
    if (!authLoading) void loadRows();
  }, [authLoading, loadRows]);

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

      <form onSubmit={handleCreate} className="glass-card p-5 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
        <div>
          <label className="text-xs font-bold uppercase text-muted-foreground">NPWP / NIK (16 digit)</label>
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
