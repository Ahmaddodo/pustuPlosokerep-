import { AlertTriangle, CheckCircle2, History, Loader2, X } from "lucide-react";
import type { KunjunganPosyandu, SasaranPosyandu } from "../../posyanduTypes";
import { formatTanggalID } from "../../utils/format";
import {
  formatRiwayatPenyakitDisplay,
  getAlasanRujuk,
  getLatestPreviousVisits,
  isItemRujuk,
  previewAsamUrat,
  previewGDS,
  previewIMT,
  previewKolesterol,
  previewTD,
} from "../../utils/posyandu";
import { JenisBadge } from "./PosyanduFormControls";

interface RiwayatPemeriksaanModalProps {
  open: boolean;
  onClose: () => void;
  item: KunjunganPosyandu;
  sasaranMaster?: SasaranPosyandu | null;
  tanggal: string;
  riwayat: KunjunganPosyandu[];
  loading: boolean;
  errorMsg?: string | null;
}

export function RiwayatPemeriksaanModal({
  open,
  onClose,
  item,
  sasaranMaster,
  tanggal,
  riwayat,
  loading,
  errorMsg,
}: RiwayatPemeriksaanModalProps) {
  if (!open) return null;

  const visits = getLatestPreviousVisits(item, riwayat, tanggal, 5);
  const displayName =
    String(sasaranMaster?.nama || "").trim() ||
    String(item.nama || "").trim() ||
    "Pasien";

  const riwayatKeluarga = formatRiwayatPenyakitDisplay(
    sasaranMaster?.riwayat_keluarga ?? item.riwayat_keluarga
  );
  const riwayatDiri = formatRiwayatPenyakitDisplay(
    sasaranMaster?.riwayat_diri ?? item.riwayat_diri
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#102622]/50 p-3 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="riwayat-pemeriksaan-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#E5DDD0] bg-white p-[14px] shadow-xl sm:p-5">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[#0D6B5F]">
              <History className="h-5 w-5 shrink-0 sm:h-4 sm:w-4" />
              <h3
                id="riwayat-pemeriksaan-title"
                className="text-[17px] font-bold leading-snug text-[#12332D] sm:text-lg"
              >
                Riwayat Pemeriksaan
              </h3>
            </div>
            <p className="mt-0.5 text-[13px] text-[#546B66] break-words sm:text-xs">
              {displayName} · Maks. 5 kunjungan terakhir sebelum{" "}
              {formatTanggalID(tanggal)}
            </p>
            <p className="mt-0.5 text-[12px] text-[#6B7E79] sm:text-[11px]">
              Koreksi data hanya tersedia untuk kunjungan pada tanggal pelayanan yang sedang dibuka melalui daftar Selesai Hari Ini.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup riwayat pemeriksaan"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#546B66] hover:bg-[#F5F1E8]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Riwayat Penyakit Keluarga & Diri Sendiri dari master sasaran */}
        <div className="mb-3 grid grid-cols-1 gap-2 rounded-2xl border border-[#CBE5DF] bg-[#F5FBF9] p-3 sm:grid-cols-2 sm:gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[#546B66] sm:text-[11px]">
              Riwayat Penyakit Keluarga
            </p>
            <p className="mt-0.5 text-[15px] font-semibold leading-snug text-[#12332D] break-words sm:text-xs">
              {riwayatKeluarga}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[#546B66] sm:text-[11px]">
              Riwayat Penyakit Diri Sendiri
            </p>
            <p className="mt-0.5 text-[15px] font-semibold leading-snug text-[#12332D] break-words sm:text-xs">
              {riwayatDiri}
            </p>
          </div>
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="mb-3 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3 py-2 text-[13px] font-medium text-[#9E1C2B] sm:text-xs"
          >
            {errorMsg}
          </div>
        ) : null}

        {loading && visits.length === 0 ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5DDD0] bg-[#FAF7F2] py-8 text-[15px] text-[#546B66] sm:text-sm">
            <Loader2 className="h-4 w-4 animate-spin text-[#0F766E]" />
            <span>Memuat riwayat pemeriksaan...</span>
          </div>
        ) : visits.length === 0 ? (
          <div className="rounded-2xl border border-[#E5DDD0] bg-[#FAF7F2] px-4 py-8 text-center text-[15px] font-medium text-[#546B66] sm:text-sm">
            Belum ada riwayat pemeriksaan sebelumnya
          </div>
        ) : (
          <div className="space-y-3">
            {loading ? (
              <div className="flex items-center gap-2 text-[13px] text-[#546B66] sm:text-xs">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F766E]" />
                <span>Memperbarui riwayat terbaru...</span>
              </div>
            ) : null}

            {visits.map((r, idx) => {
              const imtCalc = previewIMT(r.bb, r.tb);
              const imtValue =
                r.imt !== undefined && r.imt !== null && r.imt !== ""
                  ? r.imt
                  : imtCalc.value;
              const imtKategori = String(
                r.kategori_imt || (imtCalc.value !== null ? imtCalc.kategori : "")
              ).trim();

              const td = previewTD(r.sistol, r.diastol);
              const gds = previewGDS(r.gds);
              const kol = previewKolesterol(r.kolesterol);
              const au = previewAsamUrat(
                r.asam_urat,
                r.jenis_kelamin || sasaranMaster?.jenis_kelamin || item.jenis_kelamin
              );
              const rujuk = isItemRujuk(r);
              const alasanRujuk = getAlasanRujuk(r);
              const hasTd = Boolean(r.sistol || r.diastol);

              return (
                <article
                  key={r.id_kunjungan || `${r.tanggal}-${idx}`}
                  className={`rounded-2xl border p-3.5 sm:p-3 ${
                    rujuk
                      ? "border-[#F5C2C7] bg-[#FFF9F9]"
                      : "border-[#E5DDD0] bg-[#FCFBF8]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] pb-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[15px] font-bold text-[#12332D] sm:text-sm">
                        {formatTanggalID(r.tanggal)}
                      </span>
                      <JenisBadge jenis={r.jenis_kunjungan} />
                    </div>
                    {rujuk ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#FDECEE] px-2 py-0.5 text-[13px] font-bold text-[#B4233D] sm:text-[11px]">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
                        <span>Dirujuk</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#E7F5F1] px-2 py-0.5 text-[13px] font-bold text-[#0D6B5F] sm:text-[11px]">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
                        <span>Tidak Dirujuk</span>
                      </span>
                    )}
                  </div>

                  {/* Pengukuran & Lab */}
                  <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 text-[13px] sm:grid-cols-3 sm:text-xs">
                    <div>
                      <span className="text-[#546B66]">BB</span>
                      <p className="font-mono font-bold text-[#12332D]">
                        {r.bb ? `${r.bb} kg` : "-"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#546B66]">TB</span>
                      <p className="font-mono font-bold text-[#12332D]">
                        {r.tb ? `${r.tb} cm` : "-"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#546B66]">IMT</span>
                      <p
                        className={`font-mono font-bold ${
                          imtCalc.isTinggi ? "text-[#B4233D]" : "text-[#12332D]"
                        }`}
                      >
                        {imtValue !== null && imtValue !== "" ? imtValue : "-"}
                        {imtKategori && imtKategori !== "-" ? (
                          <span className="ml-1 font-sans font-semibold">
                            ({imtKategori})
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#546B66]">Lingkar Perut</span>
                      <p className="font-mono font-bold text-[#12332D]">
                        {r.lingkar_perut ? `${r.lingkar_perut} cm` : "-"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#546B66]">LiLA</span>
                      <p className="font-mono font-bold text-[#12332D]">
                        {r.lila ? `${r.lila} cm` : "-"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#546B66]">Tekanan Darah</span>
                      <p
                        className={`font-mono font-bold ${
                          td.isTinggi ? "text-[#B4233D]" : "text-[#12332D]"
                        }`}
                      >
                        {hasTd ? `${r.sistol || "-"}/${r.diastol || "-"}` : "-"}
                        {hasTd && (r.label_td || td.label !== "-") ? (
                          <span className="ml-1 font-sans font-semibold">
                            ({r.label_td || td.label})
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#546B66]">Gula Darah (GDS)</span>
                      <p
                        className={`font-mono font-bold ${
                          gds.isTinggi ? "text-[#B4233D]" : "text-[#12332D]"
                        }`}
                      >
                        {r.gds ? `${r.gds} mg/dL` : "-"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#546B66]">Kolesterol</span>
                      <p
                        className={`font-mono font-bold ${
                          kol.isTinggi ? "text-[#B4233D]" : "text-[#12332D]"
                        }`}
                      >
                        {r.kolesterol ? `${r.kolesterol} mg/dL` : "-"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#546B66]">Asam Urat</span>
                      <p
                        className={`font-mono font-bold ${
                          au.isTinggi ? "text-[#B4233D]" : "text-[#12332D]"
                        }`}
                      >
                        {r.asam_urat ? `${r.asam_urat} mg/dL` : "-"}
                      </p>
                    </div>
                  </div>

                  {/* Keluhan, Penilaian, Alasan Rujuk, Kesepakatan */}
                  <div className="mt-2.5 space-y-1 border-t border-[#EFEAE0] pt-2 text-[13px] text-[#162E2A] sm:text-xs">
                    <p className="break-words">
                      <span className="font-bold text-[#3D5550]">Keluhan:</span>{" "}
                      {String(r.keluhan || "").trim() || "-"}
                    </p>
                    <p className="break-words">
                      <span className="font-bold text-[#3D5550]">Penilaian:</span>{" "}
                      {String(r.penilaian || "").trim() || "-"}
                    </p>
                    {rujuk ? (
                      <p className="break-words text-[#9E1C2B]">
                        <span className="font-bold">Alasan Rujuk:</span>{" "}
                        {alasanRujuk || "Dirujuk ke Pustu / Puskesmas"}
                      </p>
                    ) : null}
                    <p className="break-words">
                      <span className="font-bold text-[#3D5550]">Kesepakatan:</span>{" "}
                      {String(r.kesepakatan || "").trim() || "-"}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-4 flex h-[52px] w-full items-center justify-center rounded-xl bg-[#0F766E] text-[16px] font-bold text-white transition-colors hover:bg-[#0B5D56] sm:h-11 sm:text-sm"
        >
          Tutup
        </button>
      </div>
    </div>
  );
}
