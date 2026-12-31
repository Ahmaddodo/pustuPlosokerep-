import { AlertTriangle, CheckCircle2, ClipboardList } from "lucide-react";
import type { KunjunganPosyandu } from "../../posyanduTypes";
import {
  extractRiwayatList,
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
  title = "Meja 3 · Ringkasan (Otomatis)",
}: Meja3RingkasanProps) {
  const imt = previewIMT(item.bb, item.tb);
  const td = previewTD(item.sistol, item.diastol);
  const gds = previewGDS(item.gds);
  const kol = previewKolesterol(item.kolesterol);
  const au = previewAsamUrat(item.asam_urat, item.jenis_kelamin);
  const rujuk = isItemRujuk(item);
  const alasanRujuk = getAlasanRujuk(item);

  const rawRiwayat = riwayatOverride ?? extractRiwayatList(item);
  const jenisKunjungan: "Baru" | "Lama" =
    riwayatOverride !== undefined || extractRiwayatList(item).length > 0
      ? tentukanJenisKunjungan(item, rawRiwayat, item.tanggal)
      : String(item.jenis_kunjungan || "").trim().toLowerCase() === "lama"
        ? "Lama"
        : "Baru";

  return (
    <div className="box-border w-full max-w-full rounded-2xl border border-[#CBE5DF] bg-[#F5FBF9] p-[14px] sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[#0D6B5F]">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 shrink-0" />
          <h3 className="text-[17px] font-bold sm:text-sm">{title}</h3>
        </div>
        <JenisBadge jenis={jenisKunjungan} />
      </div>

      {/* Ringkasan angka hari ini */}
      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-2 lg:grid-cols-5">
        <div className="rounded-xl border border-[#E0ECE9] bg-white p-2.5">
          <p className="text-[13px] text-[#546B66] sm:text-[11px]">BB / TB</p>
          <p className="mt-0.5 font-mono text-[15px] font-bold text-[#12332D] sm:text-sm">
            {item.bb || "-"} kg / {item.tb || "-"} cm
          </p>
        </div>

        <div className="rounded-xl border border-[#E0ECE9] bg-white p-2.5">
          <p className="text-[13px] text-[#546B66] sm:text-[11px]">IMT</p>
          <p
            className={`mt-0.5 font-mono text-[15px] font-bold sm:text-sm ${
              imt.isTinggi ? "text-[#B4233D]" : "text-[#12332D]"
            }`}
          >
            {item.imt || imt.value || "-"}{" "}
            <span className="font-sans text-[13px] font-semibold sm:text-[11px]">
              {item.kategori_imt || imt.kategori}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-[#E0ECE9] bg-white p-2.5">
          <p className="text-[13px] text-[#546B66] sm:text-[11px]">Tekanan Darah</p>
          <p
            className={`mt-0.5 font-mono text-[15px] font-bold sm:text-sm ${
              td.isTinggi ? "text-[#B4233D]" : "text-[#12332D]"
            }`}
          >
            {item.sistol || "-"}/{item.diastol || "-"}
          </p>
          <p className={`text-[13px] font-semibold sm:text-[10px] ${td.isTinggi ? "text-[#B4233D]" : "text-[#546B66]"}`}>
            {item.label_td || td.label}
          </p>
        </div>

        <div className="rounded-xl border border-[#E0ECE9] bg-white p-2.5">
          <p className="text-[13px] text-[#546B66] sm:text-[11px]">GDS</p>
          <p
            className={`mt-0.5 font-mono text-[15px] font-bold sm:text-sm ${
              gds.isTinggi ? "text-[#B4233D]" : "text-[#12332D]"
            }`}
          >
            {item.gds || "-"} mg/dL
          </p>
          {item.gds ? (
            <p className={`text-[13px] font-semibold sm:text-[10px] ${gds.isTinggi ? "text-[#B4233D]" : "text-[#546B66]"}`}>
              {item.label_gds || gds.label}
            </p>
          ) : null}
        </div>

        <div className="col-span-2 rounded-xl border border-[#E0ECE9] bg-white p-2.5 sm:col-span-1">
          <p className="text-[13px] text-[#546B66] sm:text-[11px]">Status Rujuk</p>
          {rujuk ? (
            <div className="mt-0.5 flex items-center gap-1 text-[15px] font-bold text-[#B4233D] sm:text-xs">
              <AlertTriangle className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
              <span>Dirujuk</span>
            </div>
          ) : (
            <div className="mt-0.5 flex items-center gap-1 text-[15px] font-bold text-[#0D6B5F] sm:text-xs">
              <CheckCircle2 className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
              <span>Tidak Dirujuk</span>
            </div>
          )}
          {rujuk && alasanRujuk ? (
            <p className="mt-0.5 text-[13px] leading-snug text-[#9E1C2B] break-words sm:text-[11px]">
              {alasanRujuk}
            </p>
          ) : null}
        </div>
      </div>

      {/* Info tambahan lingkar perut, LiLA, kolesterol, asam urat */}
      {(item.lingkar_perut || item.lila || item.kolesterol || item.asam_urat) ? (
        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[#3D5550] sm:mt-2 sm:text-xs">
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
    </div>
  );
}
