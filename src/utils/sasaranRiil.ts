import type {
  KelompokUmurRiil,
  KunjunganPosyandu,
  SasaranPosyandu,
  SasaranRiilRow,
} from "../posyanduTypes";
import { normalizeDateInput, toNumber } from "./format";
import { hitungUmur, POSYANDU_LIST } from "./posyandu";
import { getLastDayOfMonthISO, normalizeJenisKelamin } from "./posyanduLaporan";

export const KELOMPOK_UMUR_RIIL_LIST: readonly KelompokUmurRiil[] = [
  "19-44",
  "45-59",
  "60-69",
  "70+",
] as const;

export const POSYANDU_RW_LABEL: Record<number, string> = {
  1: "RW 1–2",
  2: "RW 3",
  3: "RW 4–6",
  4: "RW 7",
};

export const SASARAN_RIIL_FOOTNOTE =
  "Sasaran riil: pendataan wilayah RW 1-7 Kelurahan Plosokerep.";

const DEFAULT_PERIODE = "Pendataan Awal";
const DEFAULT_KETERANGAN =
  "Pendataan wilayah RW 1-7 Kelurahan Plosokerep";

function makeRow(
  posyandu: number,
  kelompok_umur: KelompokUmurRiil,
  laki_laki: number,
  perempuan: number,
  periode = DEFAULT_PERIODE,
  keterangan = DEFAULT_KETERANGAN
): SasaranRiilRow {
  return {
    posyandu,
    kelompok_umur,
    laki_laki,
    perempuan,
    total: laki_laki + perempuan,
    periode,
    keterangan,
  };
}

/**
 * Isi awal resmi sasaran riil wilayah Posyandu ILP Kelurahan Plosokerep.
 * Posyandu 1 (RW 1-2): 640 | Posyandu 2 (RW 3): 404 | Posyandu 3 (RW 4-6): 944 | Posyandu 4 (RW 7): 339
 * Total Kelurahan: 2.327 orang.
 */
export const DEFAULT_SASARAN_RIIL: SasaranRiilRow[] = [
  // Posyandu 1 (RW 1-2) = 640
  makeRow(1, "19-44", 146, 148),
  makeRow(1, "45-59", 101, 91),
  makeRow(1, "60-69", 37, 54),
  makeRow(1, "70+", 32, 31),
  // Posyandu 2 (RW 3) = 404
  makeRow(2, "19-44", 92, 91),
  makeRow(2, "45-59", 52, 61),
  makeRow(2, "60-69", 40, 45),
  makeRow(2, "70+", 8, 15),
  // Posyandu 3 (RW 4-6) = 944
  makeRow(3, "19-44", 247, 243),
  makeRow(3, "45-59", 116, 135),
  makeRow(3, "60-69", 77, 96),
  makeRow(3, "70+", 15, 15),
  // Posyandu 4 (RW 7) = 339
  makeRow(4, "19-44", 63, 76),
  makeRow(4, "45-59", 64, 69),
  makeRow(4, "60-69", 20, 24),
  makeRow(4, "70+", 12, 11),
];

export function cloneDefaultSasaranRiil(): SasaranRiilRow[] {
  return DEFAULT_SASARAN_RIIL.map((r) => ({ ...r }));
}

export function normalizeKelompokUmurRiil(raw: unknown): KelompokUmurRiil | "" {
  const s = String(raw ?? "")
    .trim()
    .replace(/\s+/g, "")
    .replace(/[–—]/g, "-");
  if (s === "19-44" || s === "18-44") return "19-44";
  if (s === "45-59") return "45-59";
  if (s === "60-69") return "60-69";
  if (s === "70+" || s === ">=70" || s === "70keatas") return "70+";
  return "";
}

