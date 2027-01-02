import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { updateStatusRujukanApi } from "../../posyanduApi";
import type {
  PosyanduAuthSession,
  StatusRujukan,
} from "../../posyanduTypes";
import { formatTanggalID } from "../../utils/format";
import {
  formatCountAndPct,
  isStatusRujukanSelesai,
  STATUS_RUJUKAN_OPTIONS,
  type Cakupan5Cell,
  type CakupanSasaran5PosResult,
  type LansiaSkilasAksResult,
  type RujukanReportResult,
  type RujukanReportRow,
  type SkriningPtmResult,
  type TidakHadirTabResult,
} from "../../utils/posyanduLaporanTambahan";

function getPosHeaderLabel(posyandu: number): string {
  return posyandu === 0
    ? "Semua Posyandu ILP (1–4)"
    : `Posyandu ILP ${posyandu}`;
}

function ReportHeader({
  title,
  posLabel,
  periodeLabel,
}: {
  title: string;
  posLabel: string;
  periodeLabel: string;
}) {
  return (
    <header className="border-2 border-black px-3 py-2.5 text-center">
      <h2 className="text-sm font-extrabold tracking-wide uppercase sm:text-base">
        {title}
      </h2>
      <p className="mt-0.5 text-xs font-semibold sm:text-sm">
        {posLabel} · Kelurahan Plosokerep · Klaster Dewasa &amp; Lansia · Periode:{" "}
        {periodeLabel}
      </p>
    </header>
  );
}

// =========================================================================
// 1. TAB RUJUKAN & TINDAK LANJUT
// =========================================================================

interface TabRujukanViewProps {
  auth: PosyanduAuthSession;
  report: RujukanReportResult;
  posyandu: number;
  periodeLabel: string;
  onRowUpdated: (
    rowKey: string,
    statusRujukan: StatusRujukan,
    tanggalTL: string
  ) => void;
  onToast: (type: "success" | "error", text: string) => void;
}

