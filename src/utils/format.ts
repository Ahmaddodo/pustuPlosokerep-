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

export function normalizeDateInput(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  const trimmed = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) return trimmed.slice(0, 10);
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const d = String(parsed.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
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
