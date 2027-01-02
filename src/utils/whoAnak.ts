import { normalizeDateInput } from "./format";

export type KlasterUsia = "Bayi" | "Balita" | "Apras" | "Dewasa" | "Lansia";
export type PosisiUkurAnak = "PB" | "TB";
export type KpspHasil =
  | "Sesuai"
  | "Meragukan"
  | "Menyimpang"
  | "Tidak Diperiksa"
  | "";

export type StatusBBU =
  | "Sangat Kurang"
  | "Kurang"
  | "Normal"
  | "Risiko Lebih"
  | "-";

export type StatusTBU =
  | "Sangat Pendek"
  | "Pendek"
  | "Normal"
  | "Tinggi"
  | "-";

export type StatusBBTB =
  | "Gizi Buruk"
  | "Gizi Kurang"
  | "Gizi Baik"
  | "Berisiko Gizi Lebih"
  | "Gizi Lebih"
  | "Obesitas"
  | "-";

export interface WhoLmsRow {
  x: number; // umur (bulan) atau panjang/tinggi badan (cm)
  L: number;
  M: number;
  S: number;
}

export interface GiziIndexResult<T extends string = string> {
  zScore: number | null;
  kategori: T;
  tone: "ok" | "warn" | "danger" | "neutral";
  isBermasalah: boolean;
}

export interface EvaluasiGiziAnak {
  umurBulan: number | null;
  posisiUkur: PosisiUkurAnak;
  bbU: GiziIndexResult<StatusBBU>;
  tbU: GiziIndexResult<StatusTBU>;
  bbTb: GiziIndexResult<StatusBBTB>;
  labelTbU: "PB/U" | "TB/U";
  labelBbTb: "BB/PB" | "BB/TB";
  isBGM: boolean; // BB/U Kurang atau Sangat Kurang (Z < -2)
  isStunting: boolean; // PB/U atau TB/U Pendek atau Sangat Pendek (Z < -2)
  isWasting: boolean; // BB/PB atau BB/TB Gizi Kurang atau Gizi Buruk (Z < -2)
  isGiziBuruk: boolean; // BB/PB atau BB/TB Z < -3
}

/**
 * Hitung umur dalam bulan penuh pada tanggal referensi (tanggal pelayanan).
 */
export function hitungUmurBulan(
  tanggalLahir: string | number | Date | null | undefined,
  refDateStr?: string | number | Date
): number | null {
  const norm = normalizeDateInput(tanggalLahir);
  const dobMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(norm);
  if (!dobMatch) return null;
  const dobY = Number(dobMatch[1]);
  const dobM = Number(dobMatch[2]);
  const dobD = Number(dobMatch[3]);
  const dob = new Date(dobY, dobM - 1, dobD);
  if (
    Number.isNaN(dob.getTime()) ||
    dob.getFullYear() !== dobY ||
    dob.getMonth() !== dobM - 1 ||
    dob.getDate() !== dobD
  ) {
    return null;
  }

  const refNorm = refDateStr ? normalizeDateInput(refDateStr) : "";
  const refMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(refNorm);
  const ref = refMatch
    ? new Date(Number(refMatch[1]), Number(refMatch[2]) - 1, Number(refMatch[3]))
    : new Date();
  if (Number.isNaN(ref.getTime())) return null;
  if (
    ref.getFullYear() < dobY ||
    (ref.getFullYear() === dobY && ref.getMonth() < dobM - 1) ||
    (ref.getFullYear() === dobY &&
      ref.getMonth() === dobM - 1 &&
      ref.getDate() < dobD)
  ) {
    return null;
  }

  let months =
    (ref.getFullYear() - dobY) * 12 + (ref.getMonth() - (dobM - 1));
  if (ref.getDate() < dobD) {
    months -= 1;
  }
  return Math.max(0, months);
}

