import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, ArrowLeft, Loader2, Save } from "lucide-react";
import { listKunjunganApi, simpanKunjunganApi } from "../../posyanduApi";
import type { KunjunganPosyandu, PosyanduAuthSession } from "../../posyanduTypes";
import {
  clearDraft,
  extractRiwayatList,
  getDraftKey,
  isLingkarPerutBerisiko,
  loadDraft,
  previewIMT,
  previewTD,
  saveDraft,
  tentukanJenisKunjungan,
} from "../../utils/posyandu";
import { JenisBadge, KelompokBadge } from "./PosyanduFormControls";

interface Meja2PengukuranProps {
  auth: PosyanduAuthSession;
  posyandu: number;
  tanggal: string;
  item: KunjunganPosyandu;
  onCancel: () => void;
  onSaved: (updated: KunjunganPosyandu) => void;
  onToast: (type: "success" | "error", text: string) => void;
}

interface Meja2FormState {
  bb: string;
  tb: string;
  lingkar_perut: string;
  lila: string;
  sistol: string;
  diastol: string;
}

export function Meja2Pengukuran({
  auth,
  posyandu,
  tanggal,
  item,
  onCancel,
  onSaved,
  onToast,
}: Meja2PengukuranProps) {
  const draftKey = getDraftKey(posyandu, tanggal, 2, String(item.id_sasaran));

  const [form, setForm] = useState<Meja2FormState>(() => {
    const saved = loadDraft<Meja2FormState>(draftKey);
    if (saved) return saved;
    const defaultTb = item.tb || item.tb_terakhir || "";
    return {
      bb: item.bb ? String(item.bb) : "",
      tb: defaultTb ? String(defaultTb) : "",
      lingkar_perut: item.lingkar_perut ? String(item.lingkar_perut) : "",
      lila: item.lila ? String(item.lila) : "",
      sistol: item.sistol ? String(item.sistol) : "",
      diastol: item.diastol ? String(item.diastol) : "",
    };
  });

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    saveDraft(draftKey, form);
  }, [draftKey, form]);

  const imt = useMemo(() => previewIMT(form.bb, form.tb), [form.bb, form.tb]);
  const td = useMemo(() => previewTD(form.sistol, form.diastol), [form.sistol, form.diastol]);
  const lpRisk = useMemo(
    () => isLingkarPerutBerisiko(form.lingkar_perut, item.jenis_kelamin),
    [form.lingkar_perut, item.jenis_kelamin]
  );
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
  const isLama = jenisKunjungan === "Lama";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);

    try {
      const payload: Record<string, unknown> = {
        meja: 2,
        id_sasaran: item.id_sasaran,
        tanggal,
        posyandu,
        jenis_kunjungan: jenisKunjungan,
        bb: form.bb === "" ? "" : Number(form.bb),
        tb: form.tb === "" ? "" : Number(form.tb),
        lingkar_perut: form.lingkar_perut === "" ? "" : Number(form.lingkar_perut),
        lila: form.lila === "" ? "" : Number(form.lila),
        sistol: form.sistol === "" ? "" : Number(form.sistol),
        diastol: form.diastol === "" ? "" : Number(form.diastol),
      };

      const res = await simpanKunjunganApi(auth, payload);
      clearDraft(draftKey);

      const updated: KunjunganPosyandu = {
        ...item,
        ...res,
        id_sasaran: item.id_sasaran,
        tanggal,
        posyandu,
        jenis_kunjungan: jenisKunjungan,
        riwayat_sasaran: riwayat,
        bb: payload.bb as number | string,
        tb: payload.tb as number | string,
        lingkar_perut: payload.lingkar_perut as number | string,
        lila: payload.lila as number | string,
        sistol: payload.sistol as number | string,
        diastol: payload.diastol as number | string,
      };

      onSaved(updated);
      onToast("success", `Pengukuran ${item.nama || "sasaran"} tersimpan. Lanjut ke Meja 4.`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal menyimpan pengukuran Meja 2.";
      setErrorMsg(msg);
      onToast("error", msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="box-border w-full max-w-full space-y-3">
      {/* Header sasaran */}
      <div className="rounded-2xl border border-[#E5DDD0] bg-white p-3.5 sm:p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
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
              Meja 2 · Pengukuran Fisik & Tekanan Darah · Draft tersimpan otomatis
            </p>
          </div>
        </div>
        <p className="mt-2 rounded-xl border border-[#E6EFEA] bg-[#F5FBF9] px-3 py-2 text-[11px] text-[#3D5550]">
          Meja 2 hanya menandai nilai tinggi dengan warna merah. Keputusan rujuk dilakukan di Meja 4.
          Laboratorium (GDS, Kolesterol, Asam Urat) diisi di Meja 4.
        </p>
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

      {/* Form Pengukuran */}
      <div className="rounded-2xl border border-[#E5DDD0] bg-white p-3.5 sm:p-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label className="mb-1 block text-xs font-semibold text-[#1E3B36]">
              Berat Badan (kg)
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={form.bb}
              onChange={(e) => setForm({ ...form, bb: e.target.value })}
              placeholder="Contoh: 58.5"
              className="box-border h-12 w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 font-mono text-base font-bold text-[#12332D] focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="min-w-0">
            <label className="mb-1 block text-xs font-semibold text-[#1E3B36]">
              Tinggi Badan (cm)
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={form.tb}
              onChange={(e) => setForm({ ...form, tb: e.target.value })}
              placeholder="Contoh: 160"
              className="box-border h-12 w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 font-mono text-base font-bold text-[#12332D] focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
            {isLama && item.tb_terakhir ? (
              <p className="mt-1 text-[10px] text-[#546B66]">
                Terisi dari TB terakhir ({item.tb_terakhir} cm), bisa diubah.
              </p>
            ) : null}
          </div>
        </div>

        {/* Live IMT Preview */}
        <div
          className={`mt-3 flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
            imt.isTinggi
              ? "border-[#F5C2C7] bg-[#FFF5F5] text-[#9E1C2B]"
              : imt.isKurus
                ? "border-[#F3D892] bg-[#FEF6E0] text-[#9A6200]"
                : "border-[#CBE5DF] bg-[#F2FBF8] text-[#0D6B5F]"
          }`}
        >
          <span className="text-xs font-semibold">IMT (otomatis)</span>
          <span className="font-mono text-sm font-bold">
            {imt.value !== null ? `${imt.value} · ${imt.kategori}` : "-"}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label className="mb-1 block text-xs font-semibold text-[#1E3B36]">
              Lingkar Perut (cm)
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={form.lingkar_perut}
              onChange={(e) =>
                setForm({ ...form, lingkar_perut: e.target.value })
              }
              placeholder="cm"
              className={`box-border h-12 w-full rounded-xl border px-3 font-mono text-base font-bold focus:outline-none ${
                lpRisk
                  ? "border-[#C62839] bg-[#FFF5F5] text-[#9E1C2B]"
                  : "border-[#D8D0C2] bg-[#FCFBF8] text-[#12332D] focus:border-[#0F766E] focus:bg-white"
              }`}
            />
            {lpRisk ? (
              <p className="mt-1 text-[10px] font-bold text-[#B4233D]">
                Lingkar perut berisiko
              </p>
            ) : null}
          </div>

          <div className="min-w-0">
            <label className="mb-1 block text-xs font-semibold text-[#1E3B36]">
              LiLA (cm)
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={form.lila}
              onChange={(e) => setForm({ ...form, lila: e.target.value })}
              placeholder="cm"
              className={`box-border h-12 w-full rounded-xl border px-3 font-mono text-base font-bold focus:outline-none ${
                form.lila !== "" && Number(form.lila) > 0 && Number(form.lila) < 21
                  ? "border-[#C62839] bg-[#FFF5F5] text-[#9E1C2B]"
                  : "border-[#D8D0C2] bg-[#FCFBF8] text-[#12332D] focus:border-[#0F766E] focus:bg-white"
              }`}
            />
            {form.lila !== "" && Number(form.lila) > 0 && Number(form.lila) < 21 ? (
              <p className="mt-1 text-[10px] font-bold text-[#B4233D]">
                LiLA &lt; 21 cm
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label className="mb-1 block text-xs font-semibold text-[#1E3B36]">
              TD Sistol (mmHg)
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={form.sistol}
              onChange={(e) => setForm({ ...form, sistol: e.target.value })}
              placeholder="Contoh: 120"
              className={`box-border h-12 w-full rounded-xl border px-3 font-mono text-base font-bold focus:outline-none ${
                td.isTinggi
                  ? "border-[#C62839] bg-[#FFF5F5] text-[#9E1C2B]"
                  : "border-[#D8D0C2] bg-[#FCFBF8] text-[#12332D] focus:border-[#0F766E] focus:bg-white"
              }`}
            />
          </div>

          <div className="min-w-0">
            <label className="mb-1 block text-xs font-semibold text-[#1E3B36]">
              TD Diastol (mmHg)
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={form.diastol}
              onChange={(e) => setForm({ ...form, diastol: e.target.value })}
              placeholder="Contoh: 80"
              className={`box-border h-12 w-full rounded-xl border px-3 font-mono text-base font-bold focus:outline-none ${
                td.isTinggi
                  ? "border-[#C62839] bg-[#FFF5F5] text-[#9E1C2B]"
                  : "border-[#D8D0C2] bg-[#FCFBF8] text-[#12332D] focus:border-[#0F766E] focus:bg-white"
              }`}
            />
          </div>
        </div>

        {/* Live TD Preview */}
        <div
          className={`mt-3 flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
            td.isTinggi
              ? "border-[#F5C2C7] bg-[#FFF5F5] text-[#9E1C2B]"
              : "border-[#CBE5DF] bg-[#F2FBF8] text-[#0D6B5F]"
          }`}
        >
          <span className="text-xs font-semibold">Status Tekanan Darah</span>
          <span className="text-xs font-bold sm:text-sm">
            {form.sistol && form.diastol
              ? `${form.sistol}/${form.diastol} · ${td.label}`
              : "-"}
          </span>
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
            <span>Menyimpan...</span>
          </>
        ) : (
          <>
            <Save className="h-4 w-4" />
            <span>Simpan Pengukuran &amp; Lanjut Meja 4</span>
          </>
        )}
      </button>
    </form>
  );
}
