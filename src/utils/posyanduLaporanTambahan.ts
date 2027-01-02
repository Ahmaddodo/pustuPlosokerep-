import type {
  KunjunganPosyandu,
  SasaranPosyandu,
  SasaranRiilRow,
  StatusRujukan,
} from "../posyanduTypes";
import { normalizeDateInput } from "./format";
import {
  getAlasanRujuk,
  getKelompokUsia,
  getKunjunganTanggal,
  hitungUmur,
  isItemRujuk,
  isLingkarPerutBerisiko,
  isYaValue,
  parseKunjunganDetail,
  previewGDS,
  previewTD,
} from "./posyandu";
import {
  classifyIMT5,
  getAksSummary,
  getLastDayOfMonthISO,
  normalizeJenisKelamin,
} from "./posyanduLaporan";
import {
  isSasaranAktifPadaAkhirBulan,
  POSYANDU_RW_LABEL,
} from "./sasaranRiil";
import {
  formatUmurLabel,
  getKlasterFromDates,
  hitungUmurBulan,
  isKlasterAnak,
} from "./whoAnak";

export const STATUS_RUJUKAN_OPTIONS: readonly StatusRujukan[] = [
  "Belum ke Faskes",
  "Sudah ke Pustu",
  "Sudah ke Puskesmas",
] as const;

export function normalizeStatusRujukan(raw: unknown): StatusRujukan {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s === "sudah ke pustu" || s === "pustu") return "Sudah ke Pustu";
  if (s === "sudah ke puskesmas" || s === "puskesmas") return "Sudah ke Puskesmas";
  return "Belum ke Faskes";
}

export function isStatusRujukanSelesai(status: StatusRujukan): boolean {
  return status === "Sudah ke Pustu" || status === "Sudah ke Puskesmas";
}

export function resolveTujuanRujuk(k: KunjunganPosyandu): string {
  const explicit = String(k.tujuan_rujuk || "").trim();
  if (explicit && explicit !== "-") return explicit;
  const tl = String(k.tindak_lanjut_rujuk || "").trim();
  const alasan = getAlasanRujuk(k);
  const combined = `${tl} ${alasan}`.toLowerCase();
  const hasPustu = combined.includes("pustu");
  const hasPkm = combined.includes("puskesmas");
  if (hasPustu && !hasPkm) return "Pustu";
  if (hasPkm && !hasPustu) return "Puskesmas";
  return "Pustu / Puskesmas";
}

function getMonthRangeISO(bulan: number, tahun: number): { start: string; end: string } {
  const mm = String(bulan).padStart(2, "0");
  return {
    start: `${tahun}-${mm}-01`,
    end: getLastDayOfMonthISO(bulan, tahun),
  };
}

function getVisitPosyandu(k: KunjunganPosyandu, fallback: number): number {
  const p = Number(k.posyandu);
  return Number.isInteger(p) && p >= 1 && p <= 4 ? p : fallback;
}

function buildSasaranMap(sasaranList: SasaranPosyandu[]): Map<string, SasaranPosyandu> {
  const map = new Map<string, SasaranPosyandu>();
  for (const s of sasaranList) {
    const id = String(s.id_sasaran || "").trim();
    if (id) map.set(id, s);
  }
  return map;
}

function isDewasaLansiaAtauAnak(
  s: Pick<SasaranPosyandu, "tanggal_lahir" | "umur" | "kelompok">,
  refDateISO: string
): boolean {
  const bln = hitungUmurBulan(s.tanggal_lahir, refDateISO);
  if (bln !== null) {
    // Bayi (0-11), Balita (12-59), Apras (60-71), Dewasa/Lansia (>=216 bln / 18 th)
    return bln <= 71 || bln >= 216;
  }
  const umur = hitungUmur(s.tanggal_lahir, refDateISO);
  if (umur !== null) return umur >= 18;
  const klp = String(s.kelompok || "").trim().toLowerCase();
  if (
    klp === "dewasa" ||
    klp === "lansia" ||
    klp === "bayi" ||
    klp === "balita" ||
    klp === "apras" ||
    klp.includes("prasekolah")
  ) {
    return true;
  }
  const rawUmur = Number(s.umur);
  if (Number.isFinite(rawUmur) && rawUmur >= 18) return true;
  return !klp && !String(s.tanggal_lahir || "").trim();
}

