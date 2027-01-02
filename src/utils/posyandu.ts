import type {
  AksData,
  DaftarRujukItem,
  KunjunganDetail,
  KunjunganPosyandu,
  LaporanBulananPosyandu,
  PumaData,
  SkilasData,
  TbcData,
} from "../posyanduTypes";
import { normalizeDateInput, toNumber } from "./format";

export const POSYANDU_LIST = [1, 2, 3, 4] as const;

export const PENYAKIT_OPTIONS = [
  "Hipertensi",
  "DM",
  "Stroke",
  "Jantung",
  "Kanker",
  "Kolesterol Tinggi",
] as const;

export const FAKTOR_RISIKO_OPTIONS = [
  "Hipertensi",
  "Diabetes Melitus",
  "Merokok / Paparan Asap",
  "Kurang Aktivitas Fisik",
  "Tinggi Gula",
  "Tinggi Garam",
  "Tinggi Lemak",
  "Kurang Sayur & Buah",
  "Obesitas / Berat Berlebih",
  "Kolesterol Tinggi",
  "Riwayat Stres",
] as const;

export const TOPIK_EDUKASI_OPTIONS = [
  "Pola makan seimbang (GGL: kurangi gula, garam, lemak)",
  "Diet rendah garam & kontrol tekanan darah",
  "Diet rendah gula & pencegahan diabetes",
  "Aktivitas fisik minimal 30 menit/hari",
  "Berhenti merokok & hindari asap rokok",
  "Pencegahan & deteksi dini TBC",
  "Jaga berat badan ideal",
  "Kepatuhan minum obat & kontrol rutin",
  "Kesehatan jiwa & tidur cukup",
  "Pencegahan jatuh & kemandirian lansia",
  "Tindak lanjut rujukan ke Pustu / Puskesmas",
] as const;

export const CARA_EDUKASI_OPTIONS = [
  "Konseling perorangan",
  "Penyuluhan kelompok",
  "Leaflet / media cetak",
  "Konseling + media cetak",
] as const;

export const SARAN_KESEPAKATAN_SEHAT =
  "Pertahankan pola makan seimbang dan aktivitas fisik, tidak merokok, tidur cukup, datang lagi bulan depan.";

export const SKILAS_ITEMS: { key: keyof SkilasData; label: string }[] = [
  { key: "orientasi_waktu_tempat", label: "Kesulitan orientasi waktu dan tempat" },
  { key: "ulang_3_kata", label: "Tidak mampu mengulang 3 kata" },
  { key: "tes_berdiri_kursi", label: "Gagal tes berdiri dari kursi" },
  { key: "bb_berkurang_3kg", label: "BB berkurang >3 kg dalam 3 bulan" },
  { key: "hilang_nafsu_makan", label: "Hilang nafsu makan" },
  { key: "lila_kurang_21", label: "LiLA < 21 cm" },
  { key: "masalah_mata", label: "Masalah pada mata" },
  { key: "tes_melihat", label: "Gangguan tes melihat" },
  { key: "tes_bisik", label: "Gangguan tes bisik" },
  { key: "perasaan_sedih", label: "Perasaan sedih atau tertekan" },
  { key: "sedikit_minat", label: "Sedikit minat atau kesenangan" },
];

export const AKS_ITEMS: {
  key: keyof AksData;
  label: string;
  options: { value: string; label: string }[];
}[] = [
  {
    key: "bab",
    label: "1. Mengendalikan rangsang BAB",
    options: [
      { value: "0", label: "0 · Tidak terkendali" },
      { value: "1", label: "1 · Kadang tak terkendali" },
      { value: "2", label: "2 · Terkendali teratur" },
    ],
  },
  {
    key: "bak",
    label: "2. Mengendalikan rangsang BAK",
    options: [
      { value: "0", label: "0 · Tidak terkendali" },
      { value: "1", label: "1 · Kadang tak terkendali" },
      { value: "2", label: "2 · Mandiri" },
    ],
  },
  {
    key: "membersihkan_diri",
    label: "3. Membersihkan diri (cuci muka, sisir, sikat gigi)",
    options: [
      { value: "0", label: "0 · Butuh pertolongan" },
      { value: "1", label: "1 · Mandiri" },
    ],
  },
  {
    key: "wc",
    label: "4. Penggunaan WC (in/out, lepas/pakai celana)",
    options: [
      { value: "0", label: "0 · Tergantung orang lain" },
      { value: "1", label: "1 · Perlu pertolongan sebagian" },
      { value: "2", label: "2 · Mandiri" },
    ],
  },
  {
    key: "makan",
    label: "5. Makan dan minum",
    options: [
      { value: "0", label: "0 · Tidak mampu" },
      { value: "1", label: "1 · Perlu bantuan memotong" },
      { value: "2", label: "2 · Mandiri" },
    ],
  },
  {
    key: "bergerak",
    label: "6. Bergerak dari kursi roda ke tempat tidur",
    options: [
      { value: "0", label: "0 · Tidak mampu" },
      { value: "1", label: "1 · Bantuan 2 orang" },
      { value: "2", label: "2 · Bantuan 1 orang" },
      { value: "3", label: "3 · Mandiri" },
    ],
  },
  {
    key: "berjalan",
    label: "7. Berjalan di tempat rata",
    options: [
      { value: "0", label: "0 · Tidak mampu" },
      { value: "1", label: "1 · Bisa dengan kursi roda" },
      { value: "2", label: "2 · Bantuan 1 orang" },
      { value: "3", label: "3 · Mandiri" },
    ],
  },
  {
    key: "berpakaian",
    label: "8. Berpakaian (memasang tali sepatu/kancing)",
    options: [
      { value: "0", label: "0 · Tergantung orang lain" },
      { value: "1", label: "1 · Sebagian dibantu" },
      { value: "2", label: "2 · Mandiri" },
    ],
  },
  {
    key: "tangga",
    label: "9. Naik turun tangga",
    options: [
      { value: "0", label: "0 · Tidak mampu" },
      { value: "1", label: "1 · Butuh pertolongan" },
      { value: "2", label: "2 · Mandiri" },
    ],
  },
  {
    key: "mandi",
    label: "10. Mandi",
    options: [
      { value: "0", label: "0 · Tergantung orang lain" },
      { value: "1", label: "1 · Mandiri" },
    ],
  },
];

