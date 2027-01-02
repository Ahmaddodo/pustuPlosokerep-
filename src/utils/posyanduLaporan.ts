import type {
  DaftarRujukItem,
  KunjunganPosyandu,
  LaporanBulananPosyandu,
  SasaranPosyandu,
} from "../posyanduTypes";
import { normalizeDateInput, toNumber } from "./format";
import {
  AKS_ITEMS,
  extractDaftarRujuk,
  formatRiwayatPenyakitDisplay,
  getAlasanRujuk,
  getKelompokUsia,
  getTodayISO,
  hitungUmur,
  isItemRujuk,
  isLingkarPerutBerisiko,
  isYaValue,
  parseKunjunganDetail,
  parseStringList,
  previewAsamUrat,
  previewGDS,
  previewKolesterol,
  previewSkorAKS,
  previewSkorPUMA,
  previewSkorSKILAS,
  previewSkorTBC,
  previewTD,
  SKILAS_ITEMS,
  toYaTidak,
} from "./posyandu";
import { getKlasterFromDates } from "./whoAnak";

export type ImtBucket5 =
  | "sangat_kurus"
  | "kurus"
  | "normal"
  | "gemuk"
  | "obesitas"
  | "";

export interface Imt5Info {
  value: number | null;
  bucket: ImtBucket5;
  label: string;
}

export function classifyIMT5(
  bb: number | string | undefined,
  tb: number | string | undefined,
  existingImt?: number | string | undefined,
  existingKategori?: string | undefined
): Imt5Info {
  let val: number | null = null;
  const b = Number(bb);
  const t = Number(tb);
  if (Number.isFinite(b) && Number.isFinite(t) && b > 0 && t > 0) {
    const meter = t / 100;
    val = Math.round((b / (meter * meter)) * 10) / 10;
  } else if (existingImt !== undefined && existingImt !== null && existingImt !== "") {
    const parsed = Number(existingImt);
    if (Number.isFinite(parsed) && parsed > 0) {
      val = Math.round(parsed * 10) / 10;
    }
  }

  if (val !== null) {
    if (val < 17.0) return { value: val, bucket: "sangat_kurus", label: "Sangat Kurus" };
    if (val < 18.5) return { value: val, bucket: "kurus", label: "Kurus" };
    if (val < 23.0) return { value: val, bucket: "normal", label: "Normal" };
    if (val < 25.0) return { value: val, bucket: "gemuk", label: "Gemuk" };
    return { value: val, bucket: "obesitas", label: "Obesitas" };
  }

  const kat = String(existingKategori || "").trim().toLowerCase();
  if (!kat || kat === "-") return { value: null, bucket: "", label: "-" };
  if (kat.includes("sangat kurus")) return { value: null, bucket: "sangat_kurus", label: "Sangat Kurus" };
  if (kat.includes("kurus")) return { value: null, bucket: "kurus", label: "Kurus" };
  if (kat.includes("obes")) return { value: null, bucket: "obesitas", label: "Obesitas" };
  if (kat.includes("gemuk") || kat.includes("lebih") || kat.includes("over")) {
    return { value: null, bucket: "gemuk", label: "Gemuk" };
  }
  if (kat.includes("normal")) return { value: null, bucket: "normal", label: "Normal" };
  return { value: null, bucket: "", label: String(existingKategori) };
}

export function normalizeJenisKelamin(raw: unknown): "L" | "P" | "" {
  const s = String(raw ?? "").trim().toUpperCase();
  if (!s) return "";
  if (s === "L" || s.startsWith("LAKI") || s === "MALE" || s === "M" || s === "PRIA") {
    return "L";
  }
  if (
    s === "P" ||
    s.startsWith("PEREM") ||
    s.startsWith("WANITA") ||
    s === "FEMALE" ||
    s === "F"
  ) {
    return "P";
  }
  return "";
}

export function formatJenisKelaminFull(raw: unknown): string {
  const jk = normalizeJenisKelamin(raw);
  if (jk === "L") return "Laki-laki";
  if (jk === "P") return "Perempuan";
  return "-";
}