function resolveUmurJK(
  k: KunjunganPosyandu | null,
  s: SasaranPosyandu | null | undefined,
  refDateISO: string
): { umur: number | null; jk: "L" | "P" | ""; kelompok: string } {
  const dob = String(s?.tanggal_lahir || k?.tanggal_lahir || "").trim();
  let umur = dob ? hitungUmur(dob, refDateISO) : null;
  if (umur === null) {
    const fallbackU = Number(k?.umur ?? s?.umur);
    if (Number.isFinite(fallbackU) && fallbackU >= 0) umur = Math.floor(fallbackU);
  }
  const jk = normalizeJenisKelamin(k?.jenis_kelamin || s?.jenis_kelamin);
  const bln = dob ? hitungUmurBulan(dob, refDateISO) : null;
  let kelompok = "";
  if (bln !== null) {
    kelompok = getKlasterFromDates(dob, refDateISO);
  } else {
    const rawKlp = String(k?.kelompok || s?.kelompok || "").trim().toLowerCase();
    kelompok =
      getKlasterFromDates(dob, refDateISO, k?.kelompok || s?.kelompok) ||
      getKelompokUsia(umur) ||
      (rawKlp === "lansia" ? "Lansia" : rawKlp === "dewasa" ? "Dewasa" : "");
  }
  return { umur, jk, kelompok };
}

function formatRatioPct(num: number, den: number): string {
  if (!Number.isFinite(den) || den <= 0) return "0,0%";
  const pct = (num / den) * 100;
  return `${pct.toFixed(1).replace(".", ",")}%`;
}

export function formatCountAndPct(num: number, den: number): string {
  return `${num} (${formatRatioPct(num, den)})`;
}

export function filterKunjunganBulan(
  kunjunganList: KunjunganPosyandu[],
  bulan: number,
  tahun: number
): KunjunganPosyandu[] {
  const { start, end } = getMonthRangeISO(bulan, tahun);
  return kunjunganList.filter((k) => {
    if (!k) return false;
    const tgl = getKunjunganTanggal(k);
    if (!tgl || !/^\d{4}-\d{2}-\d{2}$/.test(tgl)) return false;
    return tgl >= start && tgl <= end;
  });
}

export function dedupeLatestVisitPerPerson(
  kunjunganList: KunjunganPosyandu[]
): KunjunganPosyandu[] {
  const sorted = [...kunjunganList].sort((a, b) => {
    const da = getKunjunganTanggal(a);
    const db = getKunjunganTanggal(b);
    if (da !== db) return db.localeCompare(da);
    return String(b.id_kunjungan || "").localeCompare(String(a.id_kunjungan || ""));
  });
  const seen = new Set<string>();
  const out: KunjunganPosyandu[] = [];
  for (const k of sorted) {
    const id = String(k.id_sasaran || "").trim();
    const nik = String(k.nik || "").replace(/\D/g, "").trim();
    const key = id || (nik.length >= 10 ? `nik:${nik}` : String(k.id_kunjungan || ""));
    if (!key) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(k);
  }
  return out;
}

// =========================================================================
// 1. TAB RUJUKAN & TINDAK LANJUT
// =========================================================================

export interface RujukanReportRow {
  key: string;
  id_kunjungan: string;
  id_sasaran: string;
  posyandu: number;
  nama: string;
  nik: string;
  umur: number | null;
  umurLabel?: string;
  jk: "L" | "P" | "";
  kelompok: string;
  tanggal_rujuk: string;
  tujuan_rujuk: string;
  alasan_diagnosis: string;
  status_rujukan: StatusRujukan;
  tanggal_tindak_lanjut: string;
  rawKunjungan: KunjunganPosyandu;
}

export interface RujukanReportResult {
  rows: RujukanReportRow[];
  totalDirujuk: number;
  sudahTindakLanjut: number;
  belumTindakLanjut: number;
}

