import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CalendarPlus,
  FileDown,
  FileText,
  Loader2,
  PackagePlus,
  Pill,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  buatBulanBaruApi,
  listMasterApi,
  listStokApi,
  simpanBatchApi,
  tambahObatApi,
} from "../api";
import type { MasterObat, StokBatch, StokFilter, UserInfo } from "../types";
import {
  computeEdMetaFromDate,
  getBatchRowKey,
  getEdStyle,
  groupStokByObat,
  hitungPakai,
  NAMA_BULAN,
  normalizeDateInput,
  toNumber,
} from "../utils/format";
import { EdBadge } from "./EdBadge";
import { Spinner } from "./Spinner";
import { StokObatLaporan } from "./StokObatLaporan";
import {
  generateLaporanStokPdf,
  type GeneratedPdfResult,
} from "../utils/pdfLaporan";
import {
  BuatBulanModal,
  TambahBatchMasterModal,
  TambahObatModal,
} from "./StokObatModals";

interface StokObatViewProps {
  token: string;
  user: UserInfo;
  bulan: number;
  tahun: number;
  initialFilter: StokFilter;
  onChangePeriod: (bulan: number, tahun: number) => void;
  onToast: (type: "success" | "error", text: string) => void;
}

type EditableRow = StokBatch & {
  rowKey: string;
  dirty?: boolean;
  dateEdited?: boolean;
};

const YEARS = [2025, 2026, 2027, 2028, 2029, 2030];

const FILTER_TABS: { id: StokFilter; label: string }[] = [
  { id: "semua", label: "Semua" },
  { id: "stok_habis", label: "Stok Habis" },
  { id: "stok_menipis", label: "Stok Menipis" },
  { id: "hampir_ed", label: "Hampir ED" },
  { id: "sudah_ed", label: "Sudah ED" },
];