export function formatPerilakuYaTidak(val: unknown): string {
  const yt = toYaTidak(val);
  return yt || "-";
}

export function formatRiwayatCardText(val: unknown): string {
  const txt = formatRiwayatPenyakitDisplay(val);
  return txt === "Tidak tercatat" ? "-" : txt;
}

export function getMataInfo(k: KunjunganPosyandu): {
  status: "Normal" | "Gangguan" | "";
  label: string;
} {
  const ka = String(k.mata_kanan || "").trim();
  const ki = String(k.mata_kiri || "").trim();
  const generic = String((k as Record<string, unknown>).mata || "").trim();
  const flag = (k as Record<string, unknown>).gangguan_mata;

  const isGangguan = (s: string) => s.toLowerCase().includes("gangguan");
  const isNormal = (s: string) => s.toLowerCase().includes("normal");

  const hasGangguan =
    isGangguan(ka) || isGangguan(ki) || isGangguan(generic) || isYaValue(flag);
  const hasNormal = isNormal(ka) || isNormal(ki) || isNormal(generic);

  let label = "-";
  if (ka || ki) {
    if (ka && ki && ka.toLowerCase() === ki.toLowerCase()) {
      label = ka;
    } else {
      const parts: string[] = [];
      if (ka) parts.push(`Ka:${ka}`);
      if (ki) parts.push(`Ki:${ki}`);
      label = parts.join(", ");
    }
  } else if (generic) {
    label = generic;
  } else if (isYaValue(flag)) {
    label = "Gangguan";
  }

  return {
    status: hasGangguan ? "Gangguan" : hasNormal ? "Normal" : "",
    label,
  };
}

export function getTelingaInfo(k: KunjunganPosyandu): {
  status: "Normal" | "Gangguan" | "";
  label: string;
} {
  const ka = String(k.telinga_kanan || "").trim();
  const ki = String(k.telinga_kiri || "").trim();
  const generic = String((k as Record<string, unknown>).telinga || "").trim();
  const flag = (k as Record<string, unknown>).gangguan_telinga;

  const isGangguan = (s: string) => s.toLowerCase().includes("gangguan");
  const isNormal = (s: string) => s.toLowerCase().includes("normal");

  const hasGangguan =
    isGangguan(ka) || isGangguan(ki) || isGangguan(generic) || isYaValue(flag);
  const hasNormal = isNormal(ka) || isNormal(ki) || isNormal(generic);

  let label = "-";
  if (ka || ki) {
    if (ka && ki && ka.toLowerCase() === ki.toLowerCase()) {
      label = ka;
    } else {
      const parts: string[] = [];
      if (ka) parts.push(`Ka:${ka}`);
      if (ki) parts.push(`Ki:${ki}`);
      label = parts.join(", ");
    }
  } else if (generic) {
    label = generic;
  } else if (isYaValue(flag)) {
    label = "Gangguan";
  }

  return {
    status: hasGangguan ? "Gangguan" : hasNormal ? "Normal" : "",
    label,
  };
}

export function getPumaSummary(
  k: KunjunganPosyandu,
  umur: number | null,
  jk: string
): { hasData: boolean; skor: number; rujuk: boolean } {
  const detail = parseKunjunganDetail(k.detail);
  if (detail.puma && Object.values(detail.puma).some((v) => v !== "" && v !== undefined && v !== null)) {
    const res = previewSkorPUMA(
      {
        rokok: (detail.puma.rokok as "0" | "1" | "2" | "") ?? "",
        napas_pendek: detail.puma.napas_pendek ?? "",
        dahak: detail.puma.dahak ?? "",
        batuk: detail.puma.batuk ?? "",
        spirometri: detail.puma.spirometri ?? "",
      },
      umur,
      jk
    );
    return { hasData: true, skor: res.skor, rujuk: res.rujuk };
  }
  if (k.skor_puma !== undefined && k.skor_puma !== null && k.skor_puma !== "") {
    const skor = Number(k.skor_puma);
    if (Number.isFinite(skor)) {
      return { hasData: true, skor, rujuk: skor > 6 };
    }
  }
  return { hasData: false, skor: 0, rujuk: false };
}

