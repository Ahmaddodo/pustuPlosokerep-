import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Loader2,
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
  addOneMonthISO,
  CARA_EDUKASI_OPTIONS,
  clearDraft,
  extractKesepakatanLalu,
  extractRiwayatList,
  getAlasanRujuk,
  getDraftKey,
  getSuggestedTopikEdukasi,
  isItemRujuk,
  isSemuaHasilSehat,
  loadDraft,
  parseStringList,
  SARAN_KESEPAKATAN_SEHAT,
  saveDraft,
  tentukanJenisKunjungan,
  TOPIK_EDUKASI_OPTIONS,
  toYaTidak,
} from "../../utils/posyandu";
import {
  JenisBadge,
  KelompokBadge,
  YaTidakToggle,
} from "./PosyanduFormControls";

interface Meja5PenyuluhanProps {
  auth: PosyanduAuthSession;
  posyandu: number;
  tanggal: string;
  item: KunjunganPosyandu;
  onCancel: () => void;
  onSaved: (updated: KunjunganPosyandu) => void;
  onToast: (type: "success" | "error", text: string) => void;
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
  onCancel,
  onSaved,
  onToast,
}: Meja5PenyuluhanProps) {
  const draftKey = getDraftKey(posyandu, tanggal, 5, String(item.id_sasaran));
  const suggested = useMemo(() => getSuggestedTopikEdukasi(item), [item]);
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
    if (riwayatLoaded || riwayat.length > 0) {
      return tentukanJenisKunjungan(item, riwayat, tanggal);
    }
    return String(item.jenis_kunjungan || "").trim().toLowerCase() === "lama"
      ? "Lama"
      : "Baru";
  }, [item, riwayat, riwayatLoaded, tanggal]);

  const [form, setForm] = useState<Meja5FormState>(() => {
    const saved = loadDraft<Meja5FormState>(draftKey);
    if (saved) return saved;
    const existingTopik = parseStringList(item.topik_edukasi ?? item.edukasi);
    return {
      topik_edukasi: existingTopik.length > 0 ? existingTopik : suggested,
      cara_edukasi: String(item.cara_edukasi || "Konseling perorangan"),
      pmt: toYaTidak(item.pmt),
      pmt_jenis: String(item.pmt_jenis || ""),
      suplemen: String(item.suplemen || ""),
      tindak_lanjut_rujuk: String(item.tindak_lanjut_rujuk || ""),
      jadwal_kembali: item.jadwal_kembali
        ? String(item.jadwal_kembali)
        : addOneMonthISO(tanggal),
      evaluasi_kesepakatan_lalu:
        (item.evaluasi_kesepakatan_lalu as EvaluasiKesepakatan) || "",
      kesepakatan: item.kesepakatan
        ? String(item.kesepakatan)
        : semuaSehat
          ? SARAN_KESEPAKATAN_SEHAT
          : "",
      keterangan: String(item.keterangan || ""),
    };
  });

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    saveDraft(draftKey, form);
  }, [draftKey, form]);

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
    setErrorMsg(null);
    setSaving(true);

    try {
      const edukasiText = form.topik_edukasi.join(", ");
      const payload: Record<string, unknown> = {
        meja: 5,
        id_sasaran: item.id_sasaran,
        tanggal,
        posyandu,
        jenis_kunjungan: jenisKunjungan,
        edukasi: edukasiText,
        topik_edukasi: edukasiText,
        cara_edukasi: form.cara_edukasi,
        pmt: form.pmt,
        pmt_jenis: form.pmt === "Ya" ? form.pmt_jenis.trim() : "",
        suplemen: form.suplemen.trim(),
        tindak_lanjut_rujuk: rujuk ? form.tindak_lanjut_rujuk.trim() : "",
        jadwal_kembali: form.jadwal_kembali || addOneMonthISO(tanggal),
        evaluasi_kesepakatan_lalu: kesepakatanLalu
          ? form.evaluasi_kesepakatan_lalu
          : "",
        kesepakatan: form.kesepakatan.trim(),
        keterangan: form.keterangan.trim(),
      };

      const res = await simpanKunjunganApi(auth, payload);
      clearDraft(draftKey);

      const updated: KunjunganPosyandu = {
        ...item,
        ...res,
        id_sasaran: item.id_sasaran,
        tanggal,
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
        jadwal_kembali: form.jadwal_kembali || addOneMonthISO(tanggal),
        evaluasi_kesepakatan_lalu: form.evaluasi_kesepakatan_lalu,
        kesepakatan: form.kesepakatan.trim(),
        keterangan: form.keterangan.trim(),
      };

      onSaved(updated);
      onToast("success", `Pelayanan ${item.nama || "sasaran"} selesai.`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal menyimpan penyuluhan Meja 5.";
      setErrorMsg(msg);
      onToast("error", msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="box-border w-full max-w-full space-y-3">
      {/* Header */}
      <div className="rounded-2xl border border-[#E5DDD0] bg-white p-3.5 sm:p-4">
        <button
          type="button"
          onClick={onCancel}
          className="mb-2 inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#D8D0C2] bg-[#FAF7F2] px-3 text-xs font-semibold text-[#3D5550] hover:bg-[#F0EAE0]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Antrian</span>
        </button>
        <div className="flex flex-wrap items-center gap-1.5">
          <h2 className="text-base font-bold text-[#12332D] sm:text-lg break-words">
            {item.nama || item.id_sasaran}
          </h2>
          <JenisBadge jenis={jenisKunjungan} />
          <KelompokBadge kelompok={item.kelompok} />
        </div>
        <p className="mt-0.5 text-xs text-[#546B66]">
          Meja 5 · Penyuluhan, Kesepakatan &amp; Tindak Lanjut
        </p>

        {/* Ringkasan singkat hasil & status rujuk dari Meja 4 (tanpa keputusan rujuk baru) */}
        <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] p-2.5 text-xs sm:grid-cols-4">
          <div>
            <span className="text-[10px] text-[#546B66]">BB / TB</span>
            <p className="font-mono font-bold text-[#12332D]">
              {item.bb || "-"} / {item.tb || "-"}
            </p>
          </div>
          <div>
            <span className="text-[10px] text-[#546B66]">TD</span>
            <p className="font-mono font-bold text-[#12332D]">
              {item.sistol || "-"}/{item.diastol || "-"}
            </p>
          </div>
          <div>
            <span className="text-[10px] text-[#546B66]">GDS</span>
            <p className="font-mono font-bold text-[#12332D]">{item.gds || "-"}</p>
          </div>
          <div>
            <span className="text-[10px] text-[#546B66]">Status Rujuk</span>
            <p
              className={`font-bold ${
                rujuk ? "text-[#B4233D]" : "text-[#0D6B5F]"
              }`}
            >
              {rujuk ? "Dirujuk (Meja 4)" : "Tidak Dirujuk"}
            </p>
          </div>
        </div>

        {rujuk ? (
          <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3 py-2 text-xs text-[#9E1C2B]">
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

      {errorMsg ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3.5 py-2.5 text-xs font-medium text-[#9E1C2B] sm:text-sm"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C62839]" />
          <span className="break-words">{errorMsg}</span>
        </div>
      ) : null}

      {/* Evaluasi Kesepakatan Bulan Lalu */}
      {kesepakatanLalu ? (
        <div className="rounded-2xl border border-[#F3D892] bg-[#FEF9EC] p-3.5 sm:p-4">
          <p className="text-xs font-bold text-[#9A6200]">
            Kesepakatan Bulan Lalu
          </p>
          <p className="mt-1 text-sm text-[#162E2A] break-words">
            &ldquo;{kesepakatanLalu}&rdquo;
          </p>
          <p className="mt-3 mb-1.5 text-xs font-semibold text-[#1E3B36]">
            Evaluasi Kesepakatan Bulan Lalu
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {(["Tercapai", "Sebagian", "Belum"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() =>
                  setForm({ ...form, evaluasi_kesepakatan_lalu: opt })
                }
                className={`h-11 rounded-xl border text-xs font-bold transition-colors ${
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
      <div className="rounded-2xl border border-[#E5DDD0] bg-white p-3.5 sm:p-4 space-y-3">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#12332D]">
              Topik Edukasi yang Diberikan
            </h3>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D6B5F]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Disarankan sesuai hasil</span>
            </span>
          </div>
          <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {TOPIK_EDUKASI_OPTIONS.map((topik) => {
              const checked = form.topik_edukasi.includes(topik);
              const isRecommended = suggested.includes(topik);
              return (
                <label
                  key={topik}
                  className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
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
                    className="h-4 w-4 shrink-0 accent-[#0F766E]"
                  />
                  <span className="leading-snug">{topik}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[#1E3B36]">
            Cara Edukasi
          </label>
          <select
            value={form.cara_edukasi}
            onChange={(e) => setForm({ ...form, cara_edukasi: e.target.value })}
            className="box-border h-11 w-full rounded-xl border border-[#D8D0C2] bg-white px-3 text-sm focus:border-[#0F766E] focus:outline-none"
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
      <div className="rounded-2xl border border-[#E5DDD0] bg-white p-3.5 sm:p-4 space-y-3">
        <YaTidakToggle
          label="Diberikan PMT (Pemberian Makanan Tambahan)?"
          value={form.pmt}
          onChange={(v) => setForm({ ...form, pmt: v })}
        />

        {form.pmt === "Ya" ? (
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#1E3B36]">
              Jenis PMT
            </label>
            <input
              type="text"
              value={form.pmt_jenis}
              onChange={(e) => setForm({ ...form, pmt_jenis: e.target.value })}
              placeholder="Contoh: Bubur kacang hijau, telur rebus, susu"
              className="box-border h-11 w-full rounded-xl border border-[#D8D0C2] bg-white px-3 text-sm focus:border-[#0F766E] focus:outline-none"
            />
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#1E3B36]">
              Suplemen (opsional)
            </label>
            <input
              type="text"
              value={form.suplemen}
              onChange={(e) => setForm({ ...form, suplemen: e.target.value })}
              placeholder="Contoh: Vitamin, kalsium, TTD"
              className="box-border h-11 w-full rounded-xl border border-[#D8D0C2] bg-white px-3 text-sm focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#1E3B36]">
              <CalendarClock className="h-3.5 w-3.5 text-[#0F766E]" />
              <span>Jadwal Kembali (otomatis 1 bulan)</span>
            </label>
            <input
              type="date"
              value={form.jadwal_kembali}
              onChange={(e) =>
                setForm({ ...form, jadwal_kembali: e.target.value })
              }
              className="box-border h-11 w-full rounded-xl border border-[#D8D0C2] bg-white px-3 text-sm focus:border-[#0F766E] focus:outline-none"
            />
            {form.jadwal_kembali ? (
              <p className="mt-1 text-[10px] text-[#546B66]">
                {formatTanggalID(form.jadwal_kembali)}
              </p>
            ) : null}
          </div>
        </div>

        {rujuk || form.tindak_lanjut_rujuk ? (
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#1E3B36]">
              Tindak Lanjut Rujukan
            </label>
            <input
              type="text"
              value={form.tindak_lanjut_rujuk}
              onChange={(e) =>
                setForm({ ...form, tindak_lanjut_rujuk: e.target.value })
              }
              placeholder="Contoh: Diarahkan kontrol ke Pustu/Puskesmas minggu ini"
              className="box-border h-11 w-full rounded-xl border border-[#D8D0C2] bg-white px-3 text-sm focus:border-[#0F766E] focus:outline-none"
            />
          </div>
        ) : null}

        {/* Satu Kesepakatan */}
        <div>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold text-[#1E3B36]">
              Kesepakatan (1 kesepakatan saja)
            </label>
            {semuaSehat ? (
              <button
                type="button"
                onClick={() =>
                  setForm({ ...form, kesepakatan: SARAN_KESEPAKATAN_SEHAT })
                }
                className="text-[11px] font-bold text-[#0F766E] underline"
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
            className="box-border w-full rounded-xl border border-[#D8D0C2] bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[#1E3B36]">
            Keterangan Tambahan
          </label>
          <textarea
            rows={2}
            value={form.keterangan}
            onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
            placeholder="Catatan tambahan (opsional)"
            className="box-border w-full rounded-xl border border-[#D8D0C2] bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white transition-colors hover:bg-[#0B5D56] disabled:opacity-60"
      >
        {saving ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Menyelesaikan...</span>
          </>
        ) : (
          <>
            <CheckCircle2 className="h-4 w-4" />
            <span>Selesai Pelayanan</span>
          </>
        )}
      </button>
    </form>
  );
}
