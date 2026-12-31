export type ModuleName =
  | "stok_obat"
  | "laporan_resep"
  | "posyandu_ilp"
  | "laporan_pustu"
  | "kelola_user";

export type PageId =
  | "dashboard"
  | "stok_obat"
  | "laporan_resep"
  | "posyandu_ilp"
  | "laporan_pustu"
  | "kelola_user"
  | "panduan";

export type EdLevel = "aman" | "hati_hati" | "hampir_ed" | "sudah_ed" | string;

export interface UserInfo {
  username: string;
  nama: string;
  role: string;
  posyandu_id: string;
  modul: string[];
}

export interface LoginData {
  token: string;
  user: UserInfo;
}

export interface UnifiedSessionStok {
  username: string;
  role: string;
  token: string;
  user: UserInfo;
}

export interface UnifiedSessionPosyandu {
  username: string;
  role: string;
  posyandu: number; // 0 = semua posyandu (admin/perawat/bidan), 1-4 = kader
  nama: string;
}

export interface UnifiedSession {
  username: string;
  password: string;
  stok: UnifiedSessionStok | null;
  posyandu: UnifiedSessionPosyandu | null;
  posyanduError?: string | null;
}

export interface StokBatch {
  id_batch: string;
  id_obat: string;
  nama_obat: string;
  satuan: string;
  no_batch: string;
  tanggal_ed: string;
  awal: number | string;
  masuk: number | string;
  ed_keluar?: number | string;
  kembali: number | string;
  pakai: number | string;
  sisa?: number | string;
  sisa_fisik: number | string;
  jml_ed_keluar: number | string;
  keterangan: string;
  ed_level: EdLevel;
  ed_sisa_hari: number | string | null;
  min_stok?: number | string;
  stok_min?: number | string;
  updated_at?: string;
  updated_by?: string;
  isNew?: boolean;
}

export interface MasterObat {
  id_obat: string;
  nama_obat: string;
  satuan: string;
  keterangan?: string;
}

export interface PeringatanEdItem {
  id_batch?: string;
  id_obat?: string;
  nama_obat: string;
  satuan?: string;
  no_batch: string;
  tanggal_ed: string;
  sisa_fisik?: number | string;
  sisa?: number | string;
  ed_level?: EdLevel;
  ed_sisa_hari?: number | string | null;
}

export type ApiResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export type StokFilter =
  | "semua"
  | "stok_habis"
  | "stok_menipis"
  | "hampir_ed"
  | "sudah_ed";
