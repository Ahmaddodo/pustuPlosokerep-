import { useMemo } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Save, Syringe } from "lucide-react";
import type { ImunisasiAnakRecord } from "../../posyanduTypes";
import {
  evaluateImunisasiAnak,
  type StatusAntigen,
} from "../../utils/imunisasiAnak";
import { formatTanggalID } from "../../utils/format";

interface ImunisasiAnakTableProps {
  idSasaran: string;
  umurBulan: number | null;
  tanggalPelayanan: string;
  posyanduLabel: string;
  records: ImunisasiAnakRecord[];
  draftDates: Record<string, string>;
  draftTempat: Record<string, string>;
  loading: boolean;
  saving?: boolean;
  dirtyCount?: number;
  errorMsg?: string | null;
  onChangeDate: (antigen: string, date: string) => void;
  onChangeTempat?: (antigen: string, tempat: string) => void;
  onSaveStandalone?: () => void;
}

function statusBadgeClasses(status: StatusAntigen): string {
  if (status === "Sudah") {
    return "border-[#BEE3DA] bg-[#E7F5F1] text-[#0D6B5F]";
  }
  if (status === "Terlambat") {
    return "border-[#F5C2C7] bg-[#FDECEE] text-[#B4233D]";
  }
  if (status === "Waktunya Sekarang") {
    return "border-[#F3D892] bg-[#FEF6E0] text-[#9A6200]";
  }
  return "border-[#E5DDD0] bg-[#FAF7F2] text-[#546B66]";
}

