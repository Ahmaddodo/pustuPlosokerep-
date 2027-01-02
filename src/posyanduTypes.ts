export interface PosyanduAuthSession {
  username: string;
  password: string;
  nama: string;
  role: string;
  posyandu: number; // 0 = semua posyandu (admin/perawat/bidan), 1-4 = kader
}

export interface PosyanduLoginResponseData {
  nama?: string;
  role?: string;
  posyandu?: number | string;
  posyandu_id?: number | string;
  username?: string;
}

export type PosyanduApiResponse<T> =
  | { ok: true; data: T; pesan?: string }
  | { ok: false; pesan?: string; error?: string };

export type JenisKelamin = "L" | "P" | string;
export type YaTidak = "Ya" | "Tidak" | "";
export type NormalGangguan = "Normal" | "Gangguan" | "";
export type JenisKunjungan = "Baru" | "Lama" | string;
export type MejaAktif = 1 | 2 | 4 | 5;
export type EvaluasiKesepakatan = "Tercapai" | "Sebagian" | "Belum" | "";
export type StatusRujukan =
  | "Belum ke Faskes"
  | "Sudah ke Pustu"
  | "Sudah ke Puskesmas";

export interface RiwayatPenyakitFlags {
  hipertensi?: boolean;
  dm?: boolean;
  stroke?: boolean;
  jantung?: boolean;
  kanker?: boolean;
  kolesterol_tinggi?: boolean;
}

export interface SasaranPosyandu {
  id_sasaran: string;
  posyandu: number | string;
  nama: string;
  nik: string;
  tanggal_lahir: string;
  jenis_kelamin: JenisKelamin;
  alamat?: string;
  rt_rw?: string;
  no_hp?: string;
  status_perkawinan?: string;
  pekerjaan?: string;
  riwayat_keluarga?: string | string[] | RiwayatPenyakitFlags;
  riwayat_diri?: string | string[] | RiwayatPenyakitFlags;
  merokok?: YaTidak | boolean;
  tinggi_gula?: YaTidak | boolean;
  tinggi_garam?: YaTidak | boolean;
  tinggi_lemak?: YaTidak | boolean;
  umur?: number | string;
  kelompok?: "Dewasa" | "Lansia" | string;
  tb_terakhir?: number | string;
  sudah_daftar_hari_ini?: boolean;
  posyandu_sasaran?: number | string;
  perlu_diperiksa?: boolean | YaTidak | string;
  dibuat_pada?: string;
  tanggal_status?: string;
  status?: string;
  status_aktif?: string | boolean;
  [key: string]: unknown;
}

export type KelompokUmurRiil = "19-44" | "45-59" | "60-69" | "70+";

export interface SasaranRiilRow {
  posyandu: number;
  kelompok_umur: KelompokUmurRiil;
  laki_laki: number;
  perempuan: number;
  total: number;
  periode: string;
  keterangan: string;
}

export interface PumaData {
  rokok: "0" | "1" | "2" | "";
  napas_pendek: YaTidak;
  dahak: YaTidak;
  batuk: YaTidak;
  spirometri: YaTidak;
}

export interface TbcData {
  batuk: YaTidak;
  demam: YaTidak;
  bb_turun: YaTidak;
  kontak_erat: YaTidak;
}

export interface SkilasData {
  orientasi_waktu_tempat: YaTidak;
  ulang_3_kata: YaTidak;
  tes_berdiri_kursi: YaTidak;
  bb_berkurang_3kg: YaTidak;
  hilang_nafsu_makan: YaTidak;
  lila_kurang_21: YaTidak;
  masalah_mata: YaTidak;
  tes_melihat: YaTidak;
  tes_bisik: YaTidak;
  perasaan_sedih: YaTidak;
  sedikit_minat: YaTidak;
}

export interface AksData {
  bab: string;
  bak: string;
  membersihkan_diri: string;
  wc: string;
  makan: string;
  bergerak: string;
  berjalan: string;
  berpakaian: string;
  tangga: string;
  mandi: string;
}

export interface ImunisasiAnakRecord {
  id_sasaran: string;
  antigen: string;
  tanggal: string;
  tempat?: string;
  dicatat_oleh?: string;
}

