import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatTanggalID, NAMA_BULAN } from "./format";
import type { GeneratedPdfResult } from "./pdfLaporan";
import type {
  CakupanAntigenRow,
  ImunisasiTertinggalRow,
  KartuBantuAnakRow,
  RekapAnakResult,
} from "./posyanduLaporanAnak";

function getPosLabel(posyandu: number): string {
  return posyandu === 0 ? "Semua Posyandu (1–4)" : `Posyandu ILP ${posyandu}`;
}

function formatTanggalCetakHariIni(): string {
  const now = new Date();
  return `${now.getDate()} ${NAMA_BULAN[now.getMonth()] ?? ""} ${now.getFullYear()}`;
}

function sanitizeSeg(s: string): string {
  return s.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
}

function triggerDownload(doc: jsPDF, filename: string): GeneratedPdfResult {
  const blob = doc.output("blob");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return { url, filename };
}

function drawHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  marginX: number,
  contentWidth: number
): number {
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.rect(marginX, 10, contentWidth, 16);
  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(title, marginX + contentWidth / 2, 16.8, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(subtitle, marginX + contentWidth / 2, 22.2, { align: "center" });
  return 30;
}

function drawFooters(doc: jsPDF, label: string, marginX: number): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const tgl = formatTanggalCetakHariIni();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(0, 0, 0);
    doc.text(`${label} · Dicetak ${tgl}`, marginX, pageHeight - 5);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 5, {
      align: "right",
    });
  }
}

export function generateRekapAnakPdf(
  report: RekapAnakResult,
  posyandu: number,
  bulan: number,
  tahun: number
): GeneratedPdfResult {
  const periode = `${NAMA_BULAN[bulan - 1] ?? bulan} ${tahun}`;
  const posLabel = getPosLabel(posyandu);
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const marginX = 10;
  const cw = doc.internal.pageSize.getWidth() - marginX * 2;
  const startY = drawHeader(
    doc,
    "REKAPITULASI KLASTER BAYI, BALITA & ANAK PRASEKOLAH",
    `${posLabel} · Kelurahan Plosokerep · Periode: ${periode}`,
    marginX,
    cw
  );

  autoTable(doc, {
    startY,
    margin: { left: marginX, right: marginX },
    head: [
      [
        "Klaster / JK",
        "Sasaran",
        "Ditimbang",
        "Naik BB",
        "BGM",
        "Stunting",
        "Wasting",
        "Gizi Buruk",
        "Vit A",
        "Obat Cacing",
        "KPSP M/My",
        "Dirujuk",
      ],
    ],
    body: [...report.rows, report.total].map((r) => [
      r.label,
      r.sasaran,
      r.ditimbang,
      r.naikBB,
      r.bgm,
      r.stunting,
      r.wasting,
      r.giziBuruk,
      r.vitaminA,
      r.obatCacing,
      r.kpspMasalah,
      r.dirujuk,
    ]),
    styles: {
      fontSize: 8,
      textColor: 0,
      lineColor: 0,
      lineWidth: 0.2,
      cellPadding: 2,
      halign: "center",
    },
    headStyles: { fillColor: [230, 230, 230], textColor: 0, fontStyle: "bold" },
    columnStyles: { 0: { halign: "left" } },
    didParseCell: (data) => {
      if (data.section === "body") {
        const text = String(data.row.raw && Array.isArray(data.row.raw) ? data.row.raw[0] : "");
        if (text.startsWith("Subtotal") || text.startsWith("TOTAL")) {
          data.cell.styles.fontStyle = "bold";
          data.cell.styles.fillColor = [242, 242, 242];
        }
      }
    },
  });

  drawFooters(doc, `Rekap Anak ${posLabel} - ${periode}`, marginX);
  return triggerDownload(
    doc,
    `Rekap_Anak_${sanitizeSeg(posLabel)}_${tahun}_${String(bulan).padStart(2, "0")}.pdf`
  );
}

