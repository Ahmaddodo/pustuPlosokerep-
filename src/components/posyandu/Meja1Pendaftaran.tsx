import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Search,
  UserPlus,
  X,
} from "lucide-react";
import {
  listKunjunganApi,
  simpanKunjunganApi,
  simpanSasaranApi,
} from "../../posyanduApi";
import type {
  KunjunganPosyandu,
  PosyanduAuthSession,
  SasaranPosyandu,
  YaTidak,
} from "../../posyanduTypes";
import { formatTanggalID, normalizeDateInput } from "../../utils/format";
import {
  clearDraft,
  extractRiwayatList,
  formatStatusConflictMessage,
  getKelompokUsia,
  hasKunjunganPadaTanggal,
  hitungUmur,
  isStatusConflictError,
  loadDraft,
  saveDraft,
  tentukanJenisKunjungan,
} from "../../utils/posyandu";
import {
  AccordionSection,
  KelompokBadge,
  YaTidakToggle,
} from "./PosyanduFormControls";
import {
  isSasaranPerluDiperiksa,
  resolvePosyanduFromWilayah,
} from "../../utils/sasaranRiil";
import {
  formatUmurLabel,
  getKlasterFromDates,
  hitungUmurBulan,
  isKlasterAnak,
  type KlasterUsia,
} from "../../utils/whoAnak";

interface Meja1PendaftaranProps {
  auth: PosyanduAuthSession;
  posyandu: number;
  tanggal: string;
  sasaranList: SasaranPosyandu[];
  loadingSasaran: boolean;
  registeredIdsToday: Set<string>;
  filterKelompok?: "semua" | KlasterUsia;
  onChangeFilterKelompok?: (next: "semua" | KlasterUsia) => void;
  onSasaranCreated: (newSasaran: SasaranPosyandu) => void;
  onRegisteredToMeja2: (kunjungan: KunjunganPosyandu) => void;
  onReloadAntrian?: () => void;
  onFormOpenChange?: (open: boolean) => void;
  onToast: (type: "success" | "error", text: string) => void;
}

export const RIWAYAT_PENYAKIT_OPTIONS = [
  "Tidak Ada",
  "Hipertensi",
  "Diabetes Melitus",
  "Stroke",
  "Jantung",
  "Asma",
  "Kanker",
  "Kolesterol Tinggi",
] as const;

interface SasaranFormState {
  nama: string;
  nik: string;
  tanggal_lahir: string;
  jenis_kelamin: "L" | "P" | "";
  alamat: string;
  rt_rw: string;
  no_hp: string;
  status_perkawinan: string;
  pekerjaan: string;
  riwayat_keluarga: string[];
  riwayat_diri: string[];
  merokok: YaTidak;
  tinggi_gula: YaTidak;
  tinggi_garam: YaTidak;
  tinggi_lemak: YaTidak;
}

const EMPTY_SASARAN: SasaranFormState = {
  nama: "",
  nik: "",
  tanggal_lahir: "",
  jenis_kelamin: "",
  alamat: "",
  rt_rw: "",
  no_hp: "",
  status_perkawinan: "",
  pekerjaan: "",
  riwayat_keluarga: [],
  riwayat_diri: [],
  merokok: "",
  tinggi_gula: "",
  tinggi_garam: "",
  tinggi_lemak: "",
};

function normalizeRiwayatToken(raw: string): string | null {
  const cleaned = raw.trim().replace(/_/g, " ");
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();
  if (lower === "tidak ada" || lower === "tidak" || lower === "-") {
    return "Tidak Ada";
  }
  if (lower === "dm" || lower === "diabetes" || lower === "diabetes melitus") {
    return "Diabetes Melitus";
  }
  if (lower === "kolesterol" || lower === "kolesterol tinggi") {
    return "Kolesterol Tinggi";
  }
  const exact = RIWAYAT_PENYAKIT_OPTIONS.find(
    (opt) => opt.toLowerCase() === lower
  );
  return exact ?? null;
}

export function parseRiwayatList(val: unknown): string[] {
  const rawItems: string[] = [];
  if (typeof val === "string") {
    rawItems.push(...val.split(","));
  } else if (Array.isArray(val)) {
    for (const item of val) {
      rawItems.push(...String(item ?? "").split(","));
    }
  } else if (val && typeof val === "object") {
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (Boolean(v)) rawItems.push(k);
    }
  }

  const normalized = new Set<string>();
  for (const raw of rawItems) {
    const mapped = normalizeRiwayatToken(raw);
    if (mapped) normalized.add(mapped);
  }
  if (normalized.has("Tidak Ada")) {
    return ["Tidak Ada"];
  }
  return RIWAYAT_PENYAKIT_OPTIONS.filter(
    (opt) => opt !== "Tidak Ada" && normalized.has(opt)
  );
}

export function toggleRiwayatOption(
  current: string[],
  option: string
): string[] {
  if (option === "Tidak Ada") {
    return current.includes("Tidak Ada") ? [] : ["Tidak Ada"];
  }
  const withoutNone = current.filter((item) => item !== "Tidak Ada");
  if (withoutNone.includes(option)) {
    return withoutNone.filter((item) => item !== option);
  }
  return [...withoutNone, option];
}

export function formatRiwayatText(list: string[]): string {
  if (list.includes("Tidak Ada")) return "Tidak Ada";
  return RIWAYAT_PENYAKIT_OPTIONS.filter(
    (opt) => opt !== "Tidak Ada" && list.includes(opt)
  ).join(", ");
}

function toYaTidakOption(val: unknown): YaTidak {
  if (val === true) return "Ya";
  if (val === false) return "Tidak";
  const lower = String(val ?? "").trim().toLowerCase();
  if (lower === "ya" || lower === "true" || lower === "1") return "Ya";
  if (lower === "tidak" || lower === "false" || lower === "0") return "Tidak";
  return "";
}

function normalizeJenisKelamin(val: unknown): "L" | "P" | "" {
  const upper = String(val ?? "").trim().toUpperCase();
  if (upper === "L" || upper === "LAKI-LAKI") return "L";
  if (upper === "P" || upper === "PEREMPUAN") return "P";
  return "";
}