export function normalizeSasaranRiilRows(
  rows: Partial<SasaranRiilRow>[] | null | undefined
): SasaranRiilRow[] {
  const map = new Map<string, SasaranRiilRow>();
  for (const def of DEFAULT_SASARAN_RIIL) {
    map.set(`${def.posyandu}|${def.kelompok_umur}`, { ...def });
  }
  if (Array.isArray(rows)) {
    for (const r of rows) {
      if (!r) continue;
      const pos = Number(r.posyandu);
      const klp = normalizeKelompokUmurRiil(r.kelompok_umur);
      if (!Number.isInteger(pos) || pos < 1 || pos > 4 || !klp) continue;
      const l = Math.max(0, Math.round(toNumber(r.laki_laki)));
      const p = Math.max(0, Math.round(toNumber(r.perempuan)));
      const existing = map.get(`${pos}|${klp}`);
      map.set(`${pos}|${klp}`, {
        posyandu: pos,
        kelompok_umur: klp,
        laki_laki: l,
        perempuan: p,
        total: l + p,
        periode: String(r.periode ?? existing?.periode ?? DEFAULT_PERIODE).trim(),
        keterangan: String(
          r.keterangan ?? existing?.keterangan ?? DEFAULT_KETERANGAN
        ).trim(),
      });
    }
  }
  const ordered: SasaranRiilRow[] = [];
  for (const pos of POSYANDU_LIST) {
    for (const klp of KELOMPOK_UMUR_RIIL_LIST) {
      const row = map.get(`${pos}|${klp}`);
      if (row) ordered.push(row);
    }
  }
  return ordered;
}

export function canEditSasaranRiil(role: string | undefined): boolean {
  const r = String(role || "").trim().toLowerCase();
  if (!r) return false;
  if (r.includes("kader")) return false;
  return (
    r.includes("admin") ||
    r.includes("perawat") ||
    r.includes("bidan")
  );
}

// =========================================================================
// Pemetaan Wilayah Otomatis (RW 1-7 -> Posyandu 1-4)
// =========================================================================

export function mapRWToPosyandu(rw: number | null): number | null {
  if (rw === null || !Number.isInteger(rw)) return null;
  if (rw === 1 || rw === 2) return 1;
  if (rw === 3) return 2;
  if (rw === 4 || rw === 5 || rw === 6) return 3;
  if (rw === 7) return 4;
  return null;
}

/**
 * Ekstrak nomor RW dari teks RT/RW (misal "02/01", "RT 01 RW 03")
 * atau dari teks alamat (misal "Jl. Mawar RW 05").
 */
export function extractRWNumber(
  rtRw: string | null | undefined,
  alamat?: string | null | undefined
): number | null {
  const rtRwStr = String(rtRw || "").trim();
  const alamatStr = String(alamat || "").trim();

  // 1. Cari pola eksplisit "RW <angka>" pada rt_rw terlebih dahulu, lalu alamat
  const rwExplicit = /rw[\s.:/-]*0*(\d{1,3})/i;
  for (const text of [rtRwStr, alamatStr]) {
    if (!text) continue;
    const m = rwExplicit.exec(text);
    if (m) {
      const n = Number(m[1]);
      if (Number.isInteger(n) && n >= 0) return n;
    }
  }

  // 2. Pola "RT/RW" seperti "02/01" atau "02-01" di kolom rt_rw
  if (rtRwStr) {
    const slash = /^\s*(?:rt[\s.:/-]*)?0*\d{1,3}\s*[/\\-]\s*0*(\d{1,3})\s*$/i.exec(
      rtRwStr
    );
    if (slash) {
      const n = Number(slash[1]);
      if (Number.isInteger(n) && n >= 0) return n;
    }
    const onlyRw = /^0*(\d{1,3})$/.exec(rtRwStr);
    if (onlyRw) {
      // Hanya satu angka tanpa '/' -> terlalu ambigu antara RT atau RW, jangan tebak
      return null;
    }
  }

  return null;
}

export interface WilayahResolution {
  rw: number | null;
  posyandu_sasaran: number;
  perlu_diperiksa: boolean;
  keterangan: string;
}