export function generateKartuBantuAnakPdf(
  rows: KartuBantuAnakRow[],
  posyandu: number,
  bulan: number,
  tahun: number
): GeneratedPdfResult {
  const periode = `${NAMA_BULAN[bulan - 1] ?? bulan} ${tahun}`;
  const posLabel = getPosLabel(posyandu);
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const marginX = 8;
  const cw = doc.internal.pageSize.getWidth() - marginX * 2;
  const startY = drawHeader(
    doc,
    "KARTU BANTU PEMERIKSAAN BAYI, BALITA & APRAS",
    `${posLabel} · Kelurahan Plosokerep · Periode: ${periode}`,
    marginX,
    cw
  );

  autoTable(doc, {
    startY,
    margin: { left: marginX, right: marginX },
    head: [
      [
        "No",
        "Tgl",
        "Nama",
        "JK",
        "Umur",
        "Klaster",
        "BB",
        "PB/TB",
        "LK/LiLA",
        "BB/U",
        "PB/TB-U",
        "BB/PB-TB",
        "Naik BB",
        "ASI/MPASI",
        "Vit A",
        "Cacing",
        "KPSP",
        "TBC",
        "Diagnosis",
        "Rujuk",
      ],
    ],
    body: rows.map((r, i) => [
      i + 1,
      formatTanggalID(r.tanggal),
      r.nama,
      r.jk,
      r.umurLabel,
      r.klaster,
      r.bb,
      `${r.pbTb} (${r.posisiUkur})`,
      `${r.lk}/${r.lila}`,
      r.bbU,
      r.tbU,
      r.bbTb,
      r.naikBB,
      r.asiMpasi,
      r.vitA,
      r.obatCacing,
      r.kpsp,
      r.tbc,
      r.diagnosis,
      r.rujuk,
    ]),
    styles: {
      fontSize: 6.2,
      textColor: 0,
      lineColor: 0,
      lineWidth: 0.15,
      cellPadding: 1.2,
      halign: "center",
    },
    headStyles: { fillColor: [230, 230, 230], textColor: 0, fontStyle: "bold" },
    columnStyles: { 2: { halign: "left" }, 18: { halign: "left" } },
  });

  drawFooters(doc, `Kartu Bantu Anak ${posLabel} - ${periode}`, marginX);
  return triggerDownload(
    doc,
    `Kartu_Bantu_Anak_${sanitizeSeg(posLabel)}_${tahun}_${String(bulan).padStart(2, "0")}.pdf`
  );
}

export function generateImunisasiTertinggalPdf(
  rows: ImunisasiTertinggalRow[],
  posyandu: number,
  bulan: number,
  tahun: number
): GeneratedPdfResult {
  const periode = `${NAMA_BULAN[bulan - 1] ?? bulan} ${tahun}`;
  const posLabel = getPosLabel(posyandu);
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const marginX = 10;
  const cw = doc.internal.pageSize.getWidth() - marginX * 2;
  const startY = drawHeader(
    doc,
    "DAFTAR IMUNISASI TERTINGGAL (ANTIGEN TERLAMBAT)",
    `${posLabel} · Kelurahan Plosokerep · Per Akhir ${periode}`,
    marginX,
    cw
  );

  autoTable(doc, {
    startY,
    margin: { left: marginX, right: marginX },
    head: [["No", "Nama Anak", "Umur", "Klaster", "RT/RW", "No HP Orang Tua", "Antigen Terlambat"]],
    body: rows.map((r, i) => [
      i + 1,
      r.nama,
      r.umurLabel,
      r.klaster,
      r.rt_rw || "-",
      r.no_hp || "-",
      r.antigenKurang.join(", "),
    ]),
    styles: {
      fontSize: 7.5,
      textColor: 0,
      lineColor: 0,
      lineWidth: 0.2,
      cellPadding: 1.8,
    },
    headStyles: { fillColor: [230, 230, 230], textColor: 0, fontStyle: "bold" },
  });

  drawFooters(doc, `Imunisasi Tertinggal ${posLabel} - ${periode}`, marginX);
  return triggerDownload(
    doc,
    `Imunisasi_Tertinggal_${sanitizeSeg(posLabel)}_${tahun}_${String(bulan).padStart(2, "0")}.pdf`
  );
}

export function generateCakupanAntigenPdf(
  rows: CakupanAntigenRow[],
  posyandu: number,
  bulan: number,
  tahun: number
): GeneratedPdfResult {
  const periode = `${NAMA_BULAN[bulan - 1] ?? bulan} ${tahun}`;
  const posLabel = getPosLabel(posyandu);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const marginX = 12;
  const cw = doc.internal.pageSize.getWidth() - marginX * 2;
  const startY = drawHeader(
    doc,
    "LAPORAN CAKUPAN IMUNISASI PER ANTIGEN",
    `${posLabel} · Kelurahan Plosokerep · Per Akhir ${periode}`,
    marginX,
    cw
  );

  autoTable(doc, {
    startY,
    margin: { left: marginX, right: marginX },
    head: [["Antigen", "Jadwal", "Sasaran", "Sudah", "Belum", "Cakupan (%)"]],
    body: rows.map((r) => [
      r.antigen,
      r.jadwalLabel,
      r.sasaran,
      r.sudah,
      r.belum,
      `${r.persen.toFixed(1).replace(".", ",")}%`,
    ]),
    styles: {
      fontSize: 8.5,
      textColor: 0,
      lineColor: 0,
      lineWidth: 0.2,
      cellPadding: 2,
      halign: "center",
    },
    headStyles: { fillColor: [230, 230, 230], textColor: 0, fontStyle: "bold" },
    columnStyles: { 0: { halign: "left" } },
  });

  drawFooters(doc, `Cakupan Antigen ${posLabel} - ${periode}`, marginX);
  return triggerDownload(
    doc,
    `Cakupan_Antigen_${sanitizeSeg(posLabel)}_${tahun}_${String(bulan).padStart(2, "0")}.pdf`
  );
}
