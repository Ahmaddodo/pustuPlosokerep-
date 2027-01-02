import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Save,
  Sparkles,
} from "lucide-react";
import { listKunjunganApi, simpanKunjunganApi } from "../../posyanduApi";
import type {
  EvaluasiKesepakatan,
  KunjunganPosyandu,
  PosyanduAuthSession,
  YaTidak,
} from "../../posyanduTypes";
import { formatTanggalID } from "../../utils/format";
import {
  CARA_EDUKASI_OPTIONS,
  clearDraft,
  extractKesepakatanLalu,
  extractLockedStatusLabel,
  extractRiwayatList,
  getAlasanRujuk,
  getDraftKey,
  getKunjunganTanggal,
  getSuggestedTopikEdukasi,
  isItemRujuk,
  isSemuaHasilSehat,
  isStatusConflictError,
  loadDraft,
  parseStringList,
  SARAN_KESEPAKATAN_SEHAT,
  saveDraft,
  tentukanJenisKunjungan,
  TOPIK_EDUKASI_OPTIONS,
  toYaTidak,
} from "../../utils/posyandu";
import { isKlasterAnak } from "../../utils/whoAnak";
import {
  JenisBadge,
  KelompokBadge,
  LockedQueueActions,
  LockedQueueNotice,
  YaTidakToggle,
} from "./PosyanduFormControls";

const TOPIK_EDUKASI_ANAK = [
  "ASI eksklusif (0–6 bulan)",
  "MPASI bergizi seimbang (≥6 bulan)",
  "Pemantauan pertumbuhan & gizi",
  "Jadwal & manfaat imunisasi",
  "Stimulasi perkembangan (KPSP)",
  "Pencegahan diare & ISPA / PHBS",
] as const;

interface Meja5PenyuluhanProps {
  auth: PosyanduAuthSession;
  posyandu: number;
  tanggal: string;
  item: KunjunganPosyandu;
  otherUserProcessingLabel?: string | null;
  lockedStatusMessage?: string | null;
  onKoreksiData?: (() => void) | null;
  onCancel: () => void;
  onSaved: (updated: KunjunganPosyandu) => void;
  onConflict?: () => void;
  onToast: (type: "success" | "error", text: string) => void;
  editMode?: boolean;
}

interface Meja5FormState {
  topik_edukasi: string[];
  cara_edukasi: string;
  pmt: YaTidak;
  pmt_jenis: string;
  suplemen: string;
  tindak_lanjut_rujuk: string;
  jadwal_kembali: string;
  evaluasi_kesepakatan_lalu: EvaluasiKesepakatan;
  kesepakatan: string;
  keterangan: string;
}