export function getTodayISO(refDate: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(refDate);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback UTC+7 (Asia/Jakarta tidak memakai DST)
  }
  const j = new Date(refDate.getTime() + 7 * 60 * 60 * 1000);
  const y = j.getUTCFullYear();
  const m = String(j.getUTCMonth() + 1).padStart(2, "0");
  const d = String(j.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getKunjunganTanggal(
  item:
    | (Pick<KunjunganPosyandu, "tanggal"> & { tanggal_pelayanan?: string })
    | null
    | undefined
): string {
  if (!item) return "";
  return normalizeDateInput(item.tanggal_pelayanan || item.tanggal);
}

export function hasKunjunganPadaTanggal(
  idSasaran: string | number | null | undefined,
  kunjunganList: KunjunganPosyandu[],
  tanggalPelayanan: string
): boolean {
  const sid = String(idSasaran ?? "").trim();
  const target = normalizeDateInput(tanggalPelayanan);
  if (!sid || !target || !/^\d{4}-\d{2}-\d{2}$/.test(target)) return false;
  return kunjunganList.some((r) => {
    if (!r) return false;
    const rowSid = String(r.id_sasaran ?? "").trim();
    if (rowSid !== sid) return false;
    return getKunjunganTanggal(r) === target;
  });
}

export function filterSelesaiByTanggal(
  list: KunjunganPosyandu[],
  tanggalPelayanan: string
): KunjunganPosyandu[] {
  const target = normalizeDateInput(tanggalPelayanan);
  if (!target || !/^\d{4}-\d{2}-\d{2}$/.test(target)) return [];
  return list.filter((item) => {
    if (!item) return false;
    return getKunjunganTanggal(item) === target;
  });
}

export function addOneMonthISO(dateStr: string): string {
  const norm = normalizeDateInput(dateStr) || getTodayISO();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(norm);
  if (!match) return getTodayISO();
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  const target = new Date(y, m + 1, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d, lastDay));
  const ry = target.getFullYear();
  const rm = String(target.getMonth() + 1).padStart(2, "0");
  const rd = String(target.getDate()).padStart(2, "0");
  return `${ry}-${rm}-${rd}`;
}

export function hitungUmur(
  tanggalLahir: string | null | undefined,
  refDateStr?: string
): number | null {
  const norm = normalizeDateInput(tanggalLahir);
  if (!norm) return null;
  const dob = new Date(`${norm}T00:00:00`);
  if (Number.isNaN(dob.getTime())) return null;
  const ref = refDateStr
    ? new Date(`${normalizeDateInput(refDateStr)}T00:00:00`)
    : new Date();
  if (Number.isNaN(ref.getTime())) return null;
  let age = ref.getFullYear() - dob.getFullYear();
  const mDiff = ref.getMonth() - dob.getMonth();
  if (mDiff < 0 || (mDiff === 0 && ref.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

export function getKelompokUsia(umur: number | null): "Dewasa" | "Lansia" | "" {
  if (umur === null || !Number.isFinite(umur)) return "";
  if (umur >= 60) return "Lansia";
  if (umur >= 18) return "Dewasa";
  return "";
}

export function isYaValue(val: unknown): boolean {
  if (val === true) return true;
  const s = String(val ?? "").trim().toLowerCase();
  return s === "ya" || s === "yes" || s === "true" || s === "1";
}

export function toYaTidak(val: unknown): "Ya" | "Tidak" | "" {
  if (val === true) return "Ya";
  if (val === false) return "Tidak";
  const s = String(val ?? "").trim().toLowerCase();
  if (s === "ya" || s === "yes" || s === "true" || s === "1") return "Ya";
  if (s === "tidak" || s === "no" || s === "false" || s === "0") return "Tidak";
  return "";
}

export function parseStringList(val: unknown): string[] {
  if (Array.isArray(val)) return val.map((v) => String(v).trim()).filter(Boolean);
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((v) => String(v).trim()).filter(Boolean);
        }
      } catch {
        // fallback comma split
      }
    }
    return trimmed
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (val && typeof val === "object") {
    return Object.entries(val as Record<string, unknown>)
      .filter(([, v]) => isYaValue(v))
      .map(([k]) => k);
  }
  return [];
}

export function parseKunjunganDetail(detail: unknown): KunjunganDetail {
  if (!detail) return {};
  if (typeof detail === "object" && !Array.isArray(detail)) {
    return detail as KunjunganDetail;
  }
  if (typeof detail === "string") {
    let current: unknown = detail.trim();
    if (!current || current === "{}") return {};
    for (let i = 0; i < 2; i++) {
      if (typeof current !== "string") break;
      try {
        current = JSON.parse(current);
      } catch {
        return {};
      }
    }
    if (current && typeof current === "object" && !Array.isArray(current)) {
      return current as KunjunganDetail;
    }
  }
  return {};
}

