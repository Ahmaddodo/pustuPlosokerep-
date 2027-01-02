import type { EdLevel, StokBatch } from "../types";

export const NAMA_BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export const LOW_STOCK_THRESHOLD = 10;

export function toNumber(val: number | string | null | undefined): number {
  if (val === null || val === undefined || val === "") return 0;
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

export function hitungPakai(
  awal: number | string,
  masuk: number | string,
  sisa_fisik: number | string,
  kembali: number | string,
  jml_ed_keluar: number | string
): { value: number | null; isNegative: boolean } {
  if (sisa_fisik === "" || sisa_fisik === null || sisa_fisik === undefined) {
    return { value: null, isNegative: false };
  }
  const totalMasuk = toNumber(awal) + toNumber(masuk);
  const pakai =
    totalMasuk -
    toNumber(sisa_fisik) -
    toNumber(kembali) -
    toNumber(jml_ed_keluar);
  return { value: pakai, isNegative: pakai < 0 };
}

export function hitungPakaiStok(
  awal: number | string,
  masuk: number | string,
  ed_keluar: number | string,
  kembali: number | string,
  sisa: number | string
): { value: number | null; isNegative: boolean } {
  if (sisa === "" || sisa === null || sisa === undefined) {
    return { value: null, isNegative: false };
  }
  const pakai =
    toNumber(awal) +
    toNumber(masuk) -
    toNumber(ed_keluar) -
    toNumber(kembali) -
    toNumber(sisa);
  return { value: pakai, isNegative: pakai < 0 };
}

export function formatWaktuUpdateWIB(isoOrDate?: string | Date | null): string {
  const d =
    isoOrDate instanceof Date
      ? isoOrDate
      : isoOrDate
        ? new Date(isoOrDate)
        : new Date();
  if (Number.isNaN(d.getTime())) {
    return typeof isoOrDate === "string" ? isoOrDate : "-";
  }
  try {
    const formatted = new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(d);
    return `${formatted} WIB`;
  } catch {
    return d.toLocaleString("id-ID");
  }
}

const ID_MONTH_MAP: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  peb: 2,
  februari: 2,
  pebruari: 2,
  february: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  agt: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12,
};

function formatValidYMD(year: number, month: number, day: number): string {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1850 ||
    year > 2150 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return "";
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return "";
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function formatDateInWIB(date: Date): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback local
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function excelSerialToISO(serial: number): string {
  if (!Number.isFinite(serial) || serial < 1 || serial > 80000) return "";
  // Epoch spreadsheet (Google Sheets & Excel): 1899-12-30
  const ms = Math.round(serial) * 86400000;
  const d = new Date(Date.UTC(1899, 11, 30) + ms);
  if (Number.isNaN(d.getTime())) return "";
  return formatValidYMD(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export function normalizeDateInput(
  dateStr: string | number | Date | null | undefined
): string {
  if (dateStr === null || dateStr === undefined || dateStr === "") return "";

  if (dateStr instanceof Date) {
    if (Number.isNaN(dateStr.getTime())) return "";
    return formatDateInWIB(dateStr);
  }

  if (typeof dateStr === "number") {
    return excelSerialToISO(dateStr);
  }

  const trimmed = String(dateStr).trim();
  if (!trimmed) return "";

  // 1. YYYY-MM-DD / YYYY/MM/DD
  const ymd = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(trimmed);
  if (ymd) {
    const valid = formatValidYMD(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]));
    return valid || "";
  }

  // 2. ISO timestamp YYYY-MM-DDT...
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})T(.*)$/.exec(trimmed);
  if (isoMatch) {
    const rest = isoMatch[4];
    // Jika tengah malam UTC persis (T00:00:00Z) tanpa jam lokal WIB, pakai bagian tanggalnya langsung.
    if (/^00:00:00(\.0+)?Z?$/i.test(rest)) {
      return formatValidYMD(
        Number(isoMatch[1]),
        Number(isoMatch[2]),
        Number(isoMatch[3])
      );
    }
    const parsedIso = new Date(trimmed);
    if (!Number.isNaN(parsedIso.getTime())) {
      return formatDateInWIB(parsedIso);
    }
    return formatValidYMD(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3])
    );
  }

  // 3. DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (contoh: 15-08-2012 & 15/08/2012 -> 2012-08-15)
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(trimmed);
  if (dmy) {
    const valid = formatValidYMD(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
    return valid || "";
  }

  // 4. Angka serial tanggal dari spreadsheet (string numerik, mis. "41136")
  if (/^\d{4,5}(\.\d+)?$/.test(trimmed)) {
    const serial = Number(trimmed);
    if (serial >= 1 && serial <= 80000) {
      return excelSerialToISO(serial);
    }
  }

  // 5. Nama bulan Indonesia/Inggris (mis. "15 Agustus 2012", "15 Agu 2012")
  const textMonth = /^(\d{1,2})[\s-]+([a-zA-Z]+)[\s,.-]+(\d{4})$/.exec(trimmed);
  if (textMonth) {
    const monthNum = ID_MONTH_MAP[textMonth[2].toLowerCase()];
    if (monthNum) {
      const valid = formatValidYMD(
        Number(textMonth[3]),
        monthNum,
        Number(textMonth[1])
      );
      return valid || "";
    }
  }

  // 6. String Date umum dari spreadsheet (mis. "Wed Aug 15 2012 00:00:00 GMT+0700 ...")
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const res = formatDateInWIB(parsed);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(res);
    if (m) {
      return formatValidYMD(Number(m[1]), Number(m[2]), Number(m[3]));
    }
    return res;
  }

  return trimmed;
}