export function Meja5Penyuluhan({
  auth,
  posyandu,
  tanggal,
  item,
  otherUserProcessingLabel,
  lockedStatusMessage,
  onKoreksiData,
  onCancel,
  onSaved,
  onConflict,
  onToast,
  editMode = false,
}: Meja5PenyuluhanProps) {
  const effectiveTanggal = editMode
    ? getKunjunganTanggal(item) || tanggal
    : tanggal;
  const draftKey = getDraftKey(posyandu, effectiveTanggal, 5, String(item.id_sasaran));
  const isAnak = isKlasterAnak(item.kelompok);
  const topikOptions = isAnak ? TOPIK_EDUKASI_ANAK : TOPIK_EDUKASI_OPTIONS;
  const suggested = useMemo(
    () =>
      isAnak
        ? ["Pemantauan pertumbuhan & gizi", "Jadwal & manfaat imunisasi"]
        : getSuggestedTopikEdukasi(item),
    [isAnak, item]
  );
  const semuaSehat = useMemo(() => isSemuaHasilSehat(item), [item]);
  const rujuk = isItemRujuk(item);
  const alasanRujuk = getAlasanRujuk(item);
  const kesepakatanLalu = useMemo(() => extractKesepakatanLalu(item), [item]);
  const [riwayat, setRiwayat] = useState<KunjunganPosyandu[]>(() =>
    extractRiwayatList(item)
  );
  const [riwayatLoaded, setRiwayatLoaded] = useState<boolean>(
    () => extractRiwayatList(item).length > 0
  );

  useEffect(() => {
    const initial = extractRiwayatList(item);
    if (initial.length > 0) {
      setRiwayat(initial);
      setRiwayatLoaded(true);
      return;
    }
    let cancelled = false;
    listKunjunganApi(auth, { id_sasaran: String(item.id_sasaran) })
      .then((rows) => {
        if (!cancelled) {
          setRiwayat(rows);
          setRiwayatLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) setRiwayatLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [auth, item]);

  const jenisKunjungan: "Baru" | "Lama" = useMemo(() => {
    if (editMode) {
      return String(item.jenis_kunjungan || "").trim().toLowerCase() === "lama"
        ? "Lama"
        : "Baru";
    }
    if (riwayatLoaded || riwayat.length > 0) {
      return tentukanJenisKunjungan(item, riwayat, effectiveTanggal);
    }
    return String(item.jenis_kunjungan || "").trim().toLowerCase() === "lama"
      ? "Lama"
      : "Baru";
  }, [editMode, item, riwayat, riwayatLoaded, effectiveTanggal]);

  const [form, setForm] = useState<Meja5FormState>(() => {
    const saved = editMode ? null : loadDraft<Meja5FormState>(draftKey);
    if (saved) return saved;
    const existingTopik = parseStringList(item.topik_edukasi ?? item.edukasi);
    return {
      topik_edukasi:
        editMode || existingTopik.length > 0 ? existingTopik : suggested,
      cara_edukasi: String(item.cara_edukasi || "Konseling perorangan"),
      pmt: toYaTidak(item.pmt),
      pmt_jenis: String(item.pmt_jenis || ""),
      suplemen: String(item.suplemen || ""),
      tindak_lanjut_rujuk: String(item.tindak_lanjut_rujuk || ""),
      jadwal_kembali: item.jadwal_kembali ? String(item.jadwal_kembali) : "",
      evaluasi_kesepakatan_lalu:
        (item.evaluasi_kesepakatan_lalu as EvaluasiKesepakatan) || "",
      kesepakatan: item.kesepakatan
        ? String(item.kesepakatan)
        : !editMode && semuaSehat
          ? SARAN_KESEPAKATAN_SEHAT
          : "",
      keterangan: String(item.keterangan || ""),
    };
  });

  const [saving, setSaving] = useState(false);
  const [hasConflict, setHasConflict] = useState(false);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const savingRef = useRef(false);
  const conflictNotifiedRef = useRef(false);

  const isLockedReadOnly =
    !editMode && (hasConflict || Boolean(lockedStatusMessage));
  const activeLockedMessage = isLockedReadOnly
    ? lockedStatusMessage ||
      conflictNotice ||
      "Status pasien sudah berubah atau sudah diproses meja lain"
    : null;

  useEffect(() => {
    if (editMode) return;
    if (isLockedReadOnly) {
      clearDraft(draftKey);
      return;
    }
    saveDraft(draftKey, form);
  }, [draftKey, editMode, isLockedReadOnly, form]);

  const toggleTopik = (topik: string) => {
    setForm((prev) => ({
      ...prev,
      topik_edukasi: prev.topik_edukasi.includes(topik)
        ? prev.topik_edukasi.filter((t) => t !== topik)
        : [...prev.topik_edukasi, topik],
    }));
  };

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (savingRef.current || isLockedReadOnly) return;
    savingRef.current = true;
    setErrorMsg(null);
    setSaving(true);

    try {
      const edukasiText = form.topik_edukasi.join(", ");
      const actorName = auth.nama || auth.username;
      const payload: Record<string, unknown> = {
        meja: 5,
        ...(editMode
          ? {
              koreksi: true,
              ...(item.id_kunjungan ? { id_kunjungan: item.id_kunjungan } : {}),
              dikoreksi_oleh: actorName,
              diubah_oleh: actorName,
              status: "selesai",
            }
          : {}),
        id_sasaran: item.id_sasaran,
        tanggal: effectiveTanggal,
        posyandu,
        jenis_kunjungan: jenisKunjungan,
        edukasi: edukasiText,
        topik_edukasi: edukasiText,
        cara_edukasi: form.cara_edukasi,
        pmt: form.pmt,
        pmt_jenis: form.pmt === "Ya" ? form.pmt_jenis.trim() : "",
        suplemen: form.suplemen.trim(),
        tindak_lanjut_rujuk: rujuk ? form.tindak_lanjut_rujuk.trim() : "",
        jadwal_kembali: form.jadwal_kembali.trim(),
        evaluasi_kesepakatan_lalu: kesepakatanLalu
          ? form.evaluasi_kesepakatan_lalu
          : "",
        kesepakatan: form.kesepakatan.trim(),
        keterangan: form.keterangan.trim(),
      };

      const res = await simpanKunjunganApi(auth, payload);
      if (!editMode) {
        clearDraft(draftKey);
      }

      const updated: KunjunganPosyandu = {
        ...item,
        ...res,
        ...(editMode
          ? {
              ...(item.id_kunjungan ? { id_kunjungan: item.id_kunjungan } : {}),
              dikoreksi_oleh: String(res?.dikoreksi_oleh || actorName),
              diubah_oleh: String(res?.diubah_oleh || actorName),
              diubah_pada: String(res?.diubah_pada || new Date().toISOString()),
            }
          : {}),
        id_sasaran: item.id_sasaran,
        tanggal: effectiveTanggal,
        posyandu,
        status: "selesai",
        jenis_kunjungan: jenisKunjungan,
        riwayat_sasaran: res?.riwayat_sasaran ?? riwayat,
        rujuk,
        rujuk_manual: rujuk ? "Ya" : "Tidak",
        alasan_rujuk: rujuk ? alasanRujuk : "",
        alasan_rujuk_manual: rujuk ? alasanRujuk : "",
        edukasi: edukasiText,
        topik_edukasi: edukasiText,
        cara_edukasi: form.cara_edukasi,
        pmt: form.pmt,
        pmt_jenis: form.pmt === "Ya" ? form.pmt_jenis.trim() : "",
        suplemen: form.suplemen.trim(),
        tindak_lanjut_rujuk: rujuk ? form.tindak_lanjut_rujuk.trim() : "",
        jadwal_kembali: form.jadwal_kembali.trim(),
        evaluasi_kesepakatan_lalu: form.evaluasi_kesepakatan_lalu,
        kesepakatan: form.kesepakatan.trim(),
        keterangan: form.keterangan.trim(),
      };

      onSaved(updated);
      onToast(
        "success",
        editMode
          ? `Koreksi data ${item.nama || "sasaran"} berhasil disimpan. Status tetap Selesai.`
          : `Pelayanan ${item.nama || "sasaran"} selesai.`
      );
    } catch (err) {
      if (isStatusConflictError(err)) {
        clearDraft(draftKey);
        const lockedLabel = extractLockedStatusLabel(err);
        setHasConflict(true);
        setConflictNotice(lockedLabel);
        setErrorMsg(null);
        if (!conflictNotifiedRef.current) {
          conflictNotifiedRef.current = true;
          onToast(
            "error",
            `${lockedLabel}. Form diubah menjadi hanya-baca dan draft dihentikan.`
          );
        }
        onConflict?.();
      } else {
        const msg =
          err instanceof Error ? err.message : "Gagal menyimpan penyuluhan Meja 5.";
        setErrorMsg(msg);
        onToast("error", msg);
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="box-border w-full max-w-full space-y-[14px] sm:space-y-3">
      {/* Header */}
      <div className="rounded-2xl border border-[#E5DDD0] bg-white p-[14px] sm:p-4">
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="mb-2.5 inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-[#D8D0C2] bg-[#FAF7F2] px-3.5 text-[15px] font-semibold text-[#3D5550] hover:bg-[#F0EAE0] disabled:opacity-60 sm:mb-2 sm:h-11 sm:min-h-0 sm:px-3 sm:text-xs"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{editMode ? "Kembali ke Selesai" : "Kembali ke Antrian"}</span>
        </button>
        <div className="flex flex-wrap items-center gap-1.5">
          <h2 className="text-[17px] font-bold leading-snug text-[#12332D] sm:text-lg break-words">
            {item.nama || item.id_sasaran}
          </h2>
          <JenisBadge jenis={jenisKunjungan} />
          <KelompokBadge kelompok={item.kelompok} />
        </div>
        <p className="mt-1 text-[13px] text-[#546B66] sm:mt-0.5 sm:text-xs">
          Meja 5 · Penyuluhan, Kesepakatan &amp; Tindak Lanjut
        </p>

        {/* Ringkasan singkat hasil & status rujuk dari Meja 4 (tanpa keputusan rujuk baru) */}
        {isAnak ? (
          <div className="mt-3 grid grid-cols-2 gap-[10px] rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] p-3 text-[13px] sm:grid-cols-4 sm:gap-2 sm:p-2.5 sm:text-xs">
            <div>
              <span className="text-[13px] text-[#546B66] sm:text-[10px]">
                BB / {item.posisi_ukur === "PB" ? "PB" : "TB"}
              </span>
              <p className="font-mono text-[15px] font-bold text-[#12332D] sm:text-xs">
                {item.bb || "-"} kg / {item.tb || "-"} cm
              </p>
            </div>
            <div>
              <span className="text-[13px] text-[#546B66] sm:text-[10px]">BB/U</span>
              <p className="text-[14px] font-bold text-[#12332D] sm:text-xs">
                {String(item.bb_u_kategori || "-")}
              </p>
            </div>
            <div>
              <span className="text-[13px] text-[#546B66] sm:text-[10px]">
                {item.posisi_ukur === "PB" ? "PB/U" : "TB/U"}
              </span>
              <p className="text-[14px] font-bold text-[#12332D] sm:text-xs">
                {String(item.tb_u_kategori || "-")}
              </p>
            </div>
            <div>
              <span className="text-[13px] text-[#546B66] sm:text-[10px]">Status Rujuk</span>
              <p
                className={`text-[15px] font-bold sm:text-xs ${
                  rujuk ? "text-[#B4233D]" : "text-[#0D6B5F]"
                }`}
              >
                {rujuk ? "Dirujuk (Meja 4)" : "Tidak Dirujuk"}
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-[10px] rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] p-3 text-[13px] sm:grid-cols-4 sm:gap-2 sm:p-2.5 sm:text-xs">
            <div>
              <span className="text-[13px] text-[#546B66] sm:text-[10px]">BB / TB</span>
              <p className="font-mono text-[15px] font-bold text-[#12332D] sm:text-xs">
                {item.bb || "-"} / {item.tb || "-"}
              </p>
            </div>
            <div>
              <span className="text-[13px] text-[#546B66] sm:text-[10px]">TD</span>
              <p className="font-mono text-[15px] font-bold text-[#12332D] sm:text-xs">
                {item.sistol || "-"}/{item.diastol || "-"}
              </p>
            </div>
            <div>
              <span className="text-[13px] text-[#546B66] sm:text-[10px]">GDS</span>
              <p className="font-mono text-[15px] font-bold text-[#12332D] sm:text-xs">{item.gds || "-"}</p>
            </div>
            <div>
              <span className="text-[13px] text-[#546B66] sm:text-[10px]">Status Rujuk</span>
              <p
                className={`text-[15px] font-bold sm:text-xs ${
                  rujuk ? "text-[#B4233D]" : "text-[#0D6B5F]"
                }`}
              >
                {rujuk ? "Dirujuk (Meja 4)" : "Tidak Dirujuk"}
              </p>
            </div>
          </div>
        )}

        {rujuk ? (
          <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3 py-2.5 text-[13px] text-[#9E1C2B] sm:py-2 sm:text-xs">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C62839]" />
            <div className="min-w-0">
              <p className="font-bold">Keterangan Rujuk dari Meja 4:</p>
              <p className="break-words">
                {alasanRujuk || "Dirujuk ke Pustu / Puskesmas"}
              </p>
            </div>
          </div>
        ) : null}
      </div>

      {activeLockedMessage ? (
        <LockedQueueNotice
          message={activeLockedMessage}
          onKoreksiData={onKoreksiData}
          onCloseToQueue={onCancel}
        />
      ) : otherUserProcessingLabel ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[#F3D892] bg-[#FEF9EC] px-3.5 py-2.5 text-[13px] font-medium text-[#9A6200] sm:text-sm"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B7791F]" />
          <span className="break-words">
            Perhatian: {otherUserProcessingLabel}. Pastikan tidak mengisi pasien yang sama secara bersamaan.
          </span>
        </div>
      ) : null}

      {errorMsg && !isLockedReadOnly ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3.5 py-2.5 text-[13px] font-medium text-[#9E1C2B] sm:text-sm"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C62839]" />
          <span className="break-words">{errorMsg}</span>
        </div>
      ) : null}

      <fieldset
        disabled={isLockedReadOnly}
        className="min-w-0 space-y-[14px] border-0 p-0 disabled:opacity-75 sm:space-y-3"
      >

      {/* Evaluasi Kesepakatan Bulan Lalu */}
      {kesepakatanLalu ? (
        <div className="rounded-2xl border border-[#F3D892] bg-[#FEF9EC] p-[14px] sm:p-4">
          <p className="text-[17px] font-bold text-[#9A6200] sm:text-xs">
            Kesepakatan Bulan Lalu
          </p>
          <p className="mt-1 text-[15px] text-[#162E2A] break-words sm:text-sm">
            &ldquo;{kesepakatanLalu}&rdquo;
          </p>
          <p className="mt-3 mb-[6px] text-[15px] font-medium text-[#1E3B36] sm:mb-1.5 sm:text-xs sm:font-semibold">
            Evaluasi Kesepakatan Bulan Lalu
          </p>
          <div className="grid grid-cols-3 gap-[8px] sm:gap-1.5">
            {(["Tercapai", "Sebagian", "Belum"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() =>
                  setForm({ ...form, evaluasi_kesepakatan_lalu: opt })
                }
                className={`min-h-[48px] rounded-xl border px-1.5 text-[14px] font-bold transition-colors sm:h-11 sm:min-h-0 sm:px-2 sm:text-xs ${
                  form.evaluasi_kesepakatan_lalu === opt
                    ? opt === "Tercapai"
                      ? "border-[#0F766E] bg-[#0F766E] text-white"
                      : opt === "Sebagian"
                        ? "border-[#B7791F] bg-[#B7791F] text-white"
                        : "border-[#C62839] bg-[#C62839] text-white"
                    : "border-[#D8D0C2] bg-white text-[#3D5550]"
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Topik & Cara Edukasi */}
      <div className="space-y-[14px] rounded-2xl border border-[#E5DDD0] bg-white p-[14px] sm:space-y-3 sm:p-4">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[17px] font-bold text-[#12332D] sm:text-sm">
              Topik Edukasi yang Diberikan
            </h3>
            <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#0D6B5F] sm:text-[11px]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Disarankan sesuai hasil</span>
            </span>
          </div>
          <div className="mt-2.5 grid grid-cols-1 gap-[10px] sm:mt-2 sm:grid-cols-2 sm:gap-1.5">
            {topikOptions.map((topik) => {
              const checked = form.topik_edukasi.includes(topik);
              const isRecommended = suggested.includes(topik);
              return (
                <label
                  key={topik}
                  className={`flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[15px] font-medium sm:min-h-11 sm:gap-2 sm:px-3 sm:py-2 sm:text-xs ${
                    checked
                      ? "border-[#0F766E] bg-[#E6F5F1] text-[#0A6258]"
                      : isRecommended
                        ? "border-[#CBE5DF] bg-[#F5FBF9] text-[#1E3B36]"
                        : "border-[#D8D0C2] bg-white text-[#3D5550]"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleTopik(topik)}
                    className="h-5 w-5 shrink-0 accent-[#0F766E] sm:h-4 sm:w-4"
                  />
                  <span className="leading-snug">{topik}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
            Cara Edukasi
          </label>
          <select
            value={form.cara_edukasi}
            onChange={(e) => setForm({ ...form, cara_edukasi: e.target.value })}
            className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
          >
            {CARA_EDUKASI_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* PMT, Suplemen, Tindak Lanjut & Jadwal Kembali */}
      <div className="space-y-[14px] rounded-2xl border border-[#E5DDD0] bg-white p-[14px] sm:space-y-3 sm:p-4">
        <YaTidakToggle
          label="Diberikan PMT (Pemberian Makanan Tambahan)?"
          value={form.pmt}
          onChange={(v) => setForm({ ...form, pmt: v })}
        />

        {form.pmt === "Ya" ? (
          <div>
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              Jenis PMT
            </label>
            <input
              type="text"
              value={form.pmt_jenis}
              onChange={(e) => setForm({ ...form, pmt_jenis: e.target.value })}
              placeholder="Contoh: Bubur kacang hijau, telur rebus, susu"
              className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
            />
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2 sm:gap-3">
          <div>
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              Suplemen (opsional)
            </label>
            <input
              type="text"
              value={form.suplemen}
              onChange={(e) => setForm({ ...form, suplemen: e.target.value })}
              placeholder="Contoh: Vitamin, kalsium, TTD"
              className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-[6px] flex items-center gap-1.5 text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              <CalendarClock className="h-4 w-4 shrink-0 text-[#0F766E] sm:h-3.5 sm:w-3.5" />
              <span>Jadwal Kembali (opsional)</span>
            </label>
            <input
              type="date"
              value={form.jadwal_kembali}
              onChange={(e) =>
                setForm({ ...form, jadwal_kembali: e.target.value })
              }
              className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
            />
            {form.jadwal_kembali ? (
              <p className="mt-1.5 text-[13px] text-[#546B66] sm:mt-1 sm:text-[10px]">
                {formatTanggalID(form.jadwal_kembali)}
              </p>
            ) : null}
          </div>
        </div>

        {rujuk || form.tindak_lanjut_rujuk ? (
          <div>
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              Tindak Lanjut Rujukan
            </label>
            <input
              type="text"
              value={form.tindak_lanjut_rujuk}
              onChange={(e) =>
                setForm({ ...form, tindak_lanjut_rujuk: e.target.value })
              }
              placeholder="Contoh: Diarahkan kontrol ke Pustu/Puskesmas minggu ini"
              className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
            />
          </div>
        ) : null}

        {/* Satu Kesepakatan */}
        <div>
          <div className="mb-[6px] flex flex-wrap items-center justify-between gap-2 sm:mb-1">
            <label className="text-[15px] font-medium text-[#1E3B36] sm:text-xs sm:font-semibold">
              Kesepakatan (1 kesepakatan saja)
            </label>
            {semuaSehat ? (
              <button
                type="button"
                onClick={() =>
                  setForm({ ...form, kesepakatan: SARAN_KESEPAKATAN_SEHAT })
                }
                className="text-[13px] font-bold text-[#0F766E] underline sm:text-[11px]"
              >
                Pakai saran sehat
              </button>
            ) : null}
          </div>
          <textarea
            rows={2}
            value={form.kesepakatan}
            onChange={(e) => setForm({ ...form, kesepakatan: e.target.value })}
            placeholder={
              semuaSehat
                ? SARAN_KESEPAKATAN_SEHAT
                : "Contoh: Kurangi gorengan & jalan pagi 30 menit 3x seminggu"
            }
            className="box-border min-h-[88px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:min-h-0 sm:px-3 sm:py-2 sm:text-sm"
          />
        </div>

        <div>
          <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
            Keterangan Tambahan
          </label>
          <textarea
            rows={2}
            value={form.keterangan}
            onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
            placeholder="Catatan tambahan (opsional)"
            className="box-border min-h-[88px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:min-h-0 sm:px-3 sm:py-2 sm:text-sm"
          />
        </div>
      </div>

      </fieldset>

      {isLockedReadOnly ? (
        <LockedQueueActions
          onKoreksiData={onKoreksiData}
          onCloseToQueue={onCancel}
        />
      ) : (
        <button
          type="submit"
          disabled={saving}
          className="flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-[16px] font-bold text-white transition-colors hover:bg-[#0B5D56] disabled:opacity-60 sm:h-12 sm:text-sm"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Menyimpan...</span>
            </>
          ) : (
            <>
              {editMode ? (
                <Save className="h-4 w-4" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>{editMode ? "Simpan Koreksi" : "Selesai Pelayanan"}</span>
            </>
          )}
        </button>
      )}
    </form>
  );
}
