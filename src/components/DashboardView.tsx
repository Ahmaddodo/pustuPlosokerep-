import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  FileDown,
  Loader2,
  Package,
  PackageX,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingDown,
  X,
} from "lucide-react";
import { listStokApi, peringatanEdApi } from "../api";
import type {
  PageId,
  PeringatanEdItem,
  StokBatch,
  StokFilter,
  UserInfo,
} from "../types";
import {
  computeEdMetaFromDate,
  formatRoleLabel,
  formatTanggalID,
  getAccessFlags,
  groupStokByObat,
  LOW_STOCK_THRESHOLD,
  NAMA_BULAN,
  parseEdTime,
  toNumber,
} from "../utils/format";
import {
  generateLaporanStokPdf,
  type GeneratedPdfResult,
} from "../utils/pdfLaporan";
import { EdBadge } from "./EdBadge";
import { LifecycleChips } from "./LifecycleChips";
import { Spinner } from "./Spinner";
import { StokObatLaporan } from "./StokObatLaporan";
import bannerIlp from "../assets/banner-ilp.webp";

interface DashboardViewProps {
  token: string;
  user: UserInfo;
  bulan: number;
  tahun: number;
  onChangePeriod: (bulan: number, tahun: number) => void;
  onNavigateStok: (filter: StokFilter) => void;
  onNavigate: (page: PageId) => void;
  onToast: (type: "success" | "error", text: string) => void;
}

type DashboardTableFilter = "semua" | "stok_habis" | "hampir_ed" | "sudah_ed";

const REPORT_FILTERS: { id: DashboardTableFilter; label: string }[] = [
  { id: "semua", label: "Semua" },
  { id: "stok_habis", label: "Stok Habis" },
  { id: "hampir_ed", label: "Hampir ED" },
  { id: "sudah_ed", label: "Sudah ED" },
];