export function getTbcSummary(k: KunjunganPosyandu): {
  hasData: boolean;
  skor: number;
  rujuk: boolean;
} {
  const detail = parseKunjunganDetail(k.detail);
  if (detail.tbc && Object.values(detail.tbc).some((v) => v !== "" && v !== undefined && v !== null)) {
    const res = previewSkorTBC({
      batuk: detail.tbc.batuk ?? "",
      demam: detail.tbc.demam ?? "",
      bb_turun: detail.tbc.bb_turun ?? "",
      kontak_erat: detail.tbc.kontak_erat ?? "",
    });
    return { hasData: true, skor: res.skor, rujuk: res.rujuk };
  }
  if (k.skor_tbc !== undefined && k.skor_tbc !== null && k.skor_tbc !== "") {
    const skor = Number(k.skor_tbc);
    if (Number.isFinite(skor)) {
      return { hasData: true, skor, rujuk: skor >= 2 };
    }
  }
  return { hasData: false, skor: 0, rujuk: false };
}

export function getSkilasSummary(k: KunjunganPosyandu): {
  hasData: boolean;
  skor: number;
  bermasalah: boolean;
  temuan: string[];
  label: string;
} {
  const detail = parseKunjunganDetail(k.detail);
  if (detail.skilas) {
    const hasAny = SKILAS_ITEMS.some(
      (it) => detail.skilas?.[it.key] !== undefined && detail.skilas?.[it.key] !== ""
    );
    if (hasAny) {
      const normalized = Object.fromEntries(
        SKILAS_ITEMS.map((it) => [it.key, detail.skilas?.[it.key] ?? ""])
      ) as Record<string, string>;
      const res = previewSkorSKILAS(normalized as never);
      const temuan = SKILAS_ITEMS.filter(
        (it) => detail.skilas?.[it.key] === "Ya"
      ).map((it) => it.label);
      return {
        hasData: true,
        skor: res.skor,
        bermasalah: res.rujuk,
        temuan,
        label: res.rujuk ? `Bermasalah (${res.skor})` : "Normal (0)",
      };
    }
  }
  if (k.skor_skilas !== undefined && k.skor_skilas !== null && k.skor_skilas !== "") {
    const skor = Number(k.skor_skilas);
    if (Number.isFinite(skor)) {
      return {
        hasData: true,
        skor,
        bermasalah: skor >= 1,
        temuan: [],
        label: skor >= 1 ? `Bermasalah (${skor})` : "Normal (0)",
      };
    }
  }
  return { hasData: false, skor: 0, bermasalah: false, temuan: [], label: "-" };
}

export function getAksSummary(k: KunjunganPosyandu): {
  hasData: boolean;
  skor: number;
  tingkat: string;
  isTidakMandiri: boolean;
  label: string;
} {
  const detail = parseKunjunganDetail(k.detail);
  if (detail.aks) {
    const normalized = Object.fromEntries(
      AKS_ITEMS.map((it) => [it.key, detail.aks?.[it.key] ?? ""])
    ) as Record<string, string>;
    const res = previewSkorAKS(normalized as never);
    if (res.filledCount > 0) {
      return {
        hasData: true,
        skor: res.skor,
        tingkat: res.tingkat,
        isTidakMandiri: res.isTidakMandiri,
        label: `${res.skor} (${res.tingkat})`,
      };
    }
  }
  const hasSkor = k.skor_aks !== undefined && k.skor_aks !== null && k.skor_aks !== "";
  const tingkatRaw = String(k.tingkat_aks || "").trim();
  if (hasSkor || (tingkatRaw && tingkatRaw !== "-")) {
    const skor = hasSkor ? Number(k.skor_aks) : NaN;
    let tingkat = tingkatRaw;
    if (!tingkat && Number.isFinite(skor)) {
      if (skor <= 4) tingkat = "Total";
      else if (skor <= 8) tingkat = "Berat";
      else if (skor <= 11) tingkat = "Sedang";
      else if (skor <= 19) tingkat = "Ringan";
      else tingkat = "Mandiri";
    }
    const isTidakMandiri =
      (Number.isFinite(skor) && skor < 20) ||
      (tingkat !== "" && tingkat.toLowerCase() !== "mandiri" && tingkat !== "-");
    const label = Number.isFinite(skor)
      ? `${skor}${tingkat ? ` (${tingkat})` : ""}`
      : tingkat || "-";
    return {
      hasData: true,
      skor: Number.isFinite(skor) ? skor : 0,
      tingkat: tingkat || "-",
      isTidakMandiri,
      label,
    };
  }
  return {
    hasData: false,
    skor: 0,
    tingkat: "-",
    isTidakMandiri: false,
    label: "-",
  };
}