export function computeRujukanReport(
  kunjunganBulan: KunjunganPosyandu[],
  sasaranList: SasaranPosyandu[],
  bulan: number,
  tahun: number,
  fallbackPosyandu: number
): RujukanReportResult {
  const endISO = getLastDayOfMonthISO(bulan, tahun);
  const sMap = buildSasaranMap(sasaranList);

  const rujukanVisits = kunjunganBulan.filter((k) => isItemRujuk(k));
  rujukanVisits.sort((a, b) => {
    const da = getKunjunganTanggal(a);
    const db = getKunjunganTanggal(b);
    if (da !== db) return db.localeCompare(da);
    return String(a.nama || "").localeCompare(String(b.nama || ""), "id");
  });

  const rows: RujukanReportRow[] = rujukanVisits.map((k, idx) => {
    const sid = String(k.id_sasaran || "").trim();
    const s = sMap.get(sid);
    const { umur, jk, kelompok } = resolveUmurJK(k, s, endISO);
    const alasan = getAlasanRujuk(k);
    const diag = String(k.diagnosis_meja4 || "").trim();
    const alasanParts = [alasan, diag && diag !== alasan ? `Diagnosis: ${diag}` : ""].filter(Boolean);
    const statusRujukan = normalizeStatusRujukan(k.status_rujukan);
    const tglTL = normalizeDateInput(k.tanggal_tindak_lanjut);
    return {
      key: String(k.id_kunjungan || `${sid}-${getKunjunganTanggal(k)}-${idx}`),
      id_kunjungan: String(k.id_kunjungan || "").trim(),
      id_sasaran: sid,
      posyandu: getVisitPosyandu(k, fallbackPosyandu || Number(s?.posyandu) || 1),
      nama: String(s?.nama || k.nama || sid || "-").trim(),
      nik: String(s?.nik || k.nik || "").trim(),
      umur,
      umurLabel: isKlasterAnak(kelompok)
        ? formatUmurLabel(String(s?.tanggal_lahir || k.tanggal_lahir || ""), endISO, umur)
        : umur !== null
          ? `${umur} th`
          : "-",
      jk,
      kelompok: kelompok || "-",
      tanggal_rujuk: getKunjunganTanggal(k),
      tujuan_rujuk: resolveTujuanRujuk(k),
      alasan_diagnosis: alasanParts.join(" · ") || "-",
      status_rujukan: statusRujukan,
      tanggal_tindak_lanjut: tglTL,
      rawKunjungan: k,
    };
  });

  const sudahTindakLanjut = rows.filter((r) => isStatusRujukanSelesai(r.status_rujukan)).length;
  return {
    rows,
    totalDirujuk: rows.length,
    sudahTindakLanjut,
    belumTindakLanjut: rows.length - sudahTindakLanjut,
  };
}

// =========================================================================
// 2. TAB TIDAK HADIR
// =========================================================================

export interface TidakHadirTabRow {
  id_sasaran: string;
  posyandu: number;
  nama: string;
  nik: string;
  umur: number | null;
  umurLabel?: string;
  jk: "L" | "P" | "";
  kelompok: string;
  alamat: string;
  rt_rw: string;
  no_hp: string;
  kunjungan_terakhir: string; // YYYY-MM-DD atau ""
}

export interface TidakHadirTabResult {
  rows: TidakHadirTabRow[];
  totalSasaranAktif: number;
  totalTidakHadir: number;
  totalHadir: number;
}

function parseRtRwSortKey(rtRw: string, alamat: string): { rw: number; rt: number; text: string } {
  const src = `${rtRw} ${alamat}`.trim();
  let rt = 9999;
  let rw = 9999;
  const slash = /0*(\d{1,3})\s*[/\\-]\s*0*(\d{1,3})/.exec(rtRw);
  if (slash) {
    rt = Number(slash[1]);
    rw = Number(slash[2]);
  } else {
    const mRw = /rw[\s.:/-]*0*(\d{1,3})/i.exec(src);
    const mRt = /rt[\s.:/-]*0*(\d{1,3})/i.exec(src);
    if (mRw) rw = Number(mRw[1]);
    if (mRt) rt = Number(mRt[1]);
  }
  return { rw, rt, text: rtRw.toLowerCase() };
}