export function resolvePosyanduFromWilayah(
  rtRw: string | null | undefined,
  alamat: string | null | undefined,
  fallbackPosyandu: number
): WilayahResolution {
  const safeFallback =
    Number.isInteger(fallbackPosyandu) && fallbackPosyandu >= 1 && fallbackPosyandu <= 4
      ? fallbackPosyandu
      : 1;
  const rw = extractRWNumber(rtRw, alamat);
  const mapped = mapRWToPosyandu(rw);

  if (mapped !== null) {
    return {
      rw,
      posyandu_sasaran: mapped,
      perlu_diperiksa: false,
      keterangan: `RW ${rw} → Posyandu ILP ${mapped} (${POSYANDU_RW_LABEL[mapped]})`,
    };
  }

  if (rw === null) {
    return {
      rw: null,
      posyandu_sasaran: safeFallback,
      perlu_diperiksa: true,
      keterangan: `RW kosong/tidak terbaca — diisi dari Posyandu login (${safeFallback}) dan ditandai perlu diperiksa`,
    };
  }

  return {
    rw,
    posyandu_sasaran: safeFallback,
    perlu_diperiksa: true,
    keterangan: `RW ${rw} di luar wilayah 1–7 — diisi dari Posyandu login (${safeFallback}) dan ditandai perlu diperiksa`,
  };
}

export function isSasaranPerluDiperiksa(s: SasaranPosyandu): boolean {
  const flag: unknown = s.perlu_diperiksa;
  if (flag === true || flag === 1) return true;
  const str = String(flag ?? "").trim().toLowerCase();
  if (str === "ya" || str === "true" || str === "1" || str === "perlu diperiksa") {
    return true;
  }
  if (str === "tidak" || str === "false" || str === "0") {
    return false;
  }
  // Jika belum ada flag eksplisit dari server, cek RW di alamat/rt_rw
  const rw = extractRWNumber(s.rt_rw, s.alamat);
  return mapRWToPosyandu(rw) === null;
}

export function getSasaranEffectivePosyandu(s: SasaranPosyandu): number {
  const ps = Number(s.posyandu_sasaran);
  if (Number.isInteger(ps) && ps >= 1 && ps <= 4) return ps;
  const p = Number(s.posyandu);
  if (Number.isInteger(p) && p >= 1 && p <= 4) return p;
  return 0;
}

// =========================================================================
// Aturan Sasaran Terdaftar Aktif pada Akhir Bulan Terpilih
// =========================================================================

const INACTIVE_STATUS_KEYWORDS = [
  "nonaktif",
  "non-aktif",
  "non aktif",
  "tidak aktif",
  "meninggal",
  "pindah",
  "keluar",
  "wafat",
  "hapus",
  "inactive",
];

function isInactiveStatusText(raw: unknown): boolean {
  if (raw === false || raw === 0) return true;
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s) return false;
  if (s === "false" || s === "0" || s === "tidak") return true;
  return INACTIVE_STATUS_KEYWORDS.some((kw) => s.includes(kw));
}

/**
 * Hitung mundur status aktif sasaran pada akhir bulan terpilih berdasarkan
 * kolom `dibuat_pada` dan `tanggal_status` (serta `status`/`status_aktif`).
 */
export function isSasaranAktifPadaAkhirBulan(
  s: SasaranPosyandu,
  endOfMonthISO: string
): boolean {
  const endNorm = normalizeDateInput(endOfMonthISO);
  if (!endNorm || !/^\d{4}-\d{2}-\d{2}$/.test(endNorm)) return true;

  // 1. Jika dibuat_pada ada dan lebih besar dari akhir bulan terpilih, belum terdaftar saat itu
  const dibuatNorm = normalizeDateInput(s.dibuat_pada);
  if (dibuatNorm && /^\d{4}-\d{2}-\d{2}$/.test(dibuatNorm) && dibuatNorm > endNorm) {
    return false;
  }

  // 2. Cek status nonaktif / pindah / meninggal terhadap tanggal_status
  const inactive =
    isInactiveStatusText(s.status) || isInactiveStatusText(s.status_aktif);
  if (inactive) {
    const tglStatus = normalizeDateInput(s.tanggal_status);
    if (tglStatus && /^\d{4}-\d{2}-\d{2}$/.test(tglStatus)) {
      // Jika dinonaktifkan SETELAH akhir bulan terpilih, saat akhir bulan itu masih aktif
      if (tglStatus > endNorm) return true;
      return false;
    }
    // Tanpa tanggal_status, anggap sudah nonaktif
    return false;
  }

  return true;
}