export function DashboardView({
  token,
  user,
  bulan,
  tahun,
  onChangePeriod,
  onNavigateStok,
  onNavigate,
  onToast,
}: DashboardViewProps) {
  const access = getAccessFlags(user.modul);
  const canViewStok = access.canViewDashboardStok;
  const canInputStok = access.canInputStok;

  const yearOptions = useMemo(() => {
    const nowYear = new Date().getFullYear();
    const set = new Set([2025, 2026, 2027, 2028, 2029, 2030, nowYear, tahun]);
    return Array.from(set).sort((a, b) => a - b);
  }, [tahun]);

  const [stokRows, setStokRows] = useState<StokBatch[]>([]);
  const [edList, setEdList] = useState<PeringatanEdItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorStok, setErrorStok] = useState<string | null>(null);
  const [errorEd, setErrorEd] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tableFilter, setTableFilter] =
    useState<DashboardTableFilter>("semua");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfReady, setPdfReady] = useState<GeneratedPdfResult | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const laporanSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (pdfReady?.url) URL.revokeObjectURL(pdfReady.url);
    };
  }, [pdfReady]);

  useEffect(() => {
    setPdfReady(null);
    setPdfError(null);
  }, [bulan, tahun]);

  const loadData = useCallback(async () => {
    if (!canViewStok) return;
    setLoading(true);
    setErrorStok(null);
    setErrorEd(null);

    const [stokRes, edRes] = await Promise.allSettled([
      listStokApi(token, bulan, tahun),
      peringatanEdApi(token, bulan, tahun),
    ]);

    if (stokRes.status === "fulfilled") {
      setStokRows(Array.isArray(stokRes.value) ? stokRes.value : []);
    } else {
      setStokRows([]);
      setErrorStok(
        stokRes.reason instanceof Error
          ? stokRes.reason.message
          : "Gagal memuat ringkasan stok obat."
      );
    }

    if (edRes.status === "fulfilled") {
      const items = Array.isArray(edRes.value) ? edRes.value : [];
      const sorted = [...items].sort(
        (a, b) => parseEdTime(a.tanggal_ed) - parseEdTime(b.tanggal_ed)
      );
      setEdList(sorted);
    } else {
      setEdList([]);
      setErrorEd(
        edRes.reason instanceof Error
          ? edRes.reason.message
          : "Gagal memuat daftar peringatan ED."
      );
    }

    setLoading(false);
  }, [canViewStok, token, bulan, tahun]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const allGroups = useMemo(() => groupStokByObat(stokRows), [stokRows]);

  const summary = useMemo(() => {
    let hampirEd = 0;
    let sudahEd = 0;
    let totalPakai = 0;

    for (const row of stokRows) {
      if (row.ed_level === "hampir_ed") hampirEd += 1;
      if (row.ed_level === "sudah_ed") sudahEd += 1;
      totalPakai += toNumber(row.pakai);
    }

    return {
      totalJenis: allGroups.length,
      totalBatch: stokRows.length,
      stokHabis: allGroups.filter((g) => g.isStokHabis).length,
      stokMenipis: allGroups.filter((g) => g.isStokMenipis).length,
      hampirEd,
      sudahEd,
      totalPakai,
    };
  }, [allGroups, stokRows]);

  const filterCounts = useMemo(
    () => ({
      semua: allGroups.length,
      stok_habis: allGroups.filter((g) => g.isStokHabis).length,
      hampir_ed: allGroups.filter((g) => g.hasHampirEd).length,
      sudah_ed: allGroups.filter((g) => g.hasSudahEd).length,
    }),
    [allGroups]
  );

  const filteredReportRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const out: StokBatch[] = [];

    for (const group of allGroups) {
      if (tableFilter === "stok_habis" && !group.isStokHabis) continue;
      if (tableFilter === "hampir_ed" && !group.hasHampirEd) continue;
      if (tableFilter === "sudah_ed" && !group.hasSudahEd) continue;

      if (q) {
        const matchName = group.nama_obat.toLowerCase().includes(q);
        const matchBatch = group.batches.some((b) =>
          String(b.no_batch || "").toLowerCase().includes(q)
        );
        if (!matchName && !matchBatch) continue;
      }

      if (tableFilter === "hampir_ed") {
        out.push(...group.batches.filter((b) => b.ed_level === "hampir_ed"));
      } else if (tableFilter === "sudah_ed") {
        out.push(...group.batches.filter((b) => b.ed_level === "sudah_ed"));
      } else {
        out.push(...group.batches);
      }
    }

    return out;
  }, [allGroups, search, tableFilter]);

  const handleDownloadPdf = async () => {
    setPdfError(null);
    if (stokRows.length === 0) {
      const msg = "Tidak ada data bulan ini";
      setPdfError(msg);
      onToast("error", msg);
      return;
    }

    setPdfBusy(true);
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 30));
      const result = generateLaporanStokPdf(stokRows, bulan, tahun);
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
  };

  const handleCardAction = (targetFilter: StokFilter) => {
    if (canInputStok) {
      onNavigateStok(targetFilter);
      return;
    }
    if (
      targetFilter === "stok_habis" ||
      targetFilter === "hampir_ed" ||
      targetFilter === "sudah_ed"
    ) {
      setTableFilter(targetFilter);
    } else {
      setTableFilter("semua");
    }
    laporanSectionRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const periodeLabel = `${NAMA_BULAN[bulan - 1] ?? bulan} ${tahun}`;

  return (
    <div className="space-y-6">
      {/* Banner Header Posyandu ILP (disembunyikan saat cetak) */}
      <section className="overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white print:hidden">
        <div className="h-[120px] w-full overflow-hidden bg-[#EAF6F3] sm:h-[180px] lg:h-[210px]">
          <img
            src={bannerIlp}
            alt="Ilustrasi layanan Posyandu ILP Pustu Plosokerep untuk seluruh siklus hidup"
            className="h-full w-full object-cover object-center"
          />
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <p className="text-sm font-medium text-[#0D7A6E]">
                Selamat datang, {user.nama || user.username}
                <span className="mx-2 text-[#C8BFB0]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#546B66]">{formatRoleLabel(user.role)}</span>
                {user.posyandu_id ? (
                  <>
                    <span className="mx-2 text-[#C8BFB0]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-[#A83B64]">
                      {user.posyandu_id}
                    </span>
                  </>
                ) : null}
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#12332D] sm:text-3xl">
                {canViewStok ? "Dashboard Stok Obat" : "PUSTU PLOSOKEREP"}
              </h1>
              {canViewStok ? (
                <p className="mt-0.5 text-sm text-[#546B66]">
                  PUSTU PLOSOKEREP · Periode <strong>{periodeLabel}</strong>
                </p>
              ) : null}
            </div>

            {canViewStok ? (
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
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => void loadData()}
                  disabled={loading}
                  aria-label="Muat ulang data"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3.5 text-sm font-semibold text-[#12332D] transition-colors hover:bg-[#F2EDE3] disabled:opacity-60 whitespace-nowrap"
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
                  onClick={() => void handleDownloadPdf()}
                  disabled={loading || pdfBusy}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#A83B64] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#8E2F53] disabled:opacity-60 whitespace-nowrap"
                >
                  {pdfBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileDown className="h-4 w-4" />
                  )}
                  <span>{pdfBusy ? "Membuat PDF..." : "Unduh PDF"}</span>
                </button>
              </div>
            ) : null}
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

          <div className="mt-4 border-t border-[#EFEAE0] pt-4">
            <LifecycleChips />
          </div>
        </div>
      </section>

      {canViewStok ? (
        <>
          {errorStok ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-4 py-3.5 text-sm text-[#9E1C2B] print:hidden"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#C62839]" />
              <div className="flex-1">
                <p className="font-semibold">Gagal memuat ringkasan stok</p>
                <p className="mt-0.5">{errorStok}</p>
              </div>
            </div>
          ) : null}

          {/* 6 Summary KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 print:hidden">
            <button
              type="button"
              onClick={() => handleCardAction("semua")}
              className="group flex flex-col justify-between rounded-2xl border border-[#E5DDD0] bg-white p-5 text-left transition-colors hover:border-[#0D7A6E]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#4A635E]">
                  Total Jenis Obat
                </span>
                <Package className="h-5 w-5 shrink-0 text-[#0D7A6E]" />
              </div>
              <div className="mt-4">
                <p className="font-mono text-3xl font-bold tracking-tight text-[#12332D] tabular-nums sm:text-4xl">
                  {loading ? "—" : summary.totalJenis}
                </p>
                <p className="mt-1.5 text-xs text-[#6B7E79] tabular-nums">
                  {loading ? "Memuat data..." : `${summary.totalBatch} batch`}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleCardAction("stok_habis")}
              className="group flex flex-col justify-between rounded-2xl border border-[#E5DDD0] bg-white p-5 text-left transition-colors hover:border-[#B4233D]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#4A635E]">
                  Stok Habis
                </span>
                <PackageX className="h-5 w-5 shrink-0 text-[#B4233D]" />
              </div>
              <div className="mt-4">
                <p className="font-mono text-3xl font-bold tracking-tight text-[#B4233D] tabular-nums sm:text-4xl">
                  {loading ? "—" : summary.stokHabis}
                </p>
                <p className="mt-1.5 text-xs text-[#6B7E79]">
                  Total sisa batch = 0
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleCardAction("stok_menipis")}
              className="group flex flex-col justify-between rounded-2xl border border-[#E5DDD0] bg-white p-5 text-left transition-colors hover:border-[#C27B00]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#4A635E]">
                  Stok Menipis
                </span>
                <TrendingDown className="h-5 w-5 shrink-0 text-[#9A6200]" />
              </div>
              <div className="mt-4">
                <p className="font-mono text-3xl font-bold tracking-tight text-[#9A6200] tabular-nums sm:text-4xl">
                  {loading ? "—" : summary.stokMenipis}
                </p>
                <p className="mt-1.5 text-xs text-[#6B7E79]">
                  Sisa 1 s.d. {LOW_STOCK_THRESHOLD} unit
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleCardAction("hampir_ed")}
              className="group flex flex-col justify-between rounded-2xl border border-[#F2C9D0] bg-[#FFF8F8] p-5 text-left transition-colors hover:border-[#B4233D]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#8C2035]">
                  Hampir ED
                </span>
                <AlertTriangle className="h-5 w-5 shrink-0 text-[#C62839]" />
              </div>
              <div className="mt-4">
                <p className="font-mono text-3xl font-bold tracking-tight text-[#B4233D] tabular-nums sm:text-4xl">
                  {loading ? "—" : summary.hampirEd}
                </p>
                <p className="mt-1.5 text-xs text-[#8C4D59]">
                  Batch ≤ 1 bulan lagi
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleCardAction("sudah_ed")}
              className="group flex flex-col justify-between rounded-2xl border border-[#D8B4BA] bg-[#FDF2F4] p-5 text-left transition-colors hover:border-[#7A1020]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#690D1B]">
                  Sudah ED
                </span>
                <ShieldAlert className="h-5 w-5 shrink-0 text-[#7A1020]" />
              </div>
              <div className="mt-4">
                <p className="font-mono text-3xl font-bold tracking-tight text-[#7A1020] tabular-nums sm:text-4xl">
                  {loading ? "—" : summary.sudahEd}
                </p>
                <p className="mt-1.5 text-xs text-[#7A3540]">
                  Perlu segera dipisahkan
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleCardAction("semua")}
              className="group flex flex-col justify-between rounded-2xl border border-[#BBE2D8] bg-[#F2FBF8] p-5 text-left transition-colors hover:border-[#0D7A6E]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#0B5A50]">
                  Total Pakai
                </span>
                <Activity className="h-5 w-5 shrink-0 text-[#0D7A6E]" />
              </div>
              <div className="mt-4">
                <p className="font-mono text-3xl font-bold tracking-tight text-[#0D7A6E] tabular-nums sm:text-4xl">
                  {loading ? "—" : summary.totalPakai}
                </p>
                <p className="mt-1.5 text-xs text-[#2D5E55]">
                  Bulan {NAMA_BULAN[bulan - 1] ?? bulan}
                </p>
              </div>
            </button>
          </div>

          {/* Panel Peringatan ED Terdekat */}
          <section className="overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white print:hidden">
            <div className="flex flex-col gap-3 border-b border-[#EFEAE0] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex items-center gap-2.5">
                <CalendarClock className="h-5 w-5 shrink-0 text-[#B4233D]" />
                <div>
                  <h2 className="text-lg font-bold text-[#12332D]">
                    Peringatan ED Terdekat
                  </h2>
                  <p className="text-xs text-[#647B76]">
                    Periode {periodeLabel} · Dahulukan batch yang akan kedaluwarsa (FEFO)
                  </p>
                </div>
              </div>
              {canInputStok ? (
                <button
                  type="button"
                  onClick={() => onNavigateStok("hampir_ed")}
                  className="inline-flex min-h-[40px] items-center gap-1.5 self-start rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3.5 text-sm font-semibold text-[#0D7A6E] transition-colors hover:bg-[#E6F5F1] sm:self-auto whitespace-nowrap"
                >
                  <span>Buka Stok Obat</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : null}
            </div>

            {loading ? (
              <div className="py-12">
                <Spinner label="Memuat peringatan kedaluwarsa..." />
              </div>
            ) : errorEd ? (
              <div className="px-5 py-6 sm:px-6">
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-4 py-3 text-sm text-[#9E1C2B]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C62839]" />
                  <span>{errorEd}</span>
                </div>
              </div>
            ) : edList.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="text-base font-semibold text-[#0D6B5F]">
                  Tidak ada batch dalam peringatan ED untuk {periodeLabel}.
                </p>
                <p className="mt-1 text-sm text-[#647B76]">
                  Seluruh batch obat pada periode ini masih dalam kondisi aman atau belum ada data.
                </p>
              </div>
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#EFEAE0] bg-[#FAF7F2] text-xs font-semibold text-[#546B66]">
                      <tr>
                        <th className="px-6 py-3">Nama Obat</th>
                        <th className="px-4 py-3">No. Batch</th>
                        <th className="px-4 py-3">Tanggal ED</th>
                        <th className="px-4 py-3">Status ED</th>
                        <th className="px-6 py-3 text-right">Sisa Batch</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1ECE2]">
                      {edList.map((item, idx) => {
                        const fallback = computeEdMetaFromDate(item.tanggal_ed);
                        const level = item.ed_level || fallback.ed_level;
                        const sisaHari =
                          item.ed_sisa_hari !== undefined &&
                          item.ed_sisa_hari !== null &&
                          item.ed_sisa_hari !== ""
                            ? item.ed_sisa_hari
                            : fallback.ed_sisa_hari;
                        const sisaQty = toNumber(item.sisa_fisik ?? item.sisa);

                        return (
                          <tr
                            key={`${item.id_batch || item.no_batch || item.nama_obat}-${idx}`}
                            className="hover:bg-[#FCFBF8]"
                          >
                            <td className="px-6 py-3.5 font-semibold text-[#12332D]">
                              {item.nama_obat}
                            </td>
                            <td className="px-4 py-3.5 font-mono text-xs text-[#3D5550]">
                              {item.no_batch || "-"}
                            </td>
                            <td className="px-4 py-3.5 font-mono text-xs text-[#162E2A] tabular-nums whitespace-nowrap">
                              {formatTanggalID(item.tanggal_ed)}
                            </td>
                            <td className="px-4 py-3.5">
                              <EdBadge level={level} sisaHari={sisaHari} />
                            </td>
                            <td className="px-6 py-3.5 text-right font-mono text-base font-bold text-[#12332D] tabular-nums whitespace-nowrap">
                              {sisaQty}
                              {item.satuan ? (
                                <span className="ml-1 font-sans text-xs font-medium text-[#647B76]">
                                  {item.satuan}
                                </span>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile card list */}
                <ul className="divide-y divide-[#EFEAE0] md:hidden">
                  {edList.map((item, idx) => {
                    const fallback = computeEdMetaFromDate(item.tanggal_ed);
                    const level = item.ed_level || fallback.ed_level;
                    const sisaHari =
                      item.ed_sisa_hari !== undefined &&
                      item.ed_sisa_hari !== null &&
                      item.ed_sisa_hari !== ""
                        ? item.ed_sisa_hari
                        : fallback.ed_sisa_hari;
                    const sisaQty = toNumber(item.sisa_fisik ?? item.sisa);

                    return (
                      <li
                        key={`${item.id_batch || item.no_batch || item.nama_obat}-${idx}`}
                        className="px-5 py-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-bold text-[#12332D]">
                              {item.nama_obat}
                            </p>
                            <p className="mt-0.5 text-xs text-[#546B66]">
                              Batch{" "}
                              <span className="font-mono font-medium text-[#162E2A]">
                                {item.no_batch || "-"}
                              </span>
                              <span className="mx-1.5" aria-hidden="true">
                                ·
                              </span>
                              ED {formatTanggalID(item.tanggal_ed)}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-mono text-2xl font-bold leading-none text-[#12332D] tabular-nums">
                              {sisaQty}
                            </p>
                            {item.satuan ? (
                              <p className="mt-0.5 text-xs text-[#647B76]">
                                {item.satuan}
                              </p>
                            ) : null}
                          </div>
                        </div>
                        <div className="mt-2.5">
                          <EdBadge level={level} sisaHari={sisaHari} compact />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>

          {/* Pencarian & Filter untuk Tabel Laporan Stok Obat */}
          <div
            ref={laporanSectionRef}
            className="flex flex-col gap-3 rounded-2xl border border-[#E5DDD0] bg-white p-4 lg:flex-row lg:items-center lg:justify-between print:hidden"
          >
            <div className="relative w-full lg:max-w-sm">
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
              aria-label="Filter tabel laporan stok obat"
              className="flex flex-wrap items-center gap-1.5"
            >
              {REPORT_FILTERS.map((tab) => {
                const active = tableFilter === tab.id;
                const count = filterCounts[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTableFilter(tab.id)}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? tab.id === "sudah_ed"
                          ? "bg-[#7A1020] text-white"
                          : tab.id === "hampir_ed" || tab.id === "stok_habis"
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

          {/* Tabel Laporan Stok Obat bersih di layar (mengikuti filter & pencarian) */}
          {loading ? (
            <div className="rounded-2xl border border-[#E5DDD0] bg-white py-14 print:hidden">
              <Spinner label={`Memuat tabel laporan ${periodeLabel}...`} />
            </div>
          ) : (
            <div className="print:hidden">
              <StokObatLaporan
                rows={filteredReportRows}
                bulan={bulan}
                tahun={tahun}
              />
            </div>
          )}

          {/* Versi cetak lengkap (A4 landscape, tanpa terpotong filter) */}
          {!loading ? (
            <div className="hidden print:block">
              <StokObatLaporan rows={stokRows} bulan={bulan} tahun={tahun} />
            </div>
          ) : null}
        </>
      ) : (
        <section className="rounded-2xl border border-[#E5DDD0] bg-white p-6 sm:p-8">
          <h2 className="text-xl font-bold text-[#12332D]">
            Akses Modul Anda
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#546B66]">
            Akun Anda terdaftar sebagai{" "}
            <span className="font-semibold text-[#12332D]">
              {formatRoleLabel(user.role)}
            </span>
            {user.posyandu_id ? (
              <>
                {" "}
                untuk wilayah{" "}
                <span className="font-mono font-semibold text-[#A83B64]">
                  {user.posyandu_id}
                </span>
              </>
            ) : null}
            . Gunakan menu di sebelah kiri untuk membuka modul yang tersedia.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            {access.set.has("posyandu_ilp") ? (
              <button
                type="button"
                onClick={() => onNavigate("posyandu_ilp")}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0D7A6E] px-4 text-sm font-semibold text-white hover:bg-[#096259]"
              >
                <span>Buka Posyandu ILP</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : null}
            {access.set.has("laporan_pustu") ? (
              <button
                type="button"
                onClick={() => onNavigate("laporan_pustu")}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-4 text-sm font-semibold text-[#12332D] hover:bg-[#F5F1E8]"
              >
                <span>Buka Laporan Pustu</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => onNavigate("panduan")}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E8D0D8] bg-[#FFF5F8] px-4 text-sm font-semibold text-[#9A2F58] hover:bg-[#FCE8EF]"
            >
              <span>Baca Panduan</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