export interface KunjunganAnakDetail {
  bb?: number | string;
  tb?: number | string;
  lila?: number | string;
  posisi_ukur?: "PB" | "TB" | "";
  lingkar_kepala?: number | string;
  bb_u_z?: number | null;
  bb_u_kategori?: string;
  tb_u_z?: number | null;
  tb_u_kategori?: string;
  bb_tb_z?: number | null;
  bb_tb_kategori?: string;
  naik_berat?: "Naik" | "Tetap" | "Turun" | "";
  selisih_bb_gram?: number | null;
  asi_eksklusif?: YaTidak;
  mpasi?: YaTidak;
  vitamin_a?: "Ya" | "Tidak" | "";
  vitamin_a_jenis?: "Biru" | "Merah" | "";
  obat_cacing?: YaTidak;
  kpsp?: "Sesuai" | "Meragukan" | "Menyimpang" | "Tidak Diperiksa" | "";
  tbc_anak?: YaTidak;
}

export interface KunjunganPengukuranDetail {
  bb?: number | string;
  tb?: number | string;
  lingkar_perut?: number | string;
  lila?: number | string;
  sistol?: number | string;
  diastol?: number | string;
  imt?: number | null;
  kategori_imt?: string;
  label_td?: string;
}

export interface KunjunganLabDetail {
  gds?: number | string;
  kolesterol?: number | string;
  asam_urat?: number | string;
}

export interface KunjunganPtmDetail {
  kontrasepsi?: YaTidak;
  jenis_kontrasepsi?: string;
  faktor_risiko_pilihan?: string[];
  faktor_risiko_teks?: string;
  faktor_risiko?: string;
  merokok?: YaTidak;
  aktivitas_fisik_kurang?: YaTidak;
  buah_sayur_kurang?: YaTidak;
  konsumsi_gula_tinggi?: YaTidak;
  konsumsi_garam_tinggi?: YaTidak;
  konsumsi_lemak_tinggi?: YaTidak;
}

export interface KunjunganMataTelingaDetail {
  mata_kanan?: NormalGangguan;
  mata_kiri?: NormalGangguan;
  telinga_kanan?: NormalGangguan;
  telinga_kiri?: NormalGangguan;
}

export interface KunjunganKonsultasiDetail {
  keluhan?: string;
  penilaian?: string;
  hasil_konsultasi?: string;
  diagnosis_meja4?: string;
  rujuk_manual?: YaTidak;
  tujuan_rujuk?: "Pustu" | "Puskesmas" | "";
  alasan_rujuk_manual?: string;
}

export interface KunjunganDetail {
  // Dewasa & Lansia
  pengukuran?: KunjunganPengukuranDetail;
  lab?: KunjunganLabDetail;
  ptm?: KunjunganPtmDetail;
  mata_telinga?: KunjunganMataTelingaDetail;
  puma?: Partial<PumaData>;
  tbc?: Partial<TbcData>;
  skilas?: Partial<SkilasData>;
  aks?: Partial<AksData>;
  konsultasi?: KunjunganKonsultasiDetail;
  // Anak (Bayi, Balita, Apras)
  anak?: Partial<KunjunganAnakDetail>;
  asi_mpasi?: {
    asi_eksklusif?: YaTidak;
    mpasi?: YaTidak;
  };
  vitamin_a?:
    | {
        diberikan?: YaTidak;
        jenis?: "Biru" | "Merah" | "";
      }
    | YaTidak;
  obat_cacing?: YaTidak;
  kpsp?:
    | {
        hasil?: "Sesuai" | "Meragukan" | "Menyimpang" | "Tidak Diperiksa" | "";
      }
    | string;
  skrining_lain?: {
    tbc_anak?: YaTidak;
  };
}