export function computeTidakHadirReport(
  sasaranList: SasaranPosyandu[],
  kunjunganBulan: KunjunganPosyandu[],
  semuaKunjunganRiwayat: KunjunganPosyandu[],
  bulan: number,
  tahun: number
): TidakHadirTabResult {
  const endISO = getLastDayOfMonthISO(bulan, tahun);

  // Kumpulkan sasaran yang hadir pada bulan & tahun terpilih
  const hadirSet = new Set<string>();
  for (const k of kunjunganBulan) {
    const sid = String(k.id_sasaran || "").trim();
    if (sid) hadirSet.add(sid);
  }

  // Kumpulkan tanggal kunjungan terakhir (maksimum <= akhir bulan terpilih atau semua waktu)
  const lastVisitMap = new Map<string, string>();
  for (const k of semuaKunjunganRiwayat) {
    const sid = String(k.id_sasaran || "").trim();
    if (!sid) continue;
    const tgl = getKunjunganTanggal(k);
    if (!tgl || !/^\d{4}-\d{2}-\d{2}$/.test(tgl)) continue;
    const prev = lastVisitMap.get(sid);
    if (!prev || tgl > prev) lastVisitMap.set(sid, tgl);
  }

  const aktifSasaran = sasaranList.filter(
    (s) =>
      isSasaranAktifPadaAkhirBulan(s, endISO) &&
      isDewasaLansiaAtauAnak(s, endISO)
  );

  // Deduplikasi berdasarkan id_sasaran bila ada duplikat gabungan
  const uniqueAktif = new Map<string, SasaranPosyandu>();
  for (const s of aktifSasaran) {
    const id = String(s.id_sasaran || "").trim();
    if (id && !uniqueAktif.has(id)) uniqueAktif.set(id, s);
  }

  const rows: TidakHadirTabRow[] = [];
  for (const s of uniqueAktif.values()) {
    const id = String(s.id_sasaran || "").trim();
    if (hadirSet.has(id)) continue;
    const { umur, jk, kelompok } = resolveUmurJK(null, s, endISO);
    rows.push({
      id_sasaran: id,
      posyandu: Number(s.posyandu_sasaran || s.posyandu || 0) || 1,
      nama: String(s.nama || "-").trim(),
      nik: String(s.nik || "").trim(),
      umur,
      umurLabel: isKlasterAnak(kelompok)
        ? formatUmurLabel(String(s.tanggal_lahir || ""), endISO, umur)
        : umur !== null
          ? `${umur} th`
          : "-",
      jk,
      kelompok: kelompok || "-",
      alamat: String(s.alamat || "").trim(),
      rt_rw: String(s.rt_rw || "").trim(),
      no_hp: String(s.no_hp || "").trim(),
      kunjungan_terakhir: lastVisitMap.get(id) || "",
    });
  }

  rows.sort((a, b) => {
    const ka = parseRtRwSortKey(a.rt_rw, a.alamat);
    const kb = parseRtRwSortKey(b.rt_rw, b.alamat);
    if (ka.rw !== kb.rw) return ka.rw - kb.rw;
    if (ka.rt !== kb.rt) return ka.rt - kb.rt;
    if (ka.text !== kb.text) return ka.text.localeCompare(kb.text, "id");
    return a.nama.localeCompare(b.nama, "id", { sensitivity: "base" });
  });

  return {
    rows,
    totalSasaranAktif: uniqueAktif.size,
    totalTidakHadir: rows.length,
    totalHadir: uniqueAktif.size - rows.length,
  };
}

// =========================================================================
// 3. TAB SKRINING PTM
// =========================================================================

export interface SkriningPtmCounts {
  diperiksa: number;
  hipertensi: number;
  gdsTinggi: number;
  obesitas: number;
  lpBerisiko: number;
  merokok: number;
}

export interface SkriningPtmRow {
  label: string;
  bold?: boolean;
  counts: SkriningPtmCounts;
}

export interface SkriningPtmResult {
  rows: SkriningPtmRow[];
  totalDiperiksa: number;
}

function emptyPtm(): SkriningPtmCounts {
  return {
    diperiksa: 0,
    hipertensi: 0,
    gdsTinggi: 0,
    obesitas: 0,
    lpBerisiko: 0,
    merokok: 0,
  };
}

function sumPtm(a: SkriningPtmCounts, b: SkriningPtmCounts): SkriningPtmCounts {
  return {
    diperiksa: a.diperiksa + b.diperiksa,
    hipertensi: a.hipertensi + b.hipertensi,
    gdsTinggi: a.gdsTinggi + b.gdsTinggi,
    obesitas: a.obesitas + b.obesitas,
    lpBerisiko: a.lpBerisiko + b.lpBerisiko,
    merokok: a.merokok + b.merokok,
  };
}