/**
 * Hitung klaster usia Posyandu ILP dari tanggal lahir & tanggal pelayanan:
 * - Bayi: 0-11 bulan
 * - Balita: 12-59 bulan
 * - Anak Prasekolah (Apras): 60-71 bulan
 * - Dewasa: 18-59 tahun (216-719 bulan)
 * - Lansia: >=60 tahun (>=720 bulan)
 */
export function getKlasterFromDates(
  tanggalLahir: string | null | undefined,
  refDateStr?: string,
  fallbackKelompok?: string | null
): KlasterUsia | "" {
  const bulan = hitungUmurBulan(tanggalLahir, refDateStr);
  if (bulan !== null) {
    if (bulan <= 11) return "Bayi";
    if (bulan <= 59) return "Balita";
    if (bulan <= 71) return "Apras";
    if (bulan >= 720) return "Lansia";
    if (bulan >= 216) return "Dewasa";
    return "";
  }
  const fb = String(fallbackKelompok || "").trim().toLowerCase();
  if (fb === "bayi") return "Bayi";
  if (fb === "balita") return "Balita";
  if (fb === "apras" || fb.includes("prasekolah")) return "Apras";
  if (fb === "lansia") return "Lansia";
  if (fb === "dewasa") return "Dewasa";
  return "";
}

export function isKlasterAnak(klaster: string | null | undefined): boolean {
  const s = String(klaster || "").trim().toLowerCase();
  return (
    s === "bayi" ||
    s === "balita" ||
    s === "apras" ||
    s === "anak prasekolah" ||
    s.includes("prasekolah")
  );
}

export function formatUmurLabel(
  tanggalLahir: string | null | undefined,
  refDateStr?: string,
  fallbackUmurTahun?: number | string | null
): string {
  const bln = hitungUmurBulan(tanggalLahir, refDateStr);
  if (bln !== null) {
    if (bln < 24) return `${bln} bln`;
    if (bln <= 71) {
      const th = Math.floor(bln / 12);
      const sisa = bln % 12;
      return sisa > 0 ? `${th} th ${sisa} bln (${bln} bln)` : `${th} th (${bln} bln)`;
    }
    return `${Math.floor(bln / 12)} th`;
  }
  const u = Number(fallbackUmurTahun);
  if (Number.isFinite(u) && u >= 0) return `${Math.floor(u)} th`;
  return "-";
}

export function getDefaultPosisiUkur(umurBulan: number | null): PosisiUkurAnak {
  if (umurBulan !== null && umurBulan < 24) return "PB";
  return "TB";
}

export function getVitaminARekomendasi(umurBulan: number | null): {
  jenis: "Biru" | "Merah" | null;
  label: string;
} {
  if (umurBulan === null) return { jenis: null, label: "-" };
  if (umurBulan >= 6 && umurBulan <= 11) {
    return { jenis: "Biru", label: "Kapsul Biru (100.000 IU)" };
  }
  if (umurBulan >= 12 && umurBulan <= 59) {
    return { jenis: "Merah", label: "Kapsul Merah (200.000 IU)" };
  }
  return { jenis: null, label: "Di luar sasaran Vit A rutin (6–59 bln)" };
}

// =========================================================================
// TABEL LMS WHO 2006 / PERMENKES NO. 2 TAHUN 2020 (0–71 BULAN)
// =========================================================================

