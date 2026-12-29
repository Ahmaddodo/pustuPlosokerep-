import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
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
import { normalizeDateInput } from "../../utils/format";
import {
  clearDraft,
  extractRiwayatList,
  getKelompokUsia,
  hitungUmur,
  loadDraft,
  PENYAKIT_OPTIONS,
  saveDraft,
  tentukanJenisKunjungan,
} from "../../utils/posyandu";
import {
  AccordionSection,
  KelompokBadge,
  YaTidakToggle,
} from "./PosyanduFormControls";

interface Meja1PendaftaranProps {
  auth: PosyanduAuthSession;
  posyandu: number;
  tanggal: string;
  sasaranList: SasaranPosyandu[];
  loadingSasaran: boolean;
  registeredIdsToday: Set<string>;
  filterKelompok?: "semua" | "Dewasa" | "Lansia";
  onSasaranCreated: (newSasaran: SasaranPosyandu) => void;
  onRegisteredToMeja2: (kunjungan: KunjunganPosyandu) => void;
  onToast: (type: "success" | "error", text: string) => void;
}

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

export function toISODateOnly(raw: string | null | undefined): string {
  if (!raw) return "";
  const trimmed = String(raw).trim();
  if (!trimmed) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) return trimmed.slice(0, 10);
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (dmy) {
    const day = dmy[1].padStart(2, "0");
    const month = dmy[2].padStart(2, "0");
    const year = dmy[3];
    return `${year}-${month}-${day}`;
  }
  const normalized = normalizeDateInput(trimmed);
  return /^\d{4}-\d{2}-\d{2}$/.test(normalized) ? normalized : "";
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
    ...raw,
    nama: String(rawNama),
    nik: String(raw.nik ?? ""),
    tanggal_lahir: toISODateOnly(String(rawTgl)),
    jenis_kelamin:
      raw.jenis_kelamin === "L" || raw.jenis_kelamin === "P"
        ? raw.jenis_kelamin
        : "",
    alamat: String(raw.alamat ?? ""),
    rt_rw: String(raw.rt_rw ?? ""),
    no_hp: String(raw.no_hp ?? ""),
    status_perkawinan: String(raw.status_perkawinan ?? ""),
    pekerjaan: String(raw.pekerjaan ?? ""),
    riwayat_keluarga: Array.isArray(raw.riwayat_keluarga)
      ? raw.riwayat_keluarga
      : [],
    riwayat_diri: Array.isArray(raw.riwayat_diri) ? raw.riwayat_diri : [],
    merokok: raw.merokok === "Ya" || raw.merokok === "Tidak" ? raw.merokok : "",
    tinggi_gula:
      raw.tinggi_gula === "Ya" || raw.tinggi_gula === "Tidak"
        ? raw.tinggi_gula
        : "",
    tinggi_garam:
      raw.tinggi_garam === "Ya" || raw.tinggi_garam === "Tidak"
        ? raw.tinggi_garam
        : "",
    tinggi_lemak:
      raw.tinggi_lemak === "Ya" || raw.tinggi_lemak === "Tidak"
        ? raw.tinggi_lemak
        : "",
  };
}