function RujukanEditableRow({
  auth,
  row,
  index,
  onRowUpdated,
  onToast,
}: {
  auth: PosyanduAuthSession;
  row: RujukanReportRow;
  index: number;
  onRowUpdated: (
    rowKey: string,
    statusRujukan: StatusRujukan,
    tanggalTL: string
  ) => void;
  onToast: (type: "success" | "error", text: string) => void;
}) {
  const [status, setStatus] = useState<StatusRujukan>(row.status_rujukan);
  const [tglTL, setTglTL] = useState<string>(row.tanggal_tindak_lanjut);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setStatus(row.status_rujukan);
    setTglTL(row.tanggal_tindak_lanjut);
  }, [row.status_rujukan, row.tanggal_tindak_lanjut]);

  const isBelum = !isStatusRujukanSelesai(status);
  const isDirty =
    status !== row.status_rujukan || tglTL !== row.tanggal_tindak_lanjut;

  const handleSave = async () => {
    if (saving) return;
    if (!row.id_kunjungan) {
      onToast("error", "ID kunjungan tidak ditemukan pada baris rujukan ini.");
      return;
    }
    setSaving(true);
    try {
      const tanggalTL = status === "Belum ke Faskes" ? "" : tglTL;
      await updateStatusRujukanApi(auth, {
        id_kunjungan: row.id_kunjungan,
        status_rujukan: status,
        tanggal_tindak_lanjut: tanggalTL,
      });
      onRowUpdated(row.key, status, tanggalTL);
      onToast("success", "Status tindak lanjut tersimpan");
    } catch (err) {
      onToast(
        "error",
        err instanceof Error
          ? err.message
          : "Gagal menyimpan status tindak lanjut rujukan."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <tr className={isBelum ? "bg-[#FEF9E7]" : "bg-white"}>
      <td className="w-10 min-w-[40px] border border-black px-2 py-1.5 text-center">
        {index + 1}
      </td>
      <td className="min-w-[160px] border border-black px-2.5 py-1.5 text-left font-semibold break-words">
        {row.nama}
      </td>
      <td className="min-w-[150px] border border-black px-2.5 py-1.5 text-center font-mono whitespace-nowrap tabular-nums">
        {row.nik || "-"}
      </td>
      <td className="min-w-[125px] border border-black px-2 py-1.5 text-center whitespace-nowrap">
        {row.umurLabel || `${row.umur ?? "-"} th`} / {row.jk || "-"} / {row.kelompok}
      </td>
      <td className="min-w-[95px] border border-black px-2 py-1.5 text-center whitespace-nowrap">
        {formatTanggalID(row.tanggal_rujuk)}
      </td>
      <td className="min-w-[110px] border border-black px-2 py-1.5 text-center whitespace-nowrap">
        {row.tujuan_rujuk}
      </td>
      <td className="min-w-[160px] border border-black px-2 py-1.5 text-left break-words">
        {row.alasan_diagnosis}
      </td>
      <td className="min-w-[165px] border border-black px-2 py-1.5 text-center">
        <span className="hidden font-bold print:inline">{status}</span>
        <select
          aria-label={`Status tindak lanjut ${row.nama}`}
          value={status}
          onChange={(e) => {
            const next = e.target.value as StatusRujukan;
            setStatus(next);
            if (next === "Belum ke Faskes") setTglTL("");
          }}
          className="h-9 min-w-[148px] rounded-lg border border-black/40 bg-white px-2 text-xs font-semibold text-black print:hidden"
        >
          {STATUS_RUJUKAN_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      </td>
      <td className="min-w-[140px] border border-black px-2 py-1.5 text-center">
        <span className="hidden print:inline">
          {tglTL ? formatTanggalID(tglTL) : "-"}
        </span>
        <input
          type="date"
          aria-label={`Tanggal tindak lanjut ${row.nama}`}
          value={tglTL}
          disabled={status === "Belum ke Faskes"}
          onChange={(e) => setTglTL(e.target.value)}
          className="h-9 rounded-lg border border-black/40 bg-white px-2 text-xs text-black disabled:bg-black/5 disabled:text-black/40 print:hidden"
        />
      </td>
      <td className="min-w-[92px] border border-black px-2 py-1.5 text-center print:hidden">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving || !isDirty}
          className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-[#0F766E] px-2.5 text-xs font-bold text-white hover:bg-[#0B5D56] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Save className="h-3.5 w-3.5" />
          )}
          <span>Simpan</span>
        </button>
      </td>
    </tr>
  );
}