// Berat Badan menurut Umur (BB/U, kg) — Laki-laki
const WFA_BOYS: WhoLmsRow[] = [
  { x: 0, L: 0.3487, M: 3.3464, S: 0.14602 },
  { x: 1, L: 0.2297, M: 4.4709, S: 0.13395 },
  { x: 2, L: 0.197, M: 5.5675, S: 0.12385 },
  { x: 3, L: 0.1738, M: 6.3762, S: 0.11727 },
  { x: 4, L: 0.1553, M: 7.0023, S: 0.11316 },
  { x: 5, L: 0.1395, M: 7.5105, S: 0.1108 },
  { x: 6, L: 0.1257, M: 7.934, S: 0.10958 },
  { x: 9, L: 0.0913, M: 8.9014, S: 0.10882 },
  { x: 12, L: 0.0638, M: 9.6479, S: 0.11035 },
  { x: 15, L: 0.0405, M: 10.3084, S: 0.11257 },
  { x: 18, L: 0.0205, M: 10.9385, S: 0.11495 },
  { x: 21, L: 0.0025, M: 11.5529, S: 0.1174 },
  { x: 24, L: -0.0137, M: 12.1515, S: 0.11991 },
  { x: 30, L: -0.0424, M: 13.3044, S: 0.12439 },
  { x: 36, L: -0.0677, M: 14.3429, S: 0.12817 },
  { x: 42, L: -0.0906, M: 15.3272, S: 0.13183 },
  { x: 48, L: -0.1117, M: 16.3489, S: 0.13558 },
  { x: 54, L: -0.1314, M: 17.3458, S: 0.13922 },
  { x: 60, L: -0.1506, M: 18.3366, S: 0.14306 },
  { x: 66, L: -0.168, M: 19.4, S: 0.1475 },
  { x: 71, L: -0.183, M: 20.3, S: 0.1515 },
];

// Berat Badan menurut Umur (BB/U, kg) — Perempuan
const WFA_GIRLS: WhoLmsRow[] = [
  { x: 0, L: 0.3809, M: 3.2322, S: 0.14171 },
  { x: 1, L: 0.1714, M: 4.1873, S: 0.13724 },
  { x: 2, L: 0.0962, M: 5.1282, S: 0.13001 },
  { x: 3, L: 0.0402, M: 5.8458, S: 0.12619 },
  { x: 4, L: -0.005, M: 6.4237, S: 0.12402 },
  { x: 5, L: -0.043, M: 6.8985, S: 0.12274 },
  { x: 6, L: -0.0756, M: 7.297, S: 0.12204 },
  { x: 9, L: -0.1519, M: 8.2254, S: 0.12204 },
  { x: 12, L: -0.2095, M: 8.9481, S: 0.12352 },
  { x: 15, L: -0.2546, M: 9.5998, S: 0.12553 },
  { x: 18, L: -0.2903, M: 10.2315, S: 0.12773 },
  { x: 21, L: -0.3193, M: 10.8588, S: 0.13006 },
  { x: 24, L: -0.3435, M: 11.4775, S: 0.1325 },
  { x: 30, L: -0.3821, M: 12.6902, S: 0.13697 },
  { x: 36, L: -0.4126, M: 13.8503, S: 0.14114 },
  { x: 42, L: -0.4368, M: 14.9602, S: 0.14526 },
  { x: 48, L: -0.4567, M: 16.0697, S: 0.14949 },
  { x: 54, L: -0.4731, M: 17.1636, S: 0.15382 },
  { x: 60, L: -0.4864, M: 18.2193, S: 0.15817 },
  { x: 66, L: -0.495, M: 19.25, S: 0.163 },
  { x: 71, L: -0.501, M: 20.1, S: 0.167 },
];

// Panjang/Tinggi Badan menurut Umur (PB/U & TB/U, cm) — Laki-laki
const LHFA_BOYS: WhoLmsRow[] = [
  { x: 0, L: 1, M: 49.8842, S: 0.03795 },
  { x: 1, L: 1, M: 54.7244, S: 0.03557 },
  { x: 2, L: 1, M: 58.4249, S: 0.03424 },
  { x: 3, L: 1, M: 61.4292, S: 0.03328 },
  { x: 4, L: 1, M: 63.886, S: 0.03257 },
  { x: 5, L: 1, M: 65.9026, S: 0.03204 },
  { x: 6, L: 1, M: 67.6236, S: 0.03165 },
  { x: 9, L: 1, M: 71.9687, S: 0.03117 },
  { x: 12, L: 1, M: 75.7488, S: 0.03137 },
  { x: 15, L: 1, M: 79.1458, S: 0.03192 },
  { x: 18, L: 1, M: 82.2587, S: 0.03264 },
  { x: 21, L: 1, M: 85.1348, S: 0.03344 },
  { x: 24, L: 1, M: 87.8161, S: 0.03424 }, // PB 24 bln (TB ≈ 87.1)
  { x: 30, L: 1, M: 91.9082, S: 0.0359 },
  { x: 36, L: 1, M: 96.0835, S: 0.03737 },
  { x: 42, L: 1, M: 99.855, S: 0.03864 },
  { x: 48, L: 1, M: 103.3273, S: 0.03981 },
  { x: 54, L: 1, M: 106.7163, S: 0.04088 },
  { x: 60, L: 1, M: 109.9638, S: 0.04192 },
  { x: 66, L: 1, M: 113.0, S: 0.0429 },
  { x: 71, L: 1, M: 115.6, S: 0.0437 },
];