export function ImunisasiAnakTable({
  idSasaran,
  umurBulan,
  tanggalPelayanan,
  posyanduLabel,
  records,
  draftDates,
  draftTempat,
  loading,
  saving = false,
  dirtyCount = 0,
  errorMsg,
  onChangeDate,
  onChangeTempat,
  onSaveStandalone,
}: ImunisasiAnakTableProps) {
  const mergedRecords = useMemo<ImunisasiAnakRecord[]>(() => {
    const byKey = new Map<string, ImunisasiAnakRecord>();
    for (const r of records) {
      if (!r?.antigen) continue;
      if (String(r.id_sasaran || "").trim() !== String(idSasaran).trim()) continue;
      byKey.set(r.antigen.trim().toLowerCase(), r);
    }
    for (const [antigen, date] of Object.entries(draftDates)) {
      const k = antigen.trim().toLowerCase();
      if (!date) {
        byKey.delete(k);
      } else {
        const existing = byKey.get(k);
        byKey.set(k, {
          id_sasaran: idSasaran,
          antigen,
          tanggal: date,
          tempat: draftTempat[antigen] ?? existing?.tempat ?? posyanduLabel,
          dicatat_oleh: existing?.dicatat_oleh ?? "",
        });
      }
    }
    return Array.from(byKey.values());
  }, [records, idSasaran, draftDates, draftTempat, posyanduLabel]);

  const evaluasi = useMemo(
    () => evaluateImunisasiAnak(mergedRecords, umurBulan, idSasaran),
    [mergedRecords, umurBulan, idSasaran]
  );

  const isBadutaWindow = umurBulan !== null && umurBulan >= 12 && umurBulan <= 23;

  return (
    <section className="box-border w-full max-w-full overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] bg-[#FCFBF8] px-[14px] py-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Syringe className="h-4 w-4 shrink-0 text-[#0F766E]" />
          <div className="min-w-0">
            <h3 className="text-[16px] font-bold text-[#12332D] sm:text-sm">
              Imunisasi Rinci per Antigen
            </h3>
            <p className="text-[12px] text-[#546B66] sm:text-[11px]">
              Centang &ldquo;Hari ini&rdquo; untuk mengisi otomatis {formatTanggalID(tanggalPelayanan)}
            </p>
          </div>
        </div>
        {onSaveStandalone && dirtyCount > 0 ? (
          <button
            type="button"
            disabled={saving}
            onClick={onSaveStandalone}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#0F766E] px-3 text-[13px] font-bold text-white hover:bg-[#0B5D56] disabled:opacity-60 sm:min-h-9 sm:text-xs"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>Simpan Imunisasi ({dirtyCount})</span>
          </button>
        ) : null}
      </div>

      <div className="space-y-3 p-[14px] sm:p-4">
        {errorMsg ? (
          <p
            role="alert"
            className="rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3 py-2 text-[13px] font-medium text-[#9E1C2B] sm:text-xs"
          >
            {errorMsg}
          </p>
        ) : null}

        {/* Ringkasan IDL & Baduta Lengkap */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div
            className={`rounded-xl border p-3 ${
              evaluasi.idl.lengkap
                ? "border-[#BEE3DA] bg-[#F2FBF8]"
                : "border-[#F3D892] bg-[#FEF9EC]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-bold text-[#12332D] sm:text-xs">
                IDL (Imunisasi Dasar Lengkap)
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                  evaluasi.idl.lengkap
                    ? "border-[#BEE3DA] bg-[#E7F5F1] text-[#0D6B5F]"
                    : "border-[#F3D892] bg-white text-[#9A6200]"
                }`}
              >
                {evaluasi.idl.lengkap ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <AlertTriangle className="h-3 w-3" />
                )}
                <span>{evaluasi.idl.label}</span>
              </span>
            </div>
            <p className="mt-1 text-[12px] text-[#3D5550] sm:text-[11px]">
              Tercapai {evaluasi.idl.sudahCount}/{evaluasi.idl.totalCount} antigen
              {!evaluasi.idl.lengkap ? (
                <>
                  <br />
                  <span className="font-semibold text-[#9A6200]">
                    Kurang: {evaluasi.idl.kurang.join(", ")}
                  </span>
                </>
              ) : null}
            </p>
          </div>

          <div
            className={`rounded-xl border p-3 ${
              evaluasi.baduta.lengkap
                ? "border-[#BEE3DA] bg-[#F2FBF8]"
                : isBadutaWindow
                  ? "border-[#F5C2C7] bg-[#FFF5F5]"
                  : "border-[#E5DDD0] bg-[#FAF7F2]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-bold text-[#12332D] sm:text-xs">
                Imunisasi Baduta Lengkap (12–23 bln)
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                  evaluasi.baduta.lengkap
                    ? "border-[#BEE3DA] bg-[#E7F5F1] text-[#0D6B5F]"
                    : isBadutaWindow
                      ? "border-[#F5C2C7] bg-white text-[#B4233D]"
                      : "border-[#D8D0C2] bg-white text-[#546B66]"
                }`}
              >
                {evaluasi.baduta.lengkap ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : null}
                <span>{evaluasi.baduta.label}</span>
              </span>
            </div>
            <p className="mt-1 text-[12px] text-[#3D5550] sm:text-[11px]">
              Tercapai {evaluasi.baduta.sudahCount}/{evaluasi.baduta.totalCount} antigen
              {!evaluasi.baduta.lengkap ? (
                <>
                  <br />
                  <span
                    className={`font-semibold ${
                      isBadutaWindow ? "text-[#B4233D]" : "text-[#546B66]"
                    }`}
                  >
                    Kurang: {evaluasi.baduta.kurang.join(", ")}
                  </span>
                </>
              ) : null}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 py-4 text-[13px] text-[#546B66]">
            <Loader2 className="h-4 w-4 animate-spin text-[#0F766E]" />
            <span>Memuat riwayat imunisasi...</span>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#E5DDD0]">
            <table className="w-full min-w-[680px] border-collapse text-left text-[13px] sm:text-xs">
              <thead>
                <tr className="border-b border-[#E5DDD0] bg-[#FAF7F2] text-[#3D5550]">
                  <th className="px-3 py-2.5 font-bold">Antigen</th>
                  <th className="px-2.5 py-2.5 font-bold whitespace-nowrap">Jadwal</th>
                  <th className="px-2.5 py-2.5 font-bold whitespace-nowrap">Hari Ini</th>
                  <th className="px-2.5 py-2.5 font-bold">Tanggal Diberikan</th>
                  <th className="px-2.5 py-2.5 font-bold">Tempat</th>
                  <th className="px-3 py-2.5 font-bold whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {evaluasi.items.map((it) => {
                  const isToday =
                    Boolean(it.tanggal) && it.tanggal === tanggalPelayanan;
                  const isLate = it.status === "Terlambat";
                  const currentTempat =
                    draftTempat[it.antigen] ?? it.tempat ?? "";
                  return (
                    <tr
                      key={it.antigen}
                      className={
                        isLate
                          ? "bg-[#FFF8F8]"
                          : it.status === "Waktunya Sekarang"
                            ? "bg-[#FFFDF5]"
                            : "bg-white"
                      }
                    >
                      <td className="px-3 py-2 font-semibold text-[#12332D] whitespace-nowrap">
                        {it.antigen}
                      </td>
                      <td className="px-2.5 py-2 text-[#546B66] whitespace-nowrap">
                        {it.jadwalLabel}
                      </td>
                      <td className="px-2.5 py-2">
                        <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={isToday}
                            onChange={(e) => {
                              if (e.target.checked) {
                                onChangeDate(it.antigen, tanggalPelayanan);
                                if (onChangeTempat && !currentTempat) {
                                  onChangeTempat(it.antigen, posyanduLabel);
                                }
                              } else if (isToday) {
                                onChangeDate(it.antigen, "");
                              }
                            }}
                            className="h-4 w-4 accent-[#0F766E]"
                          />
                          <span className="text-[12px] text-[#3D5550] sm:text-[11px]">
                            Hari ini
                          </span>
                        </label>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <input
                          type="date"
                          value={it.tanggal}
                          max={tanggalPelayanan}
                          onChange={(e) =>
                            onChangeDate(it.antigen, e.target.value)
                          }
                          aria-label={`Tanggal imunisasi ${it.antigen}`}
                          className="h-9 w-[150px] rounded-lg border border-[#D8D0C2] bg-white px-2 text-[12px] text-[#12332D] focus:border-[#0F766E] focus:outline-none"
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <input
                          type="text"
                          value={currentTempat}
                          onChange={(e) =>
                            onChangeTempat?.(it.antigen, e.target.value)
                          }
                          placeholder={it.tanggal ? posyanduLabel : "-"}
                          aria-label={`Tempat imunisasi ${it.antigen}`}
                          className="h-9 w-[140px] rounded-lg border border-[#D8D0C2] bg-white px-2 text-[12px] text-[#12332D] placeholder:text-[#8A948F] focus:border-[#0F766E] focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${statusBadgeClasses(
                            it.status
                          )}`}
                        >
                          {it.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-[11px] text-[#6B7E79]">
          Perubahan tanggal imunisasi disimpan ke sheet terpisah{" "}
          <span className="font-mono font-semibold">imunisasi_anak</span> saat
          tombol Simpan ditekan.
        </p>
      </div>
    </section>
  );
}