export function validateSasaranForm(
  form: Pick<SasaranFormState, "nama" | "tanggal_lahir" | "jenis_kelamin">,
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
  if (umurValid !== null && umurValid < 18) {
    return {
      error: "Tahap ini hanya untuk Dewasa (≥18 tahun) dan Lansia (≥60 tahun).",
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

function getSasaranBirthDate(s: SasaranPosyandu): string {
  const raw = s.tanggal_lahir || (typeof s.tgl_lahir === "string" ? s.tgl_lahir : "");
  return toISODateOnly(raw);
}

export function Meja1Pendaftaran({
  auth,
  posyandu,
  tanggal,
  sasaranList,
  loadingSasaran,
  registeredIdsToday,
  filterKelompok = "semua",
  onSasaranCreated,
  onRegisteredToMeja2,
  onToast,
}: Meja1PendaftaranProps) {
  const [search, setSearch] = useState("");
  const [showNewForm, setShowNewForm] = useState(false);
  const [savingNew, setSavingNew] = useState(false);
  const [registeringId, setRegisteringId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const draftKey = `pustu_pos_draft_${posyandu}_sasaran_baru`;
  const [form, setForm] = useState<SasaranFormState>(() =>
    hydrateSasaranDraft(draftKey)
  );
  const hydratedKeyRef = useRef<string>(draftKey);

  // Sinkronkan draft saat pindah posyandu tanpa menimpa draft posyandu tujuan
  useEffect(() => {
    const nextDraft = hydrateSasaranDraft(draftKey);
    hydratedKeyRef.current = draftKey;
    setForm(nextDraft);
  }, [draftKey]);

  useEffect(() => {
    if (showNewForm && hydratedKeyRef.current === draftKey) {
      saveDraft(draftKey, form);
    }
  }, [draftKey, form, showNewForm]);

  const normalizedBirthDate = useMemo(
    () => toISODateOnly(form.tanggal_lahir),
    [form.tanggal_lahir]
  );

  const umurAuto = useMemo(
    () => hitungUmur(normalizedBirthDate, tanggal),
    [normalizedBirthDate, tanggal]
  );
  const kelompokAuto = useMemo(() => getKelompokUsia(umurAuto), [umurAuto]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sasaranList.filter((s) => {
      if (filterKelompok !== "semua") {
        const age =
          s.umur !== undefined && s.umur !== ""
            ? Number(s.umur)
            : hitungUmur(getSasaranBirthDate(s), tanggal);
        const klp =
          s.kelompok || getKelompokUsia(Number.isFinite(age) ? age : null);
        if (klp !== filterKelompok) return false;
      }
      if (!q) return true;
      return (
        String(s.nama || "").toLowerCase().includes(q) ||
        String(s.nik || "").toLowerCase().includes(q)
      );
    });
  }, [sasaranList, search, filterKelompok, tanggal]);

  const togglePenyakit = (
    field: "riwayat_keluarga" | "riwayat_diri",
    val: string
  ) => {
    setForm((prev) => {
      const exists = prev[field].includes(val);
      return {
        ...prev,
        [field]: exists
          ? prev[field].filter((x) => x !== val)
          : [...prev[field], val],
      };
    });
  };

  async function handleRegister(sasaran: SasaranPosyandu) {
    setRegisteringId(sasaran.id_sasaran);
    setErrorMsg(null);
    try {
      const riwayatList = await listKunjunganApi(auth, {
        id_sasaran: sasaran.id_sasaran,
      }).catch(() => []);

      const jenisKunjunganAwal = tentukanJenisKunjungan(
        { id_sasaran: sasaran.id_sasaran, tanggal },
        riwayatList,
        tanggal
      );

      const res = await simpanKunjunganApi(auth, {
        meja: 1,
        id_sasaran: sasaran.id_sasaran,
        tanggal,
        posyandu,
        jenis_kunjungan: jenisKunjunganAwal,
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

      const age =
        res?.umur ??
        sasaran.umur ??
        hitungUmur(sasaran.tanggal_lahir, tanggal) ??
        "";
      const klp =
        res?.kelompok ||
        sasaran.kelompok ||
        getKelompokUsia(Number(age) || null) ||
        "Dewasa";

      const merged: KunjunganPosyandu = {
        ...res,
        id_sasaran: res?.id_sasaran || sasaran.id_sasaran,
        posyandu: res?.posyandu || posyandu,
        tanggal: res?.tanggal || tanggal,
        nama: res?.nama || sasaran.nama,
        nik: res?.nik || sasaran.nik,
        tanggal_lahir: res?.tanggal_lahir || sasaran.tanggal_lahir,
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
      const msg =
        err instanceof Error ? err.message : "Gagal mendaftarkan sasaran.";
      setErrorMsg(msg);
      onToast("error", msg);
    } finally {
      setRegisteringId(null);
    }
  }

  async function handleSaveNewSasaran(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const validation = validateSasaranForm(form, tanggal);
    if (validation.error) {
      setErrorMsg(validation.error);
      return;
    }

    const { nama: namaTrimmed, tanggal_lahir: tglLahirNormalized, umur: umurValid } =
      validation;
    const posyanduNumber = Number(posyandu);

    const riwayatKeluargaStr = form.riwayat_keluarga.join(", ");
    const riwayatDiriStr = form.riwayat_diri.join(", ");
    const riwayatPenyakitParts: string[] = [];
    if (riwayatKeluargaStr) riwayatPenyakitParts.push(`Keluarga: ${riwayatKeluargaStr}`);
    if (riwayatDiriStr) riwayatPenyakitParts.push(`Diri: ${riwayatDiriStr}`);
    const riwayatPenyakit = riwayatPenyakitParts.join("; ");

    const perilakuParts: string[] = [];
    if (form.merokok === "Ya") perilakuParts.push("Merokok / paparan asap");
    if (form.tinggi_gula === "Ya") perilakuParts.push("Tinggi gula");
    if (form.tinggi_garam === "Ya") perilakuParts.push("Tinggi garam");
    if (form.tinggi_lemak === "Ya") perilakuParts.push("Tinggi lemak");
    const perilakuBerisiko = perilakuParts.join(", ");

    const sasaranPayload: Record<string, unknown> = {
      posyandu: posyanduNumber,
      nama: namaTrimmed,
      nik: form.nik.trim(),
      tanggal_lahir: tglLahirNormalized,
      jenis_kelamin: form.jenis_kelamin,
      no_hp: form.no_hp.trim(),
      alamat: form.alamat.trim(),
      rt_rw: form.rt_rw.trim(),
      pekerjaan: form.pekerjaan.trim(),
      riwayat_penyakit: riwayatPenyakit,
      perilaku_berisiko: perilakuBerisiko,
    };

    setSavingNew(true);
    try {
      const saved = await simpanSasaranApi(auth, sasaranPayload);

      const savedBirthRaw =
        saved?.tanggal_lahir ||
        (typeof saved?.tgl_lahir === "string" ? saved.tgl_lahir : "") ||
        tglLahirNormalized;
      const savedBirthNormalized =
        toISODateOnly(savedBirthRaw) || tglLahirNormalized;

      const created: SasaranPosyandu = {
        ...saved,
        id_sasaran: String(saved?.id_sasaran || `tmp-${Date.now()}`),
        posyandu: saved?.posyandu ?? posyandu,
        nama: String(saved?.nama || namaTrimmed),
        nik: String(saved?.nik || form.nik.trim()),
        tanggal_lahir: savedBirthNormalized,
        jenis_kelamin: saved?.jenis_kelamin || form.jenis_kelamin,
        umur: saved?.umur ?? umurValid ?? "",
        kelompok: saved?.kelompok || getKelompokUsia(umurValid) || "Dewasa",
        merokok: saved?.merokok ?? form.merokok,
      };

      onSasaranCreated(created);
      setSearch("");
      clearDraft(draftKey);
      setForm(EMPTY_SASARAN);
      setShowNewForm(false);
      onToast("success", `Sasaran baru "${created.nama}" berhasil disimpan.`);
    } catch (err) {
      const rawMsg =
        err instanceof Error ? err.message : "Gagal menyimpan sasaran baru.";
      const msg = rawMsg.toLowerCase().includes("server")
        ? rawMsg
        : `Server Posyandu menolak simpan sasaran: ${rawMsg}`;
      setErrorMsg(msg);
      onToast("error", msg);
    } finally {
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
              setForm(draft);
              setShowNewForm(true);
            } else {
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

      {/* Form Sasaran Baru */}
      {showNewForm ? (
        <form
          onSubmit={handleSaveNewSasaran}
          noValidate
          className="space-y-[14px] rounded-2xl border border-[#CBE5DF] bg-[#F5FBF9] p-[14px] sm:space-y-3 sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-[17px] font-bold leading-snug text-[#12332D] sm:text-base">
                Tambah Sasaran Baru (Posyandu {posyandu})
              </h3>
              <p className="mt-0.5 text-[13px] text-[#546B66] sm:mt-0 sm:text-[11px]">
                Draft tersimpan otomatis di HP
              </p>
            </div>
            {umurAuto !== null ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#BEE3DA] bg-white px-2.5 py-1 text-[13px] font-bold text-[#0D6B5F] sm:text-xs">
                <span>{umurAuto} th</span>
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
                {umurAuto !== null && umurAuto < 18 ? (
                  <p className="mt-1.5 text-[13px] font-semibold text-[#B4233D] sm:mt-1 sm:text-[11px]">
                    Hanya untuk usia ≥18 tahun (Dewasa / Lansia).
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
                  No HP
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
              </div>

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
            </div>
          </AccordionSection>

          <AccordionSection title="Riwayat Penyakit Keluarga & Diri">
            <div className="space-y-[14px] sm:space-y-4">
              <div>
                <p className="mb-[6px] text-[15px] font-medium text-[#1E3B36] sm:mb-2 sm:text-xs sm:font-bold">
                  Riwayat Penyakit Keluarga
                </p>
                <div className="grid grid-cols-1 gap-[10px] sm:grid-cols-3 sm:gap-2">
                  {PENYAKIT_OPTIONS.map((p) => {
                    const checked = form.riwayat_keluarga.includes(p);
                    return (
                      <label
                        key={`kel-${p}`}
                        className={`flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[15px] font-medium transition-colors sm:min-h-11 sm:gap-2 sm:px-3 sm:py-2 sm:text-xs ${
                          checked
                            ? "border-[#0F766E] bg-[#E6F5F1] text-[#0A6258]"
                            : "border-[#D8D0C2] bg-white text-[#3D5550]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePenyakit("riwayat_keluarga", p)}
                          className="h-5 w-5 shrink-0 accent-[#0F766E] sm:h-4 sm:w-4"
                        />
                        <span>{p}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-[6px] text-[15px] font-medium text-[#1E3B36] sm:mb-2 sm:text-xs sm:font-bold">
                  Riwayat Penyakit Diri Sendiri
                </p>
                <div className="grid grid-cols-1 gap-[10px] sm:grid-cols-3 sm:gap-2">
                  {PENYAKIT_OPTIONS.map((p) => {
                    const checked = form.riwayat_diri.includes(p);
                    return (
                      <label
                        key={`diri-${p}`}
                        className={`flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[15px] font-medium transition-colors sm:min-h-11 sm:gap-2 sm:px-3 sm:py-2 sm:text-xs ${
                          checked
                            ? "border-[#A83B64] bg-[#FCE8EF] text-[#9A2F58]"
                            : "border-[#D8D0C2] bg-white text-[#3D5550]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePenyakit("riwayat_diri", p)}
                          className="h-5 w-5 shrink-0 accent-[#A83B64] sm:h-4 sm:w-4"
                        />
                        <span>{p}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </AccordionSection>

          <AccordionSection title="Perilaku Berisiko">
            <div className="space-y-[10px] sm:space-y-2">
              <YaTidakToggle
                label="Merokok / terpapar asap rokok"
                value={form.merokok}
                onChange={(v) => setForm((prev) => ({ ...prev, merokok: v }))}
                warnWhenYa
              />
              <YaTidakToggle
                label="Konsumsi tinggi gula"
                value={form.tinggi_gula}
                onChange={(v) => setForm((prev) => ({ ...prev, tinggi_gula: v }))}
                warnWhenYa
              />
              <YaTidakToggle
                label="Konsumsi tinggi garam"
                value={form.tinggi_garam}
                onChange={(v) => setForm((prev) => ({ ...prev, tinggi_garam: v }))}
                warnWhenYa
              />
              <YaTidakToggle
                label="Konsumsi tinggi lemak"
                value={form.tinggi_lemak}
                onChange={(v) => setForm((prev) => ({ ...prev, tinggi_lemak: v }))}
                warnWhenYa
              />
            </div>
          </AccordionSection>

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
                <span>Simpan Sasaran Baru</span>
              </>
            )}
          </button>
        </form>
      ) : null}

      {/* Daftar sasaran posyandu */}
      <div className="space-y-2.5 sm:space-y-2">
        <p className="text-[13px] font-semibold text-[#546B66] sm:text-xs">
          Daftar sasaran Posyandu {posyandu} ({filtered.length} orang) — ketuk untuk daftar ke Meja 2
        </p>

        {loadingSasaran ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5DDD0] bg-white py-8 text-[15px] text-[#546B66] sm:text-sm">
            <Loader2 className="h-4 w-4 animate-spin text-[#0F766E]" />
            <span>Memuat daftar sasaran...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#E5DDD0] bg-white px-4 py-8 text-center text-[15px] text-[#546B66] sm:text-sm">
            {search
              ? "Tidak ada sasaran yang cocok dengan pencarian."
              : "Belum ada data sasaran untuk Posyandu ini. Ketuk Sasaran Baru untuk menambahkan."}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-2">
            {filtered.map((s) => {
              const umur =
                s.umur !== undefined && s.umur !== ""
                  ? Number(s.umur)
                  : hitungUmur(getSasaranBirthDate(s), tanggal);
              const kelompok =
                s.kelompok || getKelompokUsia(Number.isFinite(umur) ? umur : null);
              const sudahHariIni =
                Boolean(s.sudah_daftar_hari_ini) ||
                registeredIdsToday.has(String(s.id_sasaran));
              const busy = registeringId === s.id_sasaran;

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
                    </div>
                    <p className="mt-1 text-[13px] text-[#546B66] sm:mt-0.5 sm:text-xs">
                      {s.nik ? <span className="font-mono">{s.nik} · </span> : null}
                      <span>{s.jenis_kelamin === "L" ? "L" : s.jenis_kelamin === "P" ? "P" : s.jenis_kelamin || "-"}</span>
                      {umur !== null && Number.isFinite(umur) ? <span> · {umur} th</span> : null}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center">
                    {busy ? (
                      <span className="inline-flex h-[52px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#E6F5F1] px-3 text-[15px] font-bold text-[#0F766E] sm:h-11 sm:w-auto sm:text-xs">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Mendaftarkan...</span>
                      </span>
                    ) : sudahHariIni ? (
                      <span className="inline-flex h-[52px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#E6F5F1] px-3 text-[15px] font-bold text-[#0D6B5F] sm:h-11 sm:w-auto sm:text-xs">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Terdaftar Hari Ini</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRegister(s)}
                        className="inline-flex h-[52px] w-full items-center justify-center rounded-xl bg-[#0F766E] px-3.5 text-[16px] font-bold text-white transition-colors hover:bg-[#0B5D56] sm:h-11 sm:w-auto sm:text-xs"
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