export interface KunjunganPosyandu {
  id_kunjungan?: string;
  id_sasaran: string;
  posyandu?: number | string;
  tanggal: string;
  meja?: number;
  status?: string;
  jenis_kunjungan?: JenisKunjungan;
  nama?: string;
  nik?: string;
  tanggal_lahir?: string;
  jenis_kelamin?: JenisKelamin;
  umur?: number | string;
  kelompok?: "Dewasa" | "Lansia" | string;
  merokok?: YaTidak | boolean;
  // Meja 2
  bb?: number | string;
  tb?: number | string;
  tb_terakhir?: number | string;
  lingkar_perut?: number | string;
  lila?: number | string;
  sistol?: number | string;
  diastol?: number | string;
  imt?: number | string;
  kategori_imt?: string;
  label_td?: string;
  // Meja 4 (termasuk lab)
  gds?: number | string;
  label_gds?: string;
  kolesterol?: number | string;
  asam_urat?: number | string;
  kontrasepsi?: YaTidak | string;
  jenis_kontrasepsi?: string;
  faktor_risiko?: string | string[];
  mata_kanan?: NormalGangguan;
  mata_kiri?: NormalGangguan;
  telinga_kanan?: NormalGangguan;
  telinga_kiri?: NormalGangguan;
  keluhan?: string;
  penilaian?: string;
  hasil_konsultasi?: string;
  diagnosis_meja4?: string;
  rujuk?: boolean | string;
  alasan_rujuk?: string;
  rujuk_manual?: boolean | YaTidak;
  alasan_rujuk_manual?: string;
  tujuan_rujuk?: string;
  status_rujukan?: StatusRujukan | string;
  tanggal_tindak_lanjut?: string;
  skor_puma?: number | string;
  skor_tbc?: number | string;
  skor_skilas?: number | string;
  skor_aks?: number | string;
  tingkat_aks?: string;
  detail?: KunjunganDetail | string;
  detail_json?: KunjunganDetail | string;
  // Kolom laporan faktor risiko Dewasa/Lansia
  aktivitas_fisik_kurang?: YaTidak | string;
  buah_sayur_kurang?: YaTidak | string;
  konsumsi_gula_tinggi?: YaTidak | string;
  konsumsi_garam_tinggi?: YaTidak | string;
  konsumsi_lemak_tinggi?: YaTidak | string;
  // Meja 5
  edukasi?: string | string[];
  topik_edukasi?: string | string[];
  cara_edukasi?: string;
  pmt?: YaTidak | boolean;
  pmt_jenis?: string;
  suplemen?: string;
  tindak_lanjut_rujuk?: string;
  jadwal_kembali?: string;
  evaluasi_kesepakatan_lalu?: EvaluasiKesepakatan;
  kesepakatan?: string;
  kesepakatan_lalu?: string;
  keterangan?: string;
  // Klaster Anak (Bayi/Balita/Apras)
  posisi_ukur?: "PB" | "TB" | string;
  lingkar_kepala?: number | string;
  bb_u_kategori?: string;
  tb_u_kategori?: string;
  bb_tb_kategori?: string;
  naik_berat?: string;
  selisih_bb_gram?: number | string;
  asi_eksklusif?: YaTidak | string;
  mpasi?: YaTidak | string;
  vitamin_a?: YaTidak | string;
  vitamin_a_jenis?: string;
  obat_cacing?: YaTidak | string;
  kpsp?: string;
  kpsp_hasil?: string;
  tbc_anak?: YaTidak | string;
  // Metadata koreksi data
  koreksi?: boolean;
  diubah_pada?: string;
  diubah_oleh?: string;
  dikoreksi_oleh?: string;
  // Riwayat dari backend
  riwayat_sasaran?: KunjunganPosyandu[] | Record<string, unknown>;
  [key: string]: unknown;
}

export interface AntrianHariIniData {
  meja2: KunjunganPosyandu[];
  meja4: KunjunganPosyandu[];
  meja5: KunjunganPosyandu[];
  selesai: KunjunganPosyandu[];
}

export interface DaftarRujukItem {
  id_sasaran?: string;
  nama?: string;
  nik?: string;
  umur?: number | string;
  kelompok?: string;
  tanggal?: string;
  posyandu?: number | string;
  alasan_rujuk?: string;
  alasan?: string;
  [key: string]: unknown;
}

export interface LaporanBulananPosyandu {
  posyandu?: number | string;
  bulan?: number | string;
  tahun?: number | string;
  total_hadir?: number | string;
  dewasa?: number | string;
  lansia?: number | string;
  td_tinggi?: number | string;
  gds_tinggi?: number | string;
  obesitas?: number | string;
  gemuk?: number | string;
  kurus?: number | string;
  lingkar_perut_berisiko?: number | string;
  puma_rujuk?: number | string;
  suspek_tbc?: number | string;
  skilas_rujuk?: number | string;
  aks_tidak_mandiri?: number | string;
  total_dirujuk?: number | string;
  daftar_rujuk?: DaftarRujukItem[];
  daftar_dirujuk?: DaftarRujukItem[];
  rujukan?: DaftarRujukItem[];
  [key: string]: unknown;
}
