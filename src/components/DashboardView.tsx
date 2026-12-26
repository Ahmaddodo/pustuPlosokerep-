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
  getEdStyle,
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

const REPORT_FILTERS: {
  id: DashboardTableFilter;
  label: string;
  shortLabel: string;
}[] = [
  { id: "semua", label: "Semua", shortLabel: "Semua" },
  { id: "stok_habis", label: "Stok Habis", shortLabel: "Habis" },
  { id: "hampir_ed", label: "Hampir ED", shortLabel: "Hampir ED" },
  { id: "sudah_ed", label: "Sudah ED", shortLabel: "Sudah ED" },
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

  const filteredReportGroups = useMemo(
    () => groupStokByObat(filteredReportRows.filter((r) => !r.isNew)),
    [filteredReportRows]
  );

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
    <div className="box-border w-full max-w-full min-w-0 space-y-3 overflow-x-clip sm:space-y-5 lg:space-y-6 lg:overflow-x-visible">
      {/* Banner Header Posyandu ILP (disembunyikan saat cetak) */}
      <section className="box-border w-full max-w-full overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white print:hidden">
        <div className="h-20 w-full overflow-hidden bg-[#EAF6F3] sm:h-[180px] lg:h-[210px]">
          <img
            src={bannerIlp}
            alt="Ilustrasi layanan Posyandu ILP Pustu Plosokerep untuk seluruh siklus hidup"
            className="h-full w-full object-cover object-center"
          />
        </div>

        <div className="p-3 sm:p-5 lg:p-6">
          <div className="flex flex-col gap-2.5 sm:gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-[#0D7A6E] sm:text-sm">
                Selamat datang, {user.nama || user.username}
                <span className="mx-1.5 text-[#C8BFB0] sm:mx-2" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#546B66]">{formatRoleLabel(user.role)}</span>
                {user.posyandu_id ? (
                  <>
                    <span className="mx-1.5 text-[#C8BFB0] sm:mx-2" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-[#A83B64]">
                      {user.posyandu_id}
                    </span>
                  </>
                ) : null}
              </p>
              <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 sm:mt-1 sm:block">
                <h1 className="text-xl font-bold tracking-tight text-[#12332D] sm:text-3xl">
                  {canViewStok ? "Dashboard Stok Obat" : "PUSTU PLOSOKEREP"}
                </h1>
                {canViewStok ? (
                  <p className="truncate text-[11px] text-[#546B66] sm:mt-0.5 sm:text-sm">
                    <span className="hidden sm:inline">PUSTU PLOSOKEREP · </span>
                    Periode <strong>{periodeLabel}</strong>
                  </p>
                ) : null}
              </div>
            </div>

            {canViewStok ? (
              <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center lg:gap-2.5">
                {/* Baris 1 di HP: Bulan & Tahun berdampingan */}
                <div className="flex w-full items-center gap-2 lg:w-auto lg:gap-2.5">
                  <select
                    aria-label="Pilih bulan"
                    value={bulan}
                    onChange={(e) => onChangePeriod(Number(e.target.value), tahun)}
                    className="h-11 min-w-0 flex-1 rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 text-sm font-semibold text-[#162E2A] focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20 lg:flex-none lg:px-3.5"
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
                    className="h-11 min-w-0 flex-1 rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 font-mono text-sm font-semibold text-[#162E2A] tabular-nums focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20 lg:flex-none lg:px-3.5"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Baris 2 di HP: 3 tombol berdampingan sama lebar */}
                <div className="flex w-full items-center gap-1.5 sm:gap-2 lg:w-auto lg:gap-2.5">
                  <button
                    type="button"
                    onClick={() => void loadData()}
                    disabled={loading}
                    aria-label="Muat ulang data"
                    className="inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-1 text-[11px] font-semibold tracking-tight text-[#12332D] transition-colors hover:bg-[#F2EDE3] disabled:opacity-60 whitespace-nowrap sm:h-11 sm:gap-2 sm:px-3.5 sm:text-sm sm:tracking-normal lg:flex-none"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4 ${loading ? "animate-spin" : ""}`}
                    />
                    <span>Muat Ulang</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    disabled={loading}
                    className="inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl border border-[#BBE2D8] bg-[#E6F5F1] px-1 text-[11px] font-semibold tracking-tight text-[#0A6258] transition-colors hover:bg-[#D5EFE8] disabled:opacity-60 whitespace-nowrap sm:h-11 sm:gap-2 sm:px-4 sm:text-sm sm:tracking-normal lg:flex-none"
                  >
                    <Printer className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                    <span>Cetak Laporan</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDownloadPdf()}
                    disabled={loading || pdfBusy}
                    className="inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl bg-[#A83B64] px-1 text-[11px] font-semibold tracking-tight text-white transition-colors hover:bg-[#8E2F53] disabled:opacity-60 whitespace-nowrap sm:h-11 sm:gap-2 sm:px-4 sm:text-sm sm:tracking-normal lg:flex-none"
                  >
                    {pdfBusy ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin sm:h-4 sm:w-4" />
                    ) : (
                      <FileDown className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                    )}
                    <span>{pdfBusy ? "Membuat PDF..." : "Unduh PDF"}</span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          {pdfError ? (
            <div
              role="alert"
              className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3 py-2.5 text-xs font-medium text-[#9E1C2B] sm:mt-4 sm:gap-3 sm:px-4 sm:py-3 sm:text-sm"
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
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BBE2D8] bg-[#F2FBF8] px-3 py-2.5 text-xs text-[#0B5A50] sm:mt-4 sm:gap-3 sm:px-4 sm:py-3 sm:text-sm">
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
                <span className="font-mono text-[11px] text-[#2D5E55] sm:text-xs">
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
        </div>
      </section>

      {canViewStok ? (
        <>
          {errorStok ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3 py-3 text-xs text-[#9E1C2B] sm:gap-3 sm:px-4 sm:py-3.5 sm:text-sm print:hidden"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C62839] sm:h-5 sm:w-5" />
              <div className="flex-1">
                <p className="font-semibold">Gagal memuat ringkasan stok</p>
                <p className="mt-0.5">{errorStok}</p>
              </div>
            </div>
          ) : null}

          {/* 6 Summary KPI Cards */}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-6 print:hidden">
            <button
              type="button"
              onClick={() => handleCardAction("semua")}
              className="group flex flex-col justify-between rounded-2xl border border-[#E5DDD0] bg-white p-3 text-left transition-colors hover:border-[#0D7A6E] sm:p-5"
            >
              <div className="flex items-start justify-between gap-1.5 sm:items-center sm:gap-2">
                <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-[#4A635E] sm:text-sm">
                  Total Jenis Obat
                </span>
                <Package className="h-4 w-4 shrink-0 text-[#0D7A6E] sm:h-5 sm:w-5" />
              </div>
              <div className="mt-2 sm:mt-4">
                <p className="font-mono text-xl font-bold tracking-tight text-[#12332D] tabular-nums sm:text-3xl xl:text-4xl">
                  {loading ? "—" : summary.totalJenis}
                </p>
                <p className="hidden text-xs text-[#6B7E79] tabular-nums sm:mt-1.5 sm:block">
                  {loading ? "Memuat data..." : `${summary.totalBatch} batch`}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleCardAction("stok_habis")}
              className={`group flex flex-col justify-between rounded-2xl border p-3 text-left transition-colors sm:p-5 ${
                !loading && summary.stokHabis > 0
                  ? "border-[#F2C9D0] bg-[#FFF8F8] hover:border-[#B4233D]"
                  : "border-[#E5DDD0] bg-white hover:border-[#B4233D]"
              }`}
            >
              <div className="flex items-start justify-between gap-1.5 sm:items-center sm:gap-2">
                <span
                  className={`line-clamp-2 text-[11px] font-semibold leading-tight sm:text-sm ${
                    !loading && summary.stokHabis > 0
                      ? "text-[#8C2035]"
                      : "text-[#4A635E]"
                  }`}
                >
                  Stok Habis
                </span>
                <PackageX
                  className={`h-4 w-4 shrink-0 sm:h-5 sm:w-5 ${
                    !loading && summary.stokHabis > 0
                      ? "text-[#B4233D]"
                      : "text-[#8A948F]"
                  }`}
                />
              </div>
              <div className="mt-2 sm:mt-4">
                <p
                  className={`font-mono text-xl font-bold tracking-tight tabular-nums sm:text-3xl xl:text-4xl ${
                    !loading && summary.stokHabis > 0
                      ? "text-[#B4233D]"
                      : "text-[#12332D]"
                  }`}
                >
                  {loading ? "—" : summary.stokHabis}
                </p>
                <p className="hidden text-xs text-[#6B7E79] sm:mt-1.5 sm:block">
                  Total sisa batch = 0
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleCardAction("stok_menipis")}
              className={`group flex flex-col justify-between rounded-2xl border p-3 text-left transition-colors sm:p-5 ${
                !loading && summary.stokMenipis > 0
                  ? "border-[#F3D892] bg-[#FFFBF0] hover:border-[#C27B00]"
                  : "border-[#E5DDD0] bg-white hover:border-[#C27B00]"
              }`}
            >
              <div className="flex items-start justify-between gap-1.5 sm:items-center sm:gap-2">
                <span
                  className={`line-clamp-2 text-[11px] font-semibold leading-tight sm:text-sm ${
                    !loading && summary.stokMenipis > 0
                      ? "text-[#8A5700]"
                      : "text-[#4A635E]"
                  }`}
                >
                  Stok Menipis
                </span>
                <TrendingDown
                  className={`h-4 w-4 shrink-0 sm:h-5 sm:w-5 ${
                    !loading && summary.stokMenipis > 0
                      ? "text-[#9A6200]"
                      : "text-[#8A948F]"
                  }`}
                />
              </div>
              <div className="mt-2 sm:mt-4">
                <p
                  className={`font-mono text-xl font-bold tracking-tight tabular-nums sm:text-3xl xl:text-4xl ${
                    !loading && summary.stokMenipis > 0
                      ? "text-[#9A6200]"
                      : "text-[#12332D]"
                  }`}
                >
                  {loading ? "—" : summary.stokMenipis}
                </p>
                <p className="hidden text-xs text-[#6B7E79] sm:mt-1.5 sm:block">
                  Sisa 1 s.d. {LOW_STOCK_THRESHOLD} unit
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleCardAction("hampir_ed")}
              className={`group flex flex-col justify-between rounded-2xl border p-3 text-left transition-colors sm:p-5 ${
                !loading && summary.hampirEd > 0
                  ? "border-[#F2C9D0] bg-[#FFF8F8] hover:border-[#B4233D]"
                  : "border-[#E5DDD0] bg-white hover:border-[#B4233D]"
              }`}
            >
              <div className="flex items-start justify-between gap-1.5 sm:items-center sm:gap-2">
                <span
                  className={`line-clamp-2 text-[11px] font-semibold leading-tight sm:text-sm ${
                    !loading && summary.hampirEd > 0
                      ? "text-[#8C2035]"
                      : "text-[#4A635E]"
                  }`}
                >
                  Hampir ED
                </span>
                <AlertTriangle
                  className={`h-4 w-4 shrink-0 sm:h-5 sm:w-5 ${
                    !loading && summary.hampirEd > 0
                      ? "text-[#C62839]"
                      : "text-[#8A948F]"
                  }`}
                />
              </div>
              <div className="mt-2 sm:mt-4">
                <p
                  className={`font-mono text-xl font-bold tracking-tight tabular-nums sm:text-3xl xl:text-4xl ${
                    !loading && summary.hampirEd > 0
                      ? "text-[#B4233D]"
                      : "text-[#12332D]"
                  }`}
                >
                  {loading ? "—" : summary.hampirEd}
                </p>
                <p className="hidden text-xs text-[#8C4D59] sm:mt-1.5 sm:block">
                  Batch ≤ 1 bulan lagi
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleCardAction("sudah_ed")}
              className={`group flex flex-col justify-between rounded-2xl border p-3 text-left transition-colors sm:p-5 ${
                !loading && summary.sudahEd > 0
                  ? "border-[#D8B4BA] bg-[#FDF2F4] hover:border-[#7A1020]"
                  : "border-[#E5DDD0] bg-white hover:border-[#7A1020]"
              }`}
            >
              <div className="flex items-start justify-between gap-1.5 sm:items-center sm:gap-2">
                <span
                  className={`line-clamp-2 text-[11px] font-semibold leading-tight sm:text-sm ${
                    !loading && summary.sudahEd > 0
                      ? "text-[#690D1B]"
                      : "text-[#4A635E]"
                  }`}
                >
                  Sudah ED
                </span>
                <ShieldAlert
                  className={`h-4 w-4 shrink-0 sm:h-5 sm:w-5 ${
                    !loading && summary.sudahEd > 0
                      ? "text-[#7A1020]"
                      : "text-[#8A948F]"
                  }`}
                />
              </div>
              <div className="mt-2 sm:mt-4">
                <p
                  className={`font-mono text-xl font-bold tracking-tight tabular-nums sm:text-3xl xl:text-4xl ${
                    !loading && summary.sudahEd > 0
                      ? "text-[#7A1020]"
                      : "text-[#12332D]"
                  }`}
                >
                  {loading ? "—" : summary.sudahEd}
                </p>
                <p className="hidden text-xs text-[#7A3540] sm:mt-1.5 sm:block">
                  Perlu segera dipisahkan
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleCardAction("semua")}
              className="group flex flex-col justify-between rounded-2xl border border-[#BBE2D8] bg-[#F2FBF8] p-3 text-left transition-colors hover:border-[#0D7A6E] sm:p-5"
            >
              <div className="flex items-start justify-between gap-1.5 sm:items-center sm:gap-2">
                <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-[#0B5A50] sm:text-sm">
                  Total Pakai
                </span>
                <Activity className="h-4 w-4 shrink-0 text-[#0D7A6E] sm:h-5 sm:w-5" />
              </div>
              <div className="mt-2 sm:mt-4">
                <p className="font-mono text-xl font-bold tracking-tight text-[#0D7A6E] tabular-nums sm:text-3xl xl:text-4xl">
                  {loading ? "—" : summary.totalPakai}
                </p>
                <p className="hidden text-xs text-[#2D5E55] sm:mt-1.5 sm:block">
                  Bulan {NAMA_BULAN[bulan - 1] ?? bulan}
                </p>
              </div>
            </button>
          </div>

          {/* Panel Peringatan ED Terdekat */}
          <section className="box-border w-full max-w-full overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white print:hidden">
            <div className="flex items-center justify-between gap-2 border-b border-[#EFEAE0] px-3 py-3 sm:px-6 sm:py-4">
              <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                <CalendarClock className="h-4 w-4 shrink-0 text-[#B4233D] sm:h-5 sm:w-5" />
                <div className="min-w-0">
                  <h2 className="min-w-0 text-base font-bold text-[#12332D] sm:text-lg">
                    <span className="sm:hidden">Peringatan ED</span>
                    <span className="hidden sm:inline">Peringatan ED Terdekat</span>
                  </h2>
                  <p className="hidden text-xs text-[#647B76] sm:block">
                    Periode {periodeLabel} · Dahulukan batch yang akan kedaluwarsa (FEFO)
                  </p>
                </div>
              </div>
              {canInputStok ? (
                <button
                  type="button"
                  onClick={() => onNavigateStok("hampir_ed")}
                  className="inline-flex h-8 flex-none items-center gap-1 rounded-lg border border-[#D8D0C2] bg-[#FCFBF8] px-2.5 text-xs font-semibold text-[#0D7A6E] transition-colors hover:bg-[#E6F5F1] whitespace-nowrap sm:min-h-[40px] sm:gap-1.5 sm:rounded-xl sm:px-3.5 sm:text-sm"
                >
                  <span className="sm:hidden">Buka</span>
                  <span className="hidden sm:inline">Buka Stok Obat</span>
                  <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                </button>
              ) : null}
            </div>

            {loading ? (
              <div className="py-8 sm:py-12">
                <Spinner label="Memuat peringatan kedaluwarsa..." />
              </div>
            ) : errorEd ? (
              <div className="px-3 py-4 sm:px-6 sm:py-6">
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3 py-2.5 text-xs text-[#9E1C2B] sm:gap-2.5 sm:px-4 sm:py-3 sm:text-sm"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C62839]" />
                  <span>{errorEd}</span>
                </div>
              </div>
            ) : edList.length === 0 ? (
              <div className="px-3 py-3 text-center sm:px-6 sm:py-10">
                <p className="text-sm font-semibold text-[#0D6B5F] sm:text-base">
                  <span className="sm:hidden">Tidak ada peringatan ED bulan ini.</span>
                  <span className="hidden sm:inline">
                    Tidak ada batch dalam peringatan ED untuk {periodeLabel}.
                  </span>
                </p>
                <p className="mt-1 hidden text-sm text-[#647B76] sm:block">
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
                        className="px-3 py-3"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[#12332D]">
                              {item.nama_obat}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#546B66]">
                              Batch{" "}
                              <span className="font-mono font-medium text-[#162E2A]">
                                {item.no_batch || "-"}
                              </span>
                              <span className="mx-1" aria-hidden="true">
                                ·
                              </span>
                              ED {formatTanggalID(item.tanggal_ed)}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-mono text-lg font-bold leading-none text-[#12332D] tabular-nums">
                              {sisaQty}
                            </p>
                            {item.satuan ? (
                              <p className="mt-0.5 text-[10px] text-[#647B76]">
                                {item.satuan}
                              </p>
                            ) : null}
                          </div>
                        </div>
                        <div className="mt-2">
                          <EdBadge level={level} sisaHari={sisaHari} compact />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>

          {/* Pencarian & Filter untuk Daftar/Tabel Stok Obat */}
          <div
            ref={laporanSectionRef}
            className="box-border flex w-full max-w-full min-w-0 flex-col gap-2.5 rounded-2xl border border-[#E5DDD0] bg-white p-3 sm:gap-3 sm:p-4 lg:flex-row lg:items-center lg:justify-between print:hidden"
          >
            <div className="relative w-full max-w-full min-w-0 lg:max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7E79]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama obat atau no. batch..."
                aria-label="Cari nama obat"
                className="box-border h-10 w-full max-w-full min-w-0 rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] pl-10 pr-4 text-sm text-[#162E2A] placeholder:text-[#8A948F] focus:border-[#0D7A6E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20 sm:min-h-[44px]"
              />
            </div>

            <div
              role="tablist"
              aria-label="Filter tabel laporan stok obat"
              className="box-border grid w-full max-w-full min-w-0 grid-cols-4 gap-1.5 sm:flex sm:flex-wrap sm:items-center lg:w-auto"
            >
              {REPORT_FILTERS.map((tab) => {
                const active = tableFilter === tab.id;
                const count = filterCounts[tab.id];
                const isEmptyCount = count === 0;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTableFilter(tab.id)}
                    className={`box-border flex min-h-12 w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-center font-semibold transition-colors sm:inline-flex sm:h-auto sm:min-h-[40px] sm:w-auto sm:flex-row sm:gap-2 sm:px-3.5 sm:py-0 sm:text-sm sm:whitespace-nowrap ${
                      isEmptyCount && !active ? "opacity-60" : ""
                    } ${
                      active
                        ? tab.id === "sudah_ed"
                          ? "bg-[#7A1020] text-white"
                          : tab.id === "hampir_ed" || tab.id === "stok_habis"
                            ? "bg-[#B4233D] text-white"
                            : "bg-[#0D7A6E] text-white"
                        : "border border-[#E5DDD0] bg-[#FAF7F2] text-[#3D5550] hover:bg-[#F0EAE0]"
                    }`}
                  >
                    <span className="text-[11px] leading-tight sm:hidden">
                      {tab.shortLabel}
                    </span>
                    <span className="hidden sm:inline">{tab.label}</span>
                    <span
                      className={`font-mono text-sm font-bold leading-tight tabular-nums sm:text-xs sm:font-semibold ${
                        active ? "opacity-95" : "text-[#4A635E] sm:text-[#6B7E79]"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Daftar Stok di Layar: kartu ringkas di HP, tabel data bersih (tanpa kop/TTD) di sm+ */}
          {loading ? (
            <div className="rounded-2xl border border-[#E5DDD0] bg-white py-10 sm:py-14 print:hidden">
              <Spinner label={`Memuat data stok ${periodeLabel}...`} />
            </div>
          ) : (
            <div className="print:hidden">
              {/* HP (< sm): kartu per batch */}
              {filteredReportGroups.length === 0 ? (
                <div className="rounded-2xl border border-[#E5DDD0] bg-white px-4 py-8 text-center text-sm text-[#546B66] sm:hidden">
                  Belum ada data stok obat yang cocok untuk periode {periodeLabel}.
                </div>
              ) : (
                <ul className="space-y-2 sm:hidden">
                  {filteredReportGroups.flatMap((group) =>
                    group.batches.map((batch, batchIdx) => {
                      const fallback = computeEdMetaFromDate(batch.tanggal_ed);
                      const level = batch.ed_level || fallback.ed_level;
                      const edStyle = getEdStyle(level);
                      const isHabis =
                        toNumber(batch.sisa_fisik) <= 0 || group.isStokHabis;
                      const isSudahEd = level === "sudah_ed";
                      const isHampirEd = level === "hampir_ed";
                      const pakaiVal =
                        batch.pakai === null ||
                        batch.pakai === undefined ||
                        batch.pakai === ""
                          ? "-"
                          : toNumber(batch.pakai);
                      const sisaVal =
                        batch.sisa_fisik === null ||
                        batch.sisa_fisik === undefined ||
                        batch.sisa_fisik === ""
                          ? "-"
                          : toNumber(batch.sisa_fisik);

                      return (
                        <li
                          key={batch.id_batch || `${group.key}-${batchIdx}`}
                          className={`rounded-2xl border p-3 ${
                            isHabis
                              ? "border-[#F0CBD3] bg-[#FFF4F6]"
                              : "border-[#E5DDD0] bg-white"
                          } ${
                            isSudahEd
                              ? "border-l-4 border-l-[#7A1020]"
                              : isHampirEd
                                ? "border-l-4 border-l-[#C62839]"
                                : ""
                          }`}
                        >
                          {/* Baris 1: nama obat tebal + badge ED di kanan */}
                          <div className="flex items-start justify-between gap-2">
                            <p className="min-w-0 text-sm font-bold leading-snug text-[#12332D]">
                              {group.nama_obat}
                            </p>
                            <span
                              className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${edStyle.badgeClass}`}
                            >
                              {edStyle.label}
                            </span>
                          </div>

                          {/* Baris 2: satuan · no batch · ED */}
                          <p className="mt-0.5 truncate text-[11px] text-[#5B6E69]">
                            {group.satuan || "-"} ·{" "}
                            <span className="font-mono text-[#3D5550]">
                              {batch.no_batch || "-"}
                            </span>{" "}
                            · ED{" "}
                            <span
                              className={`font-mono ${
                                isSudahEd || isHampirEd
                                  ? "font-semibold text-[#9E1C2B]"
                                  : "text-[#3D5550]"
                              }`}
                            >
                              {formatTanggalID(batch.tanggal_ed)}
                            </span>
                          </p>

                          {/* Baris 3: grid 4 kolom angka berlabel */}
                          <div className="mt-2 grid grid-cols-4 gap-1.5 rounded-xl bg-[#FAF7F2]/80 px-2 py-1.5 text-center">
                            <div>
                              <p className="text-[10px] text-[#647B76]">Awal</p>
                              <p className="font-mono text-xs font-semibold text-[#162E2A] tabular-nums">
                                {toNumber(batch.awal)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-[#647B76]">Masuk</p>
                              <p className="font-mono text-xs font-semibold text-[#162E2A] tabular-nums">
                                {toNumber(batch.masuk)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-[#647B76]">Pakai</p>
                              <p className="font-mono text-xs font-semibold text-[#162E2A] tabular-nums">
                                {pakaiVal}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] font-medium text-[#0D7A6E]">
                                Sisa
                              </p>
                              <p
                                className={`font-mono text-sm font-bold tabular-nums ${
                                  isHabis ? "text-[#B4233D]" : "text-[#0D7A6E]"
                                }`}
                              >
                                {sisaVal}
                              </p>
                            </div>
                          </div>
                        </li>
                      );
                    })
                  )}
                </ul>
              )}

              {/* sm ke atas: tabel data bersih (tanpa kop, ringkasan bawah, catatan rumus, dan tanda tangan) */}
              <div className="hidden overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white sm:block">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs text-[#162E2A]">
                    <thead>
                      <tr className="bg-[#EDF6F4] text-[#0E3F37]">
                        <th className="w-[34px] border border-[#BFD5D0] px-1.5 py-2.5 text-center font-bold">
                          No
                        </th>
                        <th className="min-w-[170px] border border-[#BFD5D0] px-2 py-2.5 text-left font-bold">
                          Nama Sediaan
                        </th>
                        <th className="w-[62px] border border-[#BFD5D0] px-1.5 py-2.5 text-center font-bold">
                          Satuan
                        </th>
                        <th className="w-[96px] border border-[#BFD5D0] px-1.5 py-2.5 text-center font-bold">
                          No Batch
                        </th>
                        <th className="w-[96px] border border-[#BFD5D0] px-1.5 py-2.5 text-center font-bold">
                          Tanggal ED
                        </th>
                        <th className="w-[54px] border border-[#BFD5D0] px-1.5 py-2.5 text-right font-bold">
                          Awal
                        </th>
                        <th className="w-[54px] border border-[#BFD5D0] px-1.5 py-2.5 text-right font-bold">
                          Masuk
                        </th>
                        <th className="w-[66px] border border-[#BFD5D0] bg-[#DCEEE9] px-1.5 py-2.5 text-right font-bold text-[#0A5A50]">
                          Pakai
                        </th>
                        <th className="w-[58px] border border-[#BFD5D0] px-1.5 py-2.5 text-right font-bold">
                          Kembali
                        </th>
                        <th className="w-[62px] border border-[#BFD5D0] px-1.5 py-2.5 text-right font-bold">
                          ED Keluar
                        </th>
                        <th className="w-[66px] border border-[#BFD5D0] bg-[#FCE8EF] px-1.5 py-2.5 text-right font-bold text-[#8C264C]">
                          Sisa
                        </th>
                        <th className="min-w-[110px] border border-[#BFD5D0] px-2 py-2.5 text-left font-bold">
                          Keterangan
                        </th>
                      </tr>
                    </thead>

                    {filteredReportGroups.length === 0 ? (
                      <tbody>
                        <tr>
                          <td
                            colSpan={12}
                            className="border border-[#D7DDD9] px-4 py-8 text-center text-sm text-[#546B66]"
                          >
                            Belum ada data stok obat untuk periode {periodeLabel}.
                          </td>
                        </tr>
                      </tbody>
                    ) : (
                      filteredReportGroups.map((group, groupIdx) => {
                        const hasMultiple = group.batches.length >= 2;
                        const subtotalPakai = group.batches.reduce(
                          (sum, b) => sum + toNumber(b.pakai),
                          0
                        );
                        const subtotalSisa = group.batches.reduce(
                          (sum, b) => sum + toNumber(b.sisa_fisik),
                          0
                        );

                        return (
                          <tbody key={group.key}>
                            {group.batches.map((batch, batchIdx) => {
                              const isEdFlag =
                                batch.ed_level === "hampir_ed" ||
                                batch.ed_level === "sudah_ed";
                              const pakaiVal =
                                batch.pakai === null ||
                                batch.pakai === undefined ||
                                batch.pakai === ""
                                  ? "-"
                                  : toNumber(batch.pakai);
                              const sisaVal =
                                batch.sisa_fisik === null ||
                                batch.sisa_fisik === undefined ||
                                batch.sisa_fisik === ""
                                  ? "-"
                                  : toNumber(batch.sisa_fisik);

                              return (
                                <tr
                                  key={
                                    batch.id_batch || `${group.key}-${batchIdx}`
                                  }
                                  className={
                                    groupIdx % 2 === 1
                                      ? "bg-[#FCFBF8]"
                                      : "bg-white"
                                  }
                                >
                                  {batchIdx === 0 ? (
                                    <td
                                      rowSpan={group.batches.length}
                                      className="border border-[#D5DDD9] px-1.5 py-1.5 text-center align-top font-mono tabular-nums"
                                    >
                                      {groupIdx + 1}
                                    </td>
                                  ) : null}
                                  {batchIdx === 0 ? (
                                    <td
                                      rowSpan={group.batches.length}
                                      className="border border-[#D5DDD9] px-2 py-1.5 text-left align-top font-medium text-[#12332D]"
                                    >
                                      {group.nama_obat}
                                    </td>
                                  ) : null}
                                  {batchIdx === 0 ? (
                                    <td
                                      rowSpan={group.batches.length}
                                      className="border border-[#D5DDD9] px-1.5 py-1.5 text-center align-top text-[#4A635E]"
                                    >
                                      {group.satuan || "-"}
                                    </td>
                                  ) : null}
                                  <td className="border border-[#D5DDD9] px-1.5 py-1.5 text-center font-mono">
                                    {batch.no_batch || "-"}
                                  </td>
                                  <td
                                    className={`border border-[#D5DDD9] px-1.5 py-1.5 text-center font-mono tabular-nums whitespace-nowrap ${
                                      isEdFlag
                                        ? "font-bold text-[#9E1C2B]"
                                        : ""
                                    }`}
                                  >
                                    {formatTanggalID(batch.tanggal_ed)}
                                    {isEdFlag ? " *" : ""}
                                  </td>
                                  <td className="border border-[#D5DDD9] px-1.5 py-1.5 text-right font-mono tabular-nums">
                                    {toNumber(batch.awal)}
                                  </td>
                                  <td className="border border-[#D5DDD9] px-1.5 py-1.5 text-right font-mono tabular-nums">
                                    {toNumber(batch.masuk)}
                                  </td>
                                  <td className="border border-[#D5DDD9] bg-[#F5FBF9] px-1.5 py-1.5 text-right font-mono font-semibold tabular-nums text-[#0A5A50]">
                                    {pakaiVal}
                                  </td>
                                  <td className="border border-[#D5DDD9] px-1.5 py-1.5 text-right font-mono tabular-nums">
                                    {toNumber(batch.kembali)}
                                  </td>
                                  <td className="border border-[#D5DDD9] px-1.5 py-1.5 text-right font-mono tabular-nums">
                                    {toNumber(batch.jml_ed_keluar)}
                                  </td>
                                  <td className="border border-[#D5DDD9] bg-[#FFF7FA] px-1.5 py-1.5 text-right font-mono font-semibold tabular-nums text-[#8C264C]">
                                    {sisaVal}
                                  </td>
                                  <td className="border border-[#D5DDD9] px-2 py-1.5 text-left text-[#3D5550]">
                                    {batch.keterangan || ""}
                                  </td>
                                </tr>
                              );
                            })}

                            {hasMultiple ? (
                              <tr className="bg-[#F3EFE6] font-semibold text-[#12332D]">
                                <td
                                  colSpan={7}
                                  className="border border-[#C9D2CE] px-2 py-1.5 text-right"
                                >
                                  Subtotal {group.nama_obat} (
                                  {group.batches.length} batch)
                                </td>
                                <td className="border border-[#C9D2CE] bg-[#E2F2EE] px-1.5 py-1.5 text-right font-mono font-semibold tabular-nums text-[#0A5A50]">
                                  {subtotalPakai}
                                </td>
                                <td
                                  colSpan={2}
                                  className="border border-[#C9D2CE] px-1.5 py-1.5"
                                />
                                <td className="border border-[#C9D2CE] bg-[#FCE8EF] px-1.5 py-1.5 text-right font-mono font-semibold tabular-nums text-[#8C264C]">
                                  {subtotalSisa}
                                </td>
                                <td className="border border-[#C9D2CE] px-2 py-1.5" />
                              </tr>
                            ) : null}
                          </tbody>
                        );
                      })
                    )}
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Versi cetak lengkap (hanya tampil saat print, A4 portrait 11 kolom tanpa Keterangan) */}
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