export function StokObatView({
  token,
  user,
  bulan,
  tahun,
  initialFilter,
  onChangePeriod,
  onToast,
}: StokObatViewProps) {
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [masterList, setMasterList] = useState<MasterObat[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savingKeys, setSavingKeys] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<StokFilter>(initialFilter);
  const [search, setSearch] = useState("");
  const [openTambahObat, setOpenTambahObat] = useState(false);
  const [openBuatBulan, setOpenBuatBulan] = useState(false);
  const [openBatchMaster, setOpenBatchMaster] = useState(false);
  const [viewMode, setViewMode] = useState<"input" | "laporan">("input");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfReady, setPdfReady] = useState<GeneratedPdfResult | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const draftCounterRef = useRef(1);

  useEffect(() => {
    return () => {
      if (pdfReady?.url) URL.revokeObjectURL(pdfReady.url);
    };
  }, [pdfReady]);

  useEffect(() => {
    setPdfReady(null);
    setPdfError(null);
  }, [bulan, tahun]);

  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  const toEditableRows = useCallback((items: StokBatch[]): EditableRow[] => {
    return items.map((item, idx) => ({
      ...item,
      tanggal_ed: normalizeDateInput(item.tanggal_ed),
      no_batch: item.no_batch ?? "",
      keterangan: item.keterangan ?? "",
      awal: item.awal ?? 0,
      masuk: item.masuk ?? 0,
      sisa_fisik:
        item.sisa_fisik === null || item.sisa_fisik === undefined
          ? ""
          : item.sisa_fisik,
      kembali: item.kembali ?? 0,
      jml_ed_keluar: item.jml_ed_keluar ?? 0,
      rowKey: getBatchRowKey(item, idx),
      dirty: false,
      dateEdited: false,
      isNew: !item.id_batch,
    }));
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [stokRes, masterRes] = await Promise.allSettled([
      listStokApi(token, bulan, tahun),
      listMasterApi(token),
    ]);

    if (stokRes.status === "fulfilled") {
      const list = Array.isArray(stokRes.value) ? stokRes.value : [];
      setRows(toEditableRows(list));
    } else {
      setRows([]);
      const msg =
        stokRes.reason instanceof Error
          ? stokRes.reason.message
          : "Gagal memuat data stok obat.";
      setError(msg);
      onToast("error", msg);
    }

    if (masterRes.status === "fulfilled") {
      setMasterList(Array.isArray(masterRes.value) ? masterRes.value : []);
    }

    setLoading(false);
  }, [token, bulan, tahun, toEditableRows, onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const updateField = (
    rowKey: string,
    field: keyof StokBatch,
    value: string
  ) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey) return row;
        const updated: EditableRow = {
          ...row,
          [field]: value,
          dirty: true,
        };
        if (field === "tanggal_ed") {
          const meta = computeEdMetaFromDate(value);
          updated.ed_level = meta.ed_level;
          updated.ed_sisa_hari = meta.ed_sisa_hari;
          updated.dateEdited = true;
        }
        return updated;
      })
    );
  };

  const addBatchToGroup = (id_obat: string, nama_obat: string, satuan: string) => {
    const seq = draftCounterRef.current++;
    const newRow: EditableRow = {
      rowKey: `draft-${seq}-${id_obat}`,
      id_batch: "",
      id_obat,
      nama_obat,
      satuan,
      no_batch: "",
      tanggal_ed: "",
      awal: 0,
      masuk: 0,
      sisa_fisik: "",
      kembali: 0,
      jml_ed_keluar: 0,
      pakai: "",
      keterangan: "",
      ed_level: "aman",
      ed_sisa_hari: null,
      isNew: true,
      dirty: true,
    };
    setRows((prev) => [...prev, newRow]);
    setFilter("semua");
    onToast("success", `Baris batch baru ditambahkan untuk ${nama_obat}. Isi data lalu tekan Simpan.`);
  };

  const removeDraftRow = (rowKey: string) => {
    setRows((prev) => prev.filter((r) => r.rowKey !== rowKey));
  };

  const handleSaveRow = async (row: EditableRow) => {
    const calc = hitungPakai(
      row.awal,
      row.masuk,
      row.sisa_fisik,
      row.kembali,
      row.jml_ed_keluar
    );

    if (calc.isNegative) {
      onToast(
        "error",
        "Sisa melebihi total, cek hitungan sebelum menyimpan."
      );
      return;
    }

    if (!row.id_obat) {
      onToast("error", "ID obat tidak ditemukan pada baris ini.");
      return;
    }

    if (row.isNew && !row.no_batch.trim()) {
      onToast("error", "Mohon isi No. Batch untuk batch baru.");
      return;
    }

    setSavingKeys((prev) => ({ ...prev, [row.rowKey]: true }));
    try {
      await simpanBatchApi(token, {
        id_batch: row.id_batch || "",
        bulan,
        tahun,
        id_obat: row.id_obat,
        no_batch: row.no_batch.trim(),
        tanggal_ed: normalizeDateInput(row.tanggal_ed),
        awal: toNumber(row.awal),
        masuk: toNumber(row.masuk),
        sisa_fisik:
          row.sisa_fisik === "" || row.sisa_fisik === null || row.sisa_fisik === undefined
            ? ""
            : toNumber(row.sisa_fisik),
        kembali: toNumber(row.kembali),
        jml_ed_keluar: toNumber(row.jml_ed_keluar),
        keterangan: (row.keterangan || "").trim(),
        updated_by: user.username,
      });

      onToast(
        "success",
        `Batch ${row.no_batch || "(baru)"} — ${row.nama_obat} berhasil disimpan.`
      );

      // Refresh stock from backend to receive updated id_batch, ed_level, ed_sisa_hari, and pakai
      const fresh = await listStokApi(token, bulan, tahun);
      setRows(toEditableRows(Array.isArray(fresh) ? fresh : []));
    } catch (err) {
      onToast(
        "error",
        err instanceof Error ? err.message : "Gagal menyimpan data batch."
      );
    } finally {
      setSavingKeys((prev) => {
        const next = { ...prev };
        delete next[row.rowKey];
        return next;
      });
    }
  };

  const handleTambahObat = async (payload: {
    nama_obat: string;
    satuan: string;
    keterangan: string;
  }) => {
    await tambahObatApi(token, payload);
    onToast("success", `Obat "${payload.nama_obat}" berhasil ditambahkan.`);
    await loadData();
  };

  const handleBuatBulan = async (targetBulan: number, targetTahun: number) => {
    await buatBulanBaruApi(token, targetBulan, targetTahun);
    onToast(
      "success",
      `Periode ${NAMA_BULAN[targetBulan - 1]} ${targetTahun} berhasil dibuat.`
    );
    onChangePeriod(targetBulan, targetTahun);
  };

  const allGroups = useMemo(() => groupStokByObat(rows), [rows]);

  const counts = useMemo(() => {
    return {
      semua: allGroups.length,
      stok_habis: allGroups.filter((g) => g.isStokHabis).length,
      stok_menipis: allGroups.filter((g) => g.isStokMenipis).length,
      hampir_ed: allGroups.filter((g) => g.hasHampirEd).length,
      sudah_ed: allGroups.filter((g) => g.hasSudahEd).length,
    };
  }, [allGroups]);

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allGroups
      .filter((group) => {
        if (filter === "stok_habis" && !group.isStokHabis) return false;
        if (filter === "stok_menipis" && !group.isStokMenipis) return false;
        if (filter === "hampir_ed" && !group.hasHampirEd) return false;
        if (filter === "sudah_ed" && !group.hasSudahEd) return false;
        if (!q) return true;
        const matchName = group.nama_obat.toLowerCase().includes(q);
        const matchBatch = group.batches.some((b) =>
          String(b.no_batch || "").toLowerCase().includes(q)
        );
        return matchName || matchBatch;
      })
      .map((group) => {
        // When filtering by ED, only show matching batches so officers spot them immediately
        if (filter === "hampir_ed") {
          return {
            ...group,
            batches: group.batches.filter((b) => b.ed_level === "hampir_ed"),
          };
        }
        if (filter === "sudah_ed") {
          return {
            ...group,
            batches: group.batches.filter((b) => b.ed_level === "sudah_ed"),
          };
        }
        return group;
      });
  }, [allGroups, filter, search]);

  const periodeLabel = `${NAMA_BULAN[bulan - 1] ?? bulan} ${tahun}`;

  return (
    <div className="space-y-5">
      {/* Header & Main Actions */}
      <div className="rounded-2xl border border-[#E5DDD0] bg-white p-5 sm:p-6 print:hidden">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#12332D] sm:text-3xl">
              Stok Obat
            </h1>
            <p className="mt-1 text-sm text-[#546B66]">
              Periode <strong>{periodeLabel}</strong> · Input kolom{" "}
              <strong className="text-[#0D7A6E]">Sisa Fisik</strong> hasil hitung di rak,
              kolom Pakai dihitung otomatis.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Pilih bulan"
              value={bulan}
              onChange={(e) => onChangePeriod(Number(e.target.value), tahun)}
              className="min-h-[44px] rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3.5 text-sm font-semibold text-[#162E2A] focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
            >
              {NAMA_BULAN.map((nama, idx) => (
                <option key={nama} value={idx + 1}>
                  {nama}
                </option>
              ))}
            </select>

            <select
              aria-label="Pilih tahun"
              value={tahun}
              onChange={(e) => onChangePeriod(bulan, Number(e.target.value))}
              className="min-h-[44px] rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3.5 font-mono text-sm font-semibold text-[#162E2A] tabular-nums focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
            >
              {YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-4 text-sm font-semibold text-[#12332D] transition-colors hover:bg-[#F2EDE3] disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              <span>Muat Ulang</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={loading}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#BBE2D8] bg-[#E6F5F1] px-4 text-sm font-semibold text-[#0A6258] transition-colors hover:bg-[#D5EFE8] disabled:opacity-60 whitespace-nowrap"
            >
              <Printer className="h-4 w-4" />
              <span>Cetak Laporan</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                setPdfError(null);
                const savedRows = rows.filter((r) => !r.isNew);
                if (savedRows.length === 0) {
                  const msg = "Tidak ada data bulan ini";
                  setPdfError(msg);
                  onToast("error", msg);
                  return;
                }
                setPdfBusy(true);
                try {
                  await new Promise((resolve) => window.setTimeout(resolve, 30));
                  const result = generateLaporanStokPdf(rows, bulan, tahun);
                  setPdfReady((prev) => {
                    if (prev?.url && prev.url !== result.url) {
                      URL.revokeObjectURL(prev.url);
                    }
                    return result;
                  });
                  onToast("success", `PDF ${result.filename} siap diunduh.`);
                } catch (err) {
                  const message = err instanceof Error ? err.message : String(err);
                  const fullMsg =
                    message === "Tidak ada data bulan ini"
                      ? message
                      : `Gagal membuat PDF: ${message}`;
                  setPdfError(fullMsg);
                  onToast("error", fullMsg);
                } finally {
                  setPdfBusy(false);
                }
              }}
              disabled={loading || pdfBusy}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#F0C2D3] bg-[#FCE8EF] px-4 text-sm font-semibold text-[#9A2F58] transition-colors hover:bg-[#F9D8E4] disabled:opacity-60 whitespace-nowrap"
            >
              {pdfBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileDown className="h-4 w-4" />
              )}
              <span>{pdfBusy ? "Membuat PDF..." : "Unduh PDF"}</span>
            </button>
          </div>
        </div>

        {pdfError ? (
          <div
            role="alert"
            className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-4 py-3 text-sm font-medium text-[#9E1C2B]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#C62839]" />
              <span>{pdfError}</span>
            </div>
            <button
              type="button"
              onClick={() => setPdfError(null)}
              aria-label="Tutup pesan error PDF"
              className="rounded-lg p-1 hover:bg-[#FFE3E6]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {pdfReady ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#BBE2D8] bg-[#F2FBF8] px-4 py-3 text-sm text-[#0B5A50]">
            <a
              href={pdfReady.url}
              download={pdfReady.filename}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-bold underline decoration-[#0D7A6E] underline-offset-2 hover:text-[#08443D]"
            >
              <FileDown className="h-4 w-4 shrink-0 text-[#0D7A6E]" />
              <span>PDF siap, klik di sini untuk mengunduh</span>
            </a>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-[#2D5E55]">
                {pdfReady.filename}
              </span>
              <button
                type="button"
                onClick={() => setPdfReady(null)}
                aria-label="Tutup tautan unduhan PDF"
                className="rounded-lg p-1 text-[#2D5E55] hover:bg-[#D9EFE9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Action buttons & Mode toggle row */}
        <div className="mt-4 flex flex-col gap-3 border-t border-[#EFEAE0] pt-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setOpenTambahObat(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0D7A6E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#096259] whitespace-nowrap"
            >
              <Pill className="h-4 w-4" />
              <span>Tambah Obat</span>
            </button>

            <button
              type="button"
              onClick={() => setOpenBatchMaster(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#BBE2D8] bg-[#E6F5F1] px-4 text-sm font-semibold text-[#0A6258] transition-colors hover:bg-[#D5EFE8] whitespace-nowrap"
            >
              <PackagePlus className="h-4 w-4" />
              <span>Tambah Batch (Master)</span>
            </button>

            <button
              type="button"
              onClick={() => setOpenBuatBulan(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#F0C2D3] bg-[#FCE8EF] px-4 text-sm font-semibold text-[#9A2F58] transition-colors hover:bg-[#F9D8E4] whitespace-nowrap"
            >
              <CalendarPlus className="h-4 w-4" />
              <span>Buat Bulan Berikutnya</span>
            </button>
          </div>

          <div
            role="group"
            aria-label="Mode tampilan Stok Obat"
            className="inline-flex self-start rounded-xl border border-[#D8D0C2] bg-[#FAF7F2] p-1 lg:self-auto"
          >
            <button
              type="button"
              aria-pressed={viewMode === "input"}
              onClick={() => setViewMode("input")}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                viewMode === "input"
                  ? "bg-white text-[#0A6258] shadow-xs"
                  : "text-[#546B66] hover:text-[#12332D]"
              }`}
            >
              <span>Mode Input</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "laporan"}
              onClick={() => setViewMode("laporan")}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                viewMode === "laporan"
                  ? "bg-[#0D7A6E] text-white shadow-xs"
                  : "text-[#546B66] hover:text-[#12332D]"
              }`}
            >
              <FileText className="h-4 w-4" />
              <span>Mode Laporan</span>
            </button>
          </div>
        </div>
      </div>

      {/* Search & Quick Filter Bar */}
      <div
        className={`flex flex-col gap-3 rounded-2xl border border-[#E5DDD0] bg-white p-4 lg:flex-row lg:items-center lg:justify-between print:hidden ${
          viewMode === "laporan" ? "hidden" : ""
        }`}
      >
        <div className="relative w-full lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7E79]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama obat atau no. batch..."
            aria-label="Cari nama obat"
            className="min-h-[44px] w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] pl-10 pr-4 text-sm text-[#162E2A] placeholder:text-[#8A948F] focus:border-[#0D7A6E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
          />
        </div>

        <div
          role="tablist"
          aria-label="Filter cepat stok obat"
          className="flex flex-wrap items-center gap-1.5"
        >
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            const count = counts[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? tab.id === "sudah_ed"
                      ? "bg-[#7A1020] text-white"
                      : tab.id === "hampir_ed"
                        ? "bg-[#B4233D] text-white"
                        : tab.id === "stok_menipis"
                          ? "bg-[#9A6200] text-white"
                          : tab.id === "stok_habis"
                            ? "bg-[#B4233D] text-white"
                            : "bg-[#0D7A6E] text-white"
                    : "border border-[#E5DDD0] bg-[#FAF7F2] text-[#3D5550] hover:bg-[#F0EAE0]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    active ? "opacity-90" : "text-[#6B7E79]"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Error banner */}
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-4 py-3.5 text-sm text-[#9E1C2B] print:hidden"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#C62839]" />
          <div className="flex-1">
            <p className="font-semibold">Gagal memuat data stok obat</p>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
      ) : null}

      {/* Content */}
      {loading ? (
        <div className="rounded-2xl border border-[#E5DDD0] bg-white py-16 print:hidden">
          <Spinner label={`Memuat data stok ${periodeLabel}...`} size="lg" />
        </div>
      ) : filteredGroups.length === 0 ? (
        <div
          className={`rounded-2xl border border-[#E5DDD0] bg-white px-6 py-14 text-center print:hidden ${
            viewMode === "laporan" ? "hidden" : ""
          }`}
        >
          <p className="text-lg font-bold text-[#12332D]">
            Tidak ada data obat yang cocok
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#546B66]">
            {rows.length === 0
              ? `Belum ada data batch untuk ${periodeLabel}. Anda bisa klik "Buat Bulan Berikutnya", "Tambah Batch (Master)", atau "Tambah Obat".`
              : "Coba ubah filter atau kata kunci pencarian nama obat."}
          </p>
          {filter !== "semua" || search ? (
            <button
              type="button"
              onClick={() => {
                setFilter("semua");
                setSearch("");
              }}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl border border-[#D8D0C2] bg-[#FAF7F2] px-4 text-sm font-semibold text-[#12332D] hover:bg-[#EFEAE0]"
            >
              Tampilkan Semua Obat
            </button>
          ) : null}
        </div>
      ) : (
        <div
          className={`space-y-5 print:hidden ${
            viewMode === "laporan" ? "hidden" : ""
          }`}
        >
          {filteredGroups.map((group) => (
            <section
              key={group.key}
              className="overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white"
            >
              {/* Group header */}
              <div className="flex flex-col gap-3 border-b border-[#EFEAE0] bg-[#FAF7F2] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <h2 className="text-lg font-bold text-[#12332D] sm:text-xl">
                      {group.nama_obat}
                    </h2>
                    {group.satuan ? (
                      <span className="text-sm font-medium text-[#647B76]">
                        · {group.satuan}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-xs text-[#647B76]">
                    {group.batches.length} batch tercatat
                    {group.isStokHabis ? (
                      <span className="ml-2 font-semibold text-[#B4233D]">
                        · Stok Habis
                      </span>
                    ) : group.isStokMenipis ? (
                      <span className="ml-2 font-semibold text-[#9A6200]">
                        · Stok Menipis
                      </span>
                    ) : null}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                  <div className="rounded-xl border border-[#E2DACB] bg-white px-3.5 py-2 text-left sm:text-right">
                    <p className="text-[11px] font-semibold text-[#647B76]">
                      Total Sisa Semua Batch
                    </p>
                    <p
                      className={`font-mono text-2xl font-bold leading-tight tabular-nums ${
                        group.totalSisa <= 0
                          ? "text-[#B4233D]"
                          : "text-[#0D7A6E]"
                      }`}
                    >
                      {group.totalSisa}
                      {group.satuan ? (
                        <span className="ml-1.5 font-sans text-xs font-medium text-[#647B76]">
                          {group.satuan}
                        </span>
                      ) : null}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      addBatchToGroup(
                        group.id_obat,
                        group.nama_obat,
                        group.satuan
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#BBE2D8] bg-[#E6F5F1] px-4 text-sm font-semibold text-[#0A6258] transition-colors hover:bg-[#D5EFE8] whitespace-nowrap"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tambah Batch</span>
                  </button>
                </div>
              </div>

              {/* Desktop Table (lg+) */}
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full text-left text-sm lg:table-fixed lg:min-w-[1120px]">
                  <thead className="border-b border-[#EFEAE0] bg-[#FCFBF8] text-xs font-semibold text-[#546B66]">
                    <tr>
                      <th className="px-4 py-3 min-w-[155px] lg:w-36 lg:min-w-0 lg:px-3">No. Batch</th>
                      <th className="px-3 py-3 min-w-[165px] lg:w-44 lg:min-w-0">Tanggal ED &amp; Status</th>
                      <th className="px-3 py-3 text-right w-20 lg:w-20 lg:min-w-[80px] lg:px-1.5 lg:text-center">Awal</th>
                      <th className="px-2 py-3 text-right w-24 lg:w-20 lg:min-w-[80px] lg:px-1.5 lg:text-center">Masuk</th>
                      <th className="px-2 py-3 text-right w-28 text-[#0D7A6E] lg:w-28 lg:min-w-[112px] lg:px-2 lg:text-center lg:whitespace-nowrap">
                        Sisa Fisik
                      </th>
                      <th className="px-2 py-3 text-right w-24 lg:w-20 lg:min-w-[80px] lg:px-1.5 lg:text-center">Kembali</th>
                      <th className="px-2 py-3 text-right w-24 lg:w-20 lg:min-w-[80px] lg:px-1.5 lg:text-center">ED/Keluar</th>
                      <th className="px-3 py-3 text-right w-24 lg:w-20 lg:min-w-[80px] lg:px-1.5 lg:text-center">Pakai</th>
                      <th className="px-3 py-3 min-w-[160px] lg:w-40 lg:min-w-0">Keterangan</th>
                      <th className="px-4 py-3 text-right w-32 lg:w-32 lg:px-3">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1ECE2]">
                    {group.batches.map((b, idx) => {
                      const row = b as EditableRow;
                      const key = row.rowKey || getBatchRowKey(row, idx);
                      const isFefo =
                        group.fefoBatchKey === getBatchRowKey(row, idx) &&
                        !row.isNew;
                      const calc = hitungPakai(
                        row.awal,
                        row.masuk,
                        row.sisa_fisik,
                        row.kembali,
                        row.jml_ed_keluar
                      );
                      const edStyle = getEdStyle(row.ed_level);
                      const isSaving = Boolean(savingKeys[key]);

                      return (
                        <tr
                          key={key}
                          className={`align-top transition-colors ${
                            calc.isNegative
                              ? "bg-[#FFF1F2]"
                              : row.isNew
                                ? "bg-[#F4FBF9]"
                                : edStyle.rowTint || "hover:bg-[#FCFBF8]"
                          }`}
                        >
                          <td className="px-4 py-3 lg:w-36 lg:px-3">
                            <input
                              type="text"
                              value={row.no_batch}
                              onChange={(e) =>
                                updateField(key, "no_batch", e.target.value)
                              }
                              placeholder="No. Batch"
                              aria-label="No. Batch"
                              className="min-h-[40px] w-full rounded-lg border border-[#D8D0C2] bg-white px-2.5 font-mono text-xs font-medium text-[#162E2A] focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
                            />
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {isFefo ? (
                                <span className="inline-flex items-center rounded-md border border-[#F0C2D3] bg-[#FCE8EF] px-2 py-0.5 text-[11px] font-bold text-[#9A2F58]">
                                  Pakai dulu (FEFO)
                                </span>
                              ) : null}
                              {row.isNew ? (
                                <span className="inline-flex items-center rounded-md border border-[#BBE2D8] bg-[#E6F5F1] px-2 py-0.5 text-[11px] font-semibold text-[#0A6258]">
                                  Batch baru
                                </span>
                              ) : null}
                            </div>
                          </td>

                          <td className="px-3 py-3 lg:w-44">
                            <input
                              type="date"
                              value={normalizeDateInput(row.tanggal_ed)}
                              onChange={(e) =>
                                updateField(key, "tanggal_ed", e.target.value)
                              }
                              aria-label="Tanggal ED"
                              className="min-h-[40px] w-full rounded-lg border border-[#D8D0C2] bg-white px-2.5 font-mono text-xs text-[#162E2A] focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
                            />
                            {row.tanggal_ed ? (
                              <div className="mt-1.5">
                                <EdBadge
                                  level={row.ed_level}
                                  sisaHari={row.ed_sisa_hari}
                                  compact
                                />
                              </div>
                            ) : (
                              <p className="mt-1.5 text-[11px] text-[#8A948F]">
                                Isi tanggal ED
                              </p>
                            )}
                          </td>

                          <td className="px-3 py-4 text-right font-mono text-base font-semibold text-[#4A635E] tabular-nums lg:w-20 lg:min-w-[80px] lg:px-1.5 lg:text-center">
                            {toNumber(row.awal)}
                          </td>

                          <td className="px-2 py-3 lg:w-20 lg:min-w-[80px] lg:px-1.5 lg:text-center">
                            <input
                              type="number"
                              min="0"
                              inputMode="numeric"
                              value={row.masuk}
                              onChange={(e) =>
                                updateField(key, "masuk", e.target.value)
                              }
                              aria-label="Masuk"
                              className="min-h-[40px] w-full rounded-lg border border-[#D8D0C2] bg-white px-2 text-right font-mono text-base font-semibold text-[#162E2A] tabular-nums focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20 lg:mx-auto lg:w-20 lg:min-w-[80px] lg:px-1.5 lg:text-center"
                            />
                          </td>

                          <td className="px-2 py-3 lg:w-28 lg:min-w-[112px] lg:px-2 lg:text-center">
                            <input
                              type="number"
                              min="0"
                              inputMode="numeric"
                              value={row.sisa_fisik}
                              onChange={(e) =>
                                updateField(key, "sisa_fisik", e.target.value)
                              }
                              placeholder="0"
                              aria-label="Sisa Fisik"
                              className={`min-h-[40px] w-full rounded-lg border-2 bg-white px-2 text-right font-mono text-base font-bold tabular-nums focus:outline-none focus:ring-2 lg:mx-auto lg:w-28 lg:min-w-[112px] lg:text-center lg:text-lg lg:font-semibold ${
                                calc.isNegative
                                  ? "border-[#C62839] text-[#B4233D] focus:ring-[#C62839]/25"
                                  : "border-[#0D7A6E] text-[#0D7A6E] focus:ring-[#0D7A6E]/20 lg:border-[#0A6258] lg:ring-1 lg:ring-[#0D7A6E]/15"
                              }`}
                            />
                          </td>

                          <td className="px-2 py-3 lg:w-20 lg:min-w-[80px] lg:px-1.5 lg:text-center">
                            <input
                              type="number"
                              min="0"
                              inputMode="numeric"
                              value={row.kembali}
                              onChange={(e) =>
                                updateField(key, "kembali", e.target.value)
                              }
                              aria-label="Kembali"
                              className="min-h-[40px] w-full rounded-lg border border-[#D8D0C2] bg-white px-2 text-right font-mono text-base text-[#162E2A] tabular-nums focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20 lg:mx-auto lg:w-20 lg:min-w-[80px] lg:px-1.5 lg:text-center"
                            />
                          </td>

                          <td className="px-2 py-3 lg:w-20 lg:min-w-[80px] lg:px-1.5 lg:text-center">
                            <input
                              type="number"
                              min="0"
                              inputMode="numeric"
                              value={row.jml_ed_keluar}
                              onChange={(e) =>
                                updateField(
                                  key,
                                  "jml_ed_keluar",
                                  e.target.value
                                )
                              }
                              aria-label="ED/Keluar"
                              className="min-h-[40px] w-full rounded-lg border border-[#D8D0C2] bg-white px-2 text-right font-mono text-base text-[#162E2A] tabular-nums focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20 lg:mx-auto lg:w-20 lg:min-w-[80px] lg:px-1.5 lg:text-center"
                            />
                          </td>

                          <td className="px-3 py-3 text-right lg:w-20 lg:min-w-[80px] lg:px-1.5 lg:text-center">
                            <p
                              className={`pt-1 font-mono text-lg font-bold tabular-nums ${
                                calc.isNegative
                                  ? "text-[#B4233D]"
                                  : calc.value === null
                                    ? "text-[#8A948F]"
                                    : "text-[#12332D]"
                              }`}
                            >
                              {calc.value === null ? "—" : calc.value}
                            </p>
                            {calc.isNegative ? (
                              <p className="mt-1 flex items-center justify-end gap-1 text-[11px] font-semibold leading-tight text-[#B4233D] lg:justify-center lg:text-center">
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                <span>Sisa melebihi total, cek hitungan</span>
                              </p>
                            ) : null}
                          </td>

                          <td className="px-3 py-3 lg:w-40">
                            <input
                              type="text"
                              value={row.keterangan}
                              onChange={(e) =>
                                updateField(key, "keterangan", e.target.value)
                              }
                              placeholder="Catatan..."
                              aria-label="Keterangan"
                              className="min-h-[40px] w-full rounded-lg border border-[#D8D0C2] bg-white px-2.5 text-xs text-[#162E2A] focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
                            />
                          </td>

                          <td className="px-4 py-3 text-right lg:w-32 lg:px-3">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleSaveRow(row)}
                                disabled={isSaving || calc.isNegative}
                                className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 ${
                                  row.dirty
                                    ? "bg-[#0D7A6E] text-white hover:bg-[#096259]"
                                    : "border border-[#D8D0C2] bg-[#FCFBF8] text-[#162E2A] hover:bg-[#E6F5F1] hover:border-[#0D7A6E] hover:text-[#0A6258]"
                                }`}
                              >
                                {isSaving ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Save className="h-3.5 w-3.5" />
                                )}
                                <span>{isSaving ? "..." : "Simpan"}</span>
                              </button>
                              {row.isNew ? (
                                <button
                                  type="button"
                                  onClick={() => removeDraftRow(key)}
                                  disabled={isSaving}
                                  aria-label="Hapus baris baru"
                                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] text-[#B4233D] hover:bg-[#FFE3E6]"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile & Tablet Card Stack (< lg) */}
              <div className="divide-y divide-[#EAE2D6] lg:hidden">
                {group.batches.map((b, idx) => {
                  const row = b as EditableRow;
                  const key = row.rowKey || getBatchRowKey(row, idx);
                  const isFefo =
                    group.fefoBatchKey === getBatchRowKey(row, idx) &&
                    !row.isNew;
                  const calc = hitungPakai(
                    row.awal,
                    row.masuk,
                    row.sisa_fisik,
                    row.kembali,
                    row.jml_ed_keluar
                  );
                  const edStyle = getEdStyle(row.ed_level);
                  const isSaving = Boolean(savingKeys[key]);

                  return (
                    <div
                      key={key}
                      className={`p-4 sm:p-5 ${
                        calc.isNegative
                          ? "bg-[#FFF1F2]"
                          : row.isNew
                            ? "bg-[#F4FBF9]"
                            : edStyle.rowTint || "bg-white"
                      }`}
                    >
                      {/* Top labels */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {isFefo ? (
                            <span className="inline-flex items-center rounded-md border border-[#F0C2D3] bg-[#FCE8EF] px-2.5 py-1 text-xs font-bold text-[#9A2F58]">
                              Pakai dulu (FEFO)
                            </span>
                          ) : null}
                          {row.isNew ? (
                            <span className="inline-flex items-center rounded-md border border-[#BBE2D8] bg-[#E6F5F1] px-2.5 py-1 text-xs font-semibold text-[#0A6258]">
                              Batch baru
                            </span>
                          ) : null}
                          {row.tanggal_ed ? (
                            <EdBadge
                              level={row.ed_level}
                              sisaHari={row.ed_sisa_hari}
                              compact
                            />
                          ) : null}
                        </div>

                        {row.isNew ? (
                          <button
                            type="button"
                            onClick={() => removeDraftRow(key)}
                            disabled={isSaving}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#F5C2C7] bg-[#FFF5F5] px-2.5 text-xs font-semibold text-[#B4233D]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Hapus</span>
                          </button>
                        ) : null}
                      </div>

                      {/* Batch no & ED */}
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-[#546B66]">
                            No. Batch
                          </label>
                          <input
                            type="text"
                            value={row.no_batch}
                            onChange={(e) =>
                              updateField(key, "no_batch", e.target.value)
                            }
                            placeholder="Contoh: B2601A"
                            className="min-h-[44px] w-full rounded-xl border border-[#D8D0C2] bg-white px-3 font-mono text-sm font-medium text-[#162E2A] focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-[#546B66]">
                            Tanggal ED
                          </label>
                          <input
                            type="date"
                            value={normalizeDateInput(row.tanggal_ed)}
                            onChange={(e) =>
                              updateField(key, "tanggal_ed", e.target.value)
                            }
                            className="min-h-[44px] w-full rounded-xl border border-[#D8D0C2] bg-white px-3 font-mono text-sm text-[#162E2A] focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
                          />
                        </div>
                      </div>

                      {/* Numeric grid */}
                      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                        <div className="rounded-xl border border-[#E8E1D5] bg-[#FAF7F2] px-3 py-2">
                          <span className="block text-[11px] font-semibold text-[#647B76]">
                            Awal (read-only)
                          </span>
                          <span className="mt-0.5 block font-mono text-xl font-bold text-[#3D5550] tabular-nums">
                            {toNumber(row.awal)}
                          </span>
                        </div>

                        <div className="rounded-xl border border-[#E8E1D5] bg-[#FAF7F2] px-3 py-2">
                          <span className="block text-[11px] font-semibold text-[#647B76]">
                            Pakai (otomatis)
                          </span>
                          <span
                            className={`mt-0.5 block font-mono text-xl font-bold tabular-nums ${
                              calc.isNegative
                                ? "text-[#B4233D]"
                                : calc.value === null
                                  ? "text-[#8A948F]"
                                  : "text-[#12332D]"
                            }`}
                          >
                            {calc.value === null ? "—" : calc.value}
                          </span>
                        </div>

                        <div className="col-span-2 sm:col-span-1">
                          <label className="mb-1 block text-xs font-bold text-[#0D7A6E]">
                            Sisa Fisik (hitung di rak)
                          </label>
                          <input
                            type="number"
                            min="0"
                            inputMode="numeric"
                            value={row.sisa_fisik}
                            onChange={(e) =>
                              updateField(key, "sisa_fisik", e.target.value)
                            }
                            placeholder="0"
                            className={`min-h-[48px] w-full rounded-xl border-2 bg-white px-3 text-right font-mono text-2xl font-bold tabular-nums focus:outline-none focus:ring-2 ${
                              calc.isNegative
                                ? "border-[#C62839] text-[#B4233D] focus:ring-[#C62839]/25"
                                : "border-[#0D7A6E] text-[#0D7A6E] focus:ring-[#0D7A6E]/20"
                            }`}
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-[#546B66]">
                            Masuk
                          </label>
                          <input
                            type="number"
                            min="0"
                            inputMode="numeric"
                            value={row.masuk}
                            onChange={(e) =>
                              updateField(key, "masuk", e.target.value)
                            }
                            className="min-h-[44px] w-full rounded-xl border border-[#D8D0C2] bg-white px-3 text-right font-mono text-lg font-semibold text-[#162E2A] tabular-nums focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-[#546B66]">
                            Kembali
                          </label>
                          <input
                            type="number"
                            min="0"
                            inputMode="numeric"
                            value={row.kembali}
                            onChange={(e) =>
                              updateField(key, "kembali", e.target.value)
                            }
                            className="min-h-[44px] w-full rounded-xl border border-[#D8D0C2] bg-white px-3 text-right font-mono text-lg font-semibold text-[#162E2A] tabular-nums focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
                          />
                        </div>

                        <div className="col-span-2 sm:col-span-1">
                          <label className="mb-1 block text-xs font-semibold text-[#546B66]">
                            ED / Keluar
                          </label>
                          <input
                            type="number"
                            min="0"
                            inputMode="numeric"
                            value={row.jml_ed_keluar}
                            onChange={(e) =>
                              updateField(key, "jml_ed_keluar", e.target.value)
                            }
                            className="min-h-[44px] w-full rounded-xl border border-[#D8D0C2] bg-white px-3 text-right font-mono text-lg font-semibold text-[#162E2A] tabular-nums focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
                          />
                        </div>
                      </div>

                      {calc.isNegative ? (
                        <div
                          role="alert"
                          className="mt-3 flex items-center gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFE4E6] px-3.5 py-2.5 text-sm font-bold text-[#B4233D]"
                        >
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          <span>Sisa melebihi total, cek hitungan</span>
                        </div>
                      ) : null}

                      {/* Keterangan & Save */}
                      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
                        <div className="flex-1">
                          <label className="mb-1 block text-xs font-semibold text-[#546B66]">
                            Keterangan
                          </label>
                          <input
                            type="text"
                            value={row.keterangan}
                            onChange={(e) =>
                              updateField(key, "keterangan", e.target.value)
                            }
                            placeholder="Catatan opsional..."
                            className="min-h-[44px] w-full rounded-xl border border-[#D8D0C2] bg-white px-3 text-sm text-[#162E2A] focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleSaveRow(row)}
                          disabled={isSaving || calc.isNegative}
                          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0D7A6E] px-5 text-sm font-bold text-white transition-colors hover:bg-[#096259] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto whitespace-nowrap"
                        >
                          {isSaving ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Save className="h-4 w-4" />
                          )}
                          <span>{isSaving ? "Menyimpan..." : "Simpan"}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Mode Laporan (selalu ada di DOM agar Cetak/PDF bekerja dari kedua mode) */}
      {!loading ? (
        <div className={viewMode === "laporan" ? "block" : "hidden print:block"}>
          <StokObatLaporan rows={rows} bulan={bulan} tahun={tahun} />
        </div>
      ) : null}

      {/* Modals */}
      <TambahObatModal
        open={openTambahObat}
        onClose={() => setOpenTambahObat(false)}
        onSubmit={handleTambahObat}
      />

      <BuatBulanModal
        open={openBuatBulan}
        currentBulan={bulan}
        currentTahun={tahun}
        onClose={() => setOpenBuatBulan(false)}
        onSubmit={handleBuatBulan}
      />

      <TambahBatchMasterModal
        open={openBatchMaster}
        masterList={masterList}
        onClose={() => setOpenBatchMaster(false)}
        onSelect={(obat) =>
          addBatchToGroup(obat.id_obat, obat.nama_obat, obat.satuan)
        }
      />
    </div>
  );
}