export function getKunjunganDetail(
  item: { detail?: unknown; detail_json?: unknown } | null | undefined
): KunjunganDetail {
  if (!item) return {};
  const fromDetail = parseKunjunganDetail(item.detail);
  const fromDetailJson = parseKunjunganDetail(item.detail_json);
  const hasDetail = Object.keys(fromDetail).length > 0;
  const hasDetailJson = Object.keys(fromDetailJson).length > 0;
  if (hasDetailJson && !hasDetail) return fromDetailJson;
  if (hasDetail && !hasDetailJson) return fromDetail;
  return { ...fromDetail, ...fromDetailJson };
}

const DETAIL_SECTION_ORDER = [
  "pengukuran",
  "anak",
  "lab",
  "ptm",
  "mata_telinga",
  "puma",
  "tbc",
  "skilas",
  "aks",
  "asi_mpasi",
  "vitamin_a",
  "obat_cacing",
  "kpsp",
  "skrining_lain",
  "konsultasi",
  "saran_rujuk",
] as const;

function isMeaningfulDetailValue(val: unknown): boolean {
  if (val === null || val === undefined) return false;
  if (typeof val === "string") return val.trim() !== "";
  if (typeof val === "number") return Number.isFinite(val);
  if (typeof val === "boolean") return true;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === "object") return Object.keys(val as Record<string, unknown>).length > 0;
  return false;
}

export function pruneEmptyDetailSection<T extends Record<string, unknown>>(
  section: T | null | undefined
): Partial<T> | undefined {
  if (!section || typeof section !== "object" || Array.isArray(section)) {
    return undefined;
  }
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(section)) {
    if (val === null || val === undefined) continue;
    if (typeof val === "string") {
      if (val.trim() !== "") out[key] = val;
      continue;
    }
    if (typeof val === "number") {
      if (Number.isFinite(val)) out[key] = val;
      continue;
    }
    if (typeof val === "boolean") {
      out[key] = val;
      continue;
    }
    if (Array.isArray(val)) {
      const cleaned = val
        .map((entry) => (typeof entry === "string" ? entry.trim() : entry))
        .filter((entry) => entry !== "" && entry !== null && entry !== undefined);
      if (cleaned.length > 0) out[key] = cleaned;
      continue;
    }
    if (typeof val === "object") {
      const nested = pruneEmptyDetailSection(val as Record<string, unknown>);
      if (nested) out[key] = nested;
    }
  }
  return Object.keys(out).length > 0 ? (out as Partial<T>) : undefined;
}

export function compactDetailPayload(
  raw: Record<string, unknown> | null | undefined
): KunjunganDetail {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (val === null || val === undefined) continue;
    if (typeof val === "string") {
      if (val.trim() !== "") out[key] = val;
      continue;
    }
    if (typeof val === "number") {
      if (Number.isFinite(val)) out[key] = val;
      continue;
    }
    if (typeof val === "boolean") {
      out[key] = val;
      continue;
    }
    if (Array.isArray(val)) {
      if (val.length > 0) out[key] = val;
      continue;
    }
    if (typeof val === "object") {
      const pruned = pruneEmptyDetailSection(val as Record<string, unknown>);
      if (pruned) out[key] = pruned;
    }
  }
  return out as KunjunganDetail;
}

export function getDetailSectionKeys(detail: unknown): string[] {
  const parsed = parseKunjunganDetail(detail);
  const nonEmptyKeys = Object.entries(parsed)
    .filter(([, val]) => isMeaningfulDetailValue(val))
    .map(([key]) => key);
  const orderMap = new Map<string, number>(
    DETAIL_SECTION_ORDER.map((k, idx) => [k, idx])
  );
  return nonEmptyKeys.sort((a, b) => {
    const ia = orderMap.has(a) ? (orderMap.get(a) as number) : 999;
    const ib = orderMap.has(b) ? (orderMap.get(b) as number) : 999;
    if (ia !== ib) return ia - ib;
    return a.localeCompare(b);
  });
}

export function formatDetailSectionsLabel(detailOrKeys: unknown): string {
  const keys = Array.isArray(detailOrKeys)
    ? (detailOrKeys as string[])
    : getDetailSectionKeys(detailOrKeys);
  return keys.length > 0 ? keys.join(", ") : "(kosong)";
}

export interface DetailReadbackResult {
  sentKeys: string[];
  serverKeys: string[];
  missingKeys: string[];
  hasMismatch: boolean;
}

export function compareDetailSections(
  sentDetail: unknown,
  serverDetail: unknown
): DetailReadbackResult {
  const sentKeys = getDetailSectionKeys(sentDetail);
  const serverKeys = getDetailSectionKeys(serverDetail);
  const serverSet = new Set(serverKeys);
  const missingKeys = sentKeys.filter((k) => !serverSet.has(k));
  return {
    sentKeys,
    serverKeys,
    missingKeys,
    hasMismatch: missingKeys.length > 0,
  };
}

export function previewIMT(
  bb: number | string | undefined,
  tb: number | string | undefined
): { value: number | null; kategori: string; isTinggi: boolean; isKurus: boolean } {
  const b = Number(bb);
  const t = Number(tb);
  if (!Number.isFinite(b) || !Number.isFinite(t) || b <= 0 || t <= 0) {
    return { value: null, kategori: "-", isTinggi: false, isKurus: false };
  }
  const meter = t / 100;
  const imt = b / (meter * meter);
  const rounded = Math.round(imt * 10) / 10;
  if (rounded < 18.5) {
    return { value: rounded, kategori: "Kurus", isTinggi: false, isKurus: true };
  }
  if (rounded < 23) {
    return { value: rounded, kategori: "Normal", isTinggi: false, isKurus: false };
  }
  if (rounded < 25) {
    return { value: rounded, kategori: "Gemuk", isTinggi: true, isKurus: false };
  }
  return { value: rounded, kategori: "Obesitas", isTinggi: true, isKurus: false };
}