export function getKelompokUmurRiilFromAge(umur: number | null): KelompokUmurRiil | "" {
  if (umur === null || !Number.isFinite(umur)) return "";
  if (umur >= 70) return "70+";
  if (umur >= 60) return "60-69";
  if (umur >= 45) return "45-59";
  if (umur >= 18) return "19-44";
  return "";
}

// =========================================================================
// C. Laporan Data Sasaran (Dua Penyebut) + D. Daftar Tidak Hadir
// =========================================================================

export interface CoverageCell {
  riil: number;
  terdaftar: number;
  hadirBulanIni: number;
  hadirKumulatif: number;
  cakupanRiilPct: number | null;
  cakupanTerdaftarPct: number | null;
  cakupanKumulatifRiilPct: number | null;
}

export interface CoverageAgeGroupRow {
  kelompok_umur: KelompokUmurRiil;
  L: CoverageCell;
  P: CoverageCell;
  total: CoverageCell;
}

export interface TidakHadirItem {
  id_sasaran: string;
  posyandu: number;
  nama: string;
  nik: string;
  umur: number | null;
  jenis_kelamin: "L" | "P" | "";
  kelompok_umur: KelompokUmurRiil | "";
  alamat: string;
  rt_rw: string;
  no_hp: string;
  perlu_diperiksa: boolean;
  kunjungan_terakhir: string;
}

export interface PosyanduCoverageReport {
  posyandu: number;
  rwLabel: string;
  rows: CoverageAgeGroupRow[];
  totalL: CoverageCell;
  totalP: CoverageCell;
  total: CoverageCell;
  belumTerdata: number;
  tidakHadir: TidakHadirItem[];
}

export interface LaporanDataSasaranResult {
  bulan: number;
  tahun: number;
  endOfMonthISO: string;
  perPosyandu: PosyanduCoverageReport[];
  kelurahanTotalL: CoverageCell;
  kelurahanTotalP: CoverageCell;
  kelurahanTotal: CoverageCell;
  kelurahanBelumTerdata: number;
}

function calcPct(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(denominator) || denominator <= 0) return null;
  return Math.round((numerator / denominator) * 1000) / 10;
}

function makeCell(
  riil: number,
  terdaftar: number,
  hadirBulanIni: number,
  hadirKumulatif: number
): CoverageCell {
  return {
    riil,
    terdaftar,
    hadirBulanIni,
    hadirKumulatif,
    cakupanRiilPct: calcPct(hadirBulanIni, riil),
    cakupanTerdaftarPct: calcPct(hadirBulanIni, terdaftar),
    cakupanKumulatifRiilPct: calcPct(hadirKumulatif, riil),
  };
}

function sumCells(a: CoverageCell, b: CoverageCell): CoverageCell {
  return makeCell(
    a.riil + b.riil,
    a.terdaftar + b.terdaftar,
    a.hadirBulanIni + b.hadirBulanIni,
    a.hadirKumulatif + b.hadirKumulatif
  );
}

export function formatPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "-";
  return `${val.toFixed(1).replace(".", ",")}%`;
}

