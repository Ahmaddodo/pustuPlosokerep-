import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Lock, Save } from "lucide-react";
import { simpanSasaranRiilApi } from "../../posyanduApi";
import type { PosyanduAuthSession, SasaranRiilRow } from "../../posyanduTypes";
import { POSYANDU_LIST } from "../../utils/posyandu";
import {
  canEditSasaranRiil,
  cloneDefaultSasaranRiil,
  KELOMPOK_UMUR_RIIL_LIST,
  normalizeSasaranRiilRows,
  POSYANDU_RW_LABEL,
  SASARAN_RIIL_FOOTNOTE,
} from "../../utils/sasaranRiil";

interface SasaranRiilSettingsViewProps {
  auth: PosyanduAuthSession;
  rows: SasaranRiilRow[];
  usingFallbackData: boolean;
  loadError?: string | null;
  onSaved: (updated: SasaranRiilRow[]) => void;
  onToast: (type: "success" | "error", text: string) => void;
}

export function SasaranRiilSettingsView({
  auth,
  rows,
  usingFallbackData,
  loadError,
  onSaved,
  onToast,
}: SasaranRiilSettingsViewProps) {
  const canEdit = canEditSasaranRiil(auth.role);
  const [draftRows, setDraftRows] = useState<SasaranRiilRow[]>(() =>
    normalizeSasaranRiilRows(rows)
  );
  const [periodeGlobal, setPeriodeGlobal] = useState<string>(
    () => rows[0]?.periode || "Pendataan Awal"
  );
  const [keteranganLog, setKeteranganLog] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const savingRef = useRef(false);

  useEffect(() => {
    const norm = normalizeSasaranRiilRows(rows);
    setDraftRows(norm);
    if (norm[0]?.periode) setPeriodeGlobal(norm[0].periode);
  }, [rows]);

  const updateCell = (
    posyandu: number,
    kelompok_umur: SasaranRiilRow["kelompok_umur"],
    field: "laki_laki" | "perempuan",
    rawVal: string
  ) => {
    if (!canEdit) return;
    const cleaned = rawVal.replace(/[^0-9]/g, "");
    const num = cleaned === "" ? 0 : Math.max(0, parseInt(cleaned, 10) || 0);
    setDraftRows((prev) =>
      prev.map((r) => {
        if (r.posyandu !== posyandu || r.kelompok_umur !== kelompok_umur) return r;
        const nextL = field === "laki_laki" ? num : r.laki_laki;
        const nextP = field === "perempuan" ? num : r.perempuan;
        return {
          ...r,
          laki_laki: nextL,
          perempuan: nextP,
          total: nextL + nextP,
        };
      })
    );
    setSuccessMsg(null);
  };

  const totals = useMemo(() => {
    const byPos = new Map<number, { l: number; p: number; t: number }>();
    let grandL = 0;
    let grandP = 0;
    for (const pos of POSYANDU_LIST) {
      let l = 0;
      let p = 0;
      for (const r of draftRows) {
        if (r.posyandu === pos) {
          l += r.laki_laki;
          p += r.perempuan;
        }
      }
      byPos.set(pos, { l, p, t: l + p });
      grandL += l;
      grandP += p;
    }
    return { byPos, grandL, grandP, grandT: grandL + grandP };
  }, [draftRows]);

  const handleSave = async () => {
    if (!canEdit || savingRef.current) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const payloadRows: SasaranRiilRow[] = draftRows.map((r) => ({
      ...r,
      total: r.laki_laki + r.perempuan,
      periode: periodeGlobal.trim() || r.periode || "Pendataan Ulang",
      keterangan:
        keteranganLog.trim() ||
        r.keterangan ||
        "Pendataan wilayah RW 1-7 Kelurahan Plosokerep",
    }));

    savingRef.current = true;
    setSaving(true);
    try {
      const res = await simpanSasaranRiilApi(auth, payloadRows, keteranganLog.trim() || undefined);
      const savedRows =
        Array.isArray(res?.sasaran_riil) && res.sasaran_riil.length > 0
          ? normalizeSasaranRiilRows(res.sasaran_riil)
          : payloadRows;
      onSaved(savedRows);
      const msg = "Data sasaran riil berhasil disimpan dan dicatat ke log_aktivitas.";
      setSuccessMsg(msg);
      setKeteranganLog("");
      onToast("success", msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Gagal menyimpan data sasaran riil ke server.";
      setErrorMsg(msg);
      onToast("error", msg);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleResetDefault = () => {
    if (!canEdit) return;
    setDraftRows(cloneDefaultSasaranRiil());
    setPeriodeGlobal("Pendataan Awal");
    setSuccessMsg(null);
  };

  return (
    <section className="box-border w-full max-w-full space-y-4 rounded-2xl border border-[#E5DDD0] bg-white p-3.5 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-[#12332D] sm:text-lg">
            Pengaturan Sasaran Riil Wilayah
          </h2>
          <p className="mt-0.5 text-xs text-[#546B66]">
            {SASARAN_RIIL_FOOTNOTE} Total kelurahan saat ini:{" "}
            <strong className="font-mono text-[#12332D]">
              {totals.grandT.toLocaleString("id-ID")}
            </strong>{" "}
            orang (L {totals.grandL.toLocaleString("id-ID")} · P{" "}
            {totals.grandP.toLocaleString("id-ID")}).
          </p>
        </div>

        {!canEdit ? (
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2C9D8] bg-[#FCE8EF] px-3 py-1.5 text-xs font-bold text-[#9A2F58]">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>Mode Lihat Saja (Kader)</span>
          </span>
        ) : null}
      </div>

      {loadError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3.5 py-2.5 text-xs font-medium text-[#9E1C2B]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      ) : usingFallbackData ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[#F3D892] bg-[#FEF9EC] px-3.5 py-2.5 text-xs font-medium text-[#9A6200]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Sheet <code>sasaran_riil</code> belum terbaca dari server Posyandu (data kosong) —
            menampilkan angka awal resmi RW 1–7 (total 2.327 orang).
          </span>
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3.5 py-2.5 text-xs font-medium text-[#9E1C2B]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {successMsg ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[#BEE3DA] bg-[#F2FBF8] px-3.5 py-2.5 text-xs font-medium text-[#0D6B5F]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      ) : null}

      {canEdit ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#3D5550]">
              Periode Pendataan
            </label>
            <input
              type="text"
              value={periodeGlobal}
              onChange={(e) => setPeriodeGlobal(e.target.value)}
              placeholder="Contoh: Pendataan Awal / 2026 Semester 2"
              className="box-border h-11 w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 text-sm text-[#12332D] focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#3D5550]">
              Keterangan Perubahan (dicatat di log_aktivitas)
            </label>
            <input
              type="text"
              value={keteranganLog}
              onChange={(e) => setKeteranganLog(e.target.value)}
              placeholder="Contoh: Hasil pendataan ulang kader RW 3"
              className="box-border h-11 w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 text-sm text-[#12332D] focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {POSYANDU_LIST.map((pos) => {
          const posRows = KELOMPOK_UMUR_RIIL_LIST.map(
            (klp) =>
              draftRows.find((r) => r.posyandu === pos && r.kelompok_umur === klp)!
          );
          const posSum = totals.byPos.get(pos) || { l: 0, p: 0, t: 0 };

          return (
            <div
              key={pos}
              className="overflow-hidden rounded-xl border border-[#D8D0C2]"
            >
              <div className="flex items-center justify-between bg-[#F2FBF8] px-3 py-2 border-b border-[#D8D0C2]">
                <div>
                  <h3 className="text-sm font-bold text-[#12332D]">
                    Posyandu ILP {pos} ({POSYANDU_RW_LABEL[pos]})
                  </h3>
                </div>
                <span className="font-mono text-xs font-extrabold text-[#0A6258]">
                  Total: {posSum.t.toLocaleString("id-ID")}
                </span>
              </div>

              <div className="max-w-full overflow-x-auto">
                <table className="w-full min-w-[320px] border-collapse text-xs">
                  <thead className="bg-[#FAF7F2] text-[#3D5550]">
                    <tr>
                      <th className="border-b border-r border-[#E5DDD0] px-2.5 py-2 text-left font-bold">
                        Kelompok Umur
                      </th>
                      <th className="border-b border-r border-[#E5DDD0] px-2 py-2 text-center font-bold">
                        Laki-laki
                      </th>
                      <th className="border-b border-r border-[#E5DDD0] px-2 py-2 text-center font-bold">
                        Perempuan
                      </th>
                      <th className="border-b border-[#E5DDD0] px-2 py-2 text-center font-bold">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {posRows.map((row) => (
                      <tr key={`${pos}-${row.kelompok_umur}`} className="bg-white">
                        <td className="border-b border-r border-[#E5DDD0] px-2.5 py-1.5 font-semibold text-[#12332D] whitespace-nowrap">
                          {row.kelompok_umur} th
                        </td>
                        <td className="border-b border-r border-[#E5DDD0] px-1.5 py-1.5 text-center">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            disabled={!canEdit}
                            value={row.laki_laki}
                            onChange={(e) =>
                              updateCell(
                                pos,
                                row.kelompok_umur,
                                "laki_laki",
                                e.target.value
                              )
                            }
                            aria-label={`Posyandu ${pos} umur ${row.kelompok_umur} laki-laki`}
                            className="h-9 w-20 rounded-lg border border-[#D8D0C2] bg-[#FCFBF8] px-2 text-center font-mono text-xs font-semibold text-[#12332D] focus:border-[#0F766E] focus:bg-white focus:outline-none disabled:bg-[#F3EFE6] disabled:text-[#546B66]"
                          />
                        </td>
                        <td className="border-b border-r border-[#E5DDD0] px-1.5 py-1.5 text-center">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            disabled={!canEdit}
                            value={row.perempuan}
                            onChange={(e) =>
                              updateCell(
                                pos,
                                row.kelompok_umur,
                                "perempuan",
                                e.target.value
                              )
                            }
                            aria-label={`Posyandu ${pos} umur ${row.kelompok_umur} perempuan`}
                            className="h-9 w-20 rounded-lg border border-[#D8D0C2] bg-[#FCFBF8] px-2 text-center font-mono text-xs font-semibold text-[#12332D] focus:border-[#0F766E] focus:bg-white focus:outline-none disabled:bg-[#F3EFE6] disabled:text-[#546B66]"
                          />
                        </td>
                        <td className="border-b border-[#E5DDD0] px-2 py-1.5 text-center font-mono font-bold text-[#12332D]">
                          {row.total}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-[#FAF7F2] font-bold text-[#12332D]">
                      <td className="border-r border-[#E5DDD0] px-2.5 py-2">
                        Jumlah Pos {pos}
                      </td>
                      <td className="border-r border-[#E5DDD0] px-2 py-2 text-center font-mono">
                        {posSum.l}
                      </td>
                      <td className="border-r border-[#E5DDD0] px-2 py-2 text-center font-mono">
                        {posSum.p}
                      </td>
                      <td className="px-2 py-2 text-center font-mono">
                        {posSum.t}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>

      {/* Baris total kelurahan */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CBE5DF] bg-[#F2FBF8] px-4 py-3 text-sm font-bold text-[#0A6258]">
        <span>Total Kelurahan Plosokerep (RW 1–7)</span>
        <span className="font-mono">
          L: {totals.grandL.toLocaleString("id-ID")} · P:{" "}
          {totals.grandP.toLocaleString("id-ID")} · Total:{" "}
          {totals.grandT.toLocaleString("id-ID")} orang
        </span>
      </div>

      {canEdit ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleResetDefault}
            disabled={saving}
            className="flex h-11 items-center justify-center rounded-xl border border-[#D8D0C2] bg-white px-4 text-xs font-bold text-[#3D5550] hover:bg-[#F5F1E8] disabled:opacity-60 sm:text-sm"
          >
            Muat Angka Awal Resmi
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 text-xs font-bold text-white hover:bg-[#0B5D56] disabled:opacity-60 sm:text-sm"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                <span>Simpan Sasaran Riil</span>
              </>
            )}
          </button>
        </div>
      ) : (
        <p className="text-xs text-[#546B66]">
          Hanya Admin, Perawat, dan Bidan yang dapat mengubah angka sasaran riil wilayah.
        </p>
      )}
    </section>
  );
}
