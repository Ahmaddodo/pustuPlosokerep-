import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  FileBarChart2,
  FileDown,
  Loader2,
  Lock,
  Printer,
  RefreshCw,
} from "lucide-react";
import { laporanBulananApi } from "../../posyanduApi";
import type {
  LaporanBulananPosyandu,
  PosyanduAuthSession,
} from "../../posyanduTypes";
import { formatTanggalID, NAMA_BULAN, toNumber } from "../../utils/format";
import { generateLaporanPosyanduPdf } from "../../utils/pdfPosyandu";
import type { GeneratedPdfResult } from "../../utils/pdfLaporan";
import {
  extractDaftarRujuk,
  getPosyanduRoleLabel,
  POSYANDU_LIST,
} from "../../utils/posyandu";

interface PosyanduLaporanViewProps {
  auth: PosyanduAuthSession;
  onToast: (type: "success" | "error", text: string) => void;
}

export function PosyanduLaporanView({ auth, onToast }: PosyanduLaporanViewProps) {
  const posyanduNum =
    auth.posyandu !== null && auth.posyandu !== undefined
      ? Number(auth.posyandu)
      : 0;
  const isKaderLocked =
    Number.isInteger(posyanduNum) && posyanduNum >= 1 && posyanduNum <= 4;
  const now = new Date();

  const [posyandu, setPosyandu] = useState<number>(() =>
    isKaderLocked ? posyanduNum : 0
  );
  const [bulan, setBulan] = useState<number>(now.getMonth() + 1);
  const [tahun, setTahun] = useState<number>(now.getFullYear());

  const [laporan, setLaporan] = useState<LaporanBulananPosyandu | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfReady, setPdfReady] = useState<GeneratedPdfResult | null>(null);

  const yearOptions = useMemo(() => {
    const y = new Date().getFullYear();
    return Array.from(new Set([2025, 2026, 2027, 2028, y, tahun])).sort(
      (a, b) => a - b
    );
  }, [tahun]);

  useEffect(() => {
    return () => {
      if (pdfReady?.url) URL.revokeObjectURL(pdfReady.url);
    };
  }, [pdfReady]);

  const loadLaporan = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    setPdfReady(null);
    try {
      const data = await laporanBulananApi(auth, posyandu, bulan, tahun);
      setLaporan(data || {});
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal memuat laporan bulanan.";
      setErrorMsg(msg);
      onToast("error", msg);
    } finally {
      setLoading(false);
    }
  }, [auth, posyandu, bulan, tahun, onToast]);

  useEffect(() => {
    loadLaporan();
  }, [loadLaporan]);

  const daftarRujuk = useMemo(() => extractDaftarRujuk(laporan), [laporan]);
  const posLabel =
    posyandu === 0 ? "Semua Posyandu (1–4)" : `Posyandu ${posyandu}`;
  const periodeLabel = `${NAMA_BULAN[bulan - 1] ?? bulan} ${tahun}`;

  const handleDownloadPdf = () => {
    if (!laporan) return;
    setPdfBusy(true);
    try {
      if (pdfReady?.url) URL.revokeObjectURL(pdfReady.url);
      const res = generateLaporanPosyanduPdf(laporan, posyandu, bulan, tahun);
      setPdfReady(res);
      onToast("success", `PDF ${res.filename} berhasil dibuat.`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal membuat file PDF.";
      onToast("error", msg);
    } finally {
      setPdfBusy(false);
    }
  };

  const kpiItems = laporan
    ? [
        { label: "Total Hadir", value: toNumber(laporan.total_hadir), tone: "teal" },
        { label: "Dewasa (18–59)", value: toNumber(laporan.dewasa), tone: "neutral" },
        { label: "Lansia (≥60)", value: toNumber(laporan.lansia), tone: "amber" },
        { label: "TD Tinggi", value: toNumber(laporan.td_tinggi), tone: "red" },
        { label: "GDS Tinggi", value: toNumber(laporan.gds_tinggi), tone: "red" },
        { label: "Obesitas", value: toNumber(laporan.obesitas), tone: "red" },
        { label: "Gemuk", value: toNumber(laporan.gemuk), tone: "amber" },
        { label: "Kurus", value: toNumber(laporan.kurus), tone: "amber" },
        {
          label: "LP Berisiko",
          value: toNumber(laporan.lingkar_perut_berisiko),
          tone: "amber",
        },
        { label: "PUMA Rujuk", value: toNumber(laporan.puma_rujuk), tone: "red" },
        { label: "Suspek TBC", value: toNumber(laporan.suspek_tbc), tone: "red" },
        { label: "SKILAS Rujuk", value: toNumber(laporan.skilas_rujuk), tone: "red" },
        {
          label: "AKS Tdk Mandiri",
          value: toNumber(laporan.aks_tidak_mandiri),
          tone: "amber",
        },
        { label: "Total Dirujuk", value: toNumber(laporan.total_dirujuk), tone: "pink" },
      ]
    : [];

  return (
    <div className="box-border w-full max-w-full min-w-0 space-y-4 overflow-x-clip lg:overflow-x-visible">
      {/* Header kontrol (disembunyikan saat cetak) */}
      <section className="box-border w-full max-w-full rounded-2xl border border-[#E5DDD0] bg-white p-3.5 sm:p-5 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E6F5F1] text-[#0D7A6E]">
            <FileBarChart2 className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold tracking-tight text-[#12332D] sm:text-2xl">
              Laporan Posyandu ILP
            </h1>
            <p className="text-xs text-[#546B66]">
              {auth.nama} · {getPosyanduRoleLabel(auth.role)} · Dewasa &amp; Lansia
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="min-w-0">
            <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#3D5550]">
              <span>Posyandu</span>
              {isKaderLocked ? <Lock className="h-3 w-3 text-[#A83B64]" /> : null}
            </label>
            <select
              value={posyandu}
              disabled={isKaderLocked}
              onChange={(e) => setPosyandu(Number(e.target.value))}
              className="box-border h-11 w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 text-sm font-semibold text-[#12332D] disabled:bg-[#F3EFE6] disabled:text-[#546B66]"
            >
              {!isKaderLocked ? <option value={0}>Semua Posyandu (1–4)</option> : null}
              {POSYANDU_LIST.map((num) => (
                <option key={num} value={num}>
                  Posyandu ILP {num} Plosokerep
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:col-span-2">
            <div className="min-w-0">
              <label className="mb-1 block text-[11px] font-semibold text-[#3D5550]">
                Bulan
              </label>
              <select
                value={bulan}
                onChange={(e) => setBulan(Number(e.target.value))}
                className="box-border h-11 w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 text-sm font-semibold text-[#12332D]"
              >
                {NAMA_BULAN.map((nama, idx) => (
                  <option key={nama} value={idx + 1}>
                    {nama}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label className="mb-1 block text-[11px] font-semibold text-[#3D5550]">
                Tahun
              </label>
              <select
                value={tahun}
                onChange={(e) => setTahun(Number(e.target.value))}
                className="box-border h-11 w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 text-sm font-semibold text-[#12332D]"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={loadLaporan}
            disabled={loading}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#CBE5DF] bg-[#F2FBF8] px-2 text-xs font-bold text-[#0D6B5F] hover:bg-[#E6F5F1] disabled:opacity-60 sm:text-sm"
          >
            <RefreshCw className={`h-4 w-4 shrink-0 ${loading ? "animate-spin" : ""}`} />
            <span>Muat</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={!laporan || loading}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#D8D0C2] bg-white px-2 text-xs font-bold text-[#12332D] hover:bg-[#F5F1E8] disabled:opacity-60 sm:text-sm"
          >
            <Printer className="h-4 w-4 shrink-0" />
            <span>Cetak</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={!laporan || loading || pdfBusy}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-2 text-xs font-bold text-white hover:bg-[#0B5D56] disabled:opacity-60 sm:text-sm"
          >
            {pdfBusy ? (
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
            ) : (
              <FileDown className="h-4 w-4 shrink-0" />
            )}
            <span>PDF</span>
          </button>
        </div>

        {pdfReady ? (
          <p className="mt-2 text-xs text-[#3D5550]">
            File siap:{" "}
            <a
              href={pdfReady.url}
              download={pdfReady.filename}
              className="font-bold text-[#0F766E] underline"
            >
              Unduh {pdfReady.filename}
            </a>
          </p>
        ) : null}
      </section>

      {errorMsg ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3.5 py-2.5 text-xs font-medium text-[#9E1C2B] sm:text-sm print:hidden"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C62839]" />
          <span className="break-words">{errorMsg}</span>
        </div>
      ) : null}

      {/* Lembar Laporan (tampil di layar & versi cetak A4) */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5DDD0] bg-white py-12 text-sm text-[#546B66] print:hidden">
          <Loader2 className="h-5 w-5 animate-spin text-[#0F766E]" />
          <span>Memuat laporan bulanan...</span>
        </div>
      ) : laporan ? (
        <div className="space-y-4 print:space-y-3">
          {/* Kop cetak */}
          <div className="hidden overflow-hidden rounded-xl border border-[#0D7A6E] print:block">
            <div className="flex items-center justify-between bg-[#0D7A6E] px-4 py-3 text-white">
              <div>
                <h2 className="text-base font-extrabold">
                  LAPORAN BULANAN POSYANDU ILP
                </h2>
                <p className="text-xs">
                  {posLabel} · Periode: {periodeLabel}
                </p>
              </div>
              <div className="text-right text-xs">
                <p className="font-bold">Dewasa &amp; Lansia</p>
                <p>Pustu Plosokerep</p>
              </div>
            </div>
            <div className="flex items-center justify-between bg-[#FCE8EF] px-4 py-1 text-[11px] text-[#8C264C]">
              <span>Puskesmas Pembantu Plosokerep</span>
              <span>Tanggal cetak: {formatTanggalID(new Date().toISOString().slice(0, 10))}</span>
            </div>
          </div>

          {/* Grid KPI */}
          <section className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-4">
            {kpiItems.map((k) => (
              <div
                key={k.label}
                className={`rounded-2xl border p-3 ${
                  k.tone === "pink"
                    ? "border-[#F2C9D8] bg-[#FCE8EF] text-[#9A2F58]"
                    : k.tone === "teal"
                      ? "border-[#CBE5DF] bg-[#F2FBF8] text-[#0A6258]"
                      : k.tone === "red"
                        ? "border-[#F5C2C7] bg-[#FFF8F8] text-[#9E1C2B]"
                        : k.tone === "amber"
                          ? "border-[#F3D892] bg-[#FEF9EC] text-[#9A6200]"
                          : "border-[#E5DDD0] bg-white text-[#12332D]"
                }`}
              >
                <p className="text-[11px] font-semibold opacity-85">{k.label}</p>
                <p className="mt-1 font-mono text-xl font-extrabold leading-none">
                  {k.value}
                </p>
              </div>
            ))}
          </section>

          {/* Daftar Sasaran Dirujuk */}
          <section className="rounded-2xl border border-[#E5DDD0] bg-white p-3.5 sm:p-4">
            <div className="mb-3 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#B4233D]" />
              <h2 className="text-sm font-bold text-[#12332D] sm:text-base">
                Daftar Nama Dirujuk ({daftarRujuk.length})
              </h2>
            </div>

            {daftarRujuk.length === 0 ? (
              <p className="rounded-xl bg-[#FAF7F2] px-3 py-4 text-center text-xs text-[#546B66]">
                Tidak ada sasaran yang dirujuk pada periode {periodeLabel}.
              </p>
            ) : (
              <>
                {/* Mobile cards */}
                <div className="space-y-2 sm:hidden print:hidden">
                  {daftarRujuk.map((r, idx) => (
                    <div
                      key={`${r.id_sasaran || r.nama}-${idx}`}
                      className="rounded-xl border border-[#F5C2C7] border-l-4 border-l-[#C62839] bg-[#FFF9F9] p-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-[#12332D] break-words">
                          {idx + 1}. {String(r.nama || "-")}
                        </p>
                        <span className="shrink-0 text-[10px] text-[#546B66]">
                          {r.tanggal ? formatTanggalID(String(r.tanggal)) : ""}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#546B66]">
                        {r.umur ? `${r.umur} th` : ""}
                        {r.kelompok ? ` · ${r.kelompok}` : ""}
                      </p>
                      <p className="mt-1 font-semibold text-[#9E1C2B] break-words">
                        Alasan: {String(r.alasan_rujuk || r.alasan || "-")}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Desktop & Print table */}
                <div className="hidden overflow-x-auto rounded-xl border border-[#E5DDD0] sm:block print:block">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FCE8EF] text-[#8C264C]">
                      <tr>
                        <th className="w-10 px-3 py-2 text-center font-bold">No</th>
                        <th className="px-3 py-2 font-bold">Nama Sasaran</th>
                        <th className="px-3 py-2 text-center font-bold">Umur / Kelompok</th>
                        <th className="px-3 py-2 text-center font-bold">Tanggal</th>
                        <th className="px-3 py-2 font-bold">Alasan Rujuk</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFEAE0]">
                      {daftarRujuk.map((r, idx) => (
                        <tr key={`${r.id_sasaran || r.nama}-${idx}`}>
                          <td className="px-3 py-2 text-center">{idx + 1}</td>
                          <td className="px-3 py-2 font-bold text-[#12332D]">
                            {String(r.nama || "-")}
                          </td>
                          <td className="px-3 py-2 text-center">
                            {r.umur ?? "-"}
                            {r.kelompok ? ` (${r.kelompok})` : ""}
                          </td>
                          <td className="px-3 py-2 text-center">
                            {r.tanggal ? formatTanggalID(String(r.tanggal)) : "-"}
                          </td>
                          <td className="px-3 py-2 text-[#9E1C2B]">
                            {String(r.alasan_rujuk || r.alasan || "-")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {/* Tanda tangan (hanya saat cetak) */}
          <div className="hidden grid-cols-2 gap-8 pt-6 text-center text-xs print:grid">
            <div>
              <p className="font-bold text-[#12332D]">Kader Posyandu</p>
              <div className="mx-auto mt-14 w-48 border-b border-dotted border-[#3D5550]" />
              <p className="mt-1 text-[11px] text-[#546B66]">( Nama Terang )</p>
            </div>
            <div>
              <p className="text-[11px] text-[#546B66]">
                Plosokerep, {formatTanggalID(new Date().toISOString().slice(0, 10))}
              </p>
              <p className="font-bold text-[#12332D]">Perawat / Bidan Wilayah</p>
              <div className="mx-auto mt-10 w-48 border-b border-dotted border-[#3D5550]" />
              <p className="mt-1 text-[11px] text-[#546B66]">( Nama Terang )</p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