export function TabRujukanView({
  auth,
  report,
  posyandu,
  periodeLabel,
  onRowUpdated,
  onToast,
}: TabRujukanViewProps) {
  return (
    <article className="posyandu-print-sheet box-border w-full max-w-full rounded-2xl border border-black bg-white p-3 text-black sm:p-5">
      <ReportHeader
        title="LAPORAN RUJUKAN & TINDAK LANJUT POSYANDU ILP"
        posLabel={getPosHeaderLabel(posyandu)}
        periodeLabel={periodeLabel}
      />

      <div className="mt-3 grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-black bg-[#F7F7F7] px-3 py-2 text-center">
          <p className="text-[11px] font-semibold uppercase">Total Dirujuk</p>
          <p className="mt-0.5 font-mono text-lg font-extrabold">
            {report.totalDirujuk}
          </p>
        </div>
        <div className="rounded-xl border border-black bg-[#F2FBF8] px-3 py-2 text-center">
          <p className="text-[11px] font-semibold uppercase">Sudah Tindak Lanjut</p>
          <p className="mt-0.5 font-mono text-lg font-extrabold text-[#0D6B5F] print:text-black">
            {report.sudahTindakLanjut}
          </p>
        </div>
        <div className="rounded-xl border border-black bg-[#FEF9E7] px-3 py-2 text-center">
          <p className="text-[11px] font-semibold uppercase">Belum Tindak Lanjut</p>
          <p className="mt-0.5 font-mono text-lg font-extrabold text-[#9A6200] print:text-black">
            {report.belumTindakLanjut}
          </p>
        </div>
      </div>

      <div className="mt-2 mb-1 flex items-center justify-between gap-2 text-[11px]">
        <span className="italic">
          Baris kuning menandakan pasien belum melakukan tindak lanjut ke faskes.
        </span>
        <span className="text-[#444] print:hidden">
          Geser tabel ke samping →
        </span>
      </div>

      <div className="posyandu-print-scroll w-full max-w-full overflow-x-auto overscroll-x-contain border border-black">
        <table className="posyandu-bw-table w-full min-w-[1240px] border-collapse text-xs">
          <thead className="bg-[#EBEBEB]">
            <tr>
              <th className="w-10 min-w-[40px] border border-black px-2 py-1.5 text-center font-bold">
                No
              </th>
              <th className="min-w-[160px] border border-black px-2.5 py-1.5 text-left font-bold">
                Nama Sasaran
              </th>
              <th className="min-w-[150px] border border-black px-2.5 py-1.5 text-center font-bold whitespace-nowrap">
                NIK
              </th>
              <th className="min-w-[125px] border border-black px-2 py-1.5 text-center font-bold whitespace-nowrap">
                Umur / JK / Klaster
              </th>
              <th className="min-w-[95px] border border-black px-2 py-1.5 text-center font-bold whitespace-nowrap">
                Tgl. Rujuk
              </th>
              <th className="min-w-[110px] border border-black px-2 py-1.5 text-center font-bold whitespace-nowrap">
                Tujuan Rujuk
              </th>
              <th className="min-w-[160px] border border-black px-2 py-1.5 text-left font-bold">
                Alasan Rujuk / Diagnosis
              </th>
              <th className="min-w-[165px] border border-black px-2 py-1.5 text-center font-bold">
                Status Tindak Lanjut
              </th>
              <th className="min-w-[140px] border border-black px-2 py-1.5 text-center font-bold">
                Tgl. Tindak Lanjut
              </th>
              <th className="min-w-[92px] border border-black px-2 py-1.5 text-center font-bold print:hidden">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody>
            {report.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={10}
                  className="border border-black px-3 py-6 text-center text-xs"
                >
                  Tidak ada sasaran yang dirujuk pada {periodeLabel}.
                </td>
              </tr>
            ) : (
              report.rows.map((row, idx) => (
                <RujukanEditableRow
                  key={row.key}
                  auth={auth}
                  row={row}
                  index={idx}
                  onRowUpdated={onRowUpdated}
                  onToast={onToast}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
    </article>
  );
}

// =========================================================================
// 2. TAB TIDAK HADIR
// =========================================================================

export function TabTidakHadirView({
  report,
  posyandu,
  periodeLabel,
}: {
  report: TidakHadirTabResult;
  posyandu: number;
  periodeLabel: string;
}) {
  return (
    <article className="posyandu-print-sheet box-border w-full max-w-full rounded-2xl border border-black bg-white p-3 text-black sm:p-5">
      <ReportHeader
        title="DAFTAR SASARAN TIDAK HADIR (KUNJUNGAN RUMAH)"
        posLabel={getPosHeaderLabel(posyandu)}
        periodeLabel={periodeLabel}
      />

      <div className="mt-3 grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-black bg-[#FEF9E7] px-3 py-2 text-center">
          <p className="text-[11px] font-semibold uppercase">Tidak Hadir</p>
          <p className="mt-0.5 font-mono text-lg font-extrabold">
            {report.totalTidakHadir.toLocaleString("id-ID")}
          </p>
        </div>
        <div className="rounded-xl border border-black bg-[#F7F7F7] px-3 py-2 text-center">
          <p className="text-[11px] font-semibold uppercase">Sasaran Aktif</p>
          <p className="mt-0.5 font-mono text-lg font-extrabold">
            {report.totalSasaranAktif.toLocaleString("id-ID")}
          </p>
        </div>
        <div className="rounded-xl border border-black bg-[#F2FBF8] px-3 py-2 text-center">
          <p className="text-[11px] font-semibold uppercase">Hadir Bulan Ini</p>
          <p className="mt-0.5 font-mono text-lg font-extrabold">
            {report.totalHadir.toLocaleString("id-ID")}
          </p>
        </div>
      </div>

      <div className="mt-2 mb-1 flex items-center justify-between gap-2 text-[11px]">
        <span className="italic">Diurutkan berdasarkan RT/RW lalu nama.</span>
        <span className="text-[#444] sm:hidden print:hidden">
          Geser tabel ke samping →
        </span>
      </div>

      <div className="posyandu-print-scroll max-w-full overflow-x-auto border border-black">
        <table className="posyandu-bw-table w-full min-w-[820px] border-collapse text-xs">
          <thead className="bg-[#EBEBEB]">
            <tr>
              <th className="w-10 border border-black px-2 py-1.5 text-center font-bold">
                No
              </th>
              <th className="border border-black px-2 py-1.5 text-left font-bold">
                Nama
              </th>
              <th className="border border-black px-2 py-1.5 text-center font-bold">
                NIK
              </th>
              <th className="border border-black px-2 py-1.5 text-center font-bold">
                Umur / JK / Klaster
              </th>
              <th className="border border-black px-2 py-1.5 text-left font-bold">
                Alamat
              </th>
              <th className="border border-black px-2 py-1.5 text-center font-bold">
                RT/RW
              </th>
              <th className="border border-black px-2 py-1.5 text-center font-bold">
                No. HP
              </th>
              <th className="border border-black px-2 py-1.5 text-center font-bold">
                Kunjungan Terakhir
              </th>
            </tr>
          </thead>
          <tbody>
            {report.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="border border-black px-3 py-6 text-center text-xs"
                >
                  Semua sasaran aktif telah hadir pada {periodeLabel}.
                </td>
              </tr>
            ) : (
              report.rows.map((r, idx) => (
                <tr key={r.id_sasaran || `${r.nama}-${idx}`}>
                  <td className="border border-black px-2 py-1.5 text-center">
                    {idx + 1}
                  </td>
                  <td className="border border-black px-2 py-1.5 font-semibold">
                    {r.nama}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-center font-mono whitespace-nowrap">
                    {r.nik || "-"}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-center whitespace-nowrap">
                    {r.umurLabel || `${r.umur ?? "-"} th`} / {r.jk || "-"} / {r.kelompok}
                  </td>
                  <td className="border border-black px-2 py-1.5">
                    {r.alamat || "-"}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-center whitespace-nowrap">
                    {r.rt_rw || "-"}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-center font-mono whitespace-nowrap">
                    {r.no_hp || "-"}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-center whitespace-nowrap">
                    {r.kunjungan_terakhir
                      ? formatTanggalID(r.kunjungan_terakhir)
                      : "Belum pernah"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </article>
  );
}

// =========================================================================
// 3. TAB SKRINING PTM
// =========================================================================

export function TabSkriningPtmView({
  report,
  posyandu,
  periodeLabel,
}: {
  report: SkriningPtmResult;
  posyandu: number;
  periodeLabel: string;
}) {
  return (
    <article className="posyandu-print-sheet box-border w-full max-w-full rounded-2xl border border-black bg-white p-3 text-black sm:p-5">
      <ReportHeader
        title="LAPORAN SKRINING PTM POSYANDU ILP"
        posLabel={getPosHeaderLabel(posyandu)}
        periodeLabel={periodeLabel}
      />

      <div className="mt-2 mb-1 flex items-center justify-between gap-2 text-[11px]">
        <span className="italic">
          Satu orang dihitung satu kali per bulan (memakai kunjungan terakhirnya di bulan terpilih).
        </span>
        <span className="text-[#444] sm:hidden print:hidden">
          Geser tabel ke samping →
        </span>
      </div>

      <div className="posyandu-print-scroll max-w-full overflow-x-auto border border-black">
        <table className="posyandu-bw-table w-full min-w-[760px] border-collapse text-xs">
          <thead className="bg-[#EBEBEB]">
            <tr>
              <th className="border border-black px-2 py-2 text-left font-bold">
                Klaster / Jenis Kelamin
              </th>
              <th className="border border-black px-2 py-2 text-center font-bold">
                Diperiksa
                <br />
                (Orang Unik)
              </th>
              <th className="border border-black px-2 py-2 text-center font-bold">
                Hipertensi
                <br />
                (TD ≥140/90)
              </th>
              <th className="border border-black px-2 py-2 text-center font-bold">
                Gula Darah Tinggi
                <br />
                (GDS ≥200)
              </th>
              <th className="border border-black px-2 py-2 text-center font-bold">
                Obesitas
                <br />
                (IMT ≥25)
              </th>
              <th className="border border-black px-2 py-2 text-center font-bold">
                Lingkar Perut Berisiko
                <br />
                (&gt;90 L / &gt;80 P)
              </th>
              <th className="border border-black px-2 py-2 text-center font-bold">
                Merokok
              </th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((r) => {
              const c = r.counts;
              return (
                <tr key={r.label} className={r.bold ? "bg-[#F0F0F0] font-bold" : "bg-white"}>
                  <td className="border border-black px-2 py-1.5 text-left whitespace-nowrap">
                    {r.label}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-center font-mono tabular-nums">
                    {c.diperiksa}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-center font-mono tabular-nums whitespace-nowrap">
                    {formatCountAndPct(c.hipertensi, c.diperiksa)}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-center font-mono tabular-nums whitespace-nowrap">
                    {formatCountAndPct(c.gdsTinggi, c.diperiksa)}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-center font-mono tabular-nums whitespace-nowrap">
                    {formatCountAndPct(c.obesitas, c.diperiksa)}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-center font-mono tabular-nums whitespace-nowrap">
                    {formatCountAndPct(c.lpBerisiko, c.diperiksa)}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-center font-mono tabular-nums whitespace-nowrap">
                    {formatCountAndPct(c.merokok, c.diperiksa)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </article>
  );
}

// =========================================================================
// 4. TAB LANSIA SKILAS & AKS
// =========================================================================

export function TabLansiaSkilasAksView({
  report,
  posyandu,
  periodeLabel,
}: {
  report: LansiaSkilasAksResult;
  posyandu: number;
  periodeLabel: string;
}) {
  return (
    <article className="posyandu-print-sheet box-border w-full max-w-full rounded-2xl border border-black bg-white p-3 text-black sm:p-5">
      <ReportHeader
        title="LAPORAN LANSIA SKILAS & AKS POSYANDU ILP"
        posLabel={getPosHeaderLabel(posyandu)}
        periodeLabel={periodeLabel}
      />

      <p className="mt-3 text-xs font-semibold">
        Total Lansia Hadir (orang unik):{" "}
        <span className="font-mono font-extrabold">{report.totalLansiaHadir}</span>{" "}
        · Tercatat SKILAS: {report.totalSkilasDiperiksa} · Tercatat AKS:{" "}
        {report.totalAksDiperiksa}
      </p>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="posyandu-print-scroll max-w-full overflow-x-auto border border-black">
          <table className="posyandu-bw-table w-full border-collapse text-xs">
            <thead className="bg-[#EBEBEB]">
              <tr>
                <th className="border border-black px-2 py-1.5 text-left font-bold">
                  Domain SKILAS Bermasalah
                </th>
                <th className="w-20 border border-black px-2 py-1.5 text-center font-bold">
                  Jumlah
                </th>
                <th className="w-24 border border-black px-2 py-1.5 text-center font-bold">
                  Persentase
                </th>
              </tr>
            </thead>
            <tbody>
              {report.domainStats.map((d) => (
                <tr key={d.key}>
                  <td className="border border-black px-2 py-1.5">{d.label}</td>
                  <td className="border border-black px-2 py-1.5 text-center font-mono tabular-nums">
                    {d.count}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-center font-mono tabular-nums">
                    {d.pct}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="posyandu-print-scroll max-w-full overflow-x-auto border border-black">
          <table className="posyandu-bw-table w-full border-collapse text-xs">
            <thead className="bg-[#EBEBEB]">
              <tr>
                <th className="border border-black px-2 py-1.5 text-left font-bold">
                  Tingkat Ketergantungan AKS
                </th>
                <th className="w-20 border border-black px-2 py-1.5 text-center font-bold">
                  Jumlah
                </th>
                <th className="w-24 border border-black px-2 py-1.5 text-center font-bold">
                  Persentase
                </th>
              </tr>
            </thead>
            <tbody>
              {report.aksStats.map((a, idx) => (
                <tr
                  key={a.key}
                  className={idx === 0 ? "bg-[#F0F0F0] font-bold" : "bg-white"}
                >
                  <td className="border border-black px-2 py-1.5">{a.label}</td>
                  <td className="border border-black px-2 py-1.5 text-center font-mono tabular-nums">
                    {a.count}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-center font-mono tabular-nums">
                    {a.pct}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-4">
        <h3 className="mb-1.5 text-xs font-extrabold uppercase">
          Daftar Lansia SKILAS Bermasalah / AKS Tidak Mandiri (
          {report.daftarBermasalah.length})
        </h3>
        <div className="posyandu-print-scroll max-w-full overflow-x-auto border border-black">
          <table className="posyandu-bw-table w-full min-w-[660px] border-collapse text-xs">
            <thead className="bg-[#EBEBEB]">
              <tr>
                <th className="w-10 border border-black px-2 py-1.5 text-center font-bold">
                  No
                </th>
                <th className="border border-black px-2 py-1.5 text-left font-bold">
                  Nama Lansia
                </th>
                <th className="border border-black px-2 py-1.5 text-center font-bold">
                  Umur / JK
                </th>
                <th className="border border-black px-2 py-1.5 text-left font-bold">
                  Domain Bermasalah
                </th>
                <th className="border border-black px-2 py-1.5 text-center font-bold">
                  Skor AKS
                </th>
                <th className="border border-black px-2 py-1.5 text-left font-bold">
                  Status Rujuk
                </th>
              </tr>
            </thead>
            <tbody>
              {report.daftarBermasalah.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="border border-black px-3 py-5 text-center text-xs"
                  >
                    Tidak ada lansia dengan SKILAS bermasalah atau AKS tidak mandiri pada{" "}
                    {periodeLabel}.
                  </td>
                </tr>
              ) : (
                report.daftarBermasalah.map((r, idx) => (
                  <tr key={r.key}>
                    <td className="border border-black px-2 py-1.5 text-center">
                      {idx + 1}
                    </td>
                    <td className="border border-black px-2 py-1.5 font-semibold">
                      {r.nama}
                    </td>
                    <td className="border border-black px-2 py-1.5 text-center whitespace-nowrap">
                      {r.umur ?? "-"} th / {r.jk || "-"}
                    </td>
                    <td className="border border-black px-2 py-1.5">
                      {r.domainBermasalah.length > 0
                        ? r.domainBermasalah.join(", ")
                        : "-"}
                    </td>
                    <td className="border border-black px-2 py-1.5 text-center whitespace-nowrap">
                      {r.skorAksLabel}
                    </td>
                    <td className="border border-black px-2 py-1.5">
                      {r.rujuk
                        ? `Dirujuk${r.alasanRujuk ? ` (${r.alasanRujuk})` : ""}`
                        : "Tidak Dirujuk"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </article>
  );
}

// =========================================================================
// 5. TAB CAKUPAN SASARAN (18-29, 30-44, 45-59, 60-69, 70+)
// =========================================================================

function Cakupan5Row({
  label,
  cell,
  bold = false,
}: {
  label: string;
  cell: Cakupan5Cell;
  bold?: boolean;
}) {
  return (
    <tr className={bold ? "bg-[#F0F0F0] font-bold" : "bg-white"}>
      <td className="border border-black px-2 py-1.5 text-left whitespace-nowrap">
        {label}
      </td>
      <td className="border border-black px-2 py-1.5 text-center font-mono tabular-nums">
        {cell.sasaranRiil}
      </td>
      <td className="border border-black px-2 py-1.5 text-center font-mono tabular-nums">
        {cell.hadir}
      </td>
      <td className="border border-black px-2 py-1.5 text-center font-mono tabular-nums">
        {cell.pct}
      </td>
      <td className="border border-black px-2 py-1.5 text-center font-mono tabular-nums">
        {cell.belumHadir}
      </td>
    </tr>
  );
}

export function TabCakupanSasaran5View({
  reports,
  periodeLabel,
}: {
  reports: CakupanSasaran5PosResult[];
  periodeLabel: string;
}) {
  return (
    <div className="space-y-4">
      {reports.map((rep, idx) => {
        const dewasa = rep.rows.filter((r) => !r.isLansia);
        const lansia = rep.rows.filter((r) => r.isLansia);
        return (
          <article
            key={rep.posyandu}
            className={`posyandu-print-sheet box-border w-full max-w-full rounded-2xl border border-black bg-white p-3 text-black sm:p-5 ${
              idx > 0 ? "posyandu-page-break" : ""
            }`}
          >
            <ReportHeader
              title="LAPORAN CAKUPAN SASARAN POSYANDU ILP"
              posLabel={`Posyandu ILP ${rep.posyandu} (${rep.rwLabel})`}
              periodeLabel={periodeLabel}
            />

            <div className="mt-2 mb-1 flex justify-end text-[11px] text-[#444] sm:hidden print:hidden">
              Geser tabel ke samping →
            </div>

            <div className="posyandu-print-scroll max-w-full overflow-x-auto border border-black">
              <table className="posyandu-bw-table w-full min-w-[560px] border-collapse text-xs">
                <thead className="bg-[#EBEBEB]">
                  <tr>
                    <th className="border border-black px-2 py-2 text-left font-bold">
                      Kelompok Umur / Jenis Kelamin
                    </th>
                    <th className="border border-black px-2 py-2 text-center font-bold">
                      Sasaran Riil
                    </th>
                    <th className="border border-black px-2 py-2 text-center font-bold">
                      Hadir Bulan Ini
                      <br />
                      (Orang Unik)
                    </th>
                    <th className="border border-black px-2 py-2 text-center font-bold">
                      Persentase
                      <br />
                      Cakupan
                    </th>
                    <th className="border border-black px-2 py-2 text-center font-bold">
                      Belum Hadir
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {dewasa.flatMap((r) => [
                    <Cakupan5Row
                      key={`${r.kelompok}-L`}
                      label={`${r.kelompok} th · Laki-laki`}
                      cell={r.L}
                    />,
                    <Cakupan5Row
                      key={`${r.kelompok}-P`}
                      label={`${r.kelompok} th · Perempuan`}
                      cell={r.P}
                    />,
                    <Cakupan5Row
                      key={`${r.kelompok}-S`}
                      label={`Subtotal ${r.kelompok} th`}
                      cell={r.subtotal}
                      bold
                    />,
                  ])}
                  <Cakupan5Row
                    label="SUBTOTAL DEWASA (18–59 th)"
                    cell={rep.subtotalDewasa.total}
                    bold
                  />
                  {lansia.flatMap((r) => [
                    <Cakupan5Row
                      key={`${r.kelompok}-L`}
                      label={`${r.kelompok} th · Laki-laki`}
                      cell={r.L}
                    />,
                    <Cakupan5Row
                      key={`${r.kelompok}-P`}
                      label={`${r.kelompok} th · Perempuan`}
                      cell={r.P}
                    />,
                    <Cakupan5Row
                      key={`${r.kelompok}-S`}
                      label={`Subtotal ${r.kelompok} th`}
                      cell={r.subtotal}
                      bold
                    />,
                  ])}
                  <Cakupan5Row
                    label="SUBTOTAL LANSIA (60+ th)"
                    cell={rep.subtotalLansia.total}
                    bold
                  />
                  <Cakupan5Row
                    label="TOTAL POSYANDU · Laki-laki"
                    cell={rep.total.L}
                    bold
                  />
                  <Cakupan5Row
                    label="TOTAL POSYANDU · Perempuan"
                    cell={rep.total.P}
                    bold
                  />
                  <Cakupan5Row
                    label={`TOTAL POSYANDU ${rep.posyandu} (${rep.rwLabel})`}
                    cell={rep.total.total}
                    bold
                  />
                </tbody>
              </table>
            </div>

            <p className="mt-2 text-[11px] italic text-black">{rep.riilNote}</p>
          </article>
        );
      })}
    </div>
  );
}
