import type { ImunisasiAnakRecord } from "../posyanduTypes";
import { normalizeDateInput } from "./format";

export interface AntigenDef {
  antigen: string;
  jadwalBulan: number;
  jadwalLabel: string;
  isIDL: boolean;
  isBaduta: boolean;
}

export const JADWAL_IMUNISASI_ANAK: readonly AntigenDef[] = [
  { antigen: "HB-0", jadwalBulan: 0, jadwalLabel: "Lahir (0 bln)", isIDL: true, isBaduta: true },
  { antigen: "BCG", jadwalBulan: 1, jadwalLabel: "1 bln", isIDL: true, isBaduta: true },
  { antigen: "Polio 1", jadwalBulan: 1, jadwalLabel: "1 bln", isIDL: true, isBaduta: true },
  { antigen: "DPT-HB-Hib 1", jadwalBulan: 2, jadwalLabel: "2 bln", isIDL: true, isBaduta: true },
  { antigen: "Polio 2", jadwalBulan: 2, jadwalLabel: "2 bln", isIDL: true, isBaduta: true },
  { antigen: "PCV 1", jadwalBulan: 2, jadwalLabel: "2 bln", isIDL: false, isBaduta: true },
  { antigen: "Rotavirus 1", jadwalBulan: 2, jadwalLabel: "2 bln", isIDL: false, isBaduta: false },
  { antigen: "DPT-HB-Hib 2", jadwalBulan: 3, jadwalLabel: "3 bln", isIDL: true, isBaduta: true },
  { antigen: "Polio 3", jadwalBulan: 3, jadwalLabel: "3 bln", isIDL: true, isBaduta: true },
  { antigen: "PCV 2", jadwalBulan: 3, jadwalLabel: "3 bln", isIDL: false, isBaduta: true },
  { antigen: "Rotavirus 2", jadwalBulan: 3, jadwalLabel: "3 bln", isIDL: false, isBaduta: false },
  { antigen: "DPT-HB-Hib 3", jadwalBulan: 4, jadwalLabel: "4 bln", isIDL: true, isBaduta: true },
  { antigen: "Polio 4", jadwalBulan: 4, jadwalLabel: "4 bln", isIDL: true, isBaduta: true },
  { antigen: "IPV 1", jadwalBulan: 4, jadwalLabel: "4 bln", isIDL: true, isBaduta: true },
  { antigen: "Rotavirus 3", jadwalBulan: 4, jadwalLabel: "4 bln", isIDL: false, isBaduta: false },
  { antigen: "MR 1", jadwalBulan: 9, jadwalLabel: "9 bln", isIDL: true, isBaduta: true },
  { antigen: "IPV 2", jadwalBulan: 9, jadwalLabel: "9 bln", isIDL: false, isBaduta: true },
  { antigen: "PCV 3", jadwalBulan: 12, jadwalLabel: "12 bln", isIDL: false, isBaduta: true },
  { antigen: "DPT-HB-Hib Lanjutan", jadwalBulan: 18, jadwalLabel: "18 bln", isIDL: false, isBaduta: true },
  { antigen: "MR Lanjutan", jadwalBulan: 18, jadwalLabel: "18 bln", isIDL: false, isBaduta: true },
] as const;

export type StatusAntigen =
  | "Sudah"
  | "Belum Waktunya"
  | "Waktunya Sekarang"
  | "Terlambat";

export interface AntigenEvaluatedItem extends AntigenDef {
  tanggal: string;
  tempat: string;
  dicatat_oleh: string;
  status: StatusAntigen;
}

export interface RingkasanImunisasi {
  lengkap: boolean;
  label: "Lengkap" | "Belum Lengkap";
  sudahCount: number;
  totalCount: number;
  kurang: string[];
}

export function buildImunisasiMapByAntigen(
  records: ImunisasiAnakRecord[],
  idSasaran?: string
): Map<string, ImunisasiAnakRecord> {
  const map = new Map<string, ImunisasiAnakRecord>();
  const sidFilter = idSasaran ? String(idSasaran).trim() : "";
  for (const r of records) {
    if (!r || !r.antigen) continue;
    if (sidFilter && String(r.id_sasaran || "").trim() !== sidFilter) continue;
    const tgl = normalizeDateInput(r.tanggal);
    if (!tgl) continue;
    map.set(String(r.antigen).trim().toLowerCase(), {
      ...r,
      tanggal: tgl,
    });
  }
  return map;
}

export function getStatusAntigen(
  jadwalBulan: number,
  tanggalDiberikan: string,
  umurBulan: number | null
): StatusAntigen {
  if (tanggalDiberikan && /^\d{4}-\d{2}-\d{2}$/.test(tanggalDiberikan)) {
    return "Sudah";
  }
  if (umurBulan === null) return "Belum Waktunya";
  if (umurBulan < jadwalBulan) return "Belum Waktunya";
  if (umurBulan === jadwalBulan) return "Waktunya Sekarang";
  return "Terlambat";
}

export function evaluateImunisasiAnak(
  records: ImunisasiAnakRecord[],
  umurBulan: number | null,
  idSasaran?: string
): {
  items: AntigenEvaluatedItem[];
  terlambat: string[];
  idl: RingkasanImunisasi;
  baduta: RingkasanImunisasi;
} {
  const byAntigen = buildImunisasiMapByAntigen(records, idSasaran);

  const items: AntigenEvaluatedItem[] = JADWAL_IMUNISASI_ANAK.map((def) => {
    const rec = byAntigen.get(def.antigen.toLowerCase());
    const tanggal = rec?.tanggal || "";
    const status = getStatusAntigen(def.jadwalBulan, tanggal, umurBulan);
    return {
      ...def,
      tanggal,
      tempat: rec?.tempat || "",
      dicatat_oleh: rec?.dicatat_oleh || "",
      status,
    };
  });

  const terlambat = items
    .filter((it) => it.status === "Terlambat")
    .map((it) => it.antigen);

  const idlItems = items.filter((it) => it.isIDL);
  const idlKurang = idlItems.filter((it) => it.status !== "Sudah").map((it) => it.antigen);
  const idl: RingkasanImunisasi = {
    lengkap: idlKurang.length === 0,
    label: idlKurang.length === 0 ? "Lengkap" : "Belum Lengkap",
    sudahCount: idlItems.length - idlKurang.length,
    totalCount: idlItems.length,
    kurang: idlKurang,
  };

  const badutaItems = items.filter((it) => it.isBaduta);
  const badutaKurang = badutaItems.filter((it) => it.status !== "Sudah").map((it) => it.antigen);
  const baduta: RingkasanImunisasi = {
    lengkap: badutaKurang.length === 0,
    label: badutaKurang.length === 0 ? "Lengkap" : "Belum Lengkap",
    sudahCount: badutaItems.length - badutaKurang.length,
    totalCount: badutaItems.length,
    kurang: badutaKurang,
  };

  return { items, terlambat, idl, baduta };
}
