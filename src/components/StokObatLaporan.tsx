import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { StokBatch } from "../types";
import {
  formatTanggalID,
  groupStokByObat,
  NAMA_BULAN,
  toNumber,
} from "../utils/format";

interface StokObatLaporanProps {
  rows: StokBatch[];
  bulan: number;
  tahun: number;
}

function getBatchPakai(batch: StokBatch): number {
  return toNumber(batch.pakai);
}

function getBatchSisa(batch: StokBatch): number {
  return toNumber(batch.sisa_fisik);
}

function formatTanggalCetakHariIni(): string {
  const now = new Date();
  const day = now.getDate();
  const month = NAMA_BULAN[now.getMonth()] ?? "";
  const year = now.getFullYear();
  return `${day} ${month} ${year}`;
}

export function StokObatLaporan({
  rows,
  bulan,
  tahun,
}: StokObatLaporanProps) {
  const [mobileSearch, setMobileSearch] = useState("");
  const savedRows = useMemo(() => rows.filter((r) => !r.isNew), [rows]);
  const groups = useMemo(() => groupStokByObat(savedRows), [savedRows]);

  const filteredMobileGroups = useMemo(() => {
    const q = mobileSearch.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.nama_obat.toLowerCase().includes(q) ||
        g.satuan.toLowerCase().includes(q) ||
        g.batches.some((b) => String(b.no_batch || "").toLowerCase().includes(q))
    );
  }, [groups, mobileSearch]);

  const summary = useMemo(() => {
    let totalBatch = 0;
    let stokHabis = 0;
    let hampirEd = 0;
    let sudahEd = 0;
    let totalPakai = 0;
    let totalSisa = 0;

    for (const g of groups) {
      if (g.isStokHabis) stokHabis += 1;
      for (const b of g.batches) {
        totalBatch += 1;
        if (b.ed_level === "hampir_ed") hampirEd += 1;
        if (b.ed_level === "sudah_ed") sudahEd += 1;
        totalPakai += getBatchPakai(b);
        totalSisa += getBatchSisa(b);
      }
    }

    return {
      jumlahJenis: groups.length,
      totalBatch,
      stokHabis,
      hampirEd,
      sudahEd,
      totalPakai,
      totalSisa,
    };
  }, [groups]);

  const periodeLabel = `${NAMA_BULAN[bulan - 1] ?? bulan} ${tahun}`;
  const tanggalCetak = formatTanggalCetakHariIni();

  return (
    <div className="laporan-stok-area box-border w-full max-w-full min-w-0 space-y-2 sm:rounded-2xl sm:border sm:border-[#E5DDD0] sm:bg-white sm:p-4 lg:space-y-0 lg:p-6 print:space-y-0 print:rounded-none print:border-0 print:bg-white print:p-0">
      {/* Kop Laporan Ringkas (khusus layar HP / tablet < lg) */}
      <header className="box-border w-full max-w-full min-w-0 rounded-2xl border border-[#C6E0DA] bg-white px-3 py-2.5 lg:hidden print:hidden">
        <h2 className="break-words text-base font-bold tracking-tight text-[#12332D]">
          Laporan Stok Obat
        </h2>
        <p className="mt-0.5 break-words text-xs text-[#4A635E]">
          Pustu Plosokerep · Periode <strong>{periodeLabel}</strong>
        </p>
        <p className="break-words text-[11px] text-[#647B76]">
          Posyandu ILP · FEFO · Cetak {tanggalCetak}
        </p>
      </header>

      {/* Ringkasan Ringkas 4 Kolom di Atas Daftar (< lg, disembunyikan di cetak) */}
      <div className="grid grid-cols-4 gap-1.5 lg:hidden print:hidden">
        <div className="rounded-xl border border-[#E5DDD0] bg-white px-2 py-2 text-center">
          <p className="truncate text-[10px] font-medium leading-tight text-[#546B66] sm:text-[11px]">
            Jenis Obat
          </p>
          <p className="mt-0.5 font-mono text-lg font-bold leading-tight text-[#12332D] tabular-nums">
            {summary.jumlahJenis}
          </p>
        </div>
        <div className="rounded-xl border border-[#BBE2D8] bg-[#F2FBF8] px-2 py-2 text-center">
          <p className="truncate text-[10px] font-medium leading-tight text-[#0A5A50] sm:text-[11px]">
            Total Pakai
          </p>
          <p className="mt-0.5 font-mono text-lg font-bold leading-tight text-[#0D7A6E] tabular-nums">
            {summary.totalPakai}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5DDD0] bg-white px-2 py-2 text-center">
          <p className="truncate text-[10px] font-medium leading-tight text-[#546B66] sm:text-[11px]">
            Total Sisa
          </p>
          <p className="mt-0.5 font-mono text-lg font-bold leading-tight text-[#0D7A6E] tabular-nums">
            {summary.totalSisa}
          </p>
        </div>
        <div
          className={`rounded-xl border px-2 py-2 text-center ${
            summary.hampirEd + summary.sudahEd > 0
              ? "border-[#F2C9D0] bg-[#FFF8F8]"
              : "border-[#E5DDD0] bg-white"
          }`}
        >
          <p
            className={`truncate text-[10px] font-medium leading-tight sm:text-[11px] ${
              summary.hampirEd + summary.sudahEd > 0
                ? "text-[#8C2035]"
                : "text-[#546B66]"
            }`}
          >
            Hampir/ED
          </p>
          <p
            className={`mt-0.5 font-mono text-lg font-bold leading-tight tabular-nums ${
              summary.hampirEd + summary.sudahEd > 0
                ? "text-[#B4233D]"
                : "text-[#12332D]"
            }`}
          >
            {summary.hampirEd + summary.sudahEd}
          </p>
        </div>
      </div>

      {/* Kop Laporan Lengkap (desktop lg+ & cetak/PDF) */}
      <header className="laporan-kop hidden overflow-hidden rounded-xl border border-[#C6E0DA] lg:block print:block print:rounded-none print:border-[#0D7A6E]/40">
        <div className="flex flex-col justify-between gap-2 bg-[#0D7A6E] px-5 py-3.5 text-white sm:flex-row sm:items-center print:flex-row print:items-center">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight sm:text-xl print:text-[14pt]">
              LAPORAN STOK OBAT PUSTU PLOSOKEREP
            </h2>
            <p className="mt-0.5 text-sm font-medium text-[#E0F5F0] print:text-[10pt]">
              Periode: {periodeLabel}
            </p>
          </div>
          <div className="text-left text-xs text-[#E0F5F0] sm:text-right print:text-right print:text-[9pt]">
            <p className="font-semibold">Posyandu ILP · Metode FEFO</p>
            <p>Tanggal cetak: {tanggalCetak}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F0C2D3] bg-[#FCE8EF] px-5 py-1.5 text-[11px] font-medium text-[#8C264C] print:text-[8.5pt]">
          <span>Puskesmas Pembantu Plosokerep</span>
          <span>Wilayah Kerja POS-1 s.d. POS-4</span>
        </div>
      </header>

      {/* Daftar Baris Ringkas Khusus HP (< sm, disembunyikan saat cetak) */}
      <div className="box-border w-full max-w-full min-w-0 sm:hidden print:hidden">
        {/* Kotak cari nama obat lengket saat scroll */}
        <div className="sticky top-16 z-10 box-border w-full max-w-full min-w-0 border-b border-[#E5DDD0] bg-[#FAF7F2]/95 py-2 backdrop-blur-xs">
          <div className="relative w-full max-w-full min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7E79]" />
            <input
              type="search"
              value={mobileSearch}
              onChange={(e) => setMobileSearch(e.target.value)}
              placeholder="Cari nama obat atau no. batch..."
              aria-label="Cari nama obat di laporan"
              className="box-border h-10 w-full max-w-full min-w-0 rounded-xl border border-[#D8D0C2] bg-white pl-9 pr-3 text-sm text-[#162E2A] placeholder:text-[#8A948F] focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
            />
          </div>
        </div>

        <div className="mt-2 box-border w-full max-w-full min-w-0 overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white">
          {filteredMobileGroups.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-[#546B66]">
              {groups.length === 0
                ? `Belum ada data stok obat untuk periode ${periodeLabel}.`
                : "Tidak ada obat yang cocok dengan pencarian."}
            </p>
          ) : (
            <ul className="w-full max-w-full divide-y divide-[#EDE6DA]">
              {filteredMobileGroups.flatMap((group, groupIdx) =>
                group.batches.map((batch, batchIdx) => {
                  const isHabis =
                    toNumber(batch.sisa_fisik) <= 0 && group.isStokHabis;
                  const isMenipis = !group.isStokHabis && group.isStokMenipis;
                  const isSudahEd = batch.ed_level === "sudah_ed";
                  const isHampirEd = batch.ed_level === "hampir_ed";
                  const pakaiNum = toNumber(batch.pakai);
                  const hasPakai =
                    batch.pakai !== null &&
                    batch.pakai !== undefined &&
                    batch.pakai !== "";
                  const hasSisa =
                    batch.sisa_fisik !== null &&
                    batch.sisa_fisik !== undefined &&
                    batch.sisa_fisik !== "";
                  const sisaNum = toNumber(batch.sisa_fisik);
                  const batchLabel = batch.no_batch || "-";
                  const edLabel = batch.tanggal_ed
                    ? formatTanggalID(batch.tanggal_ed)
                    : "-";

                  return (
                    <li
                      key={batch.id_batch || `${group.key}-${batchIdx}`}
                      className={`box-border flex w-full max-w-full min-w-0 items-start justify-between gap-2.5 px-3 py-2.5 ${
                        groupIdx % 2 === 1 ? "bg-[#FAF7F2]/65" : "bg-white"
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2">
                        <span className="mt-0.5 w-5 shrink-0 font-mono text-[11px] text-[#8A948F] tabular-nums">
                          {batchIdx === 0 ? `${groupIdx + 1}.` : ""}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <p className="min-w-0 break-words text-sm font-bold leading-snug text-[#12332D]">
                              {group.nama_obat}
                            </p>
                            {batchIdx === 0 && isHabis ? (
                              <span className="inline-flex shrink-0 items-center rounded bg-[#FDECEE] px-1.5 py-0.5 text-[10px] font-semibold text-[#B4233D]">
                                Stok Habis
                              </span>
                            ) : batchIdx === 0 && isMenipis ? (
                              <span className="inline-flex shrink-0 items-center rounded bg-[#FEF6E0] px-1.5 py-0.5 text-[10px] font-semibold text-[#9A6200]">
                                Stok Menipis
                              </span>
                            ) : null}
                            {isSudahEd ? (
                              <span className="inline-flex shrink-0 items-center rounded bg-[#7A1020] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                Sudah ED
                              </span>
                            ) : isHampirEd ? (
                              <span className="inline-flex shrink-0 items-center rounded bg-[#FCE8EF] px-1.5 py-0.5 text-[10px] font-semibold text-[#B4233D]">
                                Hampir ED
                              </span>
                            ) : null}
                          </div>

                          <p className="mt-0.5 truncate text-[11px] text-[#647B76]">
                            {group.satuan || "-"} · Batch {batchLabel} · ED{" "}
                            <span
                              className={
                                isSudahEd || isHampirEd
                                  ? "font-semibold text-[#9E1C2B]"
                                  : ""
                              }
                            >
                              {edLabel}
                            </span>
                          </p>

                          <p className="mt-0.5 text-[11px] text-[#546B66] tabular-nums">
                            Awal {toNumber(batch.awal)} · Masuk{" "}
                            {toNumber(batch.masuk)} · Pakai{" "}
                            <span
                              className={
                                hasPakai && pakaiNum > 0
                                  ? "font-bold text-[#0D7A6E]"
                                  : "font-medium"
                              }
                            >
                              {hasPakai ? pakaiNum : "-"}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-[10px] leading-none text-[#647B76]">
                          Sisa
                        </p>
                        <p
                          className={`mt-0.5 font-mono text-xl font-bold leading-tight tabular-nums ${
                            hasSisa && sisaNum <= 0
                              ? "text-[#B4233D]"
                              : "text-[#0D7A6E]"
                          }`}
                        >
                          {hasSisa ? sisaNum : "-"}
                        </p>
                      </div>
                    </li>
                  );
                })
              )}
            </ul>
          )}
        </div>
      </div>

      {/* Tabel Laporan (sm ke atas & cetak/PDF) */}
      <div className="mt-4 hidden overflow-x-auto sm:block print:mt-3 print:block print:overflow-visible">
        <table className="laporan-table w-full border-collapse text-[#162E2A] print:table-fixed">
          <thead>
            <tr className="bg-[#EDF6F4] text-[#0E3F37]">
              <th className="w-[34px] border border-[#BFD5D0] px-1.5 py-2 text-center font-bold print:w-[4.21%] print:px-0.5 print:py-1.5">
                No
              </th>
              <th className="min-w-[170px] border border-[#BFD5D0] px-2 py-2 text-left font-bold print:min-w-0 print:w-[27.37%] print:px-1.5 print:py-1.5">
                Nama Sediaan
              </th>
              <th className="w-[62px] border border-[#BFD5D0] px-1.5 py-2 text-center font-bold print:w-[7.89%] print:px-0.5 print:py-1.5">
                Satuan
              </th>
              <th className="w-[96px] border border-[#BFD5D0] px-1.5 py-2 text-center font-bold print:w-[10.53%] print:px-0.5 print:py-1.5">
                No Batch
              </th>
              <th className="w-[92px] border border-[#BFD5D0] px-1.5 py-2 text-center font-bold print:w-[10.53%] print:px-0.5 print:py-1.5">
                Tanggal ED
              </th>
              <th className="w-[54px] border border-[#BFD5D0] px-1.5 py-2 text-right font-bold print:w-[6.32%] print:px-1 print:py-1.5">
                Awal
              </th>
              <th className="w-[54px] border border-[#BFD5D0] px-1.5 py-2 text-right font-bold print:w-[6.32%] print:px-1 print:py-1.5">
                Masuk
              </th>
              <th className="w-[70px] border border-[#BFD5D0] bg-[#DCEEE9] px-1.5 py-2 text-right font-bold text-[#0A5A50] print:w-[6.32%] print:px-1 print:py-1.5">
                Pakai
              </th>
              <th className="w-[58px] border border-[#BFD5D0] px-1.5 py-2 text-right font-bold print:w-[7.37%] print:px-1 print:py-1.5">
                Kembali
              </th>
              <th className="w-[62px] border border-[#BFD5D0] px-1.5 py-2 text-right font-bold print:w-[7.37%] print:px-1 print:py-1.5">
                ED Keluar
              </th>
              <th className="w-[70px] border border-[#BFD5D0] bg-[#FCE8EF] px-1.5 py-2 text-right font-bold text-[#8C264C] print:w-[5.77%] print:px-1 print:py-1.5">
                Sisa
              </th>
              <th className="min-w-[100px] border border-[#BFD5D0] px-2 py-2 text-left font-bold print:hidden">
                Keterangan
              </th>
            </tr>
          </thead>

          {groups.length === 0 ? (
            <tbody>
              <tr>
                <td
                  colSpan={12}
                  className="border border-[#D7DDD9] px-4 py-8 text-center text-sm text-[#546B66]"
                >
                  Belum ada data stok obat untuk periode {periodeLabel}.
                </td>
              </tr>
            </tbody>
          ) : (
            groups.map((group, groupIdx) => {
              const hasMultiple = group.batches.length >= 2;
              const subtotalPakai = group.batches.reduce(
                (sum, b) => sum + getBatchPakai(b),
                0
              );
              const subtotalSisa = group.batches.reduce(
                (sum, b) => sum + getBatchSisa(b),
                0
              );

              return (
                <tbody key={group.key} className="laporan-group">
                  {group.batches.map((batch, batchIdx) => {
                    const isEdFlag =
                      batch.ed_level === "hampir_ed" ||
                      batch.ed_level === "sudah_ed";
                    const pakaiVal =
                      batch.pakai === null ||
                      batch.pakai === undefined ||
                      batch.pakai === ""
                        ? "-"
                        : toNumber(batch.pakai);
                    const sisaVal =
                      batch.sisa_fisik === null ||
                      batch.sisa_fisik === undefined ||
                      batch.sisa_fisik === ""
                        ? "-"
                        : toNumber(batch.sisa_fisik);

                    return (
                      <tr
                        key={batch.id_batch || `${group.key}-${batchIdx}`}
                        className={
                          groupIdx % 2 === 1 ? "bg-[#FCFBF8]" : "bg-white"
                        }
                      >
                        {batchIdx === 0 ? (
                          <td
                            rowSpan={group.batches.length}
                            className="border border-[#D5DDD9] px-1.5 py-1 text-center align-top font-mono tabular-nums print:px-0.5"
                          >
                            {groupIdx + 1}
                          </td>
                        ) : null}
                        {batchIdx === 0 ? (
                          <td
                            rowSpan={group.batches.length}
                            className="border border-[#D5DDD9] px-2 py-1 text-left align-top font-medium text-[#12332D] print:px-1.5 print:break-words"
                          >
                            {group.nama_obat}
                          </td>
                        ) : null}
                        {batchIdx === 0 ? (
                          <td
                            rowSpan={group.batches.length}
                            className="border border-[#D5DDD9] px-1.5 py-1 text-center align-top text-[#4A635E] print:px-0.5"
                          >
                            {group.satuan || "-"}
                          </td>
                        ) : null}
                        <td className="border border-[#D5DDD9] px-1.5 py-1 text-center font-mono print:px-0.5 print:break-all">
                          {batch.no_batch || "-"}
                        </td>
                        <td
                          className={`border border-[#D5DDD9] px-1.5 py-1 text-center font-mono tabular-nums whitespace-nowrap print:px-0.5 ${
                            isEdFlag ? "font-bold text-[#9E1C2B]" : ""
                          }`}
                        >
                          {formatTanggalID(batch.tanggal_ed)}
                          {isEdFlag ? " *" : ""}
                        </td>
                        <td className="border border-[#D5DDD9] px-1.5 py-1 text-right font-mono tabular-nums print:px-1 print:whitespace-nowrap">
                          {toNumber(batch.awal)}
                        </td>
                        <td className="border border-[#D5DDD9] px-1.5 py-1 text-right font-mono tabular-nums print:px-1 print:whitespace-nowrap">
                          {toNumber(batch.masuk)}
                        </td>
                        <td className="border border-[#D5DDD9] bg-[#F5FBF9] px-1.5 py-1 text-right font-mono font-semibold tabular-nums text-[#0A5A50] print:px-1 print:whitespace-nowrap">
                          {pakaiVal}
                        </td>
                        <td className="border border-[#D5DDD9] px-1.5 py-1 text-right font-mono tabular-nums print:px-1 print:whitespace-nowrap">
                          {toNumber(batch.kembali)}
                        </td>
                        <td className="border border-[#D5DDD9] px-1.5 py-1 text-right font-mono tabular-nums print:px-1 print:whitespace-nowrap">
                          {toNumber(batch.jml_ed_keluar)}
                        </td>
                        <td className="border border-[#D5DDD9] bg-[#FFF7FA] px-1.5 py-1 text-right font-mono font-semibold tabular-nums text-[#8C264C] print:px-1 print:whitespace-nowrap">
                          {sisaVal}
                        </td>
                        <td className="border border-[#D5DDD9] px-2 py-1 text-left text-[#3D5550] print:hidden">
                          {batch.keterangan || ""}
                        </td>
                      </tr>
                    );
                  })}

                  {hasMultiple ? (
                    <tr className="bg-[#F3EFE6] font-semibold text-[#12332D]">
                      <td
                        colSpan={7}
                        className="border border-[#C9D2CE] px-2 py-1 text-right print:px-1.5"
                      >
                        Subtotal {group.nama_obat} ({group.batches.length} batch)
                      </td>
                      <td className="border border-[#C9D2CE] bg-[#E2F2EE] px-1.5 py-1 text-right font-mono font-semibold tabular-nums text-[#0A5A50] print:px-1 print:whitespace-nowrap">
                        {subtotalPakai}
                      </td>
                      <td
                        colSpan={2}
                        className="border border-[#C9D2CE] px-1.5 py-1"
                      />
                      <td className="border border-[#C9D2CE] bg-[#FCE8EF] px-1.5 py-1 text-right font-mono font-semibold tabular-nums text-[#8C264C] print:px-1 print:whitespace-nowrap">
                        {subtotalSisa}
                      </td>
                      <td className="border border-[#C9D2CE] px-2 py-1 print:hidden" />
                    </tr>
                  ) : null}
                </tbody>
              );
            })
          )}
        </table>
      </div>

      {/* Ringkasan, Catatan Kaki & Tanda Tangan */}
      <div className="laporan-footer mt-2 space-y-3 lg:mt-4 lg:space-y-4 print:mt-4 print:space-y-4">
        {/* Ringkasan besar di bawah tabel (disembunyikan di HP/tablet, tetap tampil di desktop & cetak/PDF) */}
        <div className="hidden grid-cols-2 gap-2 rounded-xl border border-[#D5DDD9] bg-[#FAF7F2] p-3 sm:grid-cols-4 lg:grid lg:grid-cols-7 print:grid print:grid-cols-7 print:rounded-none print:p-2.5">
          <div className="px-2 py-1">
            <p className="text-[10px] font-medium text-[#546B66]">
              Jenis Obat
            </p>
            <p className="font-mono text-base font-bold text-[#12332D] tabular-nums">
              {summary.jumlahJenis}
            </p>
          </div>
          <div className="px-2 py-1">
            <p className="text-[10px] font-medium text-[#546B66]">
              Jumlah Batch
            </p>
            <p className="font-mono text-base font-bold text-[#12332D] tabular-nums">
              {summary.totalBatch}
            </p>
          </div>
          <div className="px-2 py-1">
            <p className="text-[10px] font-medium text-[#546B66]">
              Stok Habis
            </p>
            <p className="font-mono text-base font-bold text-[#B4233D] tabular-nums">
              {summary.stokHabis}
            </p>
          </div>
          <div className="px-2 py-1">
            <p className="text-[10px] font-medium text-[#546B66]">
              Hampir ED
            </p>
            <p className="font-mono text-base font-bold text-[#B4233D] tabular-nums">
              {summary.hampirEd}
            </p>
          </div>
          <div className="px-2 py-1">
            <p className="text-[10px] font-medium text-[#546B66]">
              Sudah ED
            </p>
            <p className="font-mono text-base font-bold text-[#7A1020] tabular-nums">
              {summary.sudahEd}
            </p>
          </div>
          <div className="px-2 py-1">
            <p className="text-[10px] font-medium text-[#0A5A50]">
              Total Pakai
            </p>
            <p className="font-mono text-base font-bold text-[#0A5A50] tabular-nums">
              {summary.totalPakai}
            </p>
          </div>
          <div className="px-2 py-1">
            <p className="text-[10px] font-medium text-[#8C264C]">
              Total Sisa
            </p>
            <p className="font-mono text-base font-bold text-[#8C264C] tabular-nums">
              {summary.totalSisa}
            </p>
          </div>
        </div>

        {/* Catatan kaki (2 baris ringkas di layar HP) */}
        <div className="space-y-0.5 px-1 text-xs leading-snug text-[#546B66] lg:px-0 lg:text-[11px] lg:text-[#4A635E] print:px-0 print:text-[8.5pt]">
          <p>
            Pakai = (Awal + Masuk) − Sisa − Kembali − ED Keluar.
          </p>
          <p>
            * Hampir/sudah ED, dahulukan dipakai (FEFO) atau kembalikan ke apotik.
          </p>
        </div>

        {/* Tanda Tangan (disembunyikan di HP/tablet, hanya tampil di desktop lg+ & cetak/PDF) */}
        <div className="hidden grid-cols-2 gap-8 pt-2 text-center text-sm text-[#12332D] lg:grid print:grid print:text-[10pt]">
          <div>
            <p className="invisible text-xs print:invisible">&nbsp;</p>
            <p className="mt-0.5 font-semibold">Petugas Obat</p>
            <div className="h-16" />
            <div className="mx-auto w-48 border-b border-dotted border-[#3D5550]" />
            <p className="mt-1 whitespace-nowrap text-[11px] text-[#3D5550]">
              ( Nama Terang )
            </p>
          </div>
          <div>
            <p className="text-xs text-[#4A635E]">
              Plosokerep, {tanggalCetak}
            </p>
            <p className="mt-0.5 font-semibold">Perawat/Bidan Wilayah</p>
            <div className="h-16" />
            <div className="mx-auto w-48 border-b border-dotted border-[#3D5550]" />
            <p className="mt-1 whitespace-nowrap text-[11px] text-[#3D5550]">
              ( Nama Terang )
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
