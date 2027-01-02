import type {
  ImunisasiAnakRecord,
  KunjunganPosyandu,
  SasaranPosyandu,
} from "../posyanduTypes";
import { getKunjunganTanggal } from "./posyandu";
import { getLastDayOfMonthISO, normalizeJenisKelamin } from "./posyanduLaporan";
import { isSasaranAktifPadaAkhirBulan } from "./sasaranRiil";
import {
  evaluateImunisasiAnak,
  JADWAL_IMUNISASI_ANAK,
} from "./imunisasiAnak";
import {
  bandingkanBeratSebelumnya,
  evaluasiGiziAnak,
  formatUmurLabel,
  getDefaultPosisiUkur,
  getKlasterFromDates,
  hitungUmurBulan,
  isKlasterAnak,
} from "./whoAnak";

type KlasterAnak = "Bayi" | "Balita" | "Apras";
const KLASTER_ANAK_ORDER: readonly KlasterAnak[] = ["Bayi", "Balita", "Apras"];

function parseRtRwSortKey(
  rtRw: string,
  alamat: string
): { rw: number; rt: number; text: string } {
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

function getAnakDetail(k: KunjunganPosyandu): Record<string, unknown> {
  if (k.detail && typeof k.detail === "object") {
    const d = k.detail as { anak?: Record<string, unknown> };
    return d.anak || {};
  }
  return {};
}

function isYa(v: unknown): boolean {
  if (v === true) return true;
  const s = String(v ?? "").trim().toLowerCase();
  return s === "ya" || s === "true" || s === "1";
}

function isRujukVisit(k: KunjunganPosyandu): boolean {
  if (k.rujuk === true || isYa(k.rujuk) || isYa(k.rujuk_manual)) return true;
  return String(k.rujuk || "").trim().toLowerCase() === "ya";
}

function buildSasaranMap(
  sasaranList: SasaranPosyandu[]
): Map<string, SasaranPosyandu> {
  const map = new Map<string, SasaranPosyandu>();
  for (const s of sasaranList) {
    const id = String(s.id_sasaran || "").trim();
    if (id && !map.has(id)) map.set(id, s);
  }
  return map;
}

function resolveKlasterAnak(
  dob: string,
  refISO: string,
  fallback?: string
): KlasterAnak | null {
  const klp = getKlasterFromDates(dob, refISO, fallback);
  if (klp === "Bayi" || klp === "Balita" || klp === "Apras") return klp;
  return null;
}

// =========================================================================
// 1. REKAP ANAK (per Klaster & JK)
// =========================================================================

export interface RekapAnakCounts {
  sasaran: number;
  ditimbang: number;
  naikBB: number;
  bgm: number;
  stunting: number;
  wasting: number;
  giziBuruk: number;
  vitaminA: number;
  obatCacing: number;
  kpspMasalah: number;
  dirujuk: number;
}

export interface RekapAnakRow extends RekapAnakCounts {
  label: string;
  klaster: KlasterAnak | "Semua";
  jk: "L" | "P" | "Semua";
}

export interface RekapAnakResult {
  rows: RekapAnakRow[];
  total: RekapAnakRow;
}

function emptyCounts(): RekapAnakCounts {
  return {
    sasaran: 0,
    ditimbang: 0,
    naikBB: 0,
    bgm: 0,
    stunting: 0,
    wasting: 0,
    giziBuruk: 0,
    vitaminA: 0,
    obatCacing: 0,
    kpspMasalah: 0,
    dirujuk: 0,
  };
}

function addCounts(a: RekapAnakCounts, b: RekapAnakCounts): RekapAnakCounts {
  return {
    sasaran: a.sasaran + b.sasaran,
    ditimbang: a.ditimbang + b.ditimbang,
    naikBB: a.naikBB + b.naikBB,
    bgm: a.bgm + b.bgm,
    stunting: a.stunting + b.stunting,
    wasting: a.wasting + b.wasting,
    giziBuruk: a.giziBuruk + b.giziBuruk,
    vitaminA: a.vitaminA + b.vitaminA,
    obatCacing: a.obatCacing + b.obatCacing,
    kpspMasalah: a.kpspMasalah + b.kpspMasalah,
    dirujuk: a.dirujuk + b.dirujuk,
  };
}

export function computeRekapAnakReport(
  sasaranList: SasaranPosyandu[],
  kunjunganBulan: KunjunganPosyandu[],
  semuaKunjunganRiwayat: KunjunganPosyandu[],
  bulan: number,
  tahun: number
): RekapAnakResult {
  const endISO = getLastDayOfMonthISO(bulan, tahun);
  const sMap = buildSasaranMap(sasaranList);

  const buckets = new Map<string, RekapAnakCounts>();
  for (const k of KLASTER_ANAK_ORDER) {
    buckets.set(`${k}|L`, emptyCounts());
    buckets.set(`${k}|P`, emptyCounts());
  }

  // Hitung sasaran aktif anak per klaster & JK
  for (const s of sMap.values()) {
    if (!isSasaranAktifPadaAkhirBulan(s, endISO)) continue;
    const dob = String(s.tanggal_lahir || "");
    const klp = resolveKlasterAnak(dob, endISO, s.kelompok);
    if (!klp) continue;
    const jk = normalizeJenisKelamin(s.jenis_kelamin) || "L";
    const bucket = buckets.get(`${klp}|${jk}`);
    if (bucket) bucket.sasaran += 1;
  }

  // Map kunjungan sebelumnya (<= sebelum bulan berjalan) untuk cek naik BB jika field belum tersimpan
  const prevBBBySasaran = new Map<string, { tgl: string; bb: number }>();
  const mmStart = `${tahun}-${String(bulan).padStart(2, "0")}-01`;
  for (const r of semuaKunjunganRiwayat) {
    const sid = String(r.id_sasaran || "").trim();
    const tgl = getKunjunganTanggal(r);
    const bb = Number(r.bb);
    if (!sid || !tgl || tgl >= mmStart || !Number.isFinite(bb) || bb <= 0) continue;
    const prev = prevBBBySasaran.get(sid);
    if (!prev || tgl > prev.tgl) prevBBBySasaran.set(sid, { tgl, bb });
  }

  // Deduplikasi kunjungan bulan terpilih (ambil kunjungan terbaru per anak)
  const latestVisit = new Map<string, KunjunganPosyandu>();
  for (const k of kunjunganBulan) {
    const sid = String(k.id_sasaran || "").trim();
    if (!sid) continue;
    const cur = latestVisit.get(sid);
    if (!cur || getKunjunganTanggal(k) > getKunjunganTanggal(cur)) {
      latestVisit.set(sid, k);
    }
  }

  for (const k of latestVisit.values()) {
    const sid = String(k.id_sasaran || "").trim();
    const s = sMap.get(sid);
    const dob = String(s?.tanggal_lahir || k.tanggal_lahir || "");
    const refTgl = getKunjunganTanggal(k) || endISO;
    const klp = resolveKlasterAnak(dob, refTgl, k.kelompok || s?.kelompok);
    if (!klp) continue;
    const jk = normalizeJenisKelamin(k.jenis_kelamin || s?.jenis_kelamin) || "L";
    const bucket = buckets.get(`${klp}|${jk}`);
    if (!bucket) continue;

    const anak = getAnakDetail(k);
    const bbNum = Number(k.bb);
    if (Number.isFinite(bbNum) && bbNum > 0) {
      bucket.ditimbang += 1;
      const savedNaik = String(k.naik_berat ?? anak.naik_berat ?? "").trim().toLowerCase();
      if (savedNaik === "naik") {
        bucket.naikBB += 1;
      } else if (!savedNaik) {
        const prev = prevBBBySasaran.get(sid);
        if (prev && bandingkanBeratSebelumnya(bbNum, prev.bb, prev.tgl).status === "Naik") {
          bucket.naikBB += 1;
        }
      }
    }

    const umurBln = hitungUmurBulan(dob, refTgl);
    const rawPos = String(k.posisi_ukur ?? anak.posisi_ukur ?? "").trim().toUpperCase();
    const posisi = rawPos === "PB" || rawPos === "TB" ? rawPos : getDefaultPosisiUkur(umurBln);
    const gizi = evaluasiGiziAnak({
      bb: k.bb,
      pbTb: k.tb,
      umurBulan: umurBln,
      jenisKelamin: jk,
      posisiUkur: posisi,
    });

    if (gizi.isBGM) bucket.bgm += 1;
    if (gizi.isStunting) bucket.stunting += 1;
    if (gizi.isWasting) bucket.wasting += 1;
    if (gizi.isGiziBuruk) bucket.giziBuruk += 1;

    if (isYa(k.vitamin_a ?? anak.vitamin_a)) bucket.vitaminA += 1;
    if (isYa(k.obat_cacing ?? anak.obat_cacing)) bucket.obatCacing += 1;

    const kpsp = String(k.kpsp ?? anak.kpsp ?? "").trim().toLowerCase();
    if (kpsp === "meragukan" || kpsp === "menyimpang") bucket.kpspMasalah += 1;

    if (isRujukVisit(k)) bucket.dirujuk += 1;
  }

  const rows: RekapAnakRow[] = [];
  let totalCounts = emptyCounts();
  for (const klp of KLASTER_ANAK_ORDER) {
    const l = buckets.get(`${klp}|L`) || emptyCounts();
    const p = buckets.get(`${klp}|P`) || emptyCounts();
    const sub = addCounts(l, p);
    const labelKlp =
      klp === "Apras"
        ? "Apras (60–71 bln)"
        : klp === "Balita"
          ? "Balita (12–59 bln)"
          : "Bayi (0–11 bln)";
    rows.push({ label: `${labelKlp} — L`, klaster: klp, jk: "L", ...l });
    rows.push({ label: `${labelKlp} — P`, klaster: klp, jk: "P", ...p });
    rows.push({ label: `Subtotal ${klp}`, klaster: klp, jk: "Semua", ...sub });
    totalCounts = addCounts(totalCounts, sub);
  }

  return {
    rows,
    total: {
      label: "TOTAL SEMUA ANAK (0–71 bln)",
      klaster: "Semua",
      jk: "Semua",
      ...totalCounts,
    },
  };
}

// =========================================================================
// 2. KARTU BANTU ANAK (daftar anak hadir bulan terpilih)
// =========================================================================

export interface KartuBantuAnakRow {
  key: string;
  posyandu: number;
  tanggal: string;
  nama: string;
  nik: string;
  jk: string;
  umurLabel: string;
  klaster: KlasterAnak;
  bb: string;
  pbTb: string;
  posisiUkur: string;
  lk: string;
  lila: string;
  bbU: string;
  tbU: string;
  bbTb: string;
  naikBB: string;
  asiMpasi: string;
  vitA: string;
  obatCacing: string;
  kpsp: string;
  tbc: string;
  diagnosis: string;
  rujuk: string;
}

export function computeKartuBantuAnakReport(
  sasaranList: SasaranPosyandu[],
  kunjunganBulan: KunjunganPosyandu[],
  fallbackPosyandu: number
): KartuBantuAnakRow[] {
  const sMap = buildSasaranMap(sasaranList);
  const rows: KartuBantuAnakRow[] = [];

  for (let i = 0; i < kunjunganBulan.length; i += 1) {
    const k = kunjunganBulan[i];
    const sid = String(k.id_sasaran || "").trim();
    const s = sMap.get(sid);
    const dob = String(s?.tanggal_lahir || k.tanggal_lahir || "");
    const tgl = getKunjunganTanggal(k);
    const klp = resolveKlasterAnak(dob, tgl, k.kelompok || s?.kelompok);
    if (!klp) continue;

    const jk = normalizeJenisKelamin(k.jenis_kelamin || s?.jenis_kelamin) || "-";
    const umurBln = hitungUmurBulan(dob, tgl);
    const anak = getAnakDetail(k);
    const rawPos = String(k.posisi_ukur ?? anak.posisi_ukur ?? "").trim().toUpperCase();
    const posisi = rawPos === "PB" || rawPos === "TB" ? rawPos : getDefaultPosisiUkur(umurBln);
    const gizi = evaluasiGiziAnak({
      bb: k.bb,
      pbTb: k.tb,
      umurBulan: umurBln,
      jenisKelamin: jk,
      posisiUkur: posisi,
    });

    const asi = String(k.asi_eksklusif ?? anak.asi_eksklusif ?? "").trim();
    const mpasi = String(k.mpasi ?? anak.mpasi ?? "").trim();
    const vitA = isYa(k.vitamin_a ?? anak.vitamin_a)
      ? `Ya${k.vitamin_a_jenis || anak.vitamin_a_jenis ? ` (${String(k.vitamin_a_jenis || anak.vitamin_a_jenis)})` : ""}`
      : String(k.vitamin_a ?? anak.vitamin_a ?? "").trim() || "-";

    rows.push({
      key: String(k.id_kunjungan || `${sid}-${tgl}-${i}`),
      posyandu: Number(k.posyandu || s?.posyandu || fallbackPosyandu || 1),
      tanggal: tgl,
      nama: String(s?.nama || k.nama || sid || "-").trim(),
      nik: String(s?.nik || k.nik || "-").trim(),
      jk,
      umurLabel: formatUmurLabel(dob, tgl, k.umur),
      klaster: klp,
      bb: k.bb ? String(k.bb) : "-",
      pbTb: k.tb ? String(k.tb) : "-",
      posisiUkur: posisi,
      lk: String(k.lingkar_kepala ?? anak.lingkar_kepala ?? "").trim() || "-",
      lila: k.lila ? String(k.lila) : "-",
      bbU: gizi.bbU.kategori,
      tbU: gizi.tbU.kategori,
      bbTb: gizi.bbTb.kategori,
      naikBB: String(k.naik_berat ?? anak.naik_berat ?? "").trim() || "-",
      asiMpasi:
        umurBln !== null && umurBln < 6
          ? asi
            ? `ASI: ${asi}`
            : "-"
          : mpasi
            ? `MPASI: ${mpasi}`
            : "-",
      vitA,
      obatCacing: String(k.obat_cacing ?? anak.obat_cacing ?? "").trim() || "-",
      kpsp: String(k.kpsp ?? anak.kpsp ?? "").trim() || "-",
      tbc: String(k.tbc_anak ?? anak.tbc_anak ?? "").trim() || "-",
      diagnosis: String(k.diagnosis_meja4 || "").trim() || "-",
      rujuk: isRujukVisit(k) ? `Ya (${String(k.tujuan_rujuk || "Faskes")})` : "Tidak",
    });
  }

  rows.sort((a, b) => {
    if (a.tanggal !== b.tanggal) return b.tanggal.localeCompare(a.tanggal);
    return a.nama.localeCompare(b.nama, "id");
  });
  return rows;
}

// =========================================================================
// 3. IMUNISASI TERTINGGAL (urut RT/RW)
// =========================================================================

export interface ImunisasiTertinggalRow {
  id_sasaran: string;
  posyandu: number;
  nama: string;
  umurLabel: string;
  klaster: KlasterAnak;
  rt_rw: string;
  alamat: string;
  no_hp: string;
  antigenKurang: string[];
}

export function computeImunisasiTertinggalReport(
  sasaranList: SasaranPosyandu[],
  imunisasiList: ImunisasiAnakRecord[],
  bulan: number,
  tahun: number
): ImunisasiTertinggalRow[] {
  const endISO = getLastDayOfMonthISO(bulan, tahun);
  const sMap = buildSasaranMap(sasaranList);
  const rows: ImunisasiTertinggalRow[] = [];

  for (const s of sMap.values()) {
    if (!isSasaranAktifPadaAkhirBulan(s, endISO)) continue;
    const dob = String(s.tanggal_lahir || "");
    const klp = resolveKlasterAnak(dob, endISO, s.kelompok);
    if (!klp) continue;
    const umurBln = hitungUmurBulan(dob, endISO);
    const evaluasi = evaluateImunisasiAnak(
      imunisasiList,
      umurBln,
      String(s.id_sasaran)
    );
    if (evaluasi.terlambat.length === 0) continue;

    rows.push({
      id_sasaran: String(s.id_sasaran),
      posyandu: Number(s.posyandu_sasaran || s.posyandu || 1),
      nama: String(s.nama || "-").trim(),
      umurLabel: formatUmurLabel(dob, endISO, s.umur),
      klaster: klp,
      rt_rw: String(s.rt_rw || "").trim(),
      alamat: String(s.alamat || "").trim(),
      no_hp: String(s.no_hp || "").trim(),
      antigenKurang: evaluasi.terlambat,
    });
  }

  rows.sort((a, b) => {
    const ka = parseRtRwSortKey(a.rt_rw, a.alamat);
    const kb = parseRtRwSortKey(b.rt_rw, b.alamat);
    if (ka.rw !== kb.rw) return ka.rw - kb.rw;
    if (ka.rt !== kb.rt) return ka.rt - kb.rt;
    return a.nama.localeCompare(b.nama, "id");
  });

  return rows;
}

// =========================================================================
// 4. CAKUPAN ANTIGEN
// =========================================================================

export interface CakupanAntigenRow {
  antigen: string;
  jadwalLabel: string;
  jadwalBulan: number;
  sasaran: number;
  sudah: number;
  belum: number;
  persen: number;
}

export function computeCakupanAntigenReport(
  sasaranList: SasaranPosyandu[],
  imunisasiList: ImunisasiAnakRecord[],
  bulan: number,
  tahun: number
): CakupanAntigenRow[] {
  const endISO = getLastDayOfMonthISO(bulan, tahun);
  const sMap = buildSasaranMap(sasaranList);
  const anakAktif: Array<{ id: string; umurBulan: number }> = [];

  for (const s of sMap.values()) {
    if (!isSasaranAktifPadaAkhirBulan(s, endISO)) continue;
    const dob = String(s.tanggal_lahir || "");
    const klp = getKlasterFromDates(dob, endISO, s.kelompok);
    if (!isKlasterAnak(klp)) continue;
    const bln = hitungUmurBulan(dob, endISO);
    if (bln === null) continue;
    anakAktif.push({ id: String(s.id_sasaran).trim(), umurBulan: bln });
  }

  const receivedSet = new Set<string>();
  for (const rec of imunisasiList) {
    if (!rec?.id_sasaran || !rec?.antigen || !rec?.tanggal) continue;
    receivedSet.add(
      `${String(rec.id_sasaran).trim()}|${String(rec.antigen).trim().toLowerCase()}`
    );
  }

  return JADWAL_IMUNISASI_ANAK.map((def) => {
    const eligible = anakAktif.filter((a) => a.umurBulan >= def.jadwalBulan);
    const sudah = eligible.filter((a) =>
      receivedSet.has(`${a.id}|${def.antigen.toLowerCase()}`)
    ).length;
    const sasaran = eligible.length;
    const belum = Math.max(0, sasaran - sudah);
    const persen = sasaran > 0 ? (sudah / sasaran) * 100 : 0;
    return {
      antigen: def.antigen,
      jadwalLabel: def.jadwalLabel,
      jadwalBulan: def.jadwalBulan,
      sasaran,
      sudah,
      belum,
      persen,
    };
  });
}