export function previewTD(
  sistol: number | string | undefined,
  diastol: number | string | undefined
): { label: string; isTinggi: boolean } {
  const s = Number(sistol);
  const d = Number(diastol);
  if (!Number.isFinite(s) || !Number.isFinite(d) || s <= 0 || d <= 0) {
    return { label: "-", isTinggi: false };
  }
  if (s >= 160 || d >= 100) {
    return { label: "Hipertensi Tk 2", isTinggi: true };
  }
  if (s >= 140 || d >= 90) {
    return { label: "Hipertensi Tk 1", isTinggi: true };
  }
  if (s >= 120 || d >= 80) {
    return { label: "Prehipertensi", isTinggi: false };
  }
  return { label: "Normal", isTinggi: false };
}

export function previewGDS(gds: number | string | undefined): {
  label: string;
  isTinggi: boolean;
} {
  const v = Number(gds);
  if (!Number.isFinite(v) || v <= 0) return { label: "-", isTinggi: false };
  if (v >= 200) return { label: "Tinggi (≥200)", isTinggi: true };
  if (v >= 140) return { label: "Waspada (140–199)", isTinggi: false };
  return { label: "Normal", isTinggi: false };
}

export function previewKolesterol(val: number | string | undefined): {
  label: string;
  isTinggi: boolean;
} {
  const v = Number(val);
  if (!Number.isFinite(v) || v <= 0) return { label: "-", isTinggi: false };
  if (v >= 240) return { label: "Tinggi (≥240)", isTinggi: true };
  if (v >= 200) return { label: "Batas Tinggi", isTinggi: true };
  return { label: "Normal", isTinggi: false };
}

export function previewAsamUrat(
  val: number | string | undefined,
  jenisKelamin: string | undefined
): { label: string; isTinggi: boolean } {
  const v = Number(val);
  if (!Number.isFinite(v) || v <= 0) return { label: "-", isTinggi: false };
  const isMale = String(jenisKelamin || "").toUpperCase().startsWith("L");
  const limit = isMale ? 7 : 6;
  if (v > limit) return { label: `Tinggi (>${limit})`, isTinggi: true };
  return { label: "Normal", isTinggi: false };
}

export function isLingkarPerutBerisiko(
  lp: number | string | undefined,
  jenisKelamin: string | undefined
): boolean {
  const v = Number(lp);
  if (!Number.isFinite(v) || v <= 0) return false;
  const isMale = String(jenisKelamin || "").toUpperCase().startsWith("L");
  return isMale ? v > 90 : v > 80;
}

export function previewSkorPUMA(
  puma: PumaData,
  umur: number | null,
  jenisKelamin: string | undefined
): { skor: number; rujuk: boolean } {
  let skor = 0;
  const isMale = String(jenisKelamin || "").toUpperCase().startsWith("L");
  if (isMale) skor += 1;
  if (umur !== null) {
    if (umur >= 60) skor += 2;
    else if (umur >= 50) skor += 1;
  }
  skor += toNumber(puma.rokok);
  if (puma.napas_pendek === "Ya") skor += 1;
  if (puma.dahak === "Ya") skor += 1;
  if (puma.batuk === "Ya") skor += 1;
  if (puma.spirometri === "Ya") skor += 1;
  return { skor, rujuk: skor > 6 };
}

export function previewSkorTBC(tbc: TbcData): { skor: number; rujuk: boolean } {
  const vals = [tbc.batuk, tbc.demam, tbc.bb_turun, tbc.kontak_erat];
  const skor = vals.filter((v) => v === "Ya").length;
  return { skor, rujuk: skor >= 2 };
}

export function previewSkorSKILAS(skilas: SkilasData): {
  skor: number;
  rujuk: boolean;
} {
  const skor = SKILAS_ITEMS.filter((it) => skilas[it.key] === "Ya").length;
  return { skor, rujuk: skor >= 1 };
}

export function previewSkorAKS(aks: AksData): {
  filledCount: number;
  skor: number;
  tingkat: string;
  isTidakMandiri: boolean;
} {
  let filledCount = 0;
  let skor = 0;
  for (const item of AKS_ITEMS) {
    const v = aks[item.key];
    if (v !== "" && v !== undefined && v !== null) {
      filledCount += 1;
      skor += toNumber(v);
    }
  }
  if (filledCount === 0) {
    return { filledCount: 0, skor: 0, tingkat: "-", isTidakMandiri: false };
  }
  let tingkat = "Mandiri";
  if (skor <= 4) tingkat = "Total";
  else if (skor <= 8) tingkat = "Berat";
  else if (skor <= 11) tingkat = "Sedang";
  else if (skor <= 19) tingkat = "Ringan";
  return {
    filledCount,
    skor,
    tingkat,
    isTidakMandiri: skor < 20,
  };
}

export function isExplicitRujukValue(val: unknown): boolean {
  if (val === true || val === 1) return true;
  if (val === false || val === 0 || val === null || val === undefined) return false;
  const s = String(val).trim().toLowerCase();
  return s === "true" || s === "1" || s === "ya" || s === "yes" || s === "dirujuk";
}

