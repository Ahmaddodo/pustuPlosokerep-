import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ClipboardList,
  FileBarChart2,
  FileDown,
  HeartPulse,
  Loader2,
  Lock,
  PieChart,
  Printer,
  RefreshCw,
  Search,
  Settings2,
  UserCheck,
  Users,
  UserX,
} from "lucide-react";
import {
  laporanBulananApi,
  listImunisasiAnakApi,
  listKunjunganApi,
  listSasaranApi,
  listSasaranRiilApi,
} from "../../posyanduApi";
import type {
  ImunisasiAnakRecord,
  KunjunganPosyandu,
  LaporanBulananPosyandu,
  PosyanduAuthSession,
  SasaranPosyandu,
  SasaranRiilRow,
  StatusRujukan,
} from "../../posyanduTypes";
import { formatTanggalID, NAMA_BULAN, normalizeDateInput, toNumber } from "../../utils/format";
import {
  generateKartuBantuPdf,
  generateLaporanDataSasaranPdf,
  generateRekapitulasiKemenkesPdf,
} from "../../utils/pdfPosyandu";
import type { GeneratedPdfResult } from "../../utils/pdfLaporan";
import {
  getAlasanRujuk,
  getKelompokUsia,
  getKunjunganTanggal,
  getPosyanduRoleLabel,
  getTodayISO,
  hitungUmur,
  isItemRujuk,
  POSYANDU_LIST,
} from "../../utils/posyandu";
import {
  classifyIMT5,
  computeRekapitulasiBulanan,
  filterKunjungan12Bulan,
  formatJenisKelaminFull,
  formatPerilakuYaTidak,
  formatRiwayatCardText,
  getAksSummary,
  getEdukasiText,
  getLastDayOfMonthISO,
  getMataInfo,
  getSkilasSummary,
  getTelingaInfo,
  type RekapCounts,
  type RekapitulasiPosyanduResult,
} from "../../utils/posyanduLaporan";
import {
  cloneDefaultSasaranRiil,
  computeLaporanDataSasaran,
  formatPct,
  normalizeSasaranRiilRows,
  SASARAN_RIIL_FOOTNOTE,
  type CoverageCell,
  type LaporanDataSasaranResult,
} from "../../utils/sasaranRiil";
import { getKlasterFromDates } from "../../utils/whoAnak";
import {
  generateCakupanSasaran5Pdf,
  generateLansiaSkilasAksPdf,
  generateRujukanPdf,
  generateSkriningPtmPdf,
  generateTidakHadirPdf,
} from "../../utils/pdfPosyanduTambahan";
import {
  computeCakupanSasaran5Report,
  computeLansiaSkilasAksReport,
  computeRujukanReport,
  computeSkriningPtmReport,
  computeTidakHadirReport,
  filterKunjunganBulan,
} from "../../utils/posyanduLaporanTambahan";
import {
  TabCakupanSasaran5View,
  TabLansiaSkilasAksView,
  TabRujukanView,
  TabSkriningPtmView,
  TabTidakHadirView,
} from "./LaporanTabTambahan";
import {
  computeCakupanAntigenReport,
  computeImunisasiTertinggalReport,
  computeKartuBantuAnakReport,
  computeRekapAnakReport,
} from "../../utils/posyanduLaporanAnak";
import {
  generateCakupanAntigenPdf,
  generateImunisasiTertinggalPdf,
  generateKartuBantuAnakPdf,
  generateRekapAnakPdf,
} from "../../utils/pdfPosyanduAnak";
import {
  TabCakupanAntigenView,
  TabImunisasiTertinggalView,
  TabKartuBantuAnakView,
  TabRekapAnakView,
} from "./LaporanTabAnak";
import { SasaranRiilSettingsView } from "./SasaranRiilSettingsView";

type LaporanTab =
  | "rekap_bulanan"
  | "kartu_bantu"
  | "data_sasaran"
  | "sasaran_riil"
  | "rujukan"
  | "tidak_hadir"
  | "skrining_ptm"
  | "lansia_skilas_aks"
  | "cakupan_sasaran"
  | "rekap_anak"
  | "kartu_bantu_anak"
  | "imunisasi_tertinggal"
  | "cakupan_antigen";

function isExtraTab(tab: LaporanTab): boolean {
  return (
    tab === "rujukan" ||
    tab === "tidak_hadir" ||
    tab === "skrining_ptm" ||
    tab === "lansia_skilas_aks" ||
    tab === "cakupan_sasaran" ||
    tab === "rekap_anak" ||
    tab === "kartu_bantu_anak" ||
    tab === "imunisasi_tertinggal" ||
    tab === "cakupan_antigen"
  );
}

function CoverageRow({
  label,
  cell,
  bold = false,
}: {
  label: string;
  cell: CoverageCell;
  bold?: boolean;
}) {
  const cls = bold ? "bg-[#F0F0F0] font-bold" : "bg-white";
  const tdNum =
    "border border-black px-2 py-1.5 text-center font-mono text-[11px] tabular-nums";
  return (
    <tr className={cls}>
      <td className="border border-black px-2 py-1.5 text-left text-[11px] whitespace-nowrap">
        {label}
      </td>
      <td className={tdNum}>{cell.riil}</td>
      <td className={tdNum}>{cell.terdaftar}</td>
      <td className={tdNum}>{cell.hadirBulanIni}</td>
      <td className={tdNum}>{formatPct(cell.cakupanRiilPct)}</td>
      <td className={tdNum}>{formatPct(cell.cakupanTerdaftarPct)}</td>
      <td className={tdNum}>{cell.hadirKumulatif}</td>
      <td className={tdNum}>{formatPct(cell.cakupanKumulatifRiilPct)}</td>
    </tr>
  );
}

interface PosyanduLaporanViewProps {
  auth: PosyanduAuthSession;
  onToast: (type: "success" | "error", text: string) => void;
  initialPosyandu?: number;
  onBack?: () => void;
}

function getDefaultPeriod(): { bulan: number; tahun: number } {
  const today = getTodayISO();
  const [y, m] = today.split("-").map(Number);
  return {
    tahun: Number.isFinite(y) && y > 2000 ? y : new Date().getFullYear(),
    bulan: Number.isFinite(m) && m >= 1 && m <= 12 ? m : new Date().getMonth() + 1,
  };
}

function valDash(v: unknown): string {
  if (v === null || v === undefined) return "-";
  const s = String(v).trim();
  return s || "-";
}

function RekapTableRow({
  label,
  c,
  bold = false,
}: {
  label: string;
  c: RekapCounts;
  bold?: boolean;
}) {
  const cls = bold ? "bg-[#F0F0F0] font-bold" : "bg-white";
  const tdNum = "border border-black px-1.5 py-1.5 text-center font-mono text-[11px] tabular-nums";
  return (
    <tr className={cls}>
      <td className="border border-black px-2 py-1.5 text-left text-[11px] whitespace-nowrap">
        {label}
      </td>
      <td className={tdNum}>{c.hadir}</td>
      <td className={tdNum}>{c.baru}</td>
      <td className={tdNum}>{c.lama}</td>
      <td className={tdNum}>{c.imt_sangat_kurus}</td>
      <td className={tdNum}>{c.imt_kurus}</td>
      <td className={tdNum}>{c.imt_normal}</td>
      <td className={tdNum}>{c.imt_gemuk}</td>
      <td className={tdNum}>{c.imt_obesitas}</td>
      <td className={tdNum}>{c.lp_berisiko}</td>
      <td className={tdNum}>{c.lp_tidak_berisiko}</td>
      <td className={tdNum}>{c.td_normal}</td>
      <td className={tdNum}>{c.td_tinggi}</td>
      <td className={tdNum}>{c.gds_normal}</td>
      <td className={tdNum}>{c.gds_tinggi}</td>
      <td className={tdNum}>{c.kolesterol_normal}</td>
      <td className={tdNum}>{c.kolesterol_tinggi}</td>
      <td className={tdNum}>{c.asam_urat_normal}</td>
      <td className={tdNum}>{c.asam_urat_tinggi}</td>
      <td className={tdNum}>{c.puma_rujuk}</td>
      <td className={tdNum}>{c.gejala_tbc}</td>
      <td className={tdNum}>{c.skilas_bermasalah}</td>
      <td className={tdNum}>{c.aks_tidak_mandiri}</td>
      <td className={tdNum}>{c.gangguan_mata}</td>
      <td className={tdNum}>{c.gangguan_telinga}</td>
      <td className={tdNum}>{c.edukasi}</td>
      <td className={tdNum}>{c.pmt}</td>
      <td className={tdNum}>{c.dirujuk}</td>
    </tr>
  );
}