export function formatTanggalID(dateStr: string | null | undefined): string {
  const norm = normalizeDateInput(dateStr);
  if (!norm) return "-";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(norm);
  if (!match) return norm;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const shortBulan = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];
  return `${day} ${shortBulan[month] ?? ""} ${year}`;
}

export function parseEdTime(dateStr: string | null | undefined): number {
  const norm = normalizeDateInput(dateStr);
  if (!norm) return Number.POSITIVE_INFINITY;
  const t = new Date(`${norm}T00:00:00`).getTime();
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
}

export function computeEdMetaFromDate(dateStr: string | null | undefined): {
  ed_level: EdLevel;
  ed_sisa_hari: number | null;
} {
  const norm = normalizeDateInput(dateStr);
  if (!norm) return { ed_level: "aman", ed_sisa_hari: null };
  const target = new Date(`${norm}T00:00:00`);
  if (Number.isNaN(target.getTime())) {
    return { ed_level: "aman", ed_sisa_hari: null };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round(
    (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays < 0) return { ed_level: "sudah_ed", ed_sisa_hari: diffDays };
  if (diffDays <= 30) return { ed_level: "hampir_ed", ed_sisa_hari: diffDays };
  if (diffDays <= 90) return { ed_level: "hati_hati", ed_sisa_hari: diffDays };
  return { ed_level: "aman", ed_sisa_hari: diffDays };
}

export function formatEdSisaHari(
  edSisaHari: number | string | null | undefined,
  edLevel?: EdLevel
): string {
  if (edSisaHari === null || edSisaHari === undefined || edSisaHari === "") {
    return "";
  }
  const raw = Number(edSisaHari);
  if (Number.isNaN(raw)) return String(edSisaHari);
  if (raw < 0) return `sudah ED ${Math.abs(raw)} hari`;
  if (raw === 0) return edLevel === "sudah_ed" ? "ED hari ini" : "ED hari ini";
  return `${raw} hari lagi`;
}

export function getEdStyle(level: EdLevel): {
  label: string;
  badgeClass: string;
  rowTint: string;
} {
  switch (level) {
    case "sudah_ed":
      return {
        label: "Sudah ED",
        badgeClass:
          "bg-[#7A1020] text-white border border-[#5B0B17]",
        rowTint: "bg-[#FDF2F4]/70",
      };
    case "hampir_ed":
      return {
        label: "Hampir ED",
        badgeClass:
          "bg-[#FDECEE] text-[#B4233D] border border-[#F6C5CE]",
        rowTint: "bg-[#FFF8F8]",
      };
    case "hati_hati":
      return {
        label: "Hati-hati",
        badgeClass:
          "bg-[#FEF6E0] text-[#9A6200] border border-[#F3D892]",
        rowTint: "",
      };
    case "aman":
    default:
      return {
        label: "Aman",
        badgeClass:
          "bg-[#E7F5F1] text-[#0D6B5F] border border-[#BEE3DA]",
        rowTint: "",
      };
  }
}

export function formatRoleLabel(role: string | null | undefined): string {
  switch (role) {
    case "admin":
      return "Admin";
    case "perawat_bidan":
      return "Perawat / Bidan";
    case "petugas_obat":
      return "Petugas Obat";
    case "kader_posyandu":
      return "Kader Posyandu";
    default:
      return role || "-";
  }
}

export function getNextPeriod(bulan: number, tahun: number): {
  bulan: number;
  tahun: number;
} {
  if (bulan >= 12) return { bulan: 1, tahun: tahun + 1 };
  return { bulan: bulan + 1, tahun };
}

export function getGroupMinStock(batches: StokBatch[]): number {
  for (const b of batches) {
    if (b.min_stok !== undefined && b.min_stok !== "") {
      const n = Number(b.min_stok);
      if (Number.isFinite(n) && n > 0) return n;
    }
    if (b.stok_min !== undefined && b.stok_min !== "") {
      const n = Number(b.stok_min);
      if (Number.isFinite(n) && n > 0) return n;
    }
  }
  return LOW_STOCK_THRESHOLD;
}

export interface ObatGroup {
  key: string;
  id_obat: string;
  nama_obat: string;
  satuan: string;
  batches: StokBatch[];
  totalSisa: number;
  fefoBatchKey: string | null;
  hasHampirEd: boolean;
  hasSudahEd: boolean;
  isStokHabis: boolean;
  isStokMenipis: boolean;
}

export function getBatchRowKey(batch: StokBatch, fallbackIdx = 0): string {
  return batch.id_batch
    ? `id:${batch.id_batch}`
    : `new:${batch.id_obat}:${batch.no_batch}:${batch.tanggal_ed}:${fallbackIdx}`;
}

export function groupStokByObat(rows: StokBatch[]): ObatGroup[] {
  const map = new Map<string, StokBatch[]>();

  for (const row of rows) {
    const key = row.id_obat || row.nama_obat;
    const list = map.get(key);
    if (list) list.push(row);
    else map.set(key, [row]);
  }

  const groups: ObatGroup[] = [];

  for (const [key, list] of map.entries()) {
    const sorted = [...list].sort((a, b) => {
      const ta = parseEdTime(a.tanggal_ed);
      const tb = parseEdTime(b.tanggal_ed);
      if (ta !== tb) return ta - tb;
      return String(a.no_batch || "").localeCompare(String(b.no_batch || ""));
    });

    const first = sorted[0];
    const totalSisa = sorted.reduce(
      (sum, item) => sum + toNumber(item.sisa_fisik),
      0
    );

    // FEFO: earliest-ED batch that still has remaining stock; fallback to earliest-ED batch
    let fefoIdx = sorted.findIndex((b) => toNumber(b.sisa_fisik) > 0 && b.tanggal_ed);
    if (fefoIdx === -1) fefoIdx = sorted.findIndex((b) => Boolean(b.tanggal_ed));
    if (fefoIdx === -1) fefoIdx = 0;

    const fefoBatchKey = sorted[fefoIdx]
      ? getBatchRowKey(sorted[fefoIdx], fefoIdx)
      : null;

    const minThreshold = getGroupMinStock(sorted);
    const hasHampirEd = sorted.some((b) => b.ed_level === "hampir_ed");
    const hasSudahEd = sorted.some((b) => b.ed_level === "sudah_ed");

    groups.push({
      key,
      id_obat: first?.id_obat || "",
      nama_obat: first?.nama_obat || "Tanpa Nama",
      satuan: first?.satuan || "",
      batches: sorted,
      totalSisa,
      fefoBatchKey,
      hasHampirEd,
      hasSudahEd,
      isStokHabis: totalSisa <= 0,
      isStokMenipis: totalSisa > 0 && totalSisa <= minThreshold,
    });
  }

  return groups.sort((a, b) =>
    a.nama_obat.localeCompare(b.nama_obat, "id", { sensitivity: "base" })
  );
}

export function getAccessFlags(modul: string[] | null | undefined) {
  const set = new Set(Array.isArray(modul) ? modul : []);
  const hasDashboard = set.has("dashboard");
  const hasStokObat = set.has("stok_obat");
  const hasLaporanStok = set.has("laporan_stok");
  const isLaporanOnly = hasDashboard && hasLaporanStok && !hasStokObat;
  const canViewDashboardStok = hasStokObat || hasLaporanStok;
  const canInputStok = hasStokObat;

  return {
    set,
    hasDashboard,
    hasStokObat,
    hasLaporanStok,
    isLaporanOnly,
    canViewDashboardStok,
    canInputStok,
  };
}