export function isExplicitTidakRujukValue(val: unknown): boolean {
  if (val === false || val === 0) return true;
  if (val === null || val === undefined) return false;
  const s = String(val).trim().toLowerCase();
  return (
    s === "false" ||
    s === "0" ||
    s === "tidak" ||
    s === "no" ||
    s === "tidak_dirujuk" ||
    s === "tidak dirujuk"
  );
}

export function isItemRujuk(item: KunjunganPosyandu | null | undefined): boolean {
  if (!item) return false;
  // Keputusan eksplisit petugas di Meja 4 (rujuk_manual) paling diutamakan
  if (isExplicitRujukValue(item.rujuk_manual)) return true;
  if (isExplicitTidakRujukValue(item.rujuk_manual)) return false;
  // Jika rujuk_manual kosong/tidak diset, cek field rujuk secara eksplisit (bukan if(rujuk) & bukan dari alasan_rujuk)
  if (isExplicitTidakRujukValue(item.rujuk)) return false;
  return isExplicitRujukValue(item.rujuk);
}

export function getAlasanRujuk(item: KunjunganPosyandu | null | undefined): string {
  if (!isItemRujuk(item)) return "";
  const raw = String(item?.alasan_rujuk || item?.alasan_rujuk_manual || "").trim();
  return raw === "-" ? "" : raw;
}

/**
 * Filter riwayat agar hanya berisi kunjungan SEBELUM tanggal pelayanan
 * dan TIDAK menghitung kunjungan hari ini / id_kunjungan yang sedang diedit.
 */
export function filterRiwayatSebelumnya(
  item:
    | (Pick<KunjunganPosyandu, "id_sasaran" | "id_kunjungan" | "tanggal"> & {
        tanggal_pelayanan?: string;
      })
    | null
    | undefined,
  riwayatList: KunjunganPosyandu[],
  tanggalPelayanan?: string
): KunjunganPosyandu[] {
  const refDate = normalizeDateInput(
    tanggalPelayanan || getKunjunganTanggal(item)
  );
  const currentId = String(item?.id_kunjungan || "").trim();
  const currentSasaranId = String(item?.id_sasaran || "").trim();

  return riwayatList.filter((r) => {
    if (!r) return false;
    const rowId = String(r.id_kunjungan || "").trim();
    if (currentId && rowId && rowId === currentId) return false;

    const rowSasaranId = String(r.id_sasaran || "").trim();
    if (currentSasaranId && rowSasaranId && rowSasaranId !== currentSasaranId) {
      return false;
    }

    const rowDate = getKunjunganTanggal(r);
    if (!refDate) return true;
    if (!rowDate || !/^\d{4}-\d{2}-\d{2}$/.test(rowDate)) return false;
    // Hanya kunjungan sebelum tanggal pelayanan (hari ini & masa depan dikecualikan)
    return rowDate < refDate;
  });
}

/**
 * Aturan jenis kunjungan (berlaku sama untuk semua kluster, dihitung per sasaran):
 * - "Baru" jika belum ada kunjungan lain SEBELUM tanggal pelayanan pada TAHUN yang sama.
 * - "Lama" jika sudah ada minimal 1 kunjungan lain sebelumnya pada tahun yang sama.
 */
export function tentukanJenisKunjungan(
  item:
    | (Pick<KunjunganPosyandu, "id_sasaran" | "id_kunjungan" | "tanggal"> & {
        tanggal_pelayanan?: string;
      })
    | null
    | undefined,
  riwayatList: KunjunganPosyandu[],
  tanggalPelayanan?: string
): "Baru" | "Lama" {
  const refDate = normalizeDateInput(
    tanggalPelayanan || getKunjunganTanggal(item)
  );
  if (!refDate || !/^\d{4}-\d{2}-\d{2}$/.test(refDate)) {
    return "Baru";
  }
  const refYear = refDate.slice(0, 4);
  const previousVisits = filterRiwayatSebelumnya(item, riwayatList, refDate);
  const hasPreviousSameYear = previousVisits.some((r) => {
    const rowDate = getKunjunganTanggal(r);
    return /^\d{4}-\d{2}-\d{2}$/.test(rowDate) && rowDate.slice(0, 4) === refYear;
  });
  return hasPreviousSameYear ? "Lama" : "Baru";
}

/**
 * Ambil maksimal `limit` kunjungan SEBELUM tanggal pelayanan,
 * urut tanggal terbaru di atas (menurun). Kunjungan hari ini & id yang sedang diedit dikecualikan.
 */
export function getLatestPreviousVisits(
  item: Pick<KunjunganPosyandu, "id_sasaran" | "id_kunjungan" | "tanggal"> | null | undefined,
  riwayatList: KunjunganPosyandu[],
  tanggalPelayanan?: string,
  limit = 5
): KunjunganPosyandu[] {
  const prev = filterRiwayatSebelumnya(item, riwayatList, tanggalPelayanan);
  const sorted = [...prev].sort((a, b) => {
    const da = normalizeDateInput(a.tanggal);
    const db = normalizeDateInput(b.tanggal);
    if (da !== db) return db.localeCompare(da);
    const ia = String(a.id_kunjungan || "");
    const ib = String(b.id_kunjungan || "");
    return ib.localeCompare(ia);
  });
  return limit > 0 ? sorted.slice(0, limit) : sorted;
}

export interface PreviousTBInfo {
  tb: string;
  tanggal: string;
}

/**
 * Cari nilai Tinggi Badan (TB) terakhir dari kunjungan SEBELUM tanggal pelayanan.
 * Mengembalikan null bila belum ada riwayat TB sebelumnya.
 */
