import { formatTanggalID } from "../../utils/format";
import type {
  CakupanAntigenRow,
  ImunisasiTertinggalRow,
  KartuBantuAnakRow,
  RekapAnakResult,
} from "../../utils/posyanduLaporanAnak";

export function TabRekapAnakView({
  report,
  periodeLabel,
  posLabel,
}: {
  report: RekapAnakResult;
  periodeLabel: string;
  posLabel: string;
}) {
  const th =
    "border border-black bg-[#E6E6E6] px-2 py-2 text-center text-[11px] font-bold text-black whitespace-nowrap";
  const td =
    "border border-black px-2 py-1.5 text-center font-mono text-[11px] tabular-nums";

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-black bg-white p-3 text-center">
        <h2 className="text-sm font-extrabold uppercase text-black">
          Rekapitulasi Klaster Bayi, Balita &amp; Anak Prasekolah
        </h2>
        <p className="text-xs text-[#333]">
          {posLabel} · Kelurahan Plosokerep · Periode {periodeLabel}
        </p>
      </div>

      <div className="posyandu-print-scroll overflow-x-auto rounded-xl border border-black bg-white">
        <table className="posyandu-bw-table w-full min-w-[920px] border-collapse">
          <thead>
            <tr>
              <th className={`${th} text-left`}>Klaster / Jenis Kelamin</th>
              <th className={th}>Sasaran</th>
              <th className={th}>Ditimbang</th>
              <th className={th}>Naik BB</th>
              <th className={th}>BGM</th>
              <th className={th}>Stunting</th>
              <th className={th}>Wasting</th>
              <th className={th}>Gizi Buruk</th>
              <th className={th}>Vitamin A</th>
              <th className={th}>Obat Cacing</th>
              <th className={th}>KPSP M/My</th>
              <th className={th}>Dirujuk</th>
            </tr>
          </thead>
          <tbody>
            {[...report.rows, report.total].map((r) => {
              const isBold = r.jk === "Semua";
              return (
                <tr
                  key={r.label}
                  className={isBold ? "bg-[#F0F0F0] font-bold" : "bg-white"}
                >
                  <td className="border border-black px-2 py-1.5 text-left text-[11px] whitespace-nowrap">
                    {r.label}
                  </td>
                  <td className={td}>{r.sasaran}</td>
                  <td className={td}>{r.ditimbang}</td>
                  <td className={td}>{r.naikBB}</td>
                  <td className={td}>{r.bgm}</td>
                  <td className={td}>{r.stunting}</td>
                  <td className={td}>{r.wasting}</td>
                  <td className={td}>{r.giziBuruk}</td>
                  <td className={td}>{r.vitaminA}</td>
                  <td className={td}>{r.obatCacing}</td>
                  <td className={td}>{r.kpspMasalah}</td>
                  <td className={td}>{r.dirujuk}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-[#546B66]">
        Keterangan: BGM = BB/U Kurang atau Sangat Kurang · Stunting = PB/U atau TB/U Pendek/Sangat Pendek · Wasting = BB/PB atau BB/TB Gizi Kurang/Buruk · KPSP M/My = Meragukan atau Menyimpang.
      </p>
    </div>
  );
}

export function TabKartuBantuAnakView({
  rows,
  periodeLabel,
  posLabel,
}: {
  rows: KartuBantuAnakRow[];
  periodeLabel: string;
  posLabel: string;
}) {
  const th =
    "border border-black bg-[#E6E6E6] px-2 py-1.5 text-center text-[10px] font-bold text-black whitespace-nowrap";
  const td = "border border-black px-1.5 py-1 text-center text-[10px]";

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-black bg-white p-3 text-center">
        <h2 className="text-sm font-extrabold uppercase text-black">
          Kartu Bantu Pemeriksaan Bayi, Balita &amp; Apras ({rows.length} kunjungan)
        </h2>
        <p className="text-xs text-[#333]">
          {posLabel} · Kelurahan Plosokerep · Periode {periodeLabel}
        </p>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-[#E5DDD0] bg-white px-4 py-8 text-center text-sm text-[#546B66]">
          Belum ada kunjungan klaster Bayi, Balita, atau Apras pada periode ini.
        </div>
      ) : (
        <div className="posyandu-print-scroll overflow-x-auto rounded-xl border border-black bg-white">
          <table className="posyandu-bw-table w-full min-w-[1380px] border-collapse">
            <thead>
              <tr>
                <th className={th}>No</th>
                <th className={th}>Tanggal</th>
                <th className={`${th} min-w-[150px] text-left`}>Nama Anak</th>
                <th className={th}>JK</th>
                <th className={th}>Umur</th>
                <th className={th}>Klaster</th>
                <th className={th}>BB (kg)</th>
                <th className={th}>PB/TB (cm)</th>
                <th className={th}>LK / LiLA</th>
                <th className={th}>BB/U</th>
                <th className={th}>PB/TB-U</th>
                <th className={th}>BB/PB-TB</th>
                <th className={th}>Naik BB</th>
                <th className={th}>ASI/MPASI</th>
                <th className={th}>Vit A</th>
                <th className={th}>Cacing</th>
                <th className={th}>KPSP</th>
                <th className={th}>TBC</th>
                <th className={`${th} text-left`}>Diagnosis</th>
                <th className={th}>Rujuk</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.key} className="bg-white">
                  <td className={td}>{i + 1}</td>
                  <td className={`${td} whitespace-nowrap`}>{formatTanggalID(r.tanggal)}</td>
                  <td className="border border-black px-2 py-1 text-left text-[10px] font-semibold">
                    {r.nama}
                  </td>
                  <td className={td}>{r.jk}</td>
                  <td className={`${td} whitespace-nowrap`}>{r.umurLabel}</td>
                  <td className={td}>{r.klaster}</td>
                  <td className={`${td} font-mono`}>{r.bb}</td>
                  <td className={`${td} font-mono whitespace-nowrap`}>
                    {r.pbTb} ({r.posisiUkur})
                  </td>
                  <td className={`${td} font-mono whitespace-nowrap`}>
                    {r.lk} / {r.lila}
                  </td>
                  <td className={td}>{r.bbU}</td>
                  <td className={td}>{r.tbU}</td>
                  <td className={td}>{r.bbTb}</td>
                  <td className={td}>{r.naikBB}</td>
                  <td className={td}>{r.asiMpasi}</td>
                  <td className={td}>{r.vitA}</td>
                  <td className={td}>{r.obatCacing}</td>
                  <td className={td}>{r.kpsp}</td>
                  <td className={td}>{r.tbc}</td>
                  <td className="border border-black px-2 py-1 text-left text-[10px]">
                    {r.diagnosis}
                  </td>
                  <td className={td}>{r.rujuk}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function TabImunisasiTertinggalView({
  rows,
  periodeLabel,
  posLabel,
}: {
  rows: ImunisasiTertinggalRow[];
  periodeLabel: string;
  posLabel: string;
}) {
  const th =
    "border border-black bg-[#E6E6E6] px-2.5 py-2 text-left text-[11px] font-bold text-black whitespace-nowrap";
  const td = "border border-black px-2.5 py-1.5 text-[11px]";

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-black bg-white p-3 text-center">
        <h2 className="text-sm font-extrabold uppercase text-black">
          Daftar Imunisasi Tertinggal ({rows.length} anak)
        </h2>
        <p className="text-xs text-[#333]">
          {posLabel} · Kelurahan Plosokerep · Per Akhir {periodeLabel} (diurutkan per RT/RW)
        </p>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-[#CBE5DF] bg-[#F2FBF8] px-4 py-8 text-center text-sm font-medium text-[#0D6B5F]">
          Tidak ada anak dengan imunisasi terlambat pada periode ini.
        </div>
      ) : (
        <div className="posyandu-print-scroll overflow-x-auto rounded-xl border border-black bg-white">
          <table className="posyandu-bw-table w-full min-w-[820px] border-collapse">
            <thead>
              <tr>
                <th className={`${th} text-center`}>No</th>
                <th className={`${th} min-w-[160px]`}>Nama Anak</th>
                <th className={th}>Umur</th>
                <th className={th}>Klaster</th>
                <th className={th}>RT/RW</th>
                <th className={th}>No HP Orang Tua</th>
                <th className={`${th} min-w-[240px]`}>Antigen Terlambat</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id_sasaran} className="bg-[#FFF8F8]">
                  <td className={`${td} text-center`}>{i + 1}</td>
                  <td className={`${td} font-semibold text-[#12332D]`}>{r.nama}</td>
                  <td className={`${td} whitespace-nowrap`}>{r.umurLabel}</td>
                  <td className={td}>{r.klaster}</td>
                  <td className={`${td} whitespace-nowrap`}>{r.rt_rw || "-"}</td>
                  <td className={`${td} font-mono whitespace-nowrap`}>{r.no_hp || "-"}</td>
                  <td className={`${td} font-semibold text-[#B4233D]`}>
                    {r.antigenKurang.join(", ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function TabCakupanAntigenView({
  rows,
  periodeLabel,
  posLabel,
}: {
  rows: CakupanAntigenRow[];
  periodeLabel: string;
  posLabel: string;
}) {
  const th =
    "border border-black bg-[#E6E6E6] px-2.5 py-2 text-center text-[11px] font-bold text-black whitespace-nowrap";
  const td =
    "border border-black px-2.5 py-1.5 text-center font-mono text-[11px] tabular-nums";

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-black bg-white p-3 text-center">
        <h2 className="text-sm font-extrabold uppercase text-black">
          Cakupan Imunisasi per Antigen
        </h2>
        <p className="text-xs text-[#333]">
          {posLabel} · Kelurahan Plosokerep · Per Akhir {periodeLabel}
        </p>
      </div>

      <div className="posyandu-print-scroll overflow-x-auto rounded-xl border border-black bg-white">
        <table className="posyandu-bw-table w-full min-w-[640px] border-collapse">
          <thead>
            <tr>
              <th className={`${th} text-left`}>Antigen</th>
              <th className={th}>Jadwal</th>
              <th className={th}>Sasaran Umur</th>
              <th className={th}>Sudah Menerima</th>
              <th className={th}>Belum</th>
              <th className={th}>Cakupan (%)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.antigen} className="bg-white">
                <td className="border border-black px-2.5 py-1.5 text-left text-[11px] font-semibold">
                  {r.antigen}
                </td>
                <td className="border border-black px-2.5 py-1.5 text-center text-[11px] whitespace-nowrap">
                  {r.jadwalLabel}
                </td>
                <td className={td}>{r.sasaran}</td>
                <td className={td}>{r.sudah}</td>
                <td className={td}>{r.belum}</td>
                <td className={`${td} font-bold`}>
                  {r.persen.toFixed(1).replace(".", ",")}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-[#546B66]">
        Sasaran umur dihitung dari jumlah anak aktif yang umurnya per akhir {periodeLabel} telah mencapai atau melewati usia jadwal antigen.
      </p>
    </div>
  );
}