// Panjang/Tinggi Badan menurut Umur (PB/U & TB/U, cm) — Perempuan
const LHFA_GIRLS: WhoLmsRow[] = [
  { x: 0, L: 1, M: 49.1477, S: 0.0379 },
  { x: 1, L: 1, M: 53.6872, S: 0.0364 },
  { x: 2, L: 1, M: 57.0673, S: 0.03568 },
  { x: 3, L: 1, M: 59.8029, S: 0.0352 },
  { x: 4, L: 1, M: 62.0899, S: 0.03486 },
  { x: 5, L: 1, M: 64.0301, S: 0.03463 },
  { x: 6, L: 1, M: 65.7311, S: 0.03448 },
  { x: 9, L: 1, M: 70.1435, S: 0.03443 },
  { x: 12, L: 1, M: 74.015, S: 0.03477 },
  { x: 15, L: 1, M: 77.5236, S: 0.03529 },
  { x: 18, L: 1, M: 80.7079, S: 0.0359 },
  { x: 21, L: 1, M: 83.6661, S: 0.03657 },
  { x: 24, L: 1, M: 86.4153, S: 0.03725 },
  { x: 30, L: 1, M: 90.674, S: 0.03847 },
  { x: 36, L: 1, M: 95.0515, S: 0.03966 },
  { x: 42, L: 1, M: 99.048, S: 0.04076 },
  { x: 48, L: 1, M: 102.7312, S: 0.04182 },
  { x: 54, L: 1, M: 106.2121, S: 0.04282 },
  { x: 60, L: 1, M: 109.4233, S: 0.04379 },
  { x: 66, L: 1, M: 112.4, S: 0.0447 },
  { x: 71, L: 1, M: 114.9, S: 0.0454 },
];

// Berat Badan menurut Panjang/Tinggi Badan (BB/PB 45–110, BB/TB 65–120 cm) — Laki-laki
const WFLH_BOYS: WhoLmsRow[] = [
  { x: 45, L: -0.3521, M: 2.441, S: 0.09182 },
  { x: 50, L: -0.3521, M: 3.317, S: 0.0882 },
  { x: 55, L: -0.3521, M: 4.5447, S: 0.0853 },
  { x: 60, L: -0.3521, M: 5.9502, S: 0.08251 },
  { x: 65, L: -0.3521, M: 7.2131, S: 0.08087 },
  { x: 70, L: -0.3521, M: 8.3999, S: 0.07998 },
  { x: 75, L: -0.3521, M: 9.489, S: 0.07965 },
  { x: 80, L: -0.3521, M: 10.454, S: 0.07978 },
  { x: 85, L: -0.3521, M: 11.4628, S: 0.08037 },
  { x: 90, L: -0.3521, M: 12.6952, S: 0.0813 },
  { x: 95, L: -0.3521, M: 13.972, S: 0.08254 },
  { x: 100, L: -0.3521, M: 15.3601, S: 0.08427 },
  { x: 105, L: -0.3521, M: 16.8468, S: 0.08657 },
  { x: 110, L: -0.3521, M: 18.4634, S: 0.08944 },
  { x: 115, L: -0.3521, M: 20.2371, S: 0.09282 },
  { x: 120, L: -0.3521, M: 22.1859, S: 0.09665 },
];