export function findLastPreviousTB(
  item: Pick<KunjunganPosyandu, "id_sasaran" | "id_kunjungan" | "tanggal"> | null | undefined,
  riwayatList: KunjunganPosyandu[],
  tanggalPelayanan?: string
): PreviousTBInfo | null {
  const sortedPrev = getLatestPreviousVisits(item, riwayatList, tanggalPelayanan, 0);
  for (const row of sortedPrev) {
    const rawTb = row.tb;
    const num = Number(rawTb);
    if (rawTb !== undefined && rawTb !== null && rawTb !== "" && Number.isFinite(num) && num > 0) {
      return {
        tb: String(rawTb).trim(),
        tanggal: normalizeDateInput(row.tanggal),
      };
    }
  }
  return null;
}

export function formatRiwayatPenyakitDisplay(val: unknown): string {
  if (val === null || val === undefined) return "Tidak tercatat";
  if (Array.isArray(val)) {
    const items = val.map((v) => String(v ?? "").trim()).filter(Boolean);
    return items.length > 0 ? items.join(", ") : "Tidak tercatat";
  }
  if (typeof val === "object") {
    const labels: Record<string, string> = {
      hipertensi: "Hipertensi",
      dm: "Diabetes Melitus",
      stroke: "Stroke",
      jantung: "Jantung",
      asma: "Asma",
      kanker: "Kanker",
      kolesterol_tinggi: "Kolesterol Tinggi",
    };
    const items = Object.entries(val as Record<string, unknown>)
      .filter(([, v]) => isYaValue(v))
      .map(([k]) => labels[k] || k);
    return items.length > 0 ? items.join(", ") : "Tidak Ada";
  }
  const s = String(val).trim();
  return s || "Tidak tercatat";
}

export function getSuggestedTopikEdukasi(item: KunjunganPosyandu): string[] {
  const suggestions = new Set<string>();
  const td = previewTD(item.sistol, item.diastol);
  const gds = previewGDS(item.gds);
  const kol = previewKolesterol(item.kolesterol);
  const imt = previewIMT(item.bb, item.tb);
  const isLansia =
    String(item.kelompok || "").toLowerCase() === "lansia" ||
    toNumber(item.umur) >= 60;

  if (td.isTinggi) suggestions.add("Diet rendah garam & kontrol tekanan darah");
  if (gds.isTinggi) suggestions.add("Diet rendah gula & pencegahan diabetes");
  if (imt.isTinggi || kol.isTinggi) suggestions.add("Jaga berat badan ideal");
  if (isYaValue(item.merokok)) {
    suggestions.add("Berhenti merokok & hindari asap rokok");
  }
  if (isItemRujuk(item)) {
    suggestions.add("Tindak lanjut rujukan ke Pustu / Puskesmas");
    suggestions.add("Kepatuhan minum obat & kontrol rutin");
  }
  if (isLansia) {
    suggestions.add("Pencegahan jatuh & kemandirian lansia");
  }
  if (suggestions.size === 0) {
    suggestions.add("Pola makan seimbang (GGL: kurangi gula, garam, lemak)");
    suggestions.add("Aktivitas fisik minimal 30 menit/hari");
    suggestions.add("Kesehatan jiwa & tidur cukup");
  }
  return Array.from(suggestions);
}

export function isSemuaHasilSehat(item: KunjunganPosyandu): boolean {
  const td = previewTD(item.sistol, item.diastol);
  const gds = previewGDS(item.gds);
  const kol = previewKolesterol(item.kolesterol);
  const au = previewAsamUrat(item.asam_urat, item.jenis_kelamin);
  const imt = previewIMT(item.bb, item.tb);
  return (
    !isItemRujuk(item) &&
    !td.isTinggi &&
    !gds.isTinggi &&
    !kol.isTinggi &&
    !au.isTinggi &&
    !imt.isTinggi &&
    !imt.isKurus &&
    !isYaValue(item.merokok)
  );
}

export function extractRiwayatList(item: KunjunganPosyandu | null | undefined): KunjunganPosyandu[] {
  if (!item) return [];
  const raw = item.riwayat_sasaran;
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.kunjungan)) return obj.kunjungan as KunjunganPosyandu[];
    if (Array.isArray(obj.riwayat)) return obj.riwayat as KunjunganPosyandu[];
    if (Array.isArray(obj.items)) return obj.items as KunjunganPosyandu[];
  }
  return [];
}

export function extractKesepakatanLalu(item: KunjunganPosyandu | null | undefined): string {
  if (!item) return "";
  if (item.kesepakatan_lalu && String(item.kesepakatan_lalu).trim()) {
    return String(item.kesepakatan_lalu).trim();
  }
  const riwayat = extractRiwayatList(item);
  const prev = riwayat.find(
    (r) => r.kesepakatan && String(r.kesepakatan).trim().length > 0
  );
  return prev?.kesepakatan ? String(prev.kesepakatan).trim() : "";
}

export function extractDaftarRujuk(laporan: LaporanBulananPosyandu | null): DaftarRujukItem[] {
  if (!laporan) return [];
  if (Array.isArray(laporan.daftar_rujuk)) return laporan.daftar_rujuk;
  if (Array.isArray(laporan.daftar_dirujuk)) return laporan.daftar_dirujuk;
  if (Array.isArray(laporan.rujukan)) return laporan.rujukan;
  return [];
}

// Draft auto-save di HP (localStorage)
export function getDraftKey(
  posyandu: number,
  tanggal: string,
  meja: number,
  idSasaran: string
): string {
  return `pustu_pos_draft_${posyandu}_${tanggal}_m${meja}_${idSasaran}`;
}