export function sasaranToFormState(s: SasaranPosyandu): SasaranFormState {
  const rawBirth =
    s.tanggal_lahir || (typeof s.tgl_lahir === "string" ? s.tgl_lahir : "");
  return {
    nama: String(s.nama ?? ""),
    nik: String(s.nik ?? ""),
    tanggal_lahir: toISODateOnly(String(rawBirth)),
    jenis_kelamin: normalizeJenisKelamin(s.jenis_kelamin),
    alamat: String(s.alamat ?? ""),
    rt_rw: String(s.rt_rw ?? ""),
    no_hp: String(s.no_hp ?? ""),
    status_perkawinan: String(s.status_perkawinan ?? ""),
    pekerjaan: String(s.pekerjaan ?? ""),
    riwayat_keluarga: parseRiwayatList(s.riwayat_keluarga),
    riwayat_diri: parseRiwayatList(s.riwayat_diri),
    merokok: toYaTidakOption(s.merokok),
    tinggi_gula: toYaTidakOption(s.tinggi_gula),
    tinggi_garam: toYaTidakOption(s.tinggi_garam),
    tinggi_lemak: toYaTidakOption(s.tinggi_lemak),
  };
}

export function buildSasaranPayload(
  form: SasaranFormState,
  posyandu: number,
  namaTrimmed: string,
  tglLahirNormalized: string,
  idSasaran?: string,
  isAnak = false,
  refTanggal?: string
): Record<string, unknown> {
  const wilayah = resolvePosyanduFromWilayah(form.rt_rw, form.alamat, posyandu);
  const klasterAuto = getKlasterFromDates(tglLahirNormalized, refTanggal);
  return {
    ...(idSasaran ? { id_sasaran: idSasaran } : {}),
    posyandu: Number(posyandu),
    posyandu_sasaran: wilayah.posyandu_sasaran,
    perlu_diperiksa: wilayah.perlu_diperiksa ? "Ya" : "Tidak",
    nama: namaTrimmed,
    nik: form.nik.trim(),
    tanggal_lahir: tglLahirNormalized,
    ...(klasterAuto ? { kelompok: klasterAuto } : {}),
    jenis_kelamin: form.jenis_kelamin,
    alamat: form.alamat.trim(),
    rt_rw: form.rt_rw.trim(),
    no_hp: form.no_hp.trim(),
    status_perkawinan: isAnak ? "" : form.status_perkawinan.trim(),
    pekerjaan: isAnak ? "" : form.pekerjaan.trim(),
    riwayat_keluarga:
      form.riwayat_keluarga.length > 0
        ? formatRiwayatText(form.riwayat_keluarga)
        : isAnak
          ? "Tidak Ada"
          : "",
    riwayat_diri:
      form.riwayat_diri.length > 0
        ? formatRiwayatText(form.riwayat_diri)
        : isAnak
          ? "Tidak Ada"
          : "",
    merokok: isAnak ? "Tidak" : form.merokok,
    tinggi_gula: isAnak ? "Tidak" : form.tinggi_gula,
    tinggi_garam: isAnak ? "Tidak" : form.tinggi_garam,
    tinggi_lemak: isAnak ? "Tidak" : form.tinggi_lemak,
  };
}

export function toISODateOnly(
  raw: string | number | Date | null | undefined
): string {
  if (raw === null || raw === undefined || raw === "") return "";
  const normalized = normalizeDateInput(raw);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  if (!match) return "";
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return "";
  }
  return normalized;
}

export function hydrateSasaranDraft(draftKey: string): SasaranFormState {
  const raw = loadDraft<
    Partial<SasaranFormState> & { tgl_lahir?: string; nama_lengkap?: string }
  >(draftKey);
  if (!raw || typeof raw !== "object") return EMPTY_SASARAN;
  const rawNama = raw.nama ?? raw.nama_lengkap ?? "";
  const rawTgl = raw.tanggal_lahir ?? raw.tgl_lahir ?? "";
  return {
    ...EMPTY_SASARAN,
    nama: String(rawNama),
    nik: String(raw.nik ?? ""),
    tanggal_lahir: toISODateOnly(String(rawTgl)),
    jenis_kelamin: normalizeJenisKelamin(raw.jenis_kelamin),
    alamat: String(raw.alamat ?? ""),
    rt_rw: String(raw.rt_rw ?? ""),
    no_hp: String(raw.no_hp ?? ""),
    status_perkawinan: String(raw.status_perkawinan ?? ""),
    pekerjaan: String(raw.pekerjaan ?? ""),
    riwayat_keluarga: parseRiwayatList(raw.riwayat_keluarga),
    riwayat_diri: parseRiwayatList(raw.riwayat_diri),
    merokok: toYaTidakOption(raw.merokok),
    tinggi_gula: toYaTidakOption(raw.tinggi_gula),
    tinggi_garam: toYaTidakOption(raw.tinggi_garam),
    tinggi_lemak: toYaTidakOption(raw.tinggi_lemak),
  };
}