export function getEdukasiText(k: KunjunganPosyandu): string {
  const list = parseStringList(k.topik_edukasi ?? k.edukasi);
  if (list.length > 0) return list.join(", ");
  const cara = String(k.cara_edukasi || "").trim();
  return cara || "-";
}

export function hasMendapatEdukasi(k: KunjunganPosyandu): boolean {
  const list = parseStringList(k.topik_edukasi ?? k.edukasi);
  if (list.length > 0) return true;
  const cara = String(k.cara_edukasi || "").trim();
  return cara.length > 0 && cara !== "-";
}

export function hasMendapatPmt(k: KunjunganPosyandu): boolean {
  if (isYaValue(k.pmt)) return true;
  const jenis = String(k.pmt_jenis || "").trim();
  return jenis.length > 0 && jenis !== "-";
}

export function getLastDayOfMonthISO(bulan: number, tahun: number): string {
  const last = new Date(tahun, bulan, 0).getDate();
  return `${tahun}-${String(bulan).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
}

export function get12MonthsStartISO(endDateISO: string): string {
  const norm = normalizeDateInput(endDateISO) || getTodayISO();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(norm);
  if (!match) return "";
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  // Awal dari 12 bulan terakhir (inklusif bulan akhir)
  const start = new Date(y, m - 11, 1);
  return `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-01`;
}

/**
 * Ambil kunjungan sasaran dalam 12 bulan terakhir sampai akhir periode terpilih,
 * diurutkan kronologis (terlama ke terbaru) untuk Kartu Bantu.
 */
export function filterKunjungan12Bulan(
  kunjunganList: KunjunganPosyandu[],
  endDateISO: string
): KunjunganPosyandu[] {
  const endNorm = normalizeDateInput(endDateISO) || getTodayISO();
  const startNorm = get12MonthsStartISO(endNorm);

  const seen = new Set<string>();
  const filtered = kunjunganList.filter((k) => {
    if (!k) return false;
    const tgl = normalizeDateInput(k.tanggal);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) return false;
    if (startNorm && tgl < startNorm) return false;
    if (tgl > endNorm) return false;
    const key = String(k.id_kunjungan || `${k.id_sasaran}|${tgl}`);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return filtered.sort((a, b) => {
    const da = normalizeDateInput(a.tanggal);
    const db = normalizeDateInput(b.tanggal);
    if (da !== db) return da.localeCompare(db);
    return String(a.id_kunjungan || "").localeCompare(String(b.id_kunjungan || ""));
  });
}

// =========================================================================
// Rekapitulasi Bulanan Dewasa & Lansia (format Kemenkes)
// =========================================================================

export interface RekapCounts {
  hadir: number;
  baru: number;
  lama: number;
  imt_sangat_kurus: number;
  imt_kurus: number;
  imt_normal: number;
  imt_gemuk: number;
  imt_obesitas: number;
  lp_berisiko: number;
  lp_tidak_berisiko: number;
  td_normal: number;
  td_tinggi: number;
  gds_normal: number;
  gds_tinggi: number;
  kolesterol_normal: number;
  kolesterol_tinggi: number;
  asam_urat_normal: number;
  asam_urat_tinggi: number;
  puma_rujuk: number;
  gejala_tbc: number;
  skilas_bermasalah: number;
  aks_tidak_mandiri: number;
  gangguan_mata: number;
  gangguan_telinga: number;
  edukasi: number;
  pmt: number;
  dirujuk: number;
}

export function createEmptyRekapCounts(): RekapCounts {
  return {
    hadir: 0,
    baru: 0,
    lama: 0,
    imt_sangat_kurus: 0,
    imt_kurus: 0,
    imt_normal: 0,
    imt_gemuk: 0,
    imt_obesitas: 0,
    lp_berisiko: 0,
    lp_tidak_berisiko: 0,
    td_normal: 0,
    td_tinggi: 0,
    gds_normal: 0,
    gds_tinggi: 0,
    kolesterol_normal: 0,
    kolesterol_tinggi: 0,
    asam_urat_normal: 0,
    asam_urat_tinggi: 0,
    puma_rujuk: 0,
    gejala_tbc: 0,
    skilas_bermasalah: 0,
    aks_tidak_mandiri: 0,
    gangguan_mata: 0,
    gangguan_telinga: 0,
    edukasi: 0,
    pmt: 0,
    dirujuk: 0,
  };
}

export function sumRekapCounts(a: RekapCounts, b: RekapCounts): RekapCounts {
  const keys = Object.keys(a) as (keyof RekapCounts)[];
  const out = createEmptyRekapCounts();
  for (const key of keys) {
    out[key] = a[key] + b[key];
  }
  return out;
}

export interface RekapitulasiPosyanduResult {
  posyandu: number;
  bulan: number;
  tahun: number;
  dewasaL: RekapCounts;
  dewasaP: RekapCounts;
  dewasaSubtotal: RekapCounts;
  lansiaL: RekapCounts;
  lansiaP: RekapCounts;
  lansiaSubtotal: RekapCounts;
  total: RekapCounts;
  daftarRujuk: DaftarRujukItem[];
  source: "kunjungan" | "backend_only" | "empty";
  jumlahKunjunganDihitung: number;
  backendRingkasan: LaporanBulananPosyandu | null;
}

function resolveKlusterAndJK(
  k: KunjunganPosyandu,
  master: SasaranPosyandu | undefined
): {
  kluster: "Bayi" | "Balita" | "Apras" | "Dewasa" | "Lansia" | "";
  jk: "L" | "P" | "";
  umur: number | null;
} {
  const tglRef = normalizeDateInput(k.tanggal) || undefined;
  const dob = master?.tanggal_lahir || k.tanggal_lahir;
  let umur = hitungUmur(dob, tglRef);
  if (umur === null && k.umur !== undefined && k.umur !== null && k.umur !== "") {
    const u = Number(k.umur);
    if (Number.isFinite(u) && u >= 0) umur = Math.floor(u);
  }
  if (umur === null && master?.umur !== undefined && master?.umur !== null && master?.umur !== "") {
    const u = Number(master.umur);
    if (Number.isFinite(u) && u >= 0) umur = Math.floor(u);
  }

  // Hitung ulang klaster dari tanggal lahir terhadap tanggal kunjungan agar data lama
  // yang terlanjur tersimpan sebagai "Dewasa" tetap terbaca di klaster yang benar.
  const klasterFromDob = getKlasterFromDates(dob, tglRef);
  let kluster: "Bayi" | "Balita" | "Apras" | "Dewasa" | "Lansia" | "" =
    klasterFromDob;
  if (!kluster && dob) {
    // Tanggal lahir valid tetapi usia 6-17 tahun (bukan Bayi/Balita/Apras/Dewasa/Lansia)
    kluster = "";
  } else if (!kluster) {
    kluster = getKelompokUsia(umur);
    if (!kluster) {
      const rawKel = String(k.kelompok || master?.kelompok || "")
        .trim()
        .toLowerCase();
      if (rawKel === "bayi") kluster = "Bayi";
      else if (rawKel === "balita") kluster = "Balita";
      else if (rawKel === "apras" || rawKel.includes("prasekolah"))
        kluster = "Apras";
      else if (rawKel.includes("lansia")) kluster = "Lansia";
      else if (rawKel.includes("dewasa")) kluster = "Dewasa";
    }
  }

  const jk = normalizeJenisKelamin(k.jenis_kelamin || master?.jenis_kelamin);
  return {
    kluster,
    jk,
    umur,
  };
}

function hasPositiveMeasurement(val: unknown): boolean {
  if (val === undefined || val === null || val === "") return false;
  const n = Number(val);
  return Number.isFinite(n) && n > 0;
}

export function computeRekapitulasiBulanan(params: {
  posyandu: number;
  bulan: number;
  tahun: number;
  kunjunganList: KunjunganPosyandu[];
  sasaranList: SasaranPosyandu[];
  backendLaporan: LaporanBulananPosyandu | null;
}): RekapitulasiPosyanduResult {
  const { posyandu, bulan, tahun, kunjunganList, sasaranList, backendLaporan } = params;
  const targetPrefix = `${tahun}-${String(bulan).padStart(2, "0")}`;

  const sasaranById = new Map<string, SasaranPosyandu>();
  for (const s of sasaranList) {
    const id = String(s.id_sasaran || "").trim();
    if (id) sasaranById.set(id, s);
  }

  const seen = new Set<string>();
  const monthlyVisits = kunjunganList.filter((k) => {
    if (!k) return false;
    const tgl = normalizeDateInput(k.tanggal);
    if (!tgl.startsWith(targetPrefix)) return false;

    const idSasaran = String(k.id_sasaran || "").trim();
    const master = idSasaran ? sasaranById.get(idSasaran) : undefined;
    const rowPos = Number(k.posyandu || master?.posyandu || 0);
    if (posyandu > 0 && rowPos > 0 && rowPos !== posyandu) return false;

    const dedupeKey = String(k.id_kunjungan || `${idSasaran}|${tgl}`);
    if (seen.has(dedupeKey)) return false;
    seen.add(dedupeKey);
    return true;
  });

  const dewasaL = createEmptyRekapCounts();
  const dewasaP = createEmptyRekapCounts();
  const lansiaL = createEmptyRekapCounts();
  const lansiaP = createEmptyRekapCounts();
  const daftarRujuk: DaftarRujukItem[] = [];

  let jumlahKunjunganDihitung = 0;

  for (const k of monthlyVisits) {
    const idSasaran = String(k.id_sasaran || "").trim();
    const master = idSasaran ? sasaranById.get(idSasaran) : undefined;
    const { kluster, jk, umur } = resolveKlusterAndJK(k, master);

    // Rekap Kemenkes di tab ini khusus klaster Dewasa & Lansia.
    // Kunjungan Bayi/Balita/Apras atau usia di luar 18+ tidak boleh masuk ke bucket Dewasa.
    if (kluster !== "Dewasa" && kluster !== "Lansia") {
      continue;
    }
    jumlahKunjunganDihitung += 1;

    // Pilih bucket berdasarkan kluster & JK.
    const bucket =
      kluster === "Lansia"
        ? jk === "L"
          ? lansiaL
          : lansiaP
        : jk === "L"
          ? dewasaL
          : dewasaP;

    bucket.hadir += 1;

    const jenisLower = String(k.jenis_kunjungan || "").trim().toLowerCase();
    if (jenisLower === "lama") bucket.lama += 1;
    else bucket.baru += 1;

    // IMT 5 kategori
    const imt5 = classifyIMT5(k.bb, k.tb, k.imt, k.kategori_imt);
    if (imt5.bucket === "sangat_kurus") bucket.imt_sangat_kurus += 1;
    else if (imt5.bucket === "kurus") bucket.imt_kurus += 1;
    else if (imt5.bucket === "normal") bucket.imt_normal += 1;
    else if (imt5.bucket === "gemuk") bucket.imt_gemuk += 1;
    else if (imt5.bucket === "obesitas") bucket.imt_obesitas += 1;

    // Lingkar Perut
    if (hasPositiveMeasurement(k.lingkar_perut)) {
      if (isLingkarPerutBerisiko(k.lingkar_perut, jk || "P")) {
        bucket.lp_berisiko += 1;
      } else {
        bucket.lp_tidak_berisiko += 1;
      }
    }

    // Tekanan Darah
    if (hasPositiveMeasurement(k.sistol) && hasPositiveMeasurement(k.diastol)) {
      const td = previewTD(k.sistol, k.diastol);
      if (td.isTinggi) bucket.td_tinggi += 1;
      else bucket.td_normal += 1;
    }

    // Gula Darah (GDS)
    if (hasPositiveMeasurement(k.gds)) {
      const gds = previewGDS(k.gds);
      if (gds.isTinggi) bucket.gds_tinggi += 1;
      else bucket.gds_normal += 1;
    }

    // Kolesterol
    if (hasPositiveMeasurement(k.kolesterol)) {
      const kol = previewKolesterol(k.kolesterol);
      if (kol.isTinggi) bucket.kolesterol_tinggi += 1;
      else bucket.kolesterol_normal += 1;
    }

    // Asam Urat
    if (hasPositiveMeasurement(k.asam_urat)) {
      const au = previewAsamUrat(k.asam_urat, jk || "P");
      if (au.isTinggi) bucket.asam_urat_tinggi += 1;
      else bucket.asam_urat_normal += 1;
    }

    // Skrining
    const puma = getPumaSummary(k, umur, jk || "P");
    if (puma.rujuk) bucket.puma_rujuk += 1;

    const tbc = getTbcSummary(k);
    if (tbc.rujuk) bucket.gejala_tbc += 1;

    const skilas = getSkilasSummary(k);
    if (skilas.bermasalah) bucket.skilas_bermasalah += 1;

    const aks = getAksSummary(k);
    if (aks.hasData && aks.isTidakMandiri) bucket.aks_tidak_mandiri += 1;

    const mata = getMataInfo(k);
    if (mata.status === "Gangguan") bucket.gangguan_mata += 1;

    const telinga = getTelingaInfo(k);
    if (telinga.status === "Gangguan") bucket.gangguan_telinga += 1;

    // Edukasi & PMT
    if (hasMendapatEdukasi(k)) bucket.edukasi += 1;
    if (hasMendapatPmt(k)) bucket.pmt += 1;

    // Rujukan
    if (isItemRujuk(k)) {
      bucket.dirujuk += 1;
      const alasan = getAlasanRujuk(k);
      daftarRujuk.push({
        id_sasaran: idSasaran,
        nama: String(master?.nama || k.nama || idSasaran || "-"),
        nik: String(master?.nik || k.nik || ""),
        umur: umur ?? "-",
        jenis_kelamin: jk || "-",
        kelompok: kluster,
        tanggal: normalizeDateInput(k.tanggal),
        posyandu: Number(k.posyandu || master?.posyandu || posyandu),
        alasan_rujuk: alasan || "Dirujuk",
      });
    }
  }

  daftarRujuk.sort((a, b) => {
    const da = normalizeDateInput(String(a.tanggal || ""));
    const db = normalizeDateInput(String(b.tanggal || ""));
    if (da !== db) return da.localeCompare(db);
    return String(a.nama || "").localeCompare(String(b.nama || ""), "id");
  });

  const dewasaSubtotal = sumRekapCounts(dewasaL, dewasaP);
  const lansiaSubtotal = sumRekapCounts(lansiaL, lansiaP);
  const total = sumRekapCounts(dewasaSubtotal, lansiaSubtotal);

  const backendHasTotals =
    backendLaporan !== null && toNumber(backendLaporan.total_hadir) > 0;

  let source: "kunjungan" | "backend_only" | "empty" = "empty";
  let finalDaftarRujuk = daftarRujuk;
  if (jumlahKunjunganDihitung > 0) {
    source = "kunjungan";
    if (finalDaftarRujuk.length === 0 && backendLaporan) {
      const fromBackend = extractDaftarRujuk(backendLaporan);
      if (fromBackend.length > 0 && total.dirujuk > 0) {
        finalDaftarRujuk = fromBackend;
      }
    }
  } else if (backendHasTotals && monthlyVisits.length === 0) {
    source = "backend_only";
    finalDaftarRujuk = extractDaftarRujuk(backendLaporan);
  }

  return {
    posyandu,
    bulan,
    tahun,
    dewasaL,
    dewasaP,
    dewasaSubtotal,
    lansiaL,
    lansiaP,
    lansiaSubtotal,
    total,
    daftarRujuk: finalDaftarRujuk,
    source,
    jumlahKunjunganDihitung,
    backendRingkasan: backendLaporan,
  };
}