export function loadDraft<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function saveDraft<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Abaikan jika kuota storage penuh
  }
}

export function clearDraft(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Abaikan
  }
}

export function clearPatientDrafts(
  posyandu: number,
  tanggal: string,
  idSasaran: string
): void {
  const sid = String(idSasaran || "").trim();
  if (!sid) return;
  for (const m of [1, 2, 4, 5]) {
    clearDraft(getDraftKey(posyandu, tanggal, m, sid));
  }
}

export function getPosyanduRoleLabel(role: string | undefined): string {
  const r = String(role || "").toLowerCase();
  if (r === "admin") return "Admin";
  if (r === "perawat") return "Perawat";
  if (r === "bidan") return "Bidan";
  if (r === "perawat_bidan") return "Perawat / Bidan";
  if (r.includes("kader")) return "Kader Posyandu";
  return role || "Petugas";
}

// =========================================================================
// Pengamanan Multi-User Antrian Posyandu ILP (tanpa mengubah payload/login)
// =========================================================================

export const ANTRIAN_POLL_INTERVAL_MS = 20_000;
export const ACTIVE_PATIENT_LOCK_TTL_MS = 5 * 60 * 1000;
const ACTIVE_LOCKS_STORAGE_KEY = "pustu_pos_active_locks_v1";

export interface ActivePatientLock {
  key: string;
  posyandu: number;
  tanggal: string;
  meja: number;
  id_sasaran: string;
  id_kunjungan?: string;
  tabId: string;
  petugas: string;
  updatedAt: number;
}

export function buildActiveLockKey(
  posyandu: number,
  tanggal: string,
  meja: number,
  idSasaran: string
): string {
  return `${posyandu}|${tanggal}|m${meja}|${idSasaran}`;
}