// Berat Badan menurut Panjang/Tinggi Badan — Perempuan
const WFLH_GIRLS: WhoLmsRow[] = [
  { x: 45, L: -0.3833, M: 2.4607, S: 0.09029 },
  { x: 50, L: -0.3833, M: 3.3518, S: 0.08844 },
  { x: 55, L: -0.3833, M: 4.5446, S: 0.08669 },
  { x: 60, L: -0.3833, M: 5.814, S: 0.0853 },
  { x: 65, L: -0.3833, M: 6.9533, S: 0.0843 },
  { x: 70, L: -0.3833, M: 8.0672, S: 0.0837 },
  { x: 75, L: -0.3833, M: 9.0757, S: 0.08351 },
  { x: 80, L: -0.3833, M: 10.0258, S: 0.08369 },
  { x: 85, L: -0.3833, M: 11.0977, S: 0.0842 },
  { x: 90, L: -0.3833, M: 12.3452, S: 0.08502 },
  { x: 95, L: -0.3833, M: 13.6664, S: 0.08615 },
  { x: 100, L: -0.3833, M: 15.1011, S: 0.08771 },
  { x: 105, L: -0.3833, M: 16.6524, S: 0.08976 },
  { x: 110, L: -0.3833, M: 18.3526, S: 0.09238 },
  { x: 115, L: -0.3833, M: 20.2336, S: 0.09555 },
  { x: 120, L: -0.3833, M: 22.3133, S: 0.09924 },
];

function interpolateLms(table: WhoLmsRow[], x: number): { L: number; M: number; S: number } | null {
  if (!Number.isFinite(x)) return null;
  if (x < table[0].x || x > table[table.length - 1].x) return null;
  for (let i = 0; i < table.length - 1; i += 1) {
    const a = table[i];
    const b = table[i + 1];
    if (x === a.x) return { L: a.L, M: a.M, S: a.S };
    if (x === b.x) return { L: b.L, M: b.M, S: b.S };
    if (x > a.x && x < b.x) {
      const t = (x - a.x) / (b.x - a.x);
      return {
        L: a.L + (b.L - a.L) * t,
        M: a.M + (b.M - a.M) * t,
        S: a.S + (b.S - a.S) * t,
      };
    }
  }
  return null;
}

/**
 * Hitung Z-score WHO dengan penyesuaian standar ±3 SD (WHO 2006).
 */
