import { AlertTriangle, CheckCircle2, ClipboardList, Loader2 } from "lucide-react";
import type { KunjunganPosyandu } from "../../posyanduTypes";
import { formatTanggalID } from "../../utils/format";
import {
  extractRiwayatList,
  filterRiwayatSebelumnya,
  getAlasanRujuk,
  isItemRujuk,
  previewAsamUrat,
  previewGDS,
  previewIMT,
  previewKolesterol,
  previewTD,
  tentukanJenisKunjungan,
} from "../../utils/posyandu";
import { JenisBadge } from "./PosyanduFormControls";

interface Meja3RingkasanProps {
  item: KunjunganPosyandu;
  riwayatOverride?: KunjunganPosyandu[];
  loadingRiwayat?: boolean;
  title?: string;
}

export function Meja3Ringkasan({
  item,
  riwayatOverride,
  loadingRiwayat = false,
  title = "Meja 3 · Ringkasan & Riwayat (Otomatis)",
}: Meja3RingkasanProps) {
  const imt = previewIMT(item.bb, item.tb);
  const td = previewTD(item.sistol, item.diastol);
  const gds = previewGDS(item.gds);
  const kol = previewKolesterol(item.kolesterol);
  const au = previewAsamUrat(item.asam_urat, item.jenis_kelamin);
  const rujuk = isItemRujuk(item);
  const alasanRujuk = getAlasanRujuk(item);

  const rawRiwayat = riwayatOverride ?? extractRiwayatList(item);
  const riwayat = filterRiwayatSebelumnya(item, rawRiwayat, item.tanggal);
  const jenisKunjungan: "Baru" | "Lama" =
    riwayatOverride !== undefined || extractRiwayatList(item).length > 0
      ? tentukanJenisKunjungan(item, rawRiwayat, item.tanggal)
      : String(item.jenis_kunjungan || "").trim().toLowerCase() === "lama"
        ? "Lama"
        : "Baru";

  return (
    <div className="box-border w-full max-w-full rounded-2xl border border-[#CBE5DF] bg-[#F5FBF9] p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[#0D6B5F]">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 shrink-0" />
          <h3 className="text-sm font-bold">{title}</h3>
        </div>
        <JenisBadge jenis={jenisKunjungan} />
      </div>

      {/* Ringkasan angka hari ini */}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-xl border border-[#E0ECE9] bg-white p-2.5">
          <p className="text-[11px] text-[#546B66]">BB / TB</p>
          <p className="mt-0.5 font-mono text-sm font-bold text-[#12332D]">
            {item.bb || "-"} kg / {item.tb || "-"} cm
          </p>
        </div>

        <div className="rounded-xl border border-[#E0ECE9] bg-white p-2.5">
          <p className="text-[11px] text-[#546B66]">IMT</p>
          <p
            className={`mt-0.5 font-mono text-sm font-bold ${
              imt.isTinggi ? "text-[#B4233D]" : "text-[#12332D]"
            }`}
          >
            {item.imt || imt.value || "-"}{" "}
            <span className="font-sans text-[11px] font-semibold">
              {item.kategori_imt || imt.kategori}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-[#E0ECE9] bg-white p-2.5">
          <p className="text-[11px] text-[#546B66]">Tekanan Darah</p>
          <p
            className={`mt-0.5 font-mono text-sm font-bold ${
              td.isTinggi ? "text-[#B4233D]" : "text-[#12332D]"
            }`}
          >
            {item.sistol || "-"}/{item.diastol || "-"}
          </p>
          <p className={`text-[10px] font-semibold ${td.isTinggi ? "text-[#B4233D]" : "text-[#546B66]"}`}>
            {item.label_td || td.label}
          </p>
        </div>

        <div className="rounded-xl border border-[#E0ECE9] bg-white p-2.5">
          <p className="text-[11px] text-[#546B66]">GDS</p>
          <p
            className={`mt-0.5 font-mono text-sm font-bold ${
              gds.isTinggi ? "text-[#B4233D]" : "text-[#12332D]"
            }`}
          >
            {item.gds || "-"} mg/dL
          </p>
          {item.gds ? (
            <p className={`text-[10px] font-semibold ${gds.isTinggi ? "text-[#B4233D]" : "text-[#546B66]"}`}>
              {item.label_gds || gds.label}
            </p>
          ) : null}
        </div>

        <div className="col-span-2 rounded-xl border border-[#E0ECE9] bg-white p-2.5 sm:col-span-1">
          <p className="text-[11px] text-[#546B66]">Status Rujuk</p>
          {rujuk ? (
            <div className="mt-0.5 flex items-center gap-1 text-xs font-bold text-[#B4233D]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>Dirujuk</span>
            </div>
          ) : (
            <div className="mt-0.5 flex items-center gap-1 text-xs font-bold text-[#0D6B5F]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>Tidak Dirujuk</span>
            </div>
          )}
          {rujuk && alasanRujuk ? (
            <p className="mt-0.5 text-[11px] leading-snug text-[#9E1C2B] break-words">
              {alasanRujuk}
            </p>
          ) : null}
        </div>
      </div>

      {/* Info tambahan lingkar perut, LiLA, kolesterol, asam urat */}
      {(item.lingkar_perut || item.lila || item.kolesterol || item.asam_urat) ? (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#3D5550]">
          {item.lingkar_perut ? <span>LP: <strong className="font-mono">{item.lingkar_perut} cm</strong></span> : null}
          {item.lila ? <span>LiLA: <strong className="font-mono">{item.lila} cm</strong></span> : null}
          {item.kolesterol ? (
            <span className={kol.isTinggi ? "text-[#B4233D]" : ""}>
              Kolesterol: <strong className="font-mono">{item.kolesterol} mg/dL</strong>
            </span>
          ) : null}
          {item.asam_urat ? (
            <span className={au.isTinggi ? "text-[#B4233D]" : ""}>
              Asam Urat: <strong className="font-mono">{item.asam_urat} mg/dL</strong>
            </span>
          ) : null}
        </div>
      ) : null}

      {/* Riwayat kunjungan sebelumnya */}
      <div className="mt-3 border-t border-[#D8EAE5] pt-3">
        <p className="text-xs font-bold text-[#12332D]">
          Riwayat Kunjungan Sebelumnya
        </p>
        {loadingRiwayat ? (
          <div className="mt-2 flex items-center gap-2 text-xs text-[#546B66]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Memuat riwayat kunjungan...</span>
          </div>
        ) : riwayat.length === 0 ? (
          <p className="mt-1.5 text-xs text-[#546B66]">
            Belum ada riwayat kunjungan sebelumnya.
          </p>
        ) : (
          <>
            {/* Mobile: kartu ringkas */}
            <div className="mt-2 space-y-2 sm:hidden">
              {riwayat.slice(0, 6).map((r, idx) => {
                const rRujuk = isItemRujuk(r);
                return (
                  <div
                    key={r.id_kunjungan || `${r.tanggal}-${idx}`}
                    className="rounded-xl border border-[#DCE8E4] bg-white p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#12332D]">
                        {formatTanggalID(r.tanggal)}
                      </span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          rRujuk
                            ? "bg-[#FDECEE] text-[#B4233D]"
                            : "bg-[#E7F5F1] text-[#0D6B5F]"
                        }`}
                      >
                        {rRujuk ? "Rujuk" : "Tidak"}
                      </span>
                    </div>
                    <div className="mt-1 grid grid-cols-3 gap-1 text-[11px] text-[#3D5550]">
                      <span>BB: <strong className="font-mono">{r.bb || "-"}</strong></span>
                      <span>TD: <strong className="font-mono">{r.sistol || "-"}/{r.diastol || "-"}</strong></span>
                      <span>GDS: <strong className="font-mono">{r.gds || "-"}</strong></span>
                    </div>
                    {r.kesepakatan ? (
                      <p className="mt-1 text-[11px] text-[#546B66] break-words">
                        Kesepakatan: {r.kesepakatan}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {/* Desktop/Tablet: tabel */}
            <div className="mt-2 hidden overflow-x-auto rounded-xl border border-[#DCE8E4] bg-white sm:block">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#EDF6F4] text-[#0E3F37]">
                  <tr>
                    <th className="px-3 py-2 font-bold">Tanggal</th>
                    <th className="px-3 py-2 text-right font-bold">BB (kg)</th>
                    <th className="px-3 py-2 text-center font-bold">TD</th>
                    <th className="px-3 py-2 text-right font-bold">GDS</th>
                    <th className="px-3 py-2 text-center font-bold">Rujuk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0]">
                  {riwayat.slice(0, 8).map((r, idx) => {
                    const rRujuk = isItemRujuk(r);
                    return (
                      <tr key={r.id_kunjungan || `${r.tanggal}-${idx}`}>
                        <td className="px-3 py-2 font-medium text-[#12332D]">
                          {formatTanggalID(r.tanggal)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">{r.bb || "-"}</td>
                        <td className="px-3 py-2 text-center font-mono">
                          {r.sistol || "-"}/{r.diastol || "-"}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">{r.gds || "-"}</td>
                        <td className="px-3 py-2 text-center">
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              rRujuk
                                ? "bg-[#FDECEE] text-[#B4233D]"
                                : "bg-[#E7F5F1] text-[#0D6B5F]"
                            }`}
                          >
                            {rRujuk ? "Rujuk" : "Tidak"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