export function getOrCreateTabSessionId(): string {
  try {
    const key = "pustu_pos_tab_id";
    let id = sessionStorage.getItem(key);
    if (!id) {
      id = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem(key, id);
    }
    return id;
  } catch {
    return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

export function readLocalActivePatientLocks(
  now: number = Date.now()
): Record<string, ActivePatientLock> {
  try {
    const raw = localStorage.getItem(ACTIVE_LOCKS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ActivePatientLock>;
    if (!parsed || typeof parsed !== "object") return {};
    const valid: Record<string, ActivePatientLock> = {};
    for (const [k, entry] of Object.entries(parsed)) {
      if (
        entry &&
        typeof entry === "object" &&
        typeof entry.updatedAt === "number" &&
        now - entry.updatedAt < ACTIVE_PATIENT_LOCK_TTL_MS
      ) {
        valid[k] = entry;
      }
    }
    return valid;
  } catch {
    return {};
  }
}

function writeLocalActivePatientLocks(
  locks: Record<string, ActivePatientLock>
): void {
  try {
    localStorage.setItem(ACTIVE_LOCKS_STORAGE_KEY, JSON.stringify(locks));
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

export function setLocalActivePatientLock(entry: ActivePatientLock): void {
  const locks = readLocalActivePatientLocks();
  locks[entry.key] = { ...entry, updatedAt: Date.now() };
  writeLocalActivePatientLocks(locks);
}

export function clearLocalActivePatientLock(
  lockKey: string,
  tabId: string
): void {
  const locks = readLocalActivePatientLocks();
  const existing = locks[lockKey];
  if (existing && existing.tabId === tabId) {
    delete locks[lockKey];
    writeLocalActivePatientLocks(locks);
  }
}

export function getActiveLocksStorageKey(): string {
  return ACTIVE_LOCKS_STORAGE_KEY;
}

export interface QueueProcessingInfo {
  isProcessingByOther: boolean;
  isMovedOrDone: boolean;
  label: string | null;
  petugas: string | null;
}

function readNonEmptyString(val: unknown): string {
  if (val === null || val === undefined) return "";
  const s = String(val).trim();
  if (!s || s === "-" || s.toLowerCase() === "null" || s.toLowerCase() === "undefined") {
    return "";
  }
  return s;
}

function isSameUserIdentifier(a: string, b: string): boolean {
  const na = a.trim().toLowerCase();
  const nb = b.trim().toLowerCase();
  if (!na || !nb) return false;
  return na === nb;
}

export function getQueueItemProcessingInfo(
  item: KunjunganPosyandu,
  activeMeja: number,
  currentUserIdentifiers: string[],
  localLock?: ActivePatientLock | null,
  currentTabId?: string
): QueueProcessingInfo {
  const rawStatus = readNonEmptyString(item.status);
  const statusLower = rawStatus.toLowerCase();

  // 1. Cek apakah status/meja dari server menandakan pasien sudah selesai atau pindah ke meja lain
  if (statusLower === "selesai" || statusLower.includes("selesai")) {
    return {
      isProcessingByOther: false,
      isMovedOrDone: true,
      label: "Sudah selesai",
      petugas: null,
    };
  }
  const serverMeja = Number(item.meja);
  if (
    Number.isFinite(serverMeja) &&
    serverMeja > 0 &&
    serverMeja > activeMeja
  ) {
    return {
      isProcessingByOther: false,
      isMovedOrDone: true,
      label: `Sudah di Meja ${serverMeja}`,
      petugas: null,
    };
  }
  if (
    (activeMeja === 2 && (statusLower.includes("meja 4") || statusLower.includes("meja4") || statusLower.includes("menunggu meja 4"))) ||
    (activeMeja <= 4 && (statusLower.includes("meja 5") || statusLower.includes("meja5") || statusLower.includes("menunggu meja 5")))
  ) {
    const targetMeja =
      statusLower.includes("5") ? "Meja 5" : "Meja 4";
    return {
      isProcessingByOther: false,
      isMovedOrDone: true,
      label: `Sudah di ${targetMeja}`,
      petugas: null,
    };
  }

  // 2. Cek tanda sedang dibuka/diproses dari field data status server (jika tersedia)
  const serverLockFlag =
    isYaValue(item.sedang_diproses) ||
    isYaValue(item.sedang_diperiksa) ||
    isYaValue(item.sedang_dilayani) ||
    isYaValue(item.sedang_dibuka) ||
    isYaValue(item.is_locked) ||
    isYaValue(item.locked);

  const serverPetugas =
    readNonEmptyString(item.diproses_oleh) ||
    readNonEmptyString(item.dibuka_oleh) ||
    readNonEmptyString(item.locked_by) ||
    readNonEmptyString(item.petugas_aktif) ||
    readNonEmptyString(item.user_aktif) ||
    readNonEmptyString(item.diperiksa_oleh);

  const statusSaysProcessing =
    statusLower.includes("sedang") ||
    statusLower.includes("diproses") ||
    statusLower.includes("diperiksa") ||
    statusLower.includes("dilayani") ||
    statusLower.includes("dibuka") ||
    statusLower.includes("dikerjakan") ||
    statusLower.includes("proses meja") ||
    statusLower.includes("lock");

  if (serverPetugas) {
    const isMe = currentUserIdentifiers.some((id) =>
      isSameUserIdentifier(id, serverPetugas)
    );
    if (!isMe) {
      return {
        isProcessingByOther: true,
        isMovedOrDone: false,
        label: `Sedang diproses (${serverPetugas})`,
        petugas: serverPetugas,
      };
    }
  } else if (serverLockFlag || statusSaysProcessing) {
    return {
      isProcessingByOther: true,
      isMovedOrDone: false,
      label: "Sedang diproses petugas lain",
      petugas: null,
    };
  }

  // 3. Cek tanda lokal antar-tab pada browser/perangkat yang sama
  if (
    localLock &&
    (!currentTabId || localLock.tabId !== currentTabId) &&
    Date.now() - localLock.updatedAt < ACTIVE_PATIENT_LOCK_TTL_MS
  ) {
    return {
      isProcessingByOther: true,
      isMovedOrDone: false,
      label: localLock.petugas
        ? `Sedang dibuka (${localLock.petugas})`
        : "Sedang dibuka tab lain",
      petugas: localLock.petugas || null,
    };
  }

  return {
    isProcessingByOther: false,
    isMovedOrDone: false,
    label: null,
    petugas: null,
  };
}

export function isStatusConflictError(errOrMessage: unknown): boolean {
  const raw =
    errOrMessage instanceof Error
      ? errOrMessage.message
      : typeof errOrMessage === "string"
        ? errOrMessage
        : "";
  const msg = raw.trim().toLowerCase();
  if (!msg) return false;

  const directPhrases = [
    "status berubah",
    "status pasien berubah",
    "status pasien sudah berubah",
    "status sudah berubah",
    "sudah diproses",
    "sudah dilayani",
    "sudah diperiksa",
    "sudah diinput",
    "sudah diisi",
    "sudah selesai",
    "sudah pindah",
    "sudah di meja",
    "sudah terdaftar",
    "sudah ada kunjungan",
    "meja lain",
    "petugas lain",
    "user lain",
    "sedang diproses",
    "sedang dibuka",
    "sedang diperiksa",
    "konflik",
    "conflict",
    "stale",
    "out of date",
    "already processed",
    "already completed",
    "already moved",
    "already exists",
    "already registered",
    "tidak berada di antrian",
    "bukan antrian meja",
    "bukan di meja",
    "data telah berubah",
    "data sudah berubah",
    "terkunci",
    "locked",
  ];
  if (directPhrases.some((p) => msg.includes(p))) return true;

  if (
    msg.includes("status") &&
    (msg.includes("berubah") ||
      msg.includes("sudah") ||
      msg.includes("berbeda") ||
      msg.includes("tidak sesuai") ||
      msg.includes("tidak valid") ||
      msg.includes("bukan"))
  ) {
    return true;
  }

  return false;
}

export function formatStatusConflictMessage(errOrMessage: unknown): string {
  const raw =
    errOrMessage instanceof Error
      ? errOrMessage.message
      : typeof errOrMessage === "string"
        ? errOrMessage
        : "";
  const cleaned = raw.trim();
  const base =
    "Data tidak disimpan karena status pasien sudah berubah atau sudah diproses meja/petugas lain. Daftar antrian sedang dimuat ulang agar data tidak tertimpa.";
  if (!cleaned) return base;
  return `${base} (${cleaned})`;
}

export function extractLockedStatusLabel(errOrMessage: unknown): string {
  const raw =
    errOrMessage instanceof Error
      ? errOrMessage.message
      : typeof errOrMessage === "string"
        ? errOrMessage
        : "";
  const lower = raw.toLowerCase();
  if (
    lower.includes("selesai di meja 5") ||
    lower.includes("sudah selesai") ||
    lower.includes("already completed")
  ) {
    return "Pasien sudah selesai di Meja 5";
  }
  if (lower.includes("meja 5")) return "Pasien sudah berpindah ke Meja 5";
  if (lower.includes("meja 4")) return "Pasien sudah berpindah ke Meja 4";
  if (lower.includes("meja 2")) return "Pasien sudah berpindah ke Meja 2";
  return "Status pasien sudah berubah atau sudah diproses meja lain";
}