function computeWhoZScore(y: number, lms: { L: number; M: number; S: number }): number {
  const { L, M, S } = lms;
  if (Math.abs(L) < 1e-6) {
    return Math.log(y / M) / S;
  }
  const zInd = (Math.pow(y / M, L) - 1) / (L * S);
  if (zInd > 3) {
    const sd3pos = M * Math.pow(1 + L * S * 3, 1 / L);
    const sd2pos = M * Math.pow(1 + L * S * 2, 1 / L);
    return 3 + (y - sd3pos) / (sd3pos - sd2pos);
  }
  if (zInd < -3) {
    const sd3neg = M * Math.pow(1 + L * S * -3, 1 / L);
    const sd2neg = M * Math.pow(1 + L * S * -2, 1 / L);
    return -3 + (y - sd3neg) / (sd2neg - sd3neg);
  }
  return zInd;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function isMaleJK(jk: string | undefined): boolean {
  return String(jk || "").trim().toUpperCase().startsWith("L");
}

export function classifyBBU(
  bbKg: number | string | undefined,
  umurBulan: number | null,
  jenisKelamin: string | undefined
): GiziIndexResult<StatusBBU> {
  const bb = Number(bbKg);
  if (!Number.isFinite(bb) || bb <= 0 || umurBulan === null || umurBulan > 71 || !jenisKelamin) {
    return { zScore: null, kategori: "-", tone: "neutral", isBermasalah: false };
  }
  const lms = interpolateLms(isMaleJK(jenisKelamin) ? WFA_BOYS : WFA_GIRLS, umurBulan);
  if (!lms) return { zScore: null, kategori: "-", tone: "neutral", isBermasalah: false };
  const z = round2(computeWhoZScore(bb, lms));
  if (z < -3) return { zScore: z, kategori: "Sangat Kurang", tone: "danger", isBermasalah: true };
  if (z < -2) return { zScore: z, kategori: "Kurang", tone: "warn", isBermasalah: true };
  if (z <= 1) return { zScore: z, kategori: "Normal", tone: "ok", isBermasalah: false };
  return { zScore: z, kategori: "Risiko Lebih", tone: "warn", isBermasalah: true };
}

export function classifyTBU(
  pbTbCm: number | string | undefined,
  umurBulan: number | null,
  jenisKelamin: string | undefined,
  posisiUkur: PosisiUkurAnak
): GiziIndexResult<StatusTBU> {
  const rawLen = Number(pbTbCm);
  if (!Number.isFinite(rawLen) || rawLen <= 0 || umurBulan === null || umurBulan > 71 || !jenisKelamin) {
    return { zScore: null, kategori: "-", tone: "neutral", isBermasalah: false };
  }
  // Koreksi standar WHO 0,7 cm bila posisi ukur tidak sesuai umur
  let adjusted = rawLen;
  if (umurBulan < 24 && posisiUkur === "TB") adjusted = rawLen + 0.7;
  if (umurBulan >= 24 && posisiUkur === "PB") adjusted = rawLen - 0.7;

  const lms = interpolateLms(isMaleJK(jenisKelamin) ? LHFA_BOYS : LHFA_GIRLS, umurBulan);
  if (!lms) return { zScore: null, kategori: "-", tone: "neutral", isBermasalah: false };
  const z = round2(computeWhoZScore(adjusted, lms));
  if (z < -3) return { zScore: z, kategori: "Sangat Pendek", tone: "danger", isBermasalah: true };
  if (z < -2) return { zScore: z, kategori: "Pendek", tone: "warn", isBermasalah: true };
  if (z <= 3) return { zScore: z, kategori: "Normal", tone: "ok", isBermasalah: false };
  return { zScore: z, kategori: "Tinggi", tone: "warn", isBermasalah: true };
}

export function classifyBBTB(
  bbKg: number | string | undefined,
  pbTbCm: number | string | undefined,
  umurBulan: number | null,
  jenisKelamin: string | undefined,
  posisiUkur: PosisiUkurAnak
): GiziIndexResult<StatusBBTB> {
  const bb = Number(bbKg);
  const rawLen = Number(pbTbCm);
  if (!Number.isFinite(bb) || bb <= 0 || !Number.isFinite(rawLen) || rawLen <= 0 || !jenisKelamin) {
    return { zScore: null, kategori: "-", tone: "neutral", isBermasalah: false };
  }
  // Penyesuaian 0,7 cm bila posisi berbeda dari standar umur
  let adjusted = rawLen;
  if (umurBulan !== null) {
    if (umurBulan < 24 && posisiUkur === "TB") adjusted = rawLen + 0.7;
    if (umurBulan >= 24 && posisiUkur === "PB") adjusted = rawLen - 0.7;
  }

  const lms = interpolateLms(isMaleJK(jenisKelamin) ? WFLH_BOYS : WFLH_GIRLS, adjusted);
  if (!lms) return { zScore: null, kategori: "-", tone: "neutral", isBermasalah: false };
  const z = round2(computeWhoZScore(bb, lms));
  if (z < -3) return { zScore: z, kategori: "Gizi Buruk", tone: "danger", isBermasalah: true };
  if (z < -2) return { zScore: z, kategori: "Gizi Kurang", tone: "warn", isBermasalah: true };
  if (z <= 1) return { zScore: z, kategori: "Gizi Baik", tone: "ok", isBermasalah: false };
  if (z <= 2) return { zScore: z, kategori: "Berisiko Gizi Lebih", tone: "warn", isBermasalah: true };
  if (z <= 3) return { zScore: z, kategori: "Gizi Lebih", tone: "warn", isBermasalah: true };
  return { zScore: z, kategori: "Obesitas", tone: "danger", isBermasalah: true };
}

export function evaluasiGiziAnak(params: {
  bb: number | string | undefined;
  pbTb: number | string | undefined;
  umurBulan: number | null;
  jenisKelamin: string | undefined;
  posisiUkur?: PosisiUkurAnak | "";
}): EvaluasiGiziAnak {
  const { bb, pbTb, umurBulan, jenisKelamin } = params;
  const posisiUkur: PosisiUkurAnak =
    params.posisiUkur === "PB" || params.posisiUkur === "TB"
      ? params.posisiUkur
      : getDefaultPosisiUkur(umurBulan);

  const bbU = classifyBBU(bb, umurBulan, jenisKelamin);
  const tbU = classifyTBU(pbTb, umurBulan, jenisKelamin, posisiUkur);
  const bbTb = classifyBBTB(bb, pbTb, umurBulan, jenisKelamin, posisiUkur);

  return {
    umurBulan,
    posisiUkur,
    bbU,
    tbU,
    bbTb,
    labelTbU: posisiUkur === "PB" ? "PB/U" : "TB/U",
    labelBbTb: posisiUkur === "PB" ? "BB/PB" : "BB/TB",
    isBGM: bbU.kategori === "Kurang" || bbU.kategori === "Sangat Kurang",
    isStunting: tbU.kategori === "Pendek" || tbU.kategori === "Sangat Pendek",
    isWasting: bbTb.kategori === "Gizi Kurang" || bbTb.kategori === "Gizi Buruk",
    isGiziBuruk: bbTb.kategori === "Gizi Buruk",
  };
}

export interface PerbandinganBeratResult {
  status: "Naik" | "Tetap" | "Turun" | null;
  selisihGram: number | null;
  bbSebelumnya: number | null;
  tanggalSebelumnya: string;
  label: string;
}

export function bandingkanBeratSebelumnya(
  bbSekarang: number | string | undefined,
  bbSebelumnya: number | string | undefined,
  tanggalSebelumnya = ""
): PerbandinganBeratResult {
  const now = Number(bbSekarang);
  const prev = Number(bbSebelumnya);
  if (!Number.isFinite(now) || now <= 0 || !Number.isFinite(prev) || prev <= 0) {
    return {
      status: null,
      selisihGram: null,
      bbSebelumnya: Number.isFinite(prev) && prev > 0 ? prev : null,
      tanggalSebelumnya,
      label: "Belum ada data berat sebelumnya",
    };
  }
  const diffGram = Math.round((now - prev) * 1000);
  if (diffGram > 0) {
    return {
      status: "Naik",
      selisihGram: diffGram,
      bbSebelumnya: prev,
      tanggalSebelumnya,
      label: `Naik +${diffGram} g`,
    };
  }
  if (diffGram < 0) {
    return {
      status: "Turun",
      selisihGram: diffGram,
      bbSebelumnya: prev,
      tanggalSebelumnya,
      label: `Turun ${diffGram} g`,
    };
  }
  return {
    status: "Tetap",
    selisihGram: 0,
    bbSebelumnya: prev,
    tanggalSebelumnya,
    label: "Tetap (0 g)",
  };
}

export function giziToneClasses(tone: "ok" | "warn" | "danger" | "neutral"): string {
  if (tone === "danger") {
    return "border-[#F5C2C7] bg-[#FFF5F5] text-[#9E1C2B]";
  }
  if (tone === "warn") {
    return "border-[#F3D892] bg-[#FEF6E0] text-[#9A6200]";
  }
  if (tone === "ok") {
    return "border-[#CBE5DF] bg-[#F2FBF8] text-[#0D6B5F]";
  }
  return "border-[#E5DDD0] bg-[#FAF7F2] text-[#546B66]";
}