export function computeLaporanDataSasaran(params: {
  bulan: number;
  tahun: number;
  targetPosyanduList: number[];
  sasaranRiilRows: SasaranRiilRow[];
  sasaranMasterList: SasaranPosyandu[];
  kunjunganTahunList: KunjunganPosyandu[];
}): LaporanDataSasaranResult {
  const {
    bulan,
    tahun,
    targetPosyanduList,
    sasaranRiilRows,
    sasaranMasterList,
    kunjunganTahunList,
  } = params;

  const endOfMonthISO = getLastDayOfMonthISO(bulan, tahun);
  const startOfYearISO = `${tahun}-01-01`;
  const monthPrefix = `${tahun}-${String(bulan).padStart(2, "0")}`;

  const riilNormalized = normalizeSasaranRiilRows(sasaranRiilRows);
  const riilMap = new Map<string, SasaranRiilRow>();
  for (const r of riilNormalized) {
    riilMap.set(`${r.posyandu}|${r.kelompok_umur}`, r);
  }

  const masterById = new Map<string, SasaranPosyandu>();
  for (const s of sasaranMasterList) {
    const id = String(s.id_sasaran || "").trim();
    if (id) masterById.set(id, s);
  }

  // Kunjungan tahun berjalan (Jan s.d. akhir bulan terpilih)
  const hadirBulanSetByPos = new Map<number, Set<string>>();
  const hadirKumulatifSetByPos = new Map<number, Set<string>>();
  const latestVisitBySasaran = new Map<string, string>();
  const visitedMetaByKey = new Map<
    string,
    { klp: KelompokUmurRiil; jk: "L" | "P"; pos: number }
  >();

  for (const pos of POSYANDU_LIST) {
    hadirBulanSetByPos.set(pos, new Set());
    hadirKumulatifSetByPos.set(pos, new Set());
  }

  for (const k of kunjunganTahunList) {
    if (!k) continue;
    const tgl = normalizeDateInput(k.tanggal);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) continue;

    const idSasaran = String(k.id_sasaran || "").trim();
    if (!idSasaran) continue;

    const prevLatest = latestVisitBySasaran.get(idSasaran) || "";
    if (tgl <= endOfMonthISO && tgl > prevLatest) {
      latestVisitBySasaran.set(idSasaran, tgl);
    }

    if (tgl < startOfYearISO || tgl > endOfMonthISO) continue;

    const master = masterById.get(idSasaran);
    const pos =
      (master ? getSasaranEffectivePosyandu(master) : 0) ||
      Number(k.posyandu) ||
      0;
    if (pos < 1 || pos > 4) continue;

    const dob = master?.tanggal_lahir || k.tanggal_lahir;
    let umur = hitungUmur(dob, endOfMonthISO);
    if (umur === null && k.umur !== undefined && k.umur !== "") {
      const u = Number(k.umur);
      if (Number.isFinite(u)) umur = Math.floor(u);
    }
    const klp = getKelompokUmurRiilFromAge(umur);
    const jk = normalizeJenisKelamin(master?.jenis_kelamin || k.jenis_kelamin);
    if (!klp || !jk) continue;

    hadirKumulatifSetByPos.get(pos)?.add(idSasaran);
    if (tgl.startsWith(monthPrefix)) {
      hadirBulanSetByPos.get(pos)?.add(idSasaran);
    }
    visitedMetaByKey.set(`${pos}|${idSasaran}`, { klp, jk, pos });
  }

  const perPosyandu: PosyanduCoverageReport[] = [];
  let kelurahanTotalL = makeCell(0, 0, 0, 0);
  let kelurahanTotalP = makeCell(0, 0, 0, 0);

  for (const pos of targetPosyanduList) {
    // Sasaran terdaftar aktif di akhir bulan terpilih untuk posyandu ini
    const activeMasters = sasaranMasterList.filter((s) => {
      if (getSasaranEffectivePosyandu(s) !== pos) return false;
      return isSasaranAktifPadaAkhirBulan(s, endOfMonthISO);
    });

    const terdaftarCount = new Map<string, number>();
    const hadirBulanCount = new Map<string, number>();
    const hadirKumCount = new Map<string, number>();

    const inc = (m: Map<string, number>, key: string) => {
      m.set(key, (m.get(key) || 0) + 1);
    };

    const hadirBulanSet = hadirBulanSetByPos.get(pos) || new Set<string>();
    const hadirKumSet = hadirKumulatifSetByPos.get(pos) || new Set<string>();
    const tidakHadir: TidakHadirItem[] = [];

    for (const s of activeMasters) {
      const id = String(s.id_sasaran || "").trim();
      const umur = hitungUmur(s.tanggal_lahir, endOfMonthISO);
      const klp = getKelompokUmurRiilFromAge(umur);
      const jk = normalizeJenisKelamin(s.jenis_kelamin);
      if (klp && jk) {
        inc(terdaftarCount, `${klp}|${jk}`);
      }
      if (!hadirBulanSet.has(id)) {
        tidakHadir.push({
          id_sasaran: id,
          posyandu: pos,
          nama: String(s.nama || "-"),
          nik: String(s.nik || ""),
          umur,
          jenis_kelamin: jk,
          kelompok_umur: klp,
          alamat: String(s.alamat || ""),
          rt_rw: String(s.rt_rw || ""),
          no_hp: String(s.no_hp || ""),
          perlu_diperiksa: isSasaranPerluDiperiksa(s),
          kunjungan_terakhir: latestVisitBySasaran.get(id) || "",
        });
      }
    }

    // Hitung orang unik hadir bulan ini & kumulatif per kelompok umur & JK
    for (const id of hadirBulanSet) {
      const meta = visitedMetaByKey.get(`${pos}|${id}`);
      if (meta) inc(hadirBulanCount, `${meta.klp}|${meta.jk}`);
    }
    for (const id of hadirKumSet) {
      const meta = visitedMetaByKey.get(`${pos}|${id}`);
      if (meta) inc(hadirKumCount, `${meta.klp}|${meta.jk}`);
    }

    tidakHadir.sort((a, b) => a.nama.localeCompare(b.nama, "id"));

    let posTotalL = makeCell(0, 0, 0, 0);
    let posTotalP = makeCell(0, 0, 0, 0);

    const rows: CoverageAgeGroupRow[] = KELOMPOK_UMUR_RIIL_LIST.map((klp) => {
      const riilRow = riilMap.get(`${pos}|${klp}`);
      const cellL = makeCell(
        riilRow?.laki_laki || 0,
        terdaftarCount.get(`${klp}|L`) || 0,
        hadirBulanCount.get(`${klp}|L`) || 0,
        hadirKumCount.get(`${klp}|L`) || 0
      );
      const cellP = makeCell(
        riilRow?.perempuan || 0,
        terdaftarCount.get(`${klp}|P`) || 0,
        hadirBulanCount.get(`${klp}|P`) || 0,
        hadirKumCount.get(`${klp}|P`) || 0
      );
      posTotalL = sumCells(posTotalL, cellL);
      posTotalP = sumCells(posTotalP, cellP);
      return {
        kelompok_umur: klp,
        L: cellL,
        P: cellP,
        total: sumCells(cellL, cellP),
      };
    });

    const posTotal = sumCells(posTotalL, posTotalP);
    kelurahanTotalL = sumCells(kelurahanTotalL, posTotalL);
    kelurahanTotalP = sumCells(kelurahanTotalP, posTotalP);

    perPosyandu.push({
      posyandu: pos,
      rwLabel: POSYANDU_RW_LABEL[pos] || "-",
      rows,
      totalL: posTotalL,
      totalP: posTotalP,
      total: posTotal,
      belumTerdata: Math.max(0, posTotal.riil - posTotal.terdaftar),
      tidakHadir,
    });
  }

  const kelurahanTotal = sumCells(kelurahanTotalL, kelurahanTotalP);

  return {
    bulan,
    tahun,
    endOfMonthISO,
    perPosyandu,
    kelurahanTotalL,
    kelurahanTotalP,
    kelurahanTotal,
    kelurahanBelumTerdata: Math.max(
      0,
      kelurahanTotal.riil - kelurahanTotal.terdaftar
    ),
  };
}