export function validateSasaranForm(
  form: Pick<
    SasaranFormState,
    | "nama"
    | "tanggal_lahir"
    | "jenis_kelamin"
    | "riwayat_keluarga"
    | "riwayat_diri"
    | "merokok"
    | "tinggi_gula"
    | "tinggi_garam"
    | "tinggi_lemak"
  >,
  refTanggal: string
): { error: string | null; nama: string; tanggal_lahir: string; umur: number | null } {
  const namaTrimmed = String(form.nama ?? "").trim();
  const tglLahirNormalized = toISODateOnly(form.tanggal_lahir);

  if (!namaTrimmed) {
    return {
      error: "Nama lengkap wajib diisi.",
      nama: "",
      tanggal_lahir: tglLahirNormalized,
      umur: null,
    };
  }
  if (!tglLahirNormalized) {
    return {
      error: "Tanggal lahir wajib diisi.",
      nama: namaTrimmed,
      tanggal_lahir: "",
      umur: null,
    };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tglLahirNormalized)) {
    return {
      error: "Format tanggal lahir harus YYYY-MM-DD.",
      nama: namaTrimmed,
      tanggal_lahir: tglLahirNormalized,
      umur: null,
    };
  }
  if (!form.jenis_kelamin) {
    return {
      error: "Jenis kelamin wajib dipilih.",
      nama: namaTrimmed,
      tanggal_lahir: tglLahirNormalized,
      umur: null,
    };
  }
  const umurValid = hitungUmur(tglLahirNormalized, refTanggal);
  const umurBulan = hitungUmurBulan(tglLahirNormalized, refTanggal);
  const isAnak = umurBulan !== null && umurBulan <= 71;

  if (!isAnak && umurValid !== null && umurValid < 18) {
    return {
      error:
        "Usia 6–17 tahun (Anak Sekolah & Remaja) belum dibuka. Pilih Bayi/Balita/Apras (0–71 bln) atau Dewasa/Lansia (≥18 th).",
      nama: namaTrimmed,
      tanggal_lahir: tglLahirNormalized,
      umur: umurValid,
    };
  }
  if (isAnak) {
    return {
      error: null,
      nama: namaTrimmed,
      tanggal_lahir: tglLahirNormalized,
      umur: umurValid,
    };
  }
  if (!form.riwayat_keluarga || form.riwayat_keluarga.length === 0) {
    return {
      error: "Riwayat penyakit keluarga belum dipilih.",
      nama: namaTrimmed,
      tanggal_lahir: tglLahirNormalized,
      umur: umurValid,
    };
  }
  if (!form.riwayat_diri || form.riwayat_diri.length === 0) {
    return {
      error: "Riwayat penyakit diri sendiri belum dipilih.",
      nama: namaTrimmed,
      tanggal_lahir: tglLahirNormalized,
      umur: umurValid,
    };
  }
  if (form.merokok !== "Ya" && form.merokok !== "Tidak") {
    return {
      error: "Pilihan Merokok belum dipilih (Ya atau Tidak).",
      nama: namaTrimmed,
      tanggal_lahir: tglLahirNormalized,
      umur: umurValid,
    };
  }
  if (form.tinggi_gula !== "Ya" && form.tinggi_gula !== "Tidak") {
    return {
      error: "Pilihan Sering makan/minum manis belum dipilih (Ya atau Tidak).",
      nama: namaTrimmed,
      tanggal_lahir: tglLahirNormalized,
      umur: umurValid,
    };
  }
  if (form.tinggi_garam !== "Ya" && form.tinggi_garam !== "Tidak") {
    return {
      error: "Pilihan Sering makan asin belum dipilih (Ya atau Tidak).",
      nama: namaTrimmed,
      tanggal_lahir: tglLahirNormalized,
      umur: umurValid,
    };
  }
  if (form.tinggi_lemak !== "Ya" && form.tinggi_lemak !== "Tidak") {
    return {
      error:
        "Pilihan Sering makan berlemak/gorengan belum dipilih (Ya atau Tidak).",
      nama: namaTrimmed,
      tanggal_lahir: tglLahirNormalized,
      umur: umurValid,
    };
  }
  return {
    error: null,
    nama: namaTrimmed,
    tanggal_lahir: tglLahirNormalized,
    umur: umurValid,
  };
}

