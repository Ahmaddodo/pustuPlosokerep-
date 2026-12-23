import { useMemo } from "react";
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
  const savedRows = useMemo(() => rows.filter((r) => !r.isNew), [rows]);
  const groups = useMemo(() => groupStokByObat(savedRows), [savedRows]);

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
    <div className="laporan-stok-area rounded-2xl border border-[#E5DDD0] bg-white p-4 sm:p-6 print:rounded-none print:border-0 print:p-0">
      {/* Kop Laporan */}
      <header className="laporan-kop overflow-hidden rounded-xl border border-[#C6E0DA] print:rounded-none print:border-[#0D7A6E]/40">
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

      {/* Tabel Laporan */}
      <div className="mt-4 overflow-x-auto print:mt-3 print:overflow-visible">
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
      <div className="laporan-footer mt-4 space-y-4">
        {/* Ringkasan */}
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#D5DDD9] bg-[#FAF7F2] p-3 sm:grid-cols-4 lg:grid-cols-7 print:grid-cols-7 print:rounded-none print:p-2.5">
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

        {/* Catatan kaki */}
        <div className="space-y-0.5 text-[11px] leading-snug text-[#4A635E] print:text-[8.5pt]">
          <p>
            Pakai dihitung dari sisa fisik: (Awal + Masuk) - Sisa - Kembali -
            ED Keluar.
          </p>
          <p>
            * Hampir/sudah ED, dahulukan dipakai atau kembalikan ke apotik.
          </p>
        </div>

        {/* Tanda Tangan */}
        <div className="grid grid-cols-2 gap-8 pt-2 text-center text-sm text-[#12332D] print:text-[10pt]">
          <div className="space-y-1">
            <p className="invisible print:invisible">&nbsp;</p>
            <p className="font-semibold">Petugas Obat</p>
            <div className="h-16" />
            <p className="font-mono text-xs text-[#3D5550]">
              ( ........................................ )
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-[#4A635E]">
              Plosokerep, {tanggalCetak}
            </p>
            <p className="font-semibold">Perawat/Bidan Wilayah</p>
            <div className="h-16" />
            <p className="font-mono text-xs text-[#3D5550]">
              ( ........................................ )
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