export function PosyanduLaporanView({
  auth,
  onToast,
  initialPosyandu,
  onBack,
}: PosyanduLaporanViewProps) {
  const posyanduNum =
    auth.posyandu !== null && auth.posyandu !== undefined
      ? Number(auth.posyandu)
      : 0;
  const isKaderLocked =
    Number.isInteger(posyanduNum) && posyanduNum >= 1 && posyanduNum <= 4;

  const defaultPeriod = useMemo(() => getDefaultPeriod(), []);
  const todayISO = useMemo(() => getTodayISO(), []);

  const [activeTab, setActiveTab] = useState<LaporanTab>("rekap_bulanan");
  const [posyandu, setPosyandu] = useState<number>(() => {
    if (isKaderLocked) return posyanduNum;
    if (
      initialPosyandu !== undefined &&
      initialPosyandu >= 1 &&
      initialPosyandu <= 4
    ) {
      return initialPosyandu;
    }
    return 1;
  });
  const [bulan, setBulan] = useState<number>(defaultPeriod.bulan);
  const [tahun, setTahun] = useState<number>(defaultPeriod.tahun);

  // State A: Kartu Bantu Per Orang
  const [sasaranList, setSasaranList] = useState<SasaranPosyandu[]>([]);
  const [loadingSasaran, setLoadingSasaran] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterKluster, setFilterKluster] = useState<"semua" | "Dewasa" | "Lansia">("semua");
  const [selectedSasaranId, setSelectedSasaranId] = useState<string>("");
  const [kunjunganSasaran, setKunjunganSasaran] = useState<KunjunganPosyandu[]>([]);
  const [loadingKunjunganSasaran, setLoadingKunjunganSasaran] = useState(false);

  // State B: Rekapitulasi Bulanan
  const [rekapList, setRekapList] = useState<RekapitulasiPosyanduResult[]>([]);
  const [loadingRekap, setLoadingRekap] = useState(false);

  // State C & D: Sasaran Riil & Data Sasaran Dua Penyebut
  const [sasaranRiilRows, setSasaranRiilRows] = useState<SasaranRiilRow[]>(() =>
    cloneDefaultSasaranRiil()
  );
  const [sasaranRiilUsingFallback, setSasaranRiilUsingFallback] = useState(false);
  const [sasaranRiilError, setSasaranRiilError] = useState<string | null>(null);
  const [loadingSasaranRiil, setLoadingSasaranRiil] = useState(false);
  const [dataSasaranReport, setDataSasaranReport] =
    useState<LaporanDataSasaranResult | null>(null);
  const [loadingDataSasaran, setLoadingDataSasaran] = useState(false);

  // State E: Tab Laporan Tambahan & Klaster Anak
  const [extraSasaranList, setExtraSasaranList] = useState<SasaranPosyandu[]>([]);
  const [extraKunjunganAll, setExtraKunjunganAll] = useState<KunjunganPosyandu[]>([]);
  const [extraImunisasiList, setExtraImunisasiList] = useState<ImunisasiAnakRecord[]>([]);
  const [loadingExtra, setLoadingExtra] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfReady, setPdfReady] = useState<GeneratedPdfResult | null>(null);

  const sasaranReqSeqRef = useRef(0);
  const riwayatReqSeqRef = useRef(0);
  const rekapReqSeqRef = useRef(0);
  const dataSasaranReqSeqRef = useRef(0);
  const extraReqSeqRef = useRef(0);

  const yearOptions = useMemo(() => {
    const y = defaultPeriod.tahun;
    return Array.from(new Set([2025, 2026, 2027, 2028, y, tahun])).sort(
      (a, b) => a - b
    );
  }, [defaultPeriod.tahun, tahun]);

  useEffect(() => {
    return () => {
      if (pdfReady?.url) URL.revokeObjectURL(pdfReady.url);
    };
  }, [pdfReady]);

  const loadSasaran = useCallback(async () => {
    const seq = ++sasaranReqSeqRef.current;
    setLoadingSasaran(true);
    setErrorMsg(null);
    try {
      let merged: SasaranPosyandu[] = [];
      if (posyandu === 0) {
        const results = await Promise.allSettled(
          POSYANDU_LIST.map((num) => listSasaranApi(auth, num))
        );
        results.forEach((res, idx) => {
          if (res.status === "fulfilled") {
            const posNum = POSYANDU_LIST[idx];
            merged.push(
              ...res.value.map((s) => ({
                ...s,
                posyandu: s.posyandu || posNum,
              }))
            );
          }
        });
      } else {
        const list = await listSasaranApi(auth, posyandu);
        merged = list.map((s) => ({
          ...s,
          posyandu: s.posyandu || posyandu,
        }));
      }
      if (seq !== sasaranReqSeqRef.current) return;
      merged.sort((a, b) =>
        String(a.nama || "").localeCompare(String(b.nama || ""), "id", {
          sensitivity: "base",
        })
      );
      setSasaranList(merged);
      setSelectedSasaranId((prev) =>
        prev && merged.some((s) => String(s.id_sasaran) === prev) ? prev : ""
      );
    } catch (err) {
      if (seq !== sasaranReqSeqRef.current) return;
      const msg =
        err instanceof Error ? err.message : "Gagal memuat daftar sasaran.";
      setErrorMsg(msg);
      onToast("error", msg);
    } finally {
      if (seq === sasaranReqSeqRef.current) setLoadingSasaran(false);
    }
  }, [auth, posyandu, onToast]);

  const loadKunjunganBySasaran = useCallback(
    async (idSasaran: string) => {
      const seq = ++riwayatReqSeqRef.current;
      if (!idSasaran) {
        setKunjunganSasaran([]);
        return;
      }
      setLoadingKunjunganSasaran(true);
      setErrorMsg(null);
      try {
        const rows = await listKunjunganApi(auth, { id_sasaran: idSasaran });
        if (seq !== riwayatReqSeqRef.current) return;
        setKunjunganSasaran(rows);
      } catch (err) {
        if (seq !== riwayatReqSeqRef.current) return;
        const msg =
          err instanceof Error
            ? err.message
            : "Gagal memuat riwayat kunjungan sasaran.";
        setErrorMsg(msg);
        onToast("error", msg);
        setKunjunganSasaran([]);
      } finally {
        if (seq === riwayatReqSeqRef.current) setLoadingKunjunganSasaran(false);
      }
    },
    [auth, onToast]
  );

  const loadRekapBulanan = useCallback(async () => {
    const seq = ++rekapReqSeqRef.current;
    setLoadingRekap(true);
    setErrorMsg(null);
    setPdfReady(null);
    try {
      const targetPosList = posyandu === 0 ? [...POSYANDU_LIST] : [posyandu];
      const computed: RekapitulasiPosyanduResult[] = [];
      let anyError: string | null = null;

      const perPosResults = await Promise.all(
        targetPosList.map(async (posNum) => {
          const [lapRes, kunRes, sasRes] = await Promise.allSettled([
            laporanBulananApi(auth, posNum, bulan, tahun),
            listKunjunganApi(auth, { posyandu: posNum, bulan, tahun }),
            listSasaranApi(auth, posNum),
          ]);

          let backendLaporan: LaporanBulananPosyandu | null = null;
          if (lapRes.status === "fulfilled") {
            backendLaporan = lapRes.value || null;
          } else {
            anyError =
              lapRes.reason instanceof Error
                ? lapRes.reason.message
                : "Sebagian data laporan_bulanan tidak dapat dimuat.";
          }

          let kunjunganList: KunjunganPosyandu[] = [];
          if (kunRes.status === "fulfilled") {
            kunjunganList = kunRes.value;
          } else if (backendLaporan === null && !anyError) {
            anyError =
              kunRes.reason instanceof Error
                ? kunRes.reason.message
                : "Data list_kunjungan bulan ini tidak dapat dimuat.";
          }

          const sasaran = sasRes.status === "fulfilled" ? sasRes.value : [];

          return computeRekapitulasiBulanan({
            posyandu: posNum,
            bulan,
            tahun,
            kunjunganList,
            sasaranList: sasaran,
            backendLaporan,
          });
        })
      );

      if (seq !== rekapReqSeqRef.current) return;
      computed.push(...perPosResults);
      setRekapList(computed);
      if (anyError && computed.every((c) => c.source === "empty")) {
        setErrorMsg(anyError);
        onToast("error", anyError);
      }
    } catch (err) {
      if (seq !== rekapReqSeqRef.current) return;
      const msg =
        err instanceof Error ? err.message : "Gagal memuat rekapitulasi bulanan.";
      setErrorMsg(msg);
      onToast("error", msg);
    } finally {
      if (seq === rekapReqSeqRef.current) setLoadingRekap(false);
    }
  }, [auth, posyandu, bulan, tahun, onToast]);

  const loadSasaranRiil = useCallback(async (): Promise<SasaranRiilRow[]> => {
    setLoadingSasaranRiil(true);
    setSasaranRiilError(null);
    try {
      const rows = await listSasaranRiilApi(auth);
      if (rows.length > 0) {
        const normalized = normalizeSasaranRiilRows(rows);
        setSasaranRiilRows(normalized);
        setSasaranRiilUsingFallback(false);
        setSasaranRiilError(null);
        return normalized;
      }
      const fallback = cloneDefaultSasaranRiil();
      setSasaranRiilRows(fallback);
      setSasaranRiilUsingFallback(true);
      setSasaranRiilError(null);
      return fallback;
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Gagal memuat sasaran_riil dari server Posyandu.";
      const fallback = cloneDefaultSasaranRiil();
      setSasaranRiilRows(fallback);
      setSasaranRiilUsingFallback(true);
      setSasaranRiilError(msg);
      return fallback;
    } finally {
      setLoadingSasaranRiil(false);
    }
  }, [auth]);

  const loadDataSasaran = useCallback(
    async (riilOverride?: SasaranRiilRow[]) => {
      const seq = ++dataSasaranReqSeqRef.current;
      setLoadingDataSasaran(true);
      setErrorMsg(null);
      setPdfReady(null);
      try {
        const riilRows = riilOverride ?? (await loadSasaranRiil());
        const targetPosList = posyandu === 0 ? [...POSYANDU_LIST] : [posyandu];

        const [masterResults, kunResults] = await Promise.all([
          Promise.allSettled(
            POSYANDU_LIST.map((posNum) => listSasaranApi(auth, posNum))
          ),
          Promise.allSettled(
            targetPosList.map((posNum) =>
              listKunjunganApi(auth, { posyandu: posNum, tahun })
            )
          ),
        ]);

        const masterMerged: SasaranPosyandu[] = [];
        masterResults.forEach((res, idx) => {
          if (res.status === "fulfilled") {
            const posNum = POSYANDU_LIST[idx];
            masterMerged.push(
              ...res.value.map((s) => ({
                ...s,
                posyandu: s.posyandu || posNum,
              }))
            );
          }
        });

        const kunMerged: KunjunganPosyandu[] = [];
        kunResults.forEach((res, idx) => {
          if (res.status === "fulfilled") {
            const posNum = targetPosList[idx];
            kunMerged.push(
              ...res.value.map((k) => ({
                ...k,
                posyandu: k.posyandu || posNum,
              }))
            );
          }
        });

        if (seq !== dataSasaranReqSeqRef.current) return;
        const computed = computeLaporanDataSasaran({
          bulan,
          tahun,
          targetPosyanduList: targetPosList,
          sasaranRiilRows: riilRows,
          sasaranMasterList: masterMerged,
          kunjunganTahunList: kunMerged,
        });
        setDataSasaranReport(computed);
      } catch (err) {
        if (seq !== dataSasaranReqSeqRef.current) return;
        const msg =
          err instanceof Error
            ? err.message
            : "Gagal memuat laporan data sasaran.";
        setErrorMsg(msg);
        onToast("error", msg);
      } finally {
        if (seq === dataSasaranReqSeqRef.current) setLoadingDataSasaran(false);
      }
    },
    [auth, posyandu, bulan, tahun, loadSasaranRiil, onToast]
  );

  const loadExtraData = useCallback(async () => {
    const seq = ++extraReqSeqRef.current;
    setLoadingExtra(true);
    setErrorMsg(null);
    setPdfReady(null);
    try {
      const targetPosList = posyandu === 0 ? [...POSYANDU_LIST] : [posyandu];

      const [sasResults, kunResults] = await Promise.all([
        Promise.allSettled(
          targetPosList.map((posNum) => listSasaranApi(auth, posNum))
        ),
        Promise.allSettled(
          targetPosList.map(async (posNum) => {
            try {
              return await listKunjunganApi(auth, { posyandu: posNum });
            } catch {
              return await listKunjunganApi(auth, { posyandu: posNum, tahun });
            }
          })
        ),
      ]);

      if (activeTab === "cakupan_sasaran") {
        await loadSasaranRiil();
      }
      let imunMerged: ImunisasiAnakRecord[] = [];
      if (
        activeTab === "imunisasi_tertinggal" ||
        activeTab === "cakupan_antigen"
      ) {
        try {
          imunMerged = await listImunisasiAnakApi(
            auth,
            posyandu > 0 ? { posyandu } : {}
          );
        } catch {
          imunMerged = [];
        }
      }

      if (seq !== extraReqSeqRef.current) return;
      setExtraImunisasiList(imunMerged);

      const sasMerged: SasaranPosyandu[] = [];
      sasResults.forEach((res, idx) => {
        if (res.status === "fulfilled") {
          const posNum = targetPosList[idx];
          sasMerged.push(
            ...res.value.map((s) => ({
              ...s,
              posyandu: s.posyandu || posNum,
            }))
          );
        }
      });

      const kunMerged: KunjunganPosyandu[] = [];
      let anyKunError: string | null = null;
      kunResults.forEach((res, idx) => {
        if (res.status === "fulfilled") {
          const posNum = targetPosList[idx];
          kunMerged.push(
            ...res.value.map((k) => ({
              ...k,
              posyandu: k.posyandu || posNum,
            }))
          );
        } else if (!anyKunError) {
          anyKunError =
            res.reason instanceof Error
              ? res.reason.message
              : "Sebagian data kunjungan tidak dapat dimuat.";
        }
      });

      setExtraSasaranList(sasMerged);
      setExtraKunjunganAll(kunMerged);
      if (anyKunError && kunMerged.length === 0) {
        setErrorMsg(anyKunError);
        onToast("error", anyKunError);
      }
    } catch (err) {
      if (seq !== extraReqSeqRef.current) return;
      const msg =
        err instanceof Error
          ? err.message
          : "Gagal memuat data laporan tambahan.";
      setErrorMsg(msg);
      onToast("error", msg);
    } finally {
      if (seq === extraReqSeqRef.current) setLoadingExtra(false);
    }
  }, [auth, posyandu, tahun, activeTab, loadSasaranRiil, onToast]);

  useEffect(() => {
    setPdfReady(null);
    if (activeTab === "kartu_bantu") {
      void loadSasaran();
    } else if (activeTab === "rekap_bulanan") {
      void loadRekapBulanan();
    } else if (activeTab === "data_sasaran") {
      void loadDataSasaran();
    } else if (activeTab === "sasaran_riil") {
      void loadSasaranRiil();
    } else if (isExtraTab(activeTab)) {
      void loadExtraData();
    }
  }, [
    activeTab,
    loadSasaran,
    loadRekapBulanan,
    loadDataSasaran,
    loadSasaranRiil,
    loadExtraData,
  ]);

  useEffect(() => {
    if (activeTab === "kartu_bantu") {
      setPdfReady(null);
      void loadKunjunganBySasaran(selectedSasaranId);
    }
  }, [activeTab, selectedSasaranId, loadKunjunganBySasaran]);

  const selectedSasaran = useMemo(
    () =>
      sasaranList.find((s) => String(s.id_sasaran) === selectedSasaranId) ||
      null,
    [sasaranList, selectedSasaranId]
  );

  const filteredSasaranList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sasaranList.filter((s) => {
      const umur = hitungUmur(s.tanggal_lahir, todayISO);
      const klp =
        getKlasterFromDates(s.tanggal_lahir, todayISO, s.kelompok) ||
        getKelompokUsia(umur) ||
        String(s.kelompok || "");
      if (
        filterKluster !== "semua" &&
        klp.toLowerCase() !== filterKluster.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        String(s.nama || "").toLowerCase().includes(q) ||
        String(s.nik || "").toLowerCase().includes(q) ||
        String(s.alamat || "").toLowerCase().includes(q)
      );
    });
  }, [sasaranList, searchQuery, filterKluster, todayISO]);

  const endDate12Bulan = useMemo(
    () => getLastDayOfMonthISO(bulan, tahun),
    [bulan, tahun]
  );

  const kunjungan12Bulan = useMemo(
    () => filterKunjungan12Bulan(kunjunganSasaran, endDate12Bulan),
    [kunjunganSasaran, endDate12Bulan]
  );

  const selectedSasaranUmur = selectedSasaran
    ? hitungUmur(selectedSasaran.tanggal_lahir, todayISO)
    : null;
  const selectedSasaranKelompok = selectedSasaran
    ? getKlasterFromDates(
        selectedSasaran.tanggal_lahir,
        todayISO,
        selectedSasaran.kelompok
      ) ||
      getKelompokUsia(selectedSasaranUmur) ||
      String(selectedSasaran.kelompok || "")
    : "";
  const isSelectedLansia =
    selectedSasaranKelompok.toLowerCase() === "lansia";
  const showSkilasAksCols =
    isSelectedLansia ||
    kunjungan12Bulan.some(
      (k) => getSkilasSummary(k).hasData || getAksSummary(k).hasData
    );

  const selectedSasaranPosLabel = selectedSasaran?.posyandu
    ? `Posyandu ILP ${selectedSasaran.posyandu} Plosokerep`
    : posyandu > 0
      ? `Posyandu ILP ${posyandu} Plosokerep`
      : "Posyandu ILP Plosokerep";

  const extraKunjunganBulan = useMemo(
    () => filterKunjunganBulan(extraKunjunganAll, bulan, tahun),
    [extraKunjunganAll, bulan, tahun]
  );

  const rujukanReport = useMemo(
    () =>
      computeRujukanReport(
        extraKunjunganBulan,
        extraSasaranList,
        bulan,
        tahun,
        posyandu
      ),
    [extraKunjunganBulan, extraSasaranList, bulan, tahun, posyandu]
  );

  const tidakHadirReport = useMemo(
    () =>
      computeTidakHadirReport(
        extraSasaranList,
        extraKunjunganBulan,
        extraKunjunganAll,
        bulan,
        tahun
      ),
    [extraSasaranList, extraKunjunganBulan, extraKunjunganAll, bulan, tahun]
  );

  const skriningPtmReport = useMemo(
    () =>
      computeSkriningPtmReport(
        extraKunjunganBulan,
        extraSasaranList,
        bulan,
        tahun
      ),
    [extraKunjunganBulan, extraSasaranList, bulan, tahun]
  );

  const rekapAnakReport = useMemo(
    () =>
      computeRekapAnakReport(
        extraSasaranList,
        extraKunjunganBulan,
        extraKunjunganAll,
        bulan,
        tahun
      ),
    [extraSasaranList, extraKunjunganBulan, extraKunjunganAll, bulan, tahun]
  );

  const kartuBantuAnakRows = useMemo(
    () =>
      computeKartuBantuAnakReport(
        extraSasaranList,
        extraKunjunganBulan,
        posyandu
      ),
    [extraSasaranList, extraKunjunganBulan, posyandu]
  );

  const imunisasiTertinggalRows = useMemo(
    () =>
      computeImunisasiTertinggalReport(
        extraSasaranList,
        extraImunisasiList,
        bulan,
        tahun
      ),
    [extraSasaranList, extraImunisasiList, bulan, tahun]
  );

  const cakupanAntigenRows = useMemo(
    () =>
      computeCakupanAntigenReport(
        extraSasaranList,
        extraImunisasiList,
        bulan,
        tahun
      ),
    [extraSasaranList, extraImunisasiList, bulan, tahun]
  );

  const lansiaSkilasAksReport = useMemo(
    () =>
      computeLansiaSkilasAksReport(
        extraKunjunganBulan,
        extraSasaranList,
        bulan,
        tahun
      ),
    [extraKunjunganBulan, extraSasaranList, bulan, tahun]
  );

  const cakupanSasaran5Reports = useMemo(() => {
    const targetPosList = posyandu === 0 ? [...POSYANDU_LIST] : [posyandu];
    const sasaranRiilAvailable =
      !sasaranRiilUsingFallback && sasaranRiilRows.length > 0;
    return targetPosList.map((posNum) =>
      computeCakupanSasaran5Report({
        posyandu: posNum,
        bulan,
        tahun,
        sasaranList: extraSasaranList.filter(
          (s) => Number(s.posyandu_sasaran || s.posyandu || posNum) === posNum
        ),
        kunjunganBulan: extraKunjunganBulan.filter(
          (k) => Number(k.posyandu || posNum) === posNum
        ),
        sasaranRiilRows,
        sasaranRiilAvailable,
      })
    );
  }, [
    posyandu,
    bulan,
    tahun,
    extraSasaranList,
    extraKunjunganBulan,
    sasaranRiilRows,
    sasaranRiilUsingFallback,
  ]);

  const handleRujukanRowUpdated = useCallback(
    (rowKey: string, statusRujukan: StatusRujukan, tanggalTL: string) => {
      const targetRow = rujukanReport.rows.find((r) => r.key === rowKey);
      if (!targetRow) return;
      setExtraKunjunganAll((prev) =>
        prev.map((k) => {
          const sameId =
            Boolean(targetRow.id_kunjungan) &&
            String(k.id_kunjungan || "").trim() === targetRow.id_kunjungan;
          const sameFallback =
            !targetRow.id_kunjungan &&
            String(k.id_sasaran || "").trim() === targetRow.id_sasaran &&
            getKunjunganTanggal(k) === targetRow.tanggal_rujuk &&
            Number(k.posyandu || targetRow.posyandu) === targetRow.posyandu;
          if (!sameId && !sameFallback) return k;
          return {
            ...k,
            status_rujukan: statusRujukan,
            tanggal_tindak_lanjut: tanggalTL,
          };
        })
      );
    },
    [rujukanReport.rows]
  );

  const periodeLabel = `${NAMA_BULAN[bulan - 1] ?? bulan} ${tahun}`;
  const isBusy =
    activeTab === "kartu_bantu"
      ? loadingSasaran || loadingKunjunganSasaran
      : activeTab === "rekap_bulanan"
        ? loadingRekap
        : activeTab === "data_sasaran"
          ? loadingDataSasaran || loadingSasaranRiil
          : activeTab === "sasaran_riil"
            ? loadingSasaranRiil
            : activeTab === "cakupan_sasaran"
              ? loadingExtra || loadingSasaranRiil
              : loadingExtra;

  const canExport =
    activeTab === "kartu_bantu"
      ? Boolean(selectedSasaran) && !loadingKunjunganSasaran
      : activeTab === "rekap_bulanan"
        ? rekapList.length > 0 && !loadingRekap
        : activeTab === "data_sasaran"
          ? Boolean(dataSasaranReport) && !loadingDataSasaran
          : activeTab === "sasaran_riil"
            ? false
            : !loadingExtra &&
              (activeTab === "cakupan_sasaran"
                ? cakupanSasaran5Reports.length > 0
                : true);

  const handleRefresh = () => {
    setPdfReady(null);
    if (activeTab === "kartu_bantu") {
      void loadSasaran();
      if (selectedSasaranId) void loadKunjunganBySasaran(selectedSasaranId);
    } else if (activeTab === "rekap_bulanan") {
      void loadRekapBulanan();
    } else if (activeTab === "data_sasaran") {
      void loadDataSasaran();
    } else if (activeTab === "sasaran_riil") {
      void loadSasaranRiil();
    } else if (isExtraTab(activeTab)) {
      void loadExtraData();
    }
  };

  const handleDownloadPdf = () => {
    if (!canExport) return;
    setPdfBusy(true);
    try {
      if (pdfReady?.url) URL.revokeObjectURL(pdfReady.url);
      let res: GeneratedPdfResult;
      if (activeTab === "kartu_bantu" && selectedSasaran) {
        res = generateKartuBantuPdf(
          selectedSasaran,
          kunjungan12Bulan,
          selectedSasaranPosLabel,
          bulan,
          tahun
        );
      } else if (activeTab === "data_sasaran" && dataSasaranReport) {
        res = generateLaporanDataSasaranPdf(dataSasaranReport, bulan, tahun);
      } else if (activeTab === "rujukan") {
        res = generateRujukanPdf(rujukanReport, posyandu, bulan, tahun);
      } else if (activeTab === "tidak_hadir") {
        res = generateTidakHadirPdf(tidakHadirReport, posyandu, bulan, tahun);
      } else if (activeTab === "skrining_ptm") {
        res = generateSkriningPtmPdf(skriningPtmReport, posyandu, bulan, tahun);
      } else if (activeTab === "lansia_skilas_aks") {
        res = generateLansiaSkilasAksPdf(
          lansiaSkilasAksReport,
          posyandu,
          bulan,
          tahun
        );
      } else if (activeTab === "cakupan_sasaran") {
        res = generateCakupanSasaran5Pdf(cakupanSasaran5Reports, bulan, tahun);
      } else if (activeTab === "rekap_anak") {
        res = generateRekapAnakPdf(rekapAnakReport, posyandu, bulan, tahun);
      } else if (activeTab === "kartu_bantu_anak") {
        res = generateKartuBantuAnakPdf(kartuBantuAnakRows, posyandu, bulan, tahun);
      } else if (activeTab === "imunisasi_tertinggal") {
        res = generateImunisasiTertinggalPdf(
          imunisasiTertinggalRows,
          posyandu,
          bulan,
          tahun
        );
      } else if (activeTab === "cakupan_antigen") {
        res = generateCakupanAntigenPdf(cakupanAntigenRows, posyandu, bulan, tahun);
      } else {
        res = generateRekapitulasiKemenkesPdf(rekapList, bulan, tahun);
      }
      setPdfReady(res);
      onToast("success", `PDF ${res.filename} berhasil dibuat.`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal membuat file PDF A4.";
      onToast("error", msg);
    } finally {
      setPdfBusy(false);
    }
  };

  const temuanLansiaRows = useMemo(
    () =>
      kunjungan12Bulan
        .map((k) => {
          const sk = getSkilasSummary(k);
          const ak = getAksSummary(k);
          if (!sk.hasData && !ak.hasData) return null;
          return {
            key: String(k.id_kunjungan || k.tanggal),
            tanggal: formatTanggalID(k.tanggal),
            skilas: sk.hasData
              ? `${sk.label}${sk.temuan.length > 0 ? ` — ${sk.temuan.join("; ")}` : ""}`
              : "-",
            aks: ak.hasData ? ak.label : "-",
          };
        })
        .filter(
          (r): r is { key: string; tanggal: string; skilas: string; aks: string } =>
            r !== null
        ),
    [kunjungan12Bulan]
  );

  return (
    <div className="box-border w-full max-w-full min-w-0 space-y-4 overflow-x-clip lg:overflow-x-visible">
      {/* Header & kontrol (disembunyikan saat cetak) */}
      <section className="box-border w-full max-w-full rounded-2xl border border-[#E5DDD0] bg-white p-3.5 sm:p-5 print:hidden">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E6F5F1] text-[#0D7A6E]">
              <FileBarChart2 className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold tracking-tight text-[#12332D] sm:text-2xl">
                Laporan Posyandu ILP
              </h1>
              <p className="text-xs text-[#546B66]">
                {auth.nama} · {getPosyanduRoleLabel(auth.role)} · Klaster Dewasa &amp; Lansia (Format Kemenkes)
              </p>
            </div>
          </div>

          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 text-xs font-bold text-[#12332D] hover:bg-[#F5F1E8] sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span>Kembali ke Antrian</span>
            </button>
          ) : null}
        </div>

        {/* Pilihan jenis laporan (bisa digeser horizontal di HP) */}
        <div
          role="tablist"
          aria-label="Jenis laporan Posyandu ILP"
          className="mt-3 flex gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "rekap_bulanan"}
            onClick={() => setActiveTab("rekap_bulanan")}
            className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:text-sm ${
              activeTab === "rekap_bulanan"
                ? "border-[#0F766E] bg-[#0F766E] text-white"
                : "border-[#D8D0C2] bg-[#FCFBF8] text-[#2F4843] hover:bg-[#F5F1E8]"
            }`}
          >
            <ClipboardList className="h-4 w-4 shrink-0" />
            <span>Rekap Kemenkes</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "kartu_bantu"}
            onClick={() => setActiveTab("kartu_bantu")}
            className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:text-sm ${
              activeTab === "kartu_bantu"
                ? "border-[#0F766E] bg-[#0F766E] text-white"
                : "border-[#D8D0C2] bg-[#FCFBF8] text-[#2F4843] hover:bg-[#F5F1E8]"
            }`}
          >
            <UserCheck className="h-4 w-4 shrink-0" />
            <span>Kartu Bantu</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "data_sasaran"}
            onClick={() => setActiveTab("data_sasaran")}
            className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:text-sm ${
              activeTab === "data_sasaran"
                ? "border-[#0F766E] bg-[#0F766E] text-white"
                : "border-[#D8D0C2] bg-[#FCFBF8] text-[#2F4843] hover:bg-[#F5F1E8]"
            }`}
          >
            <Users className="h-4 w-4 shrink-0" />
            <span>Data Sasaran</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "sasaran_riil"}
            onClick={() => setActiveTab("sasaran_riil")}
            className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:text-sm ${
              activeTab === "sasaran_riil"
                ? "border-[#0F766E] bg-[#0F766E] text-white"
                : "border-[#D8D0C2] bg-[#FCFBF8] text-[#2F4843] hover:bg-[#F5F1E8]"
            }`}
          >
            <Settings2 className="h-4 w-4 shrink-0" />
            <span>Sasaran Riil</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "rujukan"}
            onClick={() => setActiveTab("rujukan")}
            className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:text-sm ${
              activeTab === "rujukan"
                ? "border-[#0F766E] bg-[#0F766E] text-white"
                : "border-[#D8D0C2] bg-[#FCFBF8] text-[#2F4843] hover:bg-[#F5F1E8]"
            }`}
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Rujukan &amp; Tindak Lanjut</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "tidak_hadir"}
            onClick={() => setActiveTab("tidak_hadir")}
            className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:text-sm ${
              activeTab === "tidak_hadir"
                ? "border-[#0F766E] bg-[#0F766E] text-white"
                : "border-[#D8D0C2] bg-[#FCFBF8] text-[#2F4843] hover:bg-[#F5F1E8]"
            }`}
          >
            <UserX className="h-4 w-4 shrink-0" />
            <span>Tidak Hadir</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "skrining_ptm"}
            onClick={() => setActiveTab("skrining_ptm")}
            className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:text-sm ${
              activeTab === "skrining_ptm"
                ? "border-[#0F766E] bg-[#0F766E] text-white"
                : "border-[#D8D0C2] bg-[#FCFBF8] text-[#2F4843] hover:bg-[#F5F1E8]"
            }`}
          >
            <Activity className="h-4 w-4 shrink-0" />
            <span>Skrining PTM</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "lansia_skilas_aks"}
            onClick={() => setActiveTab("lansia_skilas_aks")}
            className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:text-sm ${
              activeTab === "lansia_skilas_aks"
                ? "border-[#0F766E] bg-[#0F766E] text-white"
                : "border-[#D8D0C2] bg-[#FCFBF8] text-[#2F4843] hover:bg-[#F5F1E8]"
            }`}
          >
            <HeartPulse className="h-4 w-4 shrink-0" />
            <span>Lansia SKILAS &amp; AKS</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "cakupan_sasaran"}
            onClick={() => setActiveTab("cakupan_sasaran")}
            className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:text-sm ${
              activeTab === "cakupan_sasaran"
                ? "border-[#0F766E] bg-[#0F766E] text-white"
                : "border-[#D8D0C2] bg-[#FCFBF8] text-[#2F4843] hover:bg-[#F5F1E8]"
            }`}
          >
            <PieChart className="h-4 w-4 shrink-0" />
            <span>Cakupan Sasaran</span>
          </button>
          {(
            [
              { id: "rekap_anak", label: "Rekap Anak" },
              { id: "kartu_bantu_anak", label: "Kartu Bantu Anak" },
              { id: "imunisasi_tertinggal", label: "Imunisasi Tertinggal" },
              { id: "cakupan_antigen", label: "Cakupan Antigen" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              onClick={() => setActiveTab(t.id)}
              className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:text-sm ${
                activeTab === t.id
                  ? "border-[#0369A1] bg-[#0369A1] text-white"
                  : "border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1] hover:bg-[#E0F2FE]"
              }`}
            >
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Filter Posyandu, Bulan, Tahun */}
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
              {!isKaderLocked ? (
                <option value={0}>Semua Posyandu (1–4)</option>
              ) : null}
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

        {/* Tombol Muat / Cetak / PDF A4 */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isBusy}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#CBE5DF] bg-[#F2FBF8] px-2 text-xs font-bold text-[#0D6B5F] hover:bg-[#E6F5F1] disabled:opacity-60 sm:text-sm"
          >
            <RefreshCw className={`h-4 w-4 shrink-0 ${isBusy ? "animate-spin" : ""}`} />
            <span>Muat</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={!canExport}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#D8D0C2] bg-white px-2 text-xs font-bold text-[#12332D] hover:bg-[#F5F1E8] disabled:opacity-60 sm:text-sm"
          >
            <Printer className="h-4 w-4 shrink-0" />
            <span>Cetak</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={!canExport || pdfBusy}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-2 text-xs font-bold text-white hover:bg-[#0B5D56] disabled:opacity-60 sm:text-sm"
          >
            {pdfBusy ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <FileDown className="h-4 w-4 shrink-0" />
            )}
            <span>PDF A4</span>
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

      {/* ======================= A. KARTU BANTU PER ORANG ======================= */}
      {activeTab === "kartu_bantu" ? (
        <div className="space-y-4">
          {/* Pemilih Sasaran (disembunyikan saat cetak) */}
          <section className="rounded-2xl border border-[#E5DDD0] bg-white p-3.5 sm:p-4 print:hidden">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <div className="relative sm:col-span-5">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6D827D]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, NIK, atau alamat sasaran..."
                  className="box-border h-11 w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] pr-3 pl-9 text-sm text-[#12332D] focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <select
                  value={filterKluster}
                  onChange={(e) =>
                    setFilterKluster(
                      e.target.value as "semua" | "Dewasa" | "Lansia"
                    )
                  }
                  aria-label="Filter klaster usia"
                  className="box-border h-11 w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 text-sm font-semibold text-[#12332D]"
                >
                  <option value="semua">Semua (Dewasa &amp; Lansia)</option>
                  <option value="Dewasa">Dewasa (18–59 th)</option>
                  <option value="Lansia">Lansia (≥60 th)</option>
                </select>
              </div>

              <div className="sm:col-span-4">
                <select
                  value={selectedSasaranId}
                  onChange={(e) => setSelectedSasaranId(e.target.value)}
                  disabled={loadingSasaran}
                  aria-label="Pilih sasaran untuk Kartu Bantu"
                  className="box-border h-11 w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 text-sm font-semibold text-[#12332D]"
                >
                  <option value="">
                    {loadingSasaran
                      ? "Memuat daftar sasaran..."
                      : `-- Pilih sasaran (${filteredSasaranList.length}) --`}
                  </option>
                  {filteredSasaranList.map((s) => {
                    const u = hitungUmur(s.tanggal_lahir, todayISO);
                    const k = getKelompokUsia(u) || String(s.kelompok || "");
                    return (
                      <option key={String(s.id_sasaran)} value={String(s.id_sasaran)}>
                        {s.nama} ({u !== null ? `${u} th` : "-"}
                        {k ? ` · ${k}` : ""}
                        {posyandu === 0 && s.posyandu ? ` · Pos ${s.posyandu}` : ""})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          </section>

          {!selectedSasaran ? (
            <div className="rounded-2xl border border-[#E5DDD0] bg-white px-4 py-10 text-center text-sm text-[#546B66] print:hidden">
              {loadingSasaran ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[#0F766E]" />
                  Memuat daftar sasaran...
                </span>
              ) : (
                "Pilih nama sasaran di atas untuk menampilkan Kartu Bantu Pemeriksaan siap cetak."
              )}
            </div>
          ) : loadingKunjunganSasaran ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5DDD0] bg-white py-10 text-sm text-[#546B66] print:hidden">
              <Loader2 className="h-5 w-5 animate-spin text-[#0F766E]" />
              <span>Memuat riwayat kunjungan 12 bulan terakhir...</span>
            </div>
          ) : (
            <article className="posyandu-print-sheet box-border w-full max-w-full rounded-2xl border border-black bg-white p-3 text-black sm:p-5">
              {/* Kepala Kartu Hitam Putih */}
              <header className="border-2 border-black px-3 py-2.5 text-center">
                <h2 className="text-sm font-extrabold tracking-wide uppercase sm:text-base">
                  KARTU BANTU PEMERIKSAAN USIA DEWASA DAN LANSIA
                </h2>
                <p className="mt-0.5 text-xs font-semibold sm:text-sm">
                  {selectedSasaranPosLabel} · Kelurahan Plosokerep
                </p>
                <p className="text-[11px]">
                  Puskesmas Pembantu Plosokerep · 12 bulan terakhir s.d. {periodeLabel}
                </p>
              </header>

              {/* Identitas & Riwayat (hitam putih rapi) */}
              <div className="posyandu-print-scroll mt-3 max-w-full overflow-x-auto">
                <table className="posyandu-bw-table w-full min-w-[640px] border-collapse border border-black text-xs">
                  <tbody>
                    <tr>
                      <th className="w-[15%] border border-black bg-[#F0F0F0] px-2 py-1.5 text-left font-bold">
                        Nama Lengkap
                      </th>
                      <td className="w-[35%] border border-black px-2 py-1.5 font-bold">
                        {valDash(selectedSasaran.nama)}
                      </td>
                      <th className="w-[15%] border border-black bg-[#F0F0F0] px-2 py-1.5 text-left font-bold">
                        NIK
                      </th>
                      <td className="w-[35%] border border-black px-2 py-1.5 font-mono">
                        {valDash(selectedSasaran.nik)}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-black bg-[#F0F0F0] px-2 py-1.5 text-left font-bold">
                        Tgl. Lahir / Umur
                      </th>
                      <td className="border border-black px-2 py-1.5">
                        {selectedSasaran.tanggal_lahir
                          ? formatTanggalID(selectedSasaran.tanggal_lahir)
                          : "-"}{" "}
                        ({selectedSasaranUmur !== null ? `${selectedSasaranUmur} th` : "-"} ·{" "}
                        {selectedSasaranKelompok})
                      </td>
                      <th className="border border-black bg-[#F0F0F0] px-2 py-1.5 text-left font-bold">
                        Jenis Kelamin
                      </th>
                      <td className="border border-black px-2 py-1.5">
                        {formatJenisKelaminFull(selectedSasaran.jenis_kelamin)}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-black bg-[#F0F0F0] px-2 py-1.5 text-left font-bold">
                        Alamat / RT-RW
                      </th>
                      <td className="border border-black px-2 py-1.5">
                        {[
                          selectedSasaran.alamat,
                          selectedSasaran.rt_rw
                            ? `RT/RW ${selectedSasaran.rt_rw}`
                            : "",
                        ]
                          .filter(Boolean)
                          .join(", ") || "-"}
                      </td>
                      <th className="border border-black bg-[#F0F0F0] px-2 py-1.5 text-left font-bold">
                        No. HP
                      </th>
                      <td className="border border-black px-2 py-1.5 font-mono">
                        {valDash(selectedSasaran.no_hp)}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-black bg-[#F0F0F0] px-2 py-1.5 text-left font-bold">
                        Status Perkawinan
                      </th>
                      <td className="border border-black px-2 py-1.5">
                        {valDash(selectedSasaran.status_perkawinan)}
                      </td>
                      <th className="border border-black bg-[#F0F0F0] px-2 py-1.5 text-left font-bold">
                        Pekerjaan
                      </th>
                      <td className="border border-black px-2 py-1.5">
                        {valDash(selectedSasaran.pekerjaan)}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-black bg-[#F0F0F0] px-2 py-1.5 text-left font-bold">
                        Riwayat Keluarga
                      </th>
                      <td className="border border-black px-2 py-1.5">
                        {formatRiwayatCardText(selectedSasaran.riwayat_keluarga)}
                      </td>
                      <th className="border border-black bg-[#F0F0F0] px-2 py-1.5 text-left font-bold">
                        Riwayat Diri Sendiri
                      </th>
                      <td className="border border-black px-2 py-1.5">
                        {formatRiwayatCardText(selectedSasaran.riwayat_diri)}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-black bg-[#F0F0F0] px-2 py-1.5 text-left font-bold">
                        Perilaku Berisiko
                      </th>
                      <td colSpan={3} className="border border-black px-2 py-1.5">
                        <span className="inline-block mr-4">
                          <strong>Merokok:</strong> {formatPerilakuYaTidak(selectedSasaran.merokok)}
                        </span>
                        <span className="inline-block mr-4">
                          <strong>Tinggi Gula:</strong> {formatPerilakuYaTidak(selectedSasaran.tinggi_gula)}
                        </span>
                        <span className="inline-block mr-4">
                          <strong>Tinggi Garam:</strong> {formatPerilakuYaTidak(selectedSasaran.tinggi_garam)}
                        </span>
                        <span className="inline-block">
                          <strong>Tinggi Lemak:</strong> {formatPerilakuYaTidak(selectedSasaran.tinggi_lemak)}
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Tabel Kunjungan 12 Bulan Terakhir */}
              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold uppercase">
                    Riwayat Kunjungan 12 Bulan Terakhir ({kunjungan12Bulan.length})
                  </h3>
                  <span className="text-[11px] text-[#444] sm:hidden print:hidden">
                    Geser tabel ke samping →
                  </span>
                </div>

                <div className="posyandu-print-scroll max-w-full overflow-x-auto border border-black">
                  <table className="posyandu-bw-table w-full min-w-[1200px] border-collapse text-[11px]">
                    <thead className="bg-[#EBEBEB]">
                      <tr>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">Tanggal</th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">Jenis</th>
                        <th className="border border-black px-1 py-1.5 text-center font-bold">BB<br />(kg)</th>
                        <th className="border border-black px-1 py-1.5 text-center font-bold">TB<br />(cm)</th>
                        <th className="border border-black px-1 py-1.5 text-center font-bold">IMT</th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">Kategori IMT</th>
                        <th className="border border-black px-1 py-1.5 text-center font-bold">LP<br />(cm)</th>
                        <th className="border border-black px-1 py-1.5 text-center font-bold">LiLA<br />(cm)</th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">Tekanan Darah</th>
                        <th className="border border-black px-1 py-1.5 text-center font-bold">Gula Darah</th>
                        <th className="border border-black px-1 py-1.5 text-center font-bold">Kol.</th>
                        <th className="border border-black px-1 py-1.5 text-center font-bold">Asam Urat</th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">Mata</th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">Telinga</th>
                        <th className="border border-black px-1.5 py-1.5 text-left font-bold">Keluhan</th>
                        <th className="border border-black px-1.5 py-1.5 text-left font-bold">Penilaian</th>
                        <th className="border border-black px-1.5 py-1.5 text-left font-bold">Edukasi</th>
                        <th className="border border-black px-1.5 py-1.5 text-left font-bold">Dirujuk / Alasan</th>
                        <th className="border border-black px-1.5 py-1.5 text-center font-bold">Jadwal Kembali</th>
                        {showSkilasAksCols ? (
                          <>
                            <th className="border border-black px-1.5 py-1.5 text-center font-bold">SKILAS</th>
                            <th className="border border-black px-1.5 py-1.5 text-center font-bold">AKS</th>
                          </>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {kunjungan12Bulan.length === 0 ? (
                        <tr>
                          <td
                            colSpan={showSkilasAksCols ? 21 : 19}
                            className="border border-black px-3 py-5 text-center text-xs"
                          >
                            Belum ada kunjungan dalam 12 bulan terakhir s.d. {periodeLabel}.
                          </td>
                        </tr>
                      ) : (
                        kunjungan12Bulan.map((k, idx) => {
                          const imt5 = classifyIMT5(k.bb, k.tb, k.imt, k.kategori_imt);
                          const tdStr =
                            k.sistol && k.diastol ? `${k.sistol}/${k.diastol}` : "-";
                          const mata = getMataInfo(k);
                          const telinga = getTelingaInfo(k);
                          const rujuk = isItemRujuk(k);
                          const alasan = getAlasanRujuk(k);
                          return (
                            <tr key={`${k.id_kunjungan || k.tanggal}-${idx}`}>
                              <td className="border border-black px-1.5 py-1.5 text-center whitespace-nowrap">
                                {formatTanggalID(k.tanggal)}
                              </td>
                              <td className="border border-black px-1.5 py-1.5 text-center">
                                {valDash(k.jenis_kunjungan || "Baru")}
                              </td>
                              <td className="border border-black px-1 py-1.5 text-center font-mono">
                                {valDash(k.bb)}
                              </td>
                              <td className="border border-black px-1 py-1.5 text-center font-mono">
                                {valDash(k.tb)}
                              </td>
                              <td className="border border-black px-1 py-1.5 text-center font-mono">
                                {imt5.value !== null ? imt5.value.toFixed(1) : "-"}
                              </td>
                              <td className="border border-black px-1.5 py-1.5 text-center whitespace-nowrap">
                                {imt5.label}
                              </td>
                              <td className="border border-black px-1 py-1.5 text-center font-mono">
                                {valDash(k.lingkar_perut)}
                              </td>
                              <td className="border border-black px-1 py-1.5 text-center font-mono">
                                {valDash(k.lila)}
                              </td>
                              <td className="border border-black px-1.5 py-1.5 text-center font-mono whitespace-nowrap">
                                {tdStr}
                              </td>
                              <td className="border border-black px-1 py-1.5 text-center font-mono">
                                {valDash(k.gds)}
                              </td>
                              <td className="border border-black px-1 py-1.5 text-center font-mono">
                                {valDash(k.kolesterol)}
                              </td>
                              <td className="border border-black px-1 py-1.5 text-center font-mono">
                                {valDash(k.asam_urat)}
                              </td>
                              <td className="border border-black px-1.5 py-1.5 text-center">
                                {mata.label}
                              </td>
                              <td className="border border-black px-1.5 py-1.5 text-center">
                                {telinga.label}
                              </td>
                              <td className="border border-black px-1.5 py-1.5">
                                {valDash(k.keluhan)}
                              </td>
                              <td className="border border-black px-1.5 py-1.5">
                                {valDash(k.penilaian)}
                              </td>
                              <td className="border border-black px-1.5 py-1.5">
                                {getEdukasiText(k)}
                              </td>
                              <td className="border border-black px-1.5 py-1.5">
                                {rujuk
                                  ? `Ya${alasan ? `: ${alasan}` : ""}`
                                  : "Tidak"}
                              </td>
                              <td className="border border-black px-1.5 py-1.5 text-center whitespace-nowrap">
                                {k.jadwal_kembali
                                  ? formatTanggalID(normalizeDateInput(k.jadwal_kembali))
                                  : "-"}
                              </td>
                              {showSkilasAksCols ? (
                                <>
                                  <td className="border border-black px-1.5 py-1.5 text-center">
                                    {getSkilasSummary(k).label}
                                  </td>
                                  <td className="border border-black px-1.5 py-1.5 text-center">
                                    {getAksSummary(k).label}
                                  </td>
                                </>
                              ) : null}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Rincian SKILAS & AKS khusus Lansia bila ada */}
              {temuanLansiaRows.length > 0 ? (
                <div className="mt-4">
                  <h3 className="mb-1.5 text-xs font-extrabold uppercase">
                    Rincian Hasil Skrining SKILAS &amp; AKS (Lansia)
                  </h3>
                  <div className="posyandu-print-scroll max-w-full overflow-x-auto border border-black">
                    <table className="posyandu-bw-table w-full min-w-[520px] border-collapse text-xs">
                      <thead className="bg-[#EBEBEB]">
                        <tr>
                          <th className="w-28 border border-black px-2 py-1.5 text-center font-bold">
                            Tanggal
                          </th>
                          <th className="border border-black px-2 py-1.5 text-left font-bold">
                            Hasil SKILAS
                          </th>
                          <th className="w-40 border border-black px-2 py-1.5 text-center font-bold">
                            Hasil AKS
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {temuanLansiaRows.map((row) => (
                          <tr key={row.key}>
                            <td className="border border-black px-2 py-1.5 text-center whitespace-nowrap">
                              {row.tanggal}
                            </td>
                            <td className="border border-black px-2 py-1.5">
                              {row.skilas}
                            </td>
                            <td className="border border-black px-2 py-1.5 text-center">
                              {row.aks}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              <footer className="mt-3 text-[10px] text-black">
                Dicetak dari Sistem Posyandu ILP Pustu Plosokerep · Tanggal cetak:{" "}
                {formatTanggalID(todayISO)}
              </footer>
            </article>
          )}
        </div>
      ) : null}

      {/* ======================= B. REKAPITULASI BULANAN ======================= */}
      {activeTab === "rekap_bulanan" ? (
        loadingRekap ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5DDD0] bg-white py-12 text-sm text-[#546B66] print:hidden">
            <Loader2 className="h-5 w-5 animate-spin text-[#0F766E]" />
            <span>Menghitung rekapitulasi bulanan...</span>
          </div>
        ) : (
          <div className="space-y-5">
            {rekapList.map((rekap, idx) => {
              const posLabel = `Posyandu ILP ${rekap.posyandu} Plosokerep`;
              const b = rekap.backendRingkasan;
              return (
                <article
                  key={rekap.posyandu}
                  className={`posyandu-print-sheet box-border w-full max-w-full rounded-2xl border border-black bg-white p-3 text-black sm:p-5 ${
                    idx > 0 ? "posyandu-page-break" : ""
                  }`}
                >
                  {/* Kop Hitam Putih */}
                  <header className="border-2 border-black px-3 py-2.5 text-center">
                    <h2 className="text-sm font-extrabold tracking-wide uppercase sm:text-base">
                      REKAPITULASI BULANAN POSYANDU ILP DEWASA DAN LANSIA
                    </h2>
                    <p className="mt-0.5 text-xs font-semibold sm:text-sm">
                      {posLabel} · Kelurahan Plosokerep · Periode: {periodeLabel}
                    </p>
                  </header>

                  {rekap.source === "backend_only" && b ? (
                    <div className="mt-2.5 border border-black bg-[#F5F5F5] px-3 py-2 text-[11px]">
                      <strong>Catatan:</strong> Rincian kunjungan per baris belum tersedia dari server untuk bulan ini.
                      Ringkasan dari <code>laporan_bulanan</code>: Total Hadir{" "}
                      <strong>{toNumber(b.total_hadir)}</strong>, Dewasa{" "}
                      <strong>{toNumber(b.dewasa)}</strong>, Lansia{" "}
                      <strong>{toNumber(b.lansia)}</strong>, TD Tinggi{" "}
                      <strong>{toNumber(b.td_tinggi)}</strong>, GDS Tinggi{" "}
                      <strong>{toNumber(b.gds_tinggi)}</strong>, Obesitas{" "}
                      <strong>{toNumber(b.obesitas)}</strong>, Gemuk{" "}
                      <strong>{toNumber(b.gemuk)}</strong>, Kurus{" "}
                      <strong>{toNumber(b.kurus)}</strong>, LP Berisiko{" "}
                      <strong>{toNumber(b.lingkar_perut_berisiko)}</strong>, PUMA Rujuk{" "}
                      <strong>{toNumber(b.puma_rujuk)}</strong>, Suspek TBC{" "}
                      <strong>{toNumber(b.suspek_tbc)}</strong>, SKILAS Rujuk{" "}
                      <strong>{toNumber(b.skilas_rujuk)}</strong>, AKS Tdk Mandiri{" "}
                      <strong>{toNumber(b.aks_tidak_mandiri)}</strong>, Dirujuk{" "}
                      <strong>{toNumber(b.total_dirujuk)}</strong>.
                    </div>
                  ) : null}

                  <div className="mt-3 mb-1 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold">
                      {rekap.source === "kunjungan"
                        ? `Dihitung dari ${rekap.jumlahKunjunganDihitung} data kunjungan bulan ${periodeLabel}.`
                        : rekap.source === "empty"
                          ? `Belum ada data kunjungan tercatat pada ${periodeLabel}.`
                          : `Menampilkan ringkasan laporan_bulanan ${periodeLabel}.`}
                    </span>
                    <span className="text-[11px] text-[#444] sm:hidden print:hidden">
                      Geser tabel ke samping →
                    </span>
                  </div>

                  {/* Tabel Rekapitulasi Kemenkes */}
                  <div className="posyandu-print-scroll max-w-full overflow-x-auto border border-black">
                    <table className="posyandu-bw-table w-full min-w-[1160px] border-collapse text-[11px]">
                      <thead className="bg-[#EBEBEB]">
                        <tr>
                          <th
                            rowSpan={2}
                            className="border border-black px-2 py-1.5 text-left font-bold align-middle whitespace-nowrap"
                          >
                            Klaster / Jenis Kelamin
                          </th>
                          <th colSpan={3} className="border border-black px-1 py-1 text-center font-bold">
                            Sasaran
                          </th>
                          <th colSpan={5} className="border border-black px-1 py-1 text-center font-bold">
                            IMT
                          </th>
                          <th colSpan={2} className="border border-black px-1 py-1 text-center font-bold">
                            Lingkar Perut
                          </th>
                          <th colSpan={2} className="border border-black px-1 py-1 text-center font-bold">
                            TD
                          </th>
                          <th colSpan={2} className="border border-black px-1 py-1 text-center font-bold">
                            Gula Darah
                          </th>
                          <th colSpan={2} className="border border-black px-1 py-1 text-center font-bold">
                            Kolesterol
                          </th>
                          <th colSpan={2} className="border border-black px-1 py-1 text-center font-bold">
                            Asam Urat
                          </th>
                          <th colSpan={6} className="border border-black px-1 py-1 text-center font-bold">
                            Skrining
                          </th>
                          <th colSpan={3} className="border border-black px-1 py-1 text-center font-bold">
                            Layanan
                          </th>
                        </tr>
                        <tr>
                          <th className="border border-black px-1 py-1 text-center font-bold">Hadir</th>
                          <th className="border border-black px-1 py-1 text-center font-bold">Baru</th>
                          <th className="border border-black px-1 py-1 text-center font-bold">Lama</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Sangat Kurus">SK</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Kurus">K</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Normal">N</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Gemuk">G</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Obesitas">Ob</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Berisiko">Ber</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Tidak Berisiko">Tdk</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Normal">N</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Tinggi">T</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Normal">N</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Tinggi">T</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Normal">N</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Tinggi">T</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Normal">N</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Tinggi">T</th>
                          <th className="border border-black px-1 py-1 text-center font-bold">PUMA</th>
                          <th className="border border-black px-1 py-1 text-center font-bold">TBC</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="SKILAS Bermasalah">SKLS</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="AKS Tidak Mandiri">AKS</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Gangguan Mata">Mata</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Gangguan Telinga">Tlga</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Mendapat Edukasi">Edu</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Mendapat PMT">PMT</th>
                          <th className="border border-black px-1 py-1 text-center font-bold" title="Dirujuk">Rjk</th>
                        </tr>
                      </thead>
                      <tbody>
                        <RekapTableRow label="Dewasa · Laki-laki" c={rekap.dewasaL} />
                        <RekapTableRow label="Dewasa · Perempuan" c={rekap.dewasaP} />
                        <RekapTableRow label="Subtotal Dewasa" c={rekap.dewasaSubtotal} bold />
                        <RekapTableRow label="Lansia · Laki-laki" c={rekap.lansiaL} />
                        <RekapTableRow label="Lansia · Perempuan" c={rekap.lansiaP} />
                        <RekapTableRow label="Subtotal Lansia" c={rekap.lansiaSubtotal} bold />
                        <RekapTableRow label="TOTAL (Dewasa + Lansia)" c={rekap.total} bold />
                      </tbody>
                    </table>
                  </div>

                  <p className="mt-1.5 text-[10px] leading-snug text-black">
                    <strong>Keterangan singkatan:</strong> SK=Sangat Kurus (&lt;17), K=Kurus (17–18,4), N=Normal, G=Gemuk (23–24,9), Ob=Obesitas (≥25), LP Ber/Tdk=Lingkar Perut Berisiko (&gt;90 L / &gt;80 P) / Tidak, T=Tinggi, PUMA=PUMA Rujuk (&gt;6), TBC=Gejala TBC (≥2), SKLS=SKILAS Bermasalah (≥1), AKS=AKS Tidak Mandiri (&lt;20), Mata=Gangguan Mata, Tlga=Gangguan Telinga, Edu=Mendapat Edukasi, PMT=Mendapat PMT, Rjk=Dirujuk.
                  </p>

                  {/* Daftar Nama Dirujuk */}
                  <div className="mt-4">
                    <h3 className="mb-1.5 text-xs font-extrabold uppercase">
                      Daftar Nama Sasaran Dirujuk ({rekap.daftarRujuk.length})
                    </h3>
                    <div className="posyandu-print-scroll max-w-full overflow-x-auto border border-black">
                      <table className="posyandu-bw-table w-full min-w-[560px] border-collapse text-xs">
                        <thead className="bg-[#EBEBEB]">
                          <tr>
                            <th className="w-10 border border-black px-2 py-1.5 text-center font-bold">
                              No
                            </th>
                            <th className="border border-black px-2 py-1.5 text-left font-bold">
                              Nama Sasaran
                            </th>
                            <th className="border border-black px-2 py-1.5 text-center font-bold">
                              NIK
                            </th>
                            <th className="border border-black px-2 py-1.5 text-center font-bold">
                              Umur / JK / Klaster
                            </th>
                            <th className="border border-black px-2 py-1.5 text-center font-bold">
                              Tanggal
                            </th>
                            <th className="border border-black px-2 py-1.5 text-left font-bold">
                              Alasan Rujuk
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {rekap.daftarRujuk.length === 0 ? (
                            <tr>
                              <td
                                colSpan={6}
                                className="border border-black px-3 py-4 text-center text-xs"
                              >
                                Tidak ada sasaran yang dirujuk pada {periodeLabel}.
                              </td>
                            </tr>
                          ) : (
                            rekap.daftarRujuk.map((r, rIdx) => (
                              <tr key={`${r.id_sasaran || r.nama}-${rIdx}`}>
                                <td className="border border-black px-2 py-1.5 text-center">
                                  {rIdx + 1}
                                </td>
                                <td className="border border-black px-2 py-1.5 font-semibold">
                                  {valDash(r.nama)}
                                </td>
                                <td className="border border-black px-2 py-1.5 text-center font-mono">
                                  {valDash(r.nik)}
                                </td>
                                <td className="border border-black px-2 py-1.5 text-center whitespace-nowrap">
                                  {r.umur ?? "-"} th / {valDash(r.jenis_kelamin)} /{" "}
                                  {valDash(r.kelompok)}
                                </td>
                                <td className="border border-black px-2 py-1.5 text-center whitespace-nowrap">
                                  {r.tanggal ? formatTanggalID(String(r.tanggal)) : "-"}
                                </td>
                                <td className="border border-black px-2 py-1.5">
                                  {valDash(r.alasan_rujuk || r.alasan)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Blok tanda tangan (tampil saat cetak) */}
                  <div className="posyandu-sig-block mt-6 hidden grid-cols-2 gap-8 text-center text-xs print:grid">
                    <div>
                      <p className="font-bold">Kader Posyandu</p>
                      <div className="mx-auto mt-14 w-48 border-b border-dotted border-black" />
                      <p className="mt-1 text-[11px]">( Nama Terang )</p>
                    </div>
                    <div>
                      <p className="text-[11px]">
                        Plosokerep, {formatTanggalID(todayISO)}
                      </p>
                      <p className="font-bold">Perawat / Bidan Wilayah</p>
                      <div className="mx-auto mt-10 w-48 border-b border-dotted border-black" />
                      <p className="mt-1 text-[11px]">( Nama Terang )</p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : null}

      {/* =========== C & D. LAPORAN DATA SASARAN (DUA PENYEBUT) & TIDAK HADIR =========== */}
      {activeTab === "data_sasaran" ? (
        loadingDataSasaran ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5DDD0] bg-white py-12 text-sm text-[#546B66] print:hidden">
            <Loader2 className="h-5 w-5 animate-spin text-[#0F766E]" />
            <span>Menghitung cakupan dua penyebut &amp; daftar tidak hadir...</span>
          </div>
        ) : dataSasaranReport ? (
          <div className="space-y-5">
            {sasaranRiilError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3.5 py-2.5 text-xs font-medium text-[#9E1C2B] print:hidden"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{sasaranRiilError}</span>
              </div>
            ) : sasaranRiilUsingFallback ? (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-[#F3D892] bg-[#FEF9EC] px-3.5 py-2.5 text-xs font-medium text-[#9A6200] print:hidden"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Sheet <code>sasaran_riil</code> belum terbaca atau masih kosong di server — memakai
                  angka awal resmi RW 1–7 (total 2.327 orang).
                </span>
              </div>
            ) : null}

            {dataSasaranReport.perPosyandu.map((posReport, idx) => (
              <article
                key={posReport.posyandu}
                className={`posyandu-print-sheet box-border w-full max-w-full rounded-2xl border border-black bg-white p-3 text-black sm:p-5 ${
                  idx > 0 ? "posyandu-page-break" : ""
                }`}
              >
                <header className="border-2 border-black px-3 py-2.5 text-center">
                  <h2 className="text-sm font-extrabold tracking-wide uppercase sm:text-base">
                    LAPORAN DATA SASARAN &amp; CAKUPAN (DUA PENYEBUT)
                  </h2>
                  <p className="mt-0.5 text-xs font-semibold sm:text-sm">
                    Posyandu ILP {posReport.posyandu} ({posReport.rwLabel}) · Kelurahan Plosokerep · Periode: {periodeLabel}
                  </p>
                </header>

                <div className="mt-3 mb-1 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold">
                    Posisi akhir bulan: {formatTanggalID(dataSasaranReport.endOfMonthISO)}
                  </span>
                  <span className="text-[11px] text-[#444] sm:hidden print:hidden">
                    Geser tabel ke samping →
                  </span>
                </div>

                <div className="posyandu-print-scroll max-w-full overflow-x-auto border border-black">
                  <table className="posyandu-bw-table w-full min-w-[780px] border-collapse text-[11px]">
                    <thead className="bg-[#EBEBEB]">
                      <tr>
                        <th className="border border-black px-2 py-1.5 text-left font-bold">
                          Kelompok Umur / JK
                        </th>
                        <th className="border border-black px-2 py-1.5 text-center font-bold">
                          Sasaran Riil Wilayah
                        </th>
                        <th className="border border-black px-2 py-1.5 text-center font-bold">
                          Terdaftar Aktif
                        </th>
                        <th className="border border-black px-2 py-1.5 text-center font-bold">
                          Hadir Bulan Ini (Unik)
                        </th>
                        <th className="border border-black px-2 py-1.5 text-center font-bold">
                          Cakupan dari Sasaran Riil
                        </th>
                        <th className="border border-black px-2 py-1.5 text-center font-bold">
                          Cakupan dari Terdaftar
                        </th>
                        <th className="border border-black px-2 py-1.5 text-center font-bold">
                          Hadir Kumulatif Jan–{NAMA_BULAN[bulan - 1]?.slice(0, 3)}
                        </th>
                        <th className="border border-black px-2 py-1.5 text-center font-bold">
                          Cakupan Kumulatif (Riil)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {posReport.rows.map((r) => (
                        <FragmentRow key={r.kelompok_umur} row={r} />
                      ))}
                      <CoverageRow
                        label={`Total Posyandu ${posReport.posyandu} · Laki-laki`}
                        cell={posReport.totalL}
                        bold
                      />
                      <CoverageRow
                        label={`Total Posyandu ${posReport.posyandu} · Perempuan`}
                        cell={posReport.totalP}
                        bold
                      />
                      <CoverageRow
                        label={`TOTAL POSYANDU ${posReport.posyandu} (${posReport.rwLabel})`}
                        cell={posReport.total}
                        bold
                      />
                      {idx === dataSasaranReport.perPosyandu.length - 1 &&
                      dataSasaranReport.perPosyandu.length > 1 ? (
                        <>
                          <CoverageRow
                            label="TOTAL KELURAHAN · Laki-laki"
                            cell={dataSasaranReport.kelurahanTotalL}
                            bold
                          />
                          <CoverageRow
                            label="TOTAL KELURAHAN · Perempuan"
                            cell={dataSasaranReport.kelurahanTotalP}
                            bold
                          />
                          <CoverageRow
                            label="TOTAL KELURAHAN PLOSOKEREP (RW 1–7)"
                            cell={dataSasaranReport.kelurahanTotal}
                            bold
                          />
                        </>
                      ) : null}
                    </tbody>
                  </table>
                </div>

                <p className="mt-1.5 text-[11px] italic text-black">
                  {SASARAN_RIIL_FOOTNOTE}
                </p>

                {/* D. Daftar Tidak Hadir / Kunjungan Rumah */}
                <div className="mt-4">
                  <h3 className="text-xs font-extrabold uppercase">
                    Daftar Tidak Hadir &amp; Kunjungan Rumah ({posReport.tidakHadir.length} orang)
                  </h3>
                  <p className="mt-1 mb-2 rounded-lg border border-black bg-[#F5F5F5] px-3 py-2 text-xs font-semibold">
                    Terdaftar {posReport.total.terdaftar.toLocaleString("id-ID")} dari sasaran riil{" "}
                    {posReport.total.riil.toLocaleString("id-ID")}, belum terdata{" "}
                    {posReport.belumTerdata.toLocaleString("id-ID")} orang
                  </p>

                  <div className="posyandu-print-scroll max-w-full overflow-x-auto border border-black">
                    <table className="posyandu-bw-table w-full min-w-[640px] border-collapse text-xs">
                      <thead className="bg-[#EBEBEB]">
                        <tr>
                          <th className="w-10 border border-black px-2 py-1.5 text-center font-bold">
                            No
                          </th>
                          <th className="border border-black px-2 py-1.5 text-left font-bold">
                            Nama Sasaran
                          </th>
                          <th className="border border-black px-2 py-1.5 text-center font-bold">
                            NIK
                          </th>
                          <th className="border border-black px-2 py-1.5 text-center font-bold">
                            Umur / JK / Klp
                          </th>
                          <th className="border border-black px-2 py-1.5 text-left font-bold">
                            Alamat / RT-RW
                          </th>
                          <th className="border border-black px-2 py-1.5 text-left font-bold">
                            No. HP &amp; Kunjungan Terakhir
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {posReport.tidakHadir.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="border border-black px-3 py-4 text-center text-xs"
                            >
                              Semua sasaran terdaftar aktif di Posyandu {posReport.posyandu} telah hadir pada {periodeLabel}.
                            </td>
                          </tr>
                        ) : (
                          posReport.tidakHadir.map((item, i) => (
                            <tr key={item.id_sasaran || `${item.nama}-${i}`}>
                              <td className="border border-black px-2 py-1.5 text-center">
                                {i + 1}
                              </td>
                              <td className="border border-black px-2 py-1.5 font-semibold">
                                {item.nama}
                                {item.perlu_diperiksa ? (
                                  <span className="ml-1.5 inline-block border border-black px-1 text-[10px] font-bold">
                                    Perlu diperiksa
                                  </span>
                                ) : null}
                              </td>
                              <td className="border border-black px-2 py-1.5 text-center font-mono">
                                {item.nik || "-"}
                              </td>
                              <td className="border border-black px-2 py-1.5 text-center whitespace-nowrap">
                                {item.umur ?? "-"} th / {item.jenis_kelamin || "-"} /{" "}
                                {item.kelompok_umur || "-"}
                              </td>
                              <td className="border border-black px-2 py-1.5">
                                {[item.alamat, item.rt_rw ? `RT/RW ${item.rt_rw}` : ""]
                                  .filter(Boolean)
                                  .join(", ") || "-"}
                              </td>
                              <td className="border border-black px-2 py-1.5">
                                {item.no_hp || "-"}
                                {item.kunjungan_terakhir
                                  ? ` · Terakhir: ${formatTanggalID(item.kunjungan_terakhir)}`
                                  : " · Belum pernah hadir"}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : null
      ) : null}

      {/* =========== A. PENGATURAN SASARAN RIIL =========== */}
      {activeTab === "sasaran_riil" ? (
        loadingSasaranRiil ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5DDD0] bg-white py-12 text-sm text-[#546B66]">
            <Loader2 className="h-5 w-5 animate-spin text-[#0F766E]" />
            <span>Memuat data sasaran riil wilayah...</span>
          </div>
        ) : (
          <SasaranRiilSettingsView
            auth={auth}
            rows={sasaranRiilRows}
            usingFallbackData={sasaranRiilUsingFallback}
            loadError={sasaranRiilError}
            onSaved={(updated) => {
              setSasaranRiilRows(updated);
              setSasaranRiilUsingFallback(false);
              setSasaranRiilError(null);
            }}
            onToast={onToast}
          />
        )
      ) : null}

      {/* =========== 1–5. TAB LAPORAN TAMBAHAN =========== */}
      {isExtraTab(activeTab) ? (
        loadingExtra || (activeTab === "cakupan_sasaran" && loadingSasaranRiil) ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5DDD0] bg-white py-12 text-sm text-[#546B66] print:hidden">
            <Loader2 className="h-5 w-5 animate-spin text-[#0F766E]" />
            <span>Memuat data laporan Posyandu ILP...</span>
          </div>
        ) : activeTab === "rujukan" ? (
          <TabRujukanView
            auth={auth}
            report={rujukanReport}
            posyandu={posyandu}
            periodeLabel={periodeLabel}
            onRowUpdated={handleRujukanRowUpdated}
            onToast={onToast}
          />
        ) : activeTab === "tidak_hadir" ? (
          <TabTidakHadirView
            report={tidakHadirReport}
            posyandu={posyandu}
            periodeLabel={periodeLabel}
          />
        ) : activeTab === "skrining_ptm" ? (
          <TabSkriningPtmView
            report={skriningPtmReport}
            posyandu={posyandu}
            periodeLabel={periodeLabel}
          />
        ) : activeTab === "lansia_skilas_aks" ? (
          <TabLansiaSkilasAksView
            report={lansiaSkilasAksReport}
            posyandu={posyandu}
            periodeLabel={periodeLabel}
          />
        ) : activeTab === "cakupan_sasaran" ? (
          <TabCakupanSasaran5View
            reports={cakupanSasaran5Reports}
            periodeLabel={periodeLabel}
          />
        ) : activeTab === "rekap_anak" ? (
          <TabRekapAnakView
            report={rekapAnakReport}
            periodeLabel={periodeLabel}
            posLabel={
              posyandu === 0 ? "Semua Posyandu (1–4)" : `Posyandu ILP ${posyandu}`
            }
          />
        ) : activeTab === "kartu_bantu_anak" ? (
          <TabKartuBantuAnakView
            rows={kartuBantuAnakRows}
            periodeLabel={periodeLabel}
            posLabel={
              posyandu === 0 ? "Semua Posyandu (1–4)" : `Posyandu ILP ${posyandu}`
            }
          />
        ) : activeTab === "imunisasi_tertinggal" ? (
          <TabImunisasiTertinggalView
            rows={imunisasiTertinggalRows}
            periodeLabel={periodeLabel}
            posLabel={
              posyandu === 0 ? "Semua Posyandu (1–4)" : `Posyandu ILP ${posyandu}`
            }
          />
        ) : activeTab === "cakupan_antigen" ? (
          <TabCakupanAntigenView
            rows={cakupanAntigenRows}
            periodeLabel={periodeLabel}
            posLabel={
              posyandu === 0 ? "Semua Posyandu (1–4)" : `Posyandu ILP ${posyandu}`
            }
          />
        ) : null
      ) : null}
    </div>
  );
}

function FragmentRow({
  row,
}: {
  row: LaporanDataSasaranResult["perPosyandu"][number]["rows"][number];
}) {
  return (
    <>
      <CoverageRow label={`${row.kelompok_umur} th · Laki-laki`} cell={row.L} />
      <CoverageRow label={`${row.kelompok_umur} th · Perempuan`} cell={row.P} />
      <CoverageRow
        label={`Subtotal ${row.kelompok_umur} th`}
        cell={row.total}
        bold
      />
    </>
  );
}