const INACTIVE_SASARAN_KEYWORDS = [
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

function isSasaranAktifMeja1(s: SasaranPosyandu): boolean {
  const fields: unknown[] = [s.status, s.status_aktif];
  for (const raw of fields) {
    if (raw === false || raw === 0) return false;
    const txt = String(raw ?? "").trim().toLowerCase();
    if (!txt) continue;
    if (txt === "false" || txt === "0" || txt === "tidak") return false;
    if (INACTIVE_SASARAN_KEYWORDS.some((kw) => txt.includes(kw))) return false;
  }
  return true;
}

function getSasaranBirthDate(s: SasaranPosyandu): string {
  const candidates: unknown[] = [
    s.tanggal_lahir,
    s.tgl_lahir,
    s["tanggalLahir"],
    s["tglLahir"],
    s["dob"],
    s["birth_date"],
  ];
  for (const raw of candidates) {
    if (raw === null || raw === undefined || String(raw).trim() === "") continue;
    const iso = toISODateOnly(raw as string | number | Date);
    if (iso) return iso;
  }
  return "";
}

type Meja1KlasterTab = "semua" | KlasterUsia;

const MEJA1_KLASTER_TABS: ReadonlyArray<{
  key: Meja1KlasterTab;
  label: string;
  activeClass: string;
  inactiveClass: string;
}> = [
  {
    key: "semua",
    label: "Semua",
    activeClass: "border-[#0F766E] bg-[#0F766E] text-white shadow-xs",
    inactiveClass: "border-[#D8D0C2] bg-white text-[#2F4843] hover:bg-[#F5F1E8]",
  },
  {
    key: "Bayi",
    label: "Bayi",
    activeClass: "border-[#0369A1] bg-[#0369A1] text-white shadow-xs",
    inactiveClass: "border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1] hover:bg-[#E0F2FE]",
  },
  {
    key: "Balita",
    label: "Balita",
    activeClass: "border-[#047857] bg-[#047857] text-white shadow-xs",
    inactiveClass: "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]",
  },
  {
    key: "Apras",
    label: "Apras",
    activeClass: "border-[#4338CA] bg-[#4338CA] text-white shadow-xs",
    inactiveClass: "border-[#C7D2FE] bg-[#EEF2FF] text-[#4338CA] hover:bg-[#E0E7FF]",
  },
  {
    key: "Dewasa",
    label: "Dewasa",
    activeClass: "border-[#0F766E] bg-[#0F766E] text-white shadow-xs",
    inactiveClass: "border-[#BEE3DA] bg-[#E7F5F1] text-[#0D6B5F] hover:bg-[#D5EEE7]",
  },
  {
    key: "Lansia",
    label: "Lansia",
    activeClass: "border-[#A83B64] bg-[#A83B64] text-white shadow-xs",
    inactiveClass: "border-[#F2C9D8] bg-[#FCE8EF] text-[#9A2F58] hover:bg-[#F9D6E3]",
  },
];

interface ClassifiedSasaran {
  sasaran: SasaranPosyandu;
  dobISO: string;
  umurBulan: number | null;
  umurTahun: number | null;
  dobValid: boolean;
  klaster: KlasterUsia | "";
}

export function Meja1Pendaftaran({
  auth,
  posyandu,
  tanggal,
  sasaranList,
  loadingSasaran,
  registeredIdsToday,
  filterKelompok,
  onChangeFilterKelompok,
  onSasaranCreated,
  onRegisteredToMeja2,
  onReloadAntrian,
  onFormOpenChange,
  onToast,
}: Meja1PendaftaranProps) {
  const [internalFilter, setInternalFilter] = useState<Meja1KlasterTab>("semua");
  const activeKlaster: Meja1KlasterTab = filterKelompok ?? internalFilter;
  const handleSelectKlaster = (next: Meja1KlasterTab) => {
    setInternalFilter(next);
    onChangeFilterKelompok?.(next);
  };
  const [search, setSearch] = useState("");
  const [showNewForm, setShowNewForm] = useState(false);
  const [editingSasaran, setEditingSasaran] = useState<SasaranPosyandu | null>(
    null
  );
  const [savingNew, setSavingNew] = useState(false);
  const [registeringId, setRegisteringId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const savingNewRef = useRef(false);
  const registeringRef = useRef<Set<string>>(new Set());

  const draftKey = `pustu_pos_draft_${posyandu}_sasaran_baru`;
  const [form, setForm] = useState<SasaranFormState>(() =>
    hydrateSasaranDraft(draftKey)
  );
  const hydratedKeyRef = useRef<string>(draftKey);

  useEffect(() => {
    onFormOpenChange?.(showNewForm);
    return () => {
      onFormOpenChange?.(false);
    };
  }, [showNewForm, onFormOpenChange]);

  // Sinkronkan draft saat pindah posyandu tanpa menimpa draft posyandu tujuan
  useEffect(() => {
    const nextDraft = hydrateSasaranDraft(draftKey);
    hydratedKeyRef.current = draftKey;
    setEditingSasaran(null);
    setForm(nextDraft);
  }, [draftKey]);

  useEffect(() => {
    if (showNewForm && !editingSasaran && hydratedKeyRef.current === draftKey) {
      saveDraft(draftKey, form);
    }
  }, [draftKey, editingSasaran, form, showNewForm]);

  const normalizedBirthDate = useMemo(
    () => toISODateOnly(form.tanggal_lahir),
    [form.tanggal_lahir]
  );

  const umurAuto = useMemo(
    () => hitungUmur(normalizedBirthDate, tanggal),
    [normalizedBirthDate, tanggal]
  );
  const umurBulanAuto = useMemo(
    () => hitungUmurBulan(normalizedBirthDate, tanggal),
    [normalizedBirthDate, tanggal]
  );
  const isAnakForm = umurBulanAuto !== null && umurBulanAuto <= 71;
  const kelompokAuto = useMemo(
    () =>
      getKlasterFromDates(normalizedBirthDate, tanggal) ||
      getKelompokUsia(umurAuto),
    [normalizedBirthDate, tanggal, umurAuto]
  );

  // Satu sumber data untuk jumlah tab dan daftar sasaran:
  // Hanya sasaran aktif posyandu terpilih, klaster dihitung murni dari tanggal lahir
  // terhadap tanggal pelayanan (tanpa fallback ke klaster/umur lama yang mungkin salah).
  const classifiedSasaran = useMemo<ClassifiedSasaran[]>(() => {
    return sasaranList
      .filter((s) => {
        if (!s) return false;
        if (!isSasaranAktifMeja1(s)) return false;
        const rawPos = s.posyandu;
        if (rawPos !== undefined && rawPos !== null && String(rawPos).trim() !== "") {
          const p = Number(rawPos);
          if (Number.isInteger(p) && p >= 1 && p <= 4 && p !== posyandu) {
            return false;
          }
        }
        return true;
      })
      .map((s) => {
        const dobISO = getSasaranBirthDate(s);
        const umurBulan = dobISO ? hitungUmurBulan(dobISO, tanggal) : null;
        const dobValid = Boolean(dobISO && umurBulan !== null);
        const umurTahun =
          umurBulan !== null ? Math.floor(umurBulan / 12) : null;
        const klaster: KlasterUsia | "" =
          dobValid && umurBulan !== null
            ? getKlasterFromDates(dobISO, tanggal)
            : "";
        return {
          sasaran: s,
          dobISO,
          umurBulan,
          umurTahun,
          dobValid,
          klaster,
        };
      });
  }, [sasaranList, posyandu, tanggal]);

  const klasterCounts = useMemo<Record<Meja1KlasterTab, number>>(() => {
    const counts: Record<Meja1KlasterTab, number> = {
      semua: classifiedSasaran.length,
      Bayi: 0,
      Balita: 0,
      Apras: 0,
      Dewasa: 0,
      Lansia: 0,
    };
    for (const row of classifiedSasaran) {
      if (row.klaster && row.klaster in counts) {
        counts[row.klaster] += 1;
      }
    }
    return counts;
  }, [classifiedSasaran]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classifiedSasaran.filter((row) => {
      if (activeKlaster !== "semua" && row.klaster !== activeKlaster) {
        return false;
      }
      if (!q) return true;
      return (
        String(row.sasaran.nama || "").toLowerCase().includes(q) ||
        String(row.sasaran.nik || "").toLowerCase().includes(q)
      );
    });
  }, [classifiedSasaran, search, activeKlaster]);

  const openEditSasaran = (s: SasaranPosyandu) => {
    setErrorMsg(null);
    setEditingSasaran(s);
    setForm(sasaranToFormState(s));
    setShowNewForm(true);
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  async function handleRegister(sasaran: SasaranPosyandu) {
    const sid = String(sasaran.id_sasaran).trim();
    if (registeringRef.current.has(sid)) return;
    if (registeredIdsToday.has(sid)) {
      const dupMsg = `${sasaran.nama} sudah terdaftar pada tanggal ${formatTanggalID(tanggal)}. Satu sasaran hanya boleh memiliki satu kunjungan pada satu tanggal pelayanan.`;
      setErrorMsg(dupMsg);
      onToast("error", dupMsg);
      return;
    }

    registeringRef.current.add(sid);
    setRegisteringId(sid);
    setErrorMsg(null);
    try {
      const riwayatList = await listKunjunganApi(auth, {
        id_sasaran: sasaran.id_sasaran,
      }).catch(() => []);

      if (hasKunjunganPadaTanggal(sid, riwayatList, tanggal)) {
        const dupMsg = `${sasaran.nama} sudah memiliki kunjungan pada tanggal ${formatTanggalID(tanggal)}. Satu sasaran hanya boleh memiliki satu kunjungan pada satu tanggal pelayanan.`;
        setErrorMsg(dupMsg);
        onToast("error", dupMsg);
        onReloadAntrian?.();
        return;
      }

      const jenisKunjunganAwal = tentukanJenisKunjungan(
        { id_sasaran: sasaran.id_sasaran, tanggal },
        riwayatList,
        tanggal
      );

      const birthForDaftar = getSasaranBirthDate(sasaran);
      const klasterDaftar = birthForDaftar
        ? getKlasterFromDates(birthForDaftar, tanggal)
        : getKlasterFromDates("", tanggal, sasaran.kelompok);

      const res = await simpanKunjunganApi(auth, {
        meja: 1,
        id_sasaran: sasaran.id_sasaran,
        tanggal,
        posyandu,
        jenis_kunjungan: jenisKunjunganAwal,
        ...(klasterDaftar ? { kelompok: klasterDaftar } : {}),
      });

      const riwayatFinal =
        extractRiwayatList(res).length > 0
          ? extractRiwayatList(res)
          : riwayatList;
      const jenisKunjunganFinal = tentukanJenisKunjungan(
        {
          id_sasaran: sasaran.id_sasaran,
          tanggal,
          id_kunjungan: res?.id_kunjungan,
        },
        riwayatFinal,
        tanggal
      );

      const birthRef = String(
        res?.tanggal_lahir ||
          (typeof res?.tgl_lahir === "string" ? res.tgl_lahir : "") ||
          birthForDaftar
      ).trim();
      const age =
        res?.umur ??
        sasaran.umur ??
        hitungUmur(birthRef, tanggal) ??
        "";
      const klp =
        getKlasterFromDates(
          birthRef,
          tanggal,
          klasterDaftar || res?.kelompok || sasaran.kelompok
        ) ||
        getKelompokUsia(hitungUmur(birthRef, tanggal)) ||
        String(res?.kelompok || sasaran.kelompok || "").trim();

      const merged: KunjunganPosyandu = {
        ...res,
        id_sasaran: res?.id_sasaran || sasaran.id_sasaran,
        posyandu: res?.posyandu || posyandu,
        tanggal: res?.tanggal || tanggal,
        nama: res?.nama || sasaran.nama,
        nik: res?.nik || sasaran.nik,
        tanggal_lahir: birthRef,
        jenis_kelamin: res?.jenis_kelamin || sasaran.jenis_kelamin,
        umur: age,
        kelompok: klp,
        merokok: res?.merokok ?? sasaran.merokok,
        tb_terakhir: res?.tb_terakhir ?? sasaran.tb_terakhir ?? "",
        tb: res?.tb ?? res?.tb_terakhir ?? sasaran.tb_terakhir ?? "",
        jenis_kunjungan: jenisKunjunganFinal,
        riwayat_sasaran: riwayatFinal,
      };

      onRegisteredToMeja2(merged);
      onToast(
        "success",
        `${sasaran.nama} (${jenisKunjunganFinal}) masuk antrian Meja 2.`
      );
    } catch (err) {
      if (isStatusConflictError(err)) {
        const conflictMsg = formatStatusConflictMessage(err);
        setErrorMsg(conflictMsg);
        onToast("error", conflictMsg);
        onReloadAntrian?.();
      } else {
        const msg =
          err instanceof Error ? err.message : "Gagal mendaftarkan sasaran.";
        setErrorMsg(msg);
        onToast("error", msg);
      }
    } finally {
      registeringRef.current.delete(String(sasaran.id_sasaran));
      setRegisteringId(null);
    }
  }

  async function handleSaveNewSasaran(e: FormEvent) {
    e.preventDefault();
    if (savingNewRef.current) return;
    setErrorMsg(null);

    const validation = validateSasaranForm(form, tanggal);
    if (validation.error) {
      setErrorMsg(validation.error);
      return;
    }

    const { nama: namaTrimmed, tanggal_lahir: tglLahirNormalized, umur: umurValid } =
      validation;
    const isAnakSave = (hitungUmurBulan(tglLahirNormalized, tanggal) ?? 999) <= 71;
    const isEditing = Boolean(editingSasaran);
    const sasaranPayload = buildSasaranPayload(
      form,
      posyandu,
      namaTrimmed,
      tglLahirNormalized,
      editingSasaran?.id_sasaran,
      isAnakSave,
      tanggal
    );

    savingNewRef.current = true;
    setSavingNew(true);
    try {
      const saved = await simpanSasaranApi(auth, sasaranPayload);

      const savedBirthRaw =
        saved?.tanggal_lahir ||
        (typeof saved?.tgl_lahir === "string" ? saved.tgl_lahir : "") ||
        tglLahirNormalized;
      const savedBirthNormalized =
        toISODateOnly(savedBirthRaw) || tglLahirNormalized;

      const wilayahPreview = resolvePosyanduFromWilayah(
        form.rt_rw,
        form.alamat,
        posyandu
      );
      const result: SasaranPosyandu = {
        ...editingSasaran,
        ...saved,
        id_sasaran: String(
          saved?.id_sasaran || editingSasaran?.id_sasaran || `tmp-${Date.now()}`
        ),
        posyandu: saved?.posyandu ?? posyandu,
        posyandu_sasaran:
          saved?.posyandu_sasaran ?? wilayahPreview.posyandu_sasaran,
        perlu_diperiksa:
          saved?.perlu_diperiksa ??
          (wilayahPreview.perlu_diperiksa ? "Ya" : "Tidak"),
        nama: String(saved?.nama || namaTrimmed),
        nik: String(saved?.nik ?? form.nik.trim()),
        tanggal_lahir: savedBirthNormalized,
        jenis_kelamin: saved?.jenis_kelamin || form.jenis_kelamin,
        alamat: String(saved?.alamat ?? form.alamat.trim()),
        rt_rw: String(saved?.rt_rw ?? form.rt_rw.trim()),
        no_hp: String(saved?.no_hp ?? form.no_hp.trim()),
        status_perkawinan: String(
          saved?.status_perkawinan ?? form.status_perkawinan.trim()
        ),
        pekerjaan: String(saved?.pekerjaan ?? form.pekerjaan.trim()),
        riwayat_keluarga: String(
          saved?.riwayat_keluarga ?? formatRiwayatText(form.riwayat_keluarga)
        ),
        riwayat_diri: String(
          saved?.riwayat_diri ?? formatRiwayatText(form.riwayat_diri)
        ),
        merokok: toYaTidakOption(saved?.merokok ?? form.merokok) || form.merokok,
        tinggi_gula:
          toYaTidakOption(saved?.tinggi_gula ?? form.tinggi_gula) ||
          form.tinggi_gula,
        tinggi_garam:
          toYaTidakOption(saved?.tinggi_garam ?? form.tinggi_garam) ||
          form.tinggi_garam,
        tinggi_lemak:
          toYaTidakOption(saved?.tinggi_lemak ?? form.tinggi_lemak) ||
          form.tinggi_lemak,
        umur: saved?.umur ?? umurValid ?? "",
        kelompok:
          getKlasterFromDates(savedBirthNormalized, tanggal, saved?.kelompok) ||
          getKelompokUsia(umurValid) ||
          "",
      };

      onSasaranCreated(result);
      if (!isEditing) {
        setSearch("");
        clearDraft(draftKey);
      }
      setEditingSasaran(null);
      setForm(EMPTY_SASARAN);
      setShowNewForm(false);
      onToast(
        "success",
        isEditing
          ? `Perubahan sasaran "${result.nama}" berhasil disimpan.`
          : `Sasaran baru "${result.nama}" berhasil disimpan.`
      );
    } catch (err) {
      if (isStatusConflictError(err)) {
        const conflictMsg = formatStatusConflictMessage(err);
        setErrorMsg(conflictMsg);
        onToast("error", conflictMsg);
        onReloadAntrian?.();
      } else {
        const rawMsg =
          err instanceof Error ? err.message : "Gagal menyimpan sasaran.";
        const msg = rawMsg.toLowerCase().includes("server")
          ? rawMsg
          : `Server Posyandu menolak simpan sasaran: ${rawMsg}`;
        setErrorMsg(msg);
        onToast("error", msg);
      }
    } finally {
      savingNewRef.current = false;
      setSavingNew(false);
    }
  }

  return (
    <div className="box-border w-full max-w-full space-y-[14px] sm:space-y-3">
      {/* Bar cari & tombol Sasaran Baru */}
      <div className="flex flex-col gap-[10px] sm:flex-row sm:items-center sm:gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7E79] sm:left-3" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau NIK sasaran..."
            className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white py-[12px] pl-10 pr-11 text-[16px] text-[#162E2A] placeholder:text-[#8A948F] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 sm:h-11 sm:py-0 sm:pl-9 sm:pr-9 sm:text-sm"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Hapus pencarian"
              className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#6B7E79] hover:bg-[#F2EDE3] sm:right-1 sm:h-9 sm:w-9"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            if (!showNewForm) {
              const draft = hydrateSasaranDraft(draftKey);
              hydratedKeyRef.current = draftKey;
              setEditingSasaran(null);
              setForm(draft);
              setShowNewForm(true);
            } else {
              setEditingSasaran(null);
              setShowNewForm(false);
            }
          }}
          className="flex h-[52px] w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-[16px] font-semibold text-white transition-colors hover:bg-[#0B5D56] sm:h-11 sm:w-auto sm:text-sm"
        >
          {showNewForm ? <X className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
          <span>{showNewForm ? "Tutup Form" : "Sasaran Baru"}</span>
        </button>
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3.5 py-2.5 text-[13px] font-medium text-[#9E1C2B] sm:text-sm"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C62839]" />
          <span className="break-words">{errorMsg}</span>
        </div>
      ) : null}

      {/* Form Sasaran Baru / Edit Sasaran */}
      {showNewForm ? (
        <form
          key={editingSasaran ? `edit-${editingSasaran.id_sasaran}` : "new-sasaran"}
          ref={formRef}
          onSubmit={handleSaveNewSasaran}
          noValidate
          className="space-y-[14px] rounded-2xl border border-[#CBE5DF] bg-[#F5FBF9] p-[14px] sm:space-y-3 sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-[17px] font-bold leading-snug text-[#12332D] sm:text-base">
                {editingSasaran
                  ? `Edit Sasaran (Posyandu ${posyandu})`
                  : `Tambah Sasaran Baru (Posyandu ${posyandu})`}
              </h3>
              <p className="mt-0.5 text-[13px] text-[#546B66] sm:mt-0 sm:text-[11px]">
                {editingSasaran
                  ? `Mengubah data ${editingSasaran.nama}`
                  : "Draft tersimpan otomatis di HP"}
              </p>
            </div>
            {umurAuto !== null || umurBulanAuto !== null ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#BEE3DA] bg-white px-2.5 py-1 text-[13px] font-bold text-[#0D6B5F] sm:text-xs">
                <span>
                  {formatUmurLabel(normalizedBirthDate, tanggal, umurAuto)}
                </span>
                {kelompokAuto ? <KelompokBadge kelompok={kelompokAuto} /> : null}
              </span>
            ) : null}
          </div>

          <AccordionSection title="Identitas Diri" defaultOpen>
            <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2 sm:gap-3">
              <div className="min-w-0 sm:col-span-2">
                <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
                  Nama Lengkap *
                </label>
                <input
                  id="sasaran-nama"
                  name="nama"
                  type="text"
                  required
                  value={form.nama}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((prev) => ({ ...prev, nama: val }));
                  }}
                  placeholder="Nama sesuai KTP"
                  className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
                />
              </div>

              <div className="min-w-0">
                <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
                  NIK
                </label>
                <input
                  id="sasaran-nik"
                  name="nik"
                  type="text"
                  inputMode="numeric"
                  value={form.nik}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((prev) => ({ ...prev, nik: val }));
                  }}
                  placeholder="16 digit NIK"
                  className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] font-mono text-[16px] focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
                />
              </div>

              <div className="min-w-0">
                <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
                  Tanggal Lahir *
                </label>
                <input
                  id="sasaran-tanggal-lahir"
                  name="tanggal_lahir"
                  type="date"
                  required
                  value={normalizedBirthDate}
                  max={tanggal}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      tanggal_lahir: val ? toISODateOnly(val) : "",
                    }));
                  }}
                  className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
                />
                {umurBulanAuto !== null &&
                umurBulanAuto > 71 &&
                umurAuto !== null &&
                umurAuto < 18 ? (
                  <p className="mt-1.5 text-[13px] font-semibold text-[#B4233D] sm:mt-1 sm:text-[11px]">
                    Usia 6–17 th belum dibuka. Tersedia Bayi/Balita/Apras (0–71 bln) &amp; Dewasa/Lansia (≥18 th).
                  </p>
                ) : null}
              </div>

              <div className="min-w-0">
                <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
                  Jenis Kelamin *
                </label>
                <div className="grid grid-cols-2 gap-[10px] sm:gap-1.5">
                  {(
                    [
                      { id: "L", label: "Laki-laki" },
                      { id: "P", label: "Perempuan" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, jenis_kelamin: opt.id }))
                      }
                      className={`min-h-[48px] rounded-xl border px-3 text-[15px] font-bold sm:h-11 sm:min-h-0 sm:px-2 sm:text-xs ${
                        form.jenis_kelamin === opt.id
                          ? "border-[#0F766E] bg-[#0F766E] text-white"
                          : "border-[#D8D0C2] bg-white text-[#3D5550]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="min-w-0">
                <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
                  {isAnakForm ? "No HP Orang Tua" : "No HP"}
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={form.no_hp}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((prev) => ({ ...prev, no_hp: val }));
                  }}
                  placeholder="08xxxxxxxxxx"
                  className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
                />
              </div>

              <div className="min-w-0">
                <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
                  Alamat
                </label>
                <input
                  type="text"
                  value={form.alamat}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((prev) => ({ ...prev, alamat: val }));
                  }}
                  placeholder="Dusun / Jalan"
                  className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
                />
              </div>

              <div className="min-w-0">
                <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
                  RT / RW
                </label>
                <input
                  type="text"
                  value={form.rt_rw}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((prev) => ({ ...prev, rt_rw: val }));
                  }}
                  placeholder="Contoh: 02/01"
                  className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
                />
                {(() => {
                  const w = resolvePosyanduFromWilayah(
                    form.rt_rw,
                    form.alamat,
                    posyandu
                  );
                  return (
                    <p
                      className={`mt-1 text-[11px] font-medium ${
                        w.perlu_diperiksa
                          ? "text-[#9A6200]"
                          : "text-[#0D6B5F]"
                      }`}
                    >
                      {w.keterangan}
                    </p>
                  );
                })()}
              </div>

              {!isAnakForm ? (
                <>
                  <div className="min-w-0">
                    <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
                      Status Perkawinan
                    </label>
                    <select
                      value={form.status_perkawinan}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForm((prev) => ({ ...prev, status_perkawinan: val }));
                      }}
                      className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
                    >
                      <option value="">Pilih status</option>
                      <option value="Belum Kawin">Belum Kawin</option>
                      <option value="Kawin">Kawin</option>
                      <option value="Cerai Hidup">Cerai Hidup</option>
                      <option value="Cerai Mati">Cerai Mati</option>
                    </select>
                  </div>

                  <div className="min-w-0">
                    <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
                      Pekerjaan
                    </label>
                    <input
                      type="text"
                      value={form.pekerjaan}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForm((prev) => ({ ...prev, pekerjaan: val }));
                      }}
                      placeholder="Contoh: IRT, Petani, Swasta"
                      className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
                    />
                  </div>
                </>
              ) : null}
            </div>
          </AccordionSection>

          {!isAnakForm ? (
            <>
              <AccordionSection title="Riwayat Penyakit Keluarga & Diri" defaultOpen>
                <div className="space-y-[14px] sm:space-y-4">
                  <div>
                    <p className="mb-[6px] text-[15px] font-medium text-[#1E3B36] sm:mb-2 sm:text-xs sm:font-bold">
                      Riwayat Penyakit Keluarga *
                    </p>
                    <div className="grid grid-cols-1 gap-[10px] sm:grid-cols-3 sm:gap-2">
                      {RIWAYAT_PENYAKIT_OPTIONS.map((opt) => {
                        const selected = form.riwayat_keluarga.includes(opt);
                        return (
                          <button
                            key={`kel-${opt}`}
                            type="button"
                            aria-pressed={selected}
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                riwayat_keluarga: toggleRiwayatOption(
                                  prev.riwayat_keluarga,
                                  opt
                                ),
                              }))
                            }
                            className={`flex min-h-[48px] w-full items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-[15px] font-medium transition-colors sm:min-h-11 sm:gap-2 sm:px-3 sm:py-2 sm:text-xs ${
                              selected
                                ? "border-[#0F766E] bg-[#0F766E] font-semibold text-white"
                                : "border-[#D8D0C2] bg-white text-[#3D5550] hover:bg-[#F5FBF9]"
                            }`}
                          >
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border sm:h-4 sm:w-4 ${
                                selected
                                  ? "border-white bg-white text-[#0F766E]"
                                  : "border-[#B8C4C0] bg-white text-transparent"
                              }`}
                              aria-hidden="true"
                            >
                              <Check className="h-3.5 w-3.5 stroke-[3] sm:h-3 sm:w-3" />
                            </span>
                            <span className="leading-snug">{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="mb-[6px] text-[15px] font-medium text-[#1E3B36] sm:mb-2 sm:text-xs sm:font-bold">
                      Riwayat Penyakit Diri Sendiri *
                    </p>
                    <div className="grid grid-cols-1 gap-[10px] sm:grid-cols-3 sm:gap-2">
                      {RIWAYAT_PENYAKIT_OPTIONS.map((opt) => {
                        const selected = form.riwayat_diri.includes(opt);
                        return (
                          <button
                            key={`diri-${opt}`}
                            type="button"
                            aria-pressed={selected}
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                riwayat_diri: toggleRiwayatOption(
                                  prev.riwayat_diri,
                                  opt
                                ),
                              }))
                            }
                            className={`flex min-h-[48px] w-full items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-[15px] font-medium transition-colors sm:min-h-11 sm:gap-2 sm:px-3 sm:py-2 sm:text-xs ${
                              selected
                                ? "border-[#0F766E] bg-[#0F766E] font-semibold text-white"
                                : "border-[#D8D0C2] bg-white text-[#3D5550] hover:bg-[#F5FBF9]"
                            }`}
                          >
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border sm:h-4 sm:w-4 ${
                                selected
                                  ? "border-white bg-white text-[#0F766E]"
                                  : "border-[#B8C4C0] bg-white text-transparent"
                              }`}
                              aria-hidden="true"
                            >
                              <Check className="h-3.5 w-3.5 stroke-[3] sm:h-3 sm:w-3" />
                            </span>
                            <span className="leading-snug">{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </AccordionSection>

              <AccordionSection title="Perilaku Berisiko" defaultOpen>
                <div className="space-y-[10px] sm:space-y-2">
                  <YaTidakToggle
                    label="Merokok *"
                    value={form.merokok}
                    onChange={(v) => setForm((prev) => ({ ...prev, merokok: v }))}
                    warnWhenYa
                  />
                  <YaTidakToggle
                    label="Sering makan/minum manis *"
                    value={form.tinggi_gula}
                    onChange={(v) => setForm((prev) => ({ ...prev, tinggi_gula: v }))}
                    warnWhenYa
                  />
                  <YaTidakToggle
                    label="Sering makan asin *"
                    value={form.tinggi_garam}
                    onChange={(v) => setForm((prev) => ({ ...prev, tinggi_garam: v }))}
                    warnWhenYa
                  />
                  <YaTidakToggle
                    label="Sering makan berlemak/gorengan *"
                    value={form.tinggi_lemak}
                    onChange={(v) => setForm((prev) => ({ ...prev, tinggi_lemak: v }))}
                    warnWhenYa
                  />
                </div>
              </AccordionSection>
            </>
          ) : null}

          <button
            type="submit"
            disabled={savingNew}
            className="flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-[16px] font-bold text-white transition-colors hover:bg-[#0B5D56] disabled:opacity-60 sm:h-12 sm:text-sm"
          >
            {savingNew ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                <span>
                  {editingSasaran ? "Simpan Perubahan Sasaran" : "Simpan Sasaran Baru"}
                </span>
              </>
            )}
          </button>
        </form>
      ) : null}

      {/* Tab klaster sasaran Meja 1 */}
      <div className="space-y-2.5 sm:space-y-2">
        <div
          role="tablist"
          aria-label="Filter klaster sasaran Meja 1"
          className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:gap-1.5"
        >
          {MEJA1_KLASTER_TABS.map((tab) => {
            const isSelected = activeKlaster === tab.key;
            const count = klasterCounts[tab.key];
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleSelectKlaster(tab.key)}
                className={`inline-flex min-h-[44px] items-center justify-center rounded-xl border px-2.5 py-1.5 text-center text-[13px] font-bold transition-colors sm:min-h-10 sm:px-3 sm:text-xs ${
                  isSelected ? tab.activeClass : tab.inactiveClass
                }`}
              >
                <span className="whitespace-nowrap">
                  {tab.label} ({count})
                </span>
              </button>
            );
          })}
        </div>

        <p className="text-[13px] font-semibold text-[#546B66] sm:text-xs">
          {search.trim()
            ? `Menampilkan ${filtered.length} dari ${klasterCounts[activeKlaster]} sasaran ${
                activeKlaster === "semua" ? "Posyandu " + posyandu : activeKlaster
              } untuk "${search.trim()}"`
            : activeKlaster === "semua"
              ? `Daftar sasaran aktif Posyandu ${posyandu} (${filtered.length} orang) — ketuk untuk daftar ke Meja 2`
              : `Daftar sasaran ${activeKlaster} Posyandu ${posyandu} (${filtered.length} orang) — ketuk untuk daftar ke Meja 2`}
        </p>

        {loadingSasaran ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5DDD0] bg-white py-8 text-[15px] text-[#546B66] sm:text-sm">
            <Loader2 className="h-4 w-4 animate-spin text-[#0F766E]" />
            <span>Memuat daftar sasaran...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#E5DDD0] bg-white px-4 py-8 text-center text-[15px] text-[#546B66] sm:text-sm">
            {search.trim()
              ? activeKlaster === "semua"
                ? `Tidak ada sasaran yang cocok dengan pencarian "${search.trim()}".`
                : `Tidak ada sasaran ${activeKlaster} yang cocok dengan pencarian "${search.trim()}" di posyandu ini.`
              : activeKlaster === "semua"
                ? "Belum ada data sasaran untuk Posyandu ini. Ketuk Sasaran Baru untuk menambahkan."
                : `Tidak ada sasaran ${activeKlaster} di posyandu ini.`}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-2">
            {filtered.map((row) => {
              const s = row.sasaran;
              const dob = row.dobISO;
              const kelompok = row.klaster;
              const isAnakCard = isKlasterAnak(kelompok);
              const umurLabel = row.dobValid
                ? isAnakCard
                  ? formatUmurLabel(dob, tanggal, row.umurTahun)
                  : row.umurTahun !== null
                    ? `${row.umurTahun} th`
                    : ""
                : "";
              const sudahHariIni = registeredIdsToday.has(
                String(s.id_sasaran).trim()
              );
              const busy = registeringId === String(s.id_sasaran).trim();

              return (
                <div
                  key={s.id_sasaran}
                  className={`flex min-h-[56px] w-full flex-col gap-2.5 rounded-2xl border p-[14px] transition-colors sm:flex-row sm:items-center sm:justify-between sm:p-3 ${
                    sudahHariIni
                      ? "border-[#BEE3DA] bg-[#F2FBF8]"
                      : "border-[#E5DDD0] bg-white"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[16px] font-bold leading-snug text-[#12332D] break-words sm:text-sm">
                        {s.nama}
                      </span>
                      {kelompok ? <KelompokBadge kelompok={kelompok} /> : null}
                      {!row.dobValid ? (
                        <span className="rounded-md border border-[#F3D892] bg-[#FEF9EC] px-1.5 py-0.5 text-[10px] font-bold text-[#9A6200]">
                          Tanggal lahir belum valid
                        </span>
                      ) : null}
                      {isSasaranPerluDiperiksa(s) ? (
                        <span className="rounded-md border border-[#F3D892] bg-[#FEF9EC] px-1.5 py-0.5 text-[10px] font-bold text-[#9A6200]">
                          Perlu diperiksa
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-[13px] text-[#546B66] sm:mt-0.5 sm:text-xs">
                      {s.nik ? <span className="font-mono">{s.nik} · </span> : null}
                      <span>{s.jenis_kelamin === "L" ? "L" : s.jenis_kelamin === "P" ? "P" : s.jenis_kelamin || "-"}</span>
                      {umurLabel ? <span> · {umurLabel}</span> : null}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditSasaran(s)}
                      aria-label={`Edit ${s.nama}`}
                      title="Edit Sasaran"
                      className="inline-flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border border-[#D8D0C2] bg-[#FAF7F2] text-[#3D5550] transition-colors hover:bg-[#EFEAE0] sm:h-11 sm:w-11"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    {busy ? (
                      <button
                        type="button"
                        disabled
                        className="inline-flex h-[52px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#E6F5F1] px-3 text-[15px] font-bold text-[#0F766E] disabled:opacity-80 sm:h-11 sm:flex-none sm:text-xs"
                      >
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Menyimpan...</span>
                      </button>
                    ) : sudahHariIni ? (
                      <button
                        type="button"
                        disabled
                        className="inline-flex h-[52px] flex-1 cursor-not-allowed items-center justify-center gap-1.5 rounded-xl bg-[#E6F5F1] px-3 text-[15px] font-bold text-[#0D6B5F] opacity-90 sm:h-11 sm:flex-none sm:text-xs"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Terdaftar Hari Ini</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRegister(s)}
                        className="inline-flex h-[52px] flex-1 items-center justify-center rounded-xl bg-[#0F766E] px-3.5 text-[16px] font-bold text-white transition-colors hover:bg-[#0B5D56] sm:h-11 sm:flex-none sm:text-xs"
                      >
                        Daftarkan Hari Ini
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