export function computeSkriningPtmReport(
  kunjunganBulan: KunjunganPosyandu[],
  sasaranList: SasaranPosyandu[],
  bulan: number,
  tahun: number
): SkriningPtmResult {
  const endISO = getLastDayOfMonthISO(bulan, tahun);
  const sMap = buildSasaranMap(sasaranList);
  const uniqueVisits = dedupeLatestVisitPerPerson(kunjunganBulan);

  const buckets = {
    dewasaL: emptyPtm(),
    dewasaP: emptyPtm(),
    lansiaL: emptyPtm(),
    lansiaP: emptyPtm(),
  };

  for (const k of uniqueVisits) {
    const s = sMap.get(String(k.id_sasaran || "").trim());
    const { jk, kelompok } = resolveUmurJK(k, s, endISO);
    const isLansia = kelompok === "Lansia";
    const key: keyof typeof buckets = isLansia
      ? jk === "L"
        ? "lansiaL"
        : "lansiaP"
      : jk === "L"
        ? "dewasaL"
        : "dewasaP";
    const b = buckets[key];
    b.diperiksa += 1;

    const td = previewTD(k.sistol, k.diastol);
    if (td.isTinggi || Number(k.sistol) >= 140 || Number(k.diastol) >= 90) {
      b.hipertensi += 1;
    }

    const gds = previewGDS(k.gds);
    if (gds.isTinggi || Number(k.gds) >= 200) {
      b.gdsTinggi += 1;
    }

    const imt5 = classifyIMT5(k.bb, k.tb, k.imt, k.kategori_imt);
    if (imt5.bucket === "obesitas" || (imt5.value !== null && imt5.value >= 25)) {
      b.obesitas += 1;
    }

    if (jk && isLingkarPerutBerisiko(k.lingkar_perut, jk)) {
      b.lpBerisiko += 1;
    }

    if (isYaValue(k.merokok) || isYaValue(s?.merokok)) {
      b.merokok += 1;
    }
  }

  const dewasaTotal = sumPtm(buckets.dewasaL, buckets.dewasaP);
  const lansiaTotal = sumPtm(buckets.lansiaL, buckets.lansiaP);
  const grandTotal = sumPtm(dewasaTotal, lansiaTotal);

  return {
    rows: [
      { label: "Dewasa · Laki-laki", counts: buckets.dewasaL },
      { label: "Dewasa · Perempuan", counts: buckets.dewasaP },
      { label: "Subtotal Dewasa", bold: true, counts: dewasaTotal },
      { label: "Lansia · Laki-laki", counts: buckets.lansiaL },
      { label: "Lansia · Perempuan", counts: buckets.lansiaP },
      { label: "Subtotal Lansia", bold: true, counts: lansiaTotal },
      { label: "TOTAL (Dewasa + Lansia)", bold: true, counts: grandTotal },
    ],
    totalDiperiksa: grandTotal.diperiksa,
  };
}

// =========================================================================
// 4. TAB LANSIA SKILAS & AKS
// =========================================================================

export interface SkilasDomainStat {
  key: string;
  label: string;
  count: number;
  pct: string;
}

export interface AksLevelStat {
  key: string;
  label: string;
  count: number;
  pct: string;
}

export interface LansiaBermasalahRow {
  key: string;
  nama: string;
  umur: number | null;
  jk: "L" | "P" | "";
  domainBermasalah: string[];
  skilasBermasalah: boolean;
  skorAksLabel: string;
  aksTidakMandiri: boolean;
  rujuk: boolean;
  alasanRujuk: string;
}

export interface LansiaSkilasAksResult {
  totalLansiaHadir: number;
  totalSkilasDiperiksa: number;
  totalSkilasBermasalah: number;
  totalAksDiperiksa: number;
  totalAksTidakMandiri: number;
  domainStats: SkilasDomainStat[];
  aksStats: AksLevelStat[];
  daftarBermasalah: LansiaBermasalahRow[];
}

const SKILAS_DOMAIN_DEFS: { key: string; label: string; fields: string[] }[] = [
  { key: "kognitif", label: "Kognitif", fields: ["orientasi_waktu_tempat", "ulang_3_kata"] },
  { key: "mobilitas", label: "Mobilitas", fields: ["tes_berdiri_kursi"] },
  {
    key: "malnutrisi",
    label: "Malnutrisi",
    fields: ["bb_berkurang_3kg", "hilang_nafsu_makan", "lila_kurang_21"],
  },
  { key: "penglihatan", label: "Penglihatan", fields: ["masalah_mata", "tes_melihat"] },
  { key: "pendengaran", label: "Pendengaran", fields: ["tes_bisik"] },
  { key: "depresi", label: "Depresi", fields: ["perasaan_sedih", "sedikit_minat"] },
];

export function computeLansiaSkilasAksReport(
  kunjunganBulan: KunjunganPosyandu[],
  sasaranList: SasaranPosyandu[],
  bulan: number,
  tahun: number
): LansiaSkilasAksResult {
  const endISO = getLastDayOfMonthISO(bulan, tahun);
  const sMap = buildSasaranMap(sasaranList);
  const uniqueVisits = dedupeLatestVisitPerPerson(kunjunganBulan);

  const lansiaVisits = uniqueVisits.filter((k) => {
    const s = sMap.get(String(k.id_sasaran || "").trim());
    const { kelompok } = resolveUmurJK(k, s, endISO);
    return kelompok === "Lansia";
  });

  const domainCounts = new Map<string, number>();
  for (const d of SKILAS_DOMAIN_DEFS) domainCounts.set(d.key, 0);

  let totalSkilasDiperiksa = 0;
  let totalSkilasBermasalah = 0;
  let totalAksDiperiksa = 0;
  let aksRingan = 0;
  let aksSedang = 0;
  let aksBerat = 0;
  let aksTotal = 0;
  let aksTidakMandiriLain = 0;

  const daftarBermasalah: LansiaBermasalahRow[] = [];

  for (const k of lansiaVisits) {
    const s = sMap.get(String(k.id_sasaran || "").trim());
    const { umur, jk } = resolveUmurJK(k, s, endISO);
    const detail = parseKunjunganDetail(k.detail);
    const skilasObj = (detail.skilas || {}) as Record<string, unknown>;

    const hasSkilasFields = SKILAS_DOMAIN_DEFS.some((d) =>
      d.fields.some((f) => {
        const v = skilasObj[f];
        return v !== undefined && v !== null && String(v).trim() !== "";
      })
    );
    const hasSkorSkilas =
      k.skor_skilas !== undefined && k.skor_skilas !== null && String(k.skor_skilas).trim() !== "";
    if (hasSkilasFields || hasSkorSkilas) totalSkilasDiperiksa += 1;

    const domainBermasalah: string[] = [];
    for (const d of SKILAS_DOMAIN_DEFS) {
      if (d.fields.some((f) => isYaValue(skilasObj[f]))) {
        domainBermasalah.push(d.label);
        domainCounts.set(d.key, (domainCounts.get(d.key) || 0) + 1);
      }
    }
    const skilasBermasalah =
      domainBermasalah.length > 0 || (hasSkorSkilas && Number(k.skor_skilas) >= 1);
    if (skilasBermasalah) totalSkilasBermasalah += 1;

    const aks = getAksSummary(k);
    if (aks.hasData) {
      totalAksDiperiksa += 1;
      if (aks.isTidakMandiri) {
        const t = aks.tingkat.toLowerCase();
        if (t.includes("ringan")) aksRingan += 1;
        else if (t.includes("sedang")) aksSedang += 1;
        else if (t.includes("berat")) aksBerat += 1;
        else if (t.includes("total")) aksTotal += 1;
        else aksTidakMandiriLain += 1;
      }
    }

    if (skilasBermasalah || aks.isTidakMandiri) {
      daftarBermasalah.push({
        key: String(k.id_kunjungan || k.id_sasaran),
        nama: String(s?.nama || k.nama || k.id_sasaran || "-").trim(),
        umur,
        jk,
        domainBermasalah:
          domainBermasalah.length > 0
            ? domainBermasalah
            : skilasBermasalah
              ? ["Bermasalah (detail domain belum tercatat)"]
              : [],
        skilasBermasalah,
        skorAksLabel: aks.hasData ? aks.label : "-",
        aksTidakMandiri: aks.isTidakMandiri,
        rujuk: isItemRujuk(k),
        alasanRujuk: getAlasanRujuk(k),
      });
    }
  }

  daftarBermasalah.sort((a, b) =>
    a.nama.localeCompare(b.nama, "id", { sensitivity: "base" })
  );

  const totalHadir = lansiaVisits.length;
  const totalAksTidakMandiri =
    aksRingan + aksSedang + aksBerat + aksTotal + aksTidakMandiriLain;

  return {
    totalLansiaHadir: totalHadir,
    totalSkilasDiperiksa,
    totalSkilasBermasalah,
    totalAksDiperiksa,
    totalAksTidakMandiri,
    domainStats: SKILAS_DOMAIN_DEFS.map((d) => {
      const c = domainCounts.get(d.key) || 0;
      return { key: d.key, label: d.label, count: c, pct: formatRatioPct(c, totalHadir) };
    }),
    aksStats: [
      {
        key: "tidak_mandiri",
        label: "Total AKS Tidak Mandiri (<20)",
        count: totalAksTidakMandiri,
        pct: formatRatioPct(totalAksTidakMandiri, totalHadir),
      },
      {
        key: "ringan",
        label: "Ketergantungan Ringan (12–19)",
        count: aksRingan,
        pct: formatRatioPct(aksRingan, totalHadir),
      },
      {
        key: "sedang",
        label: "Ketergantungan Sedang (9–11)",
        count: aksSedang,
        pct: formatRatioPct(aksSedang, totalHadir),
      },
      {
        key: "berat",
        label: "Ketergantungan Berat (5–8)",
        count: aksBerat,
        pct: formatRatioPct(aksBerat, totalHadir),
      },
      {
        key: "total",
        label: "Ketergantungan Total (0–4)",
        count: aksTotal,
        pct: formatRatioPct(aksTotal, totalHadir),
      },
    ],
    daftarBermasalah,
  };
}

// =========================================================================
// 5. TAB CAKUPAN SASARAN (18-29, 30-44, 45-59, 60-69, 70+)
// =========================================================================

export type AgeBucket5 = "18-29" | "30-44" | "45-59" | "60-69" | "70+";

export const AGE_BUCKET_5_LIST: readonly AgeBucket5[] = [
  "18-29",
  "30-44",
  "45-59",
  "60-69",
  "70+",
] as const;

export interface Cakupan5Cell {
  sasaranRiil: number;
  hadir: number;
  pct: string;
  belumHadir: number;
  sumberPenyebut: "sasaran_riil" | "master_sasaran";
}

export interface Cakupan5GroupRow {
  kelompok: AgeBucket5;
  isLansia: boolean;
  L: Cakupan5Cell;
  P: Cakupan5Cell;
  subtotal: Cakupan5Cell;
}

export interface CakupanSasaran5PosResult {
  posyandu: number;
  rwLabel: string;
  rows: Cakupan5GroupRow[];
  subtotalDewasa: { L: Cakupan5Cell; P: Cakupan5Cell; total: Cakupan5Cell };
  subtotalLansia: { L: Cakupan5Cell; P: Cakupan5Cell; total: Cakupan5Cell };
  total: { L: Cakupan5Cell; P: Cakupan5Cell; total: Cakupan5Cell };
  riilNote: string;
  usingAnyMasterFallback: boolean;
}

function getAgeBucket5(umur: number | null): AgeBucket5 | "" {
  if (umur === null || !Number.isFinite(umur)) return "";
  if (umur >= 70) return "70+";
  if (umur >= 60) return "60-69";
  if (umur >= 45) return "45-59";
  if (umur >= 30) return "30-44";
  if (umur >= 18) return "18-29";
  return "";
}

function makeCakupanCell(
  penyebut: number,
  hadir: number,
  sumberPenyebut: "sasaran_riil" | "master_sasaran"
): Cakupan5Cell {
  return {
    sasaranRiil: penyebut,
    hadir,
    pct: formatRatioPct(hadir, penyebut),
    belumHadir: Math.max(0, penyebut - hadir),
    sumberPenyebut,
  };
}

function sumCakupanCells(a: Cakupan5Cell, b: Cakupan5Cell): Cakupan5Cell {
  return makeCakupanCell(
    a.sasaranRiil + b.sasaranRiil,
    a.hadir + b.hadir,
    a.sumberPenyebut === b.sumberPenyebut ? a.sumberPenyebut : "master_sasaran"
  );
}

export function computeCakupanSasaran5Report(params: {
  posyandu: number;
  bulan: number;
  tahun: number;
  sasaranList: SasaranPosyandu[];
  kunjunganBulan: KunjunganPosyandu[];
  sasaranRiilRows: SasaranRiilRow[];
  sasaranRiilAvailable: boolean;
}): CakupanSasaran5PosResult {
  const {
    posyandu,
    bulan,
    tahun,
    sasaranList,
    kunjunganBulan,
    sasaranRiilRows,
    sasaranRiilAvailable,
  } = params;
  const endISO = getLastDayOfMonthISO(bulan, tahun);
  const sMap = buildSasaranMap(sasaranList);

  const masterCounts: Record<AgeBucket5, { L: number; P: number }> = {
    "18-29": { L: 0, P: 0 },
    "30-44": { L: 0, P: 0 },
    "45-59": { L: 0, P: 0 },
    "60-69": { L: 0, P: 0 },
    "70+": { L: 0, P: 0 },
  };

  for (const s of sasaranList) {
    if (!isSasaranAktifPadaAkhirBulan(s, endISO)) continue;
    const { umur, jk } = resolveUmurJK(null, s, endISO);
    const b = getAgeBucket5(umur);
    if (!b || !jk) continue;
    masterCounts[b][jk] += 1;
  }

  const hadirCounts: Record<AgeBucket5, { L: number; P: number }> = {
    "18-29": { L: 0, P: 0 },
    "30-44": { L: 0, P: 0 },
    "45-59": { L: 0, P: 0 },
    "60-69": { L: 0, P: 0 },
    "70+": { L: 0, P: 0 },
  };

  for (const k of dedupeLatestVisitPerPerson(kunjunganBulan)) {
    const s = sMap.get(String(k.id_sasaran || "").trim());
    const { umur, jk } = resolveUmurJK(k, s, endISO);
    const b = getAgeBucket5(umur);
    if (!b || !jk) continue;
    hadirCounts[b][jk] += 1;
  }

  // Ambil sasaran_riil untuk posyandu ini (hanya 45-59, 60-69, 70+ yang cocok persis)
  const riilMap = new Map<string, { L: number; P: number }>();
  let riil1944Total = 0;
  for (const r of sasaranRiilRows) {
    if (Number(r.posyandu) !== posyandu) continue;
    if (r.kelompok_umur === "19-44") {
      riil1944Total += Number(r.laki_laki || 0) + Number(r.perempuan || 0);
    } else {
      riilMap.set(r.kelompok_umur, {
        L: Number(r.laki_laki || 0),
        P: Number(r.perempuan || 0),
      });
    }
  }

  let usedMaster = false;
  let usedRiil = false;

  const rows: Cakupan5GroupRow[] = AGE_BUCKET_5_LIST.map((b) => {
    const riilRow = sasaranRiilAvailable ? riilMap.get(b) : undefined;
    const useRiil = Boolean(riilRow && riilRow.L + riilRow.P > 0);
    if (useRiil) usedRiil = true;
    else usedMaster = true;

    const penyebutL = useRiil ? riilRow!.L : masterCounts[b].L;
    const penyebutP = useRiil ? riilRow!.P : masterCounts[b].P;
    const src: "sasaran_riil" | "master_sasaran" = useRiil
      ? "sasaran_riil"
      : "master_sasaran";

    const L = makeCakupanCell(penyebutL, hadirCounts[b].L, src);
    const P = makeCakupanCell(penyebutP, hadirCounts[b].P, src);
    return {
      kelompok: b,
      isLansia: b === "60-69" || b === "70+",
      L,
      P,
      subtotal: sumCakupanCells(L, P),
    };
  });

  const dewasaRows = rows.filter((r) => !r.isLansia);
  const lansiaRows = rows.filter((r) => r.isLansia);

  const dewL = dewasaRows.reduce((acc, r) => sumCakupanCells(acc, r.L), makeCakupanCell(0, 0, "master_sasaran"));
  const dewP = dewasaRows.reduce((acc, r) => sumCakupanCells(acc, r.P), makeCakupanCell(0, 0, "master_sasaran"));
  const lanL = lansiaRows.reduce((acc, r) => sumCakupanCells(acc, r.L), makeCakupanCell(0, 0, "sasaran_riil"));
  const lanP = lansiaRows.reduce((acc, r) => sumCakupanCells(acc, r.P), makeCakupanCell(0, 0, "sasaran_riil"));

  const totL = sumCakupanCells(dewL, lanL);
  const totP = sumCakupanCells(dewP, lanP);

  let riilNote: string;
  if (usedRiil && usedMaster) {
    riilNote =
      `Sumber penyebut: Sasaran Riil wilayah untuk kelompok umur 45–59, 60–69, dan 70+; ` +
      `jumlah sasaran aktif di master_sasaran untuk kelompok umur 18–29 dan 30–44 ` +
      `(sheet sasaran_riil menyimpan gabungan 19–44${riil1944Total > 0 ? `: ${riil1944Total} jiwa` : ""}).`;
  } else if (usedRiil) {
    riilNote = "Sumber penyebut: data resmi Sasaran Riil wilayah Kelurahan Plosokerep.";
  } else {
    riilNote =
      "Sumber penyebut: jumlah sasaran aktif di master_sasaran (data sasaran_riil per kelompok umur belum tersedia dari server).";
  }

  return {
    posyandu,
    rwLabel: POSYANDU_RW_LABEL[posyandu] || `Posyandu ${posyandu}`,
    rows,
    subtotalDewasa: { L: dewL, P: dewP, total: sumCakupanCells(dewL, dewP) },
    subtotalLansia: { L: lanL, P: lanP, total: sumCakupanCells(lanL, lanP) },
    total: { L: totL, P: totP, total: sumCakupanCells(totL, totP) },
    riilNote,
    usingAnyMasterFallback: usedMaster,
  };
}
