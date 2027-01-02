import { jsPDF } from "jspdf";
import autoTable, { type RowInput } from "jspdf-autotable";
import { formatTanggalID, NAMA_BULAN } from "./format";
import type { GeneratedPdfResult } from "./pdfLaporan";
import {
  formatCountAndPct,
  isStatusRujukanSelesai,
  type Cakupan5Cell,
  type CakupanSasaran5PosResult,
  type LansiaSkilasAksResult,
  type RujukanReportResult,
  type SkriningPtmResult,
  type TidakHadirTabResult,
} from "./posyanduLaporanTambahan";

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

function drawBwHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  marginX: number,
  contentWidth: number,
  y = 10
): number {
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.rect(marginX, y, contentWidth, 16);
  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(title, marginX + contentWidth / 2, y + 6.8, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(subtitle, marginX + contentWidth / 2, y + 12.2, { align: "center" });
  return y + 20;
}

function drawFooters(doc: jsPDF, label: string, marginX: number): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const tanggalCetak = formatTanggalCetakHariIni();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(0, 0, 0);
    doc.text(`${label} · Dicetak ${tanggalCetak}`, marginX, pageHeight - 5);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 5, {
      align: "right",
    });
  }
}

function drawSignatures(doc: jsPDF, marginX: number, startY: number): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  let sigY = startY + 10;
  if (sigY + 26 > pageHeight - 10) {
    doc.addPage();
    sigY = 20;
  }
  const leftX = marginX + 45;
  const rightX = pageWidth - marginX - 45;
  const tanggalCetak = formatTanggalCetakHariIni();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(`Plosokerep, ${tanggalCetak}`, rightX, sigY, { align: "center" });
  doc.setFont("helvetica", "bold");
  doc.text("Kader Posyandu", leftX, sigY + 4.5, { align: "center" });
  doc.text("Perawat / Bidan Wilayah", rightX, sigY + 4.5, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.text("( .................................... )", leftX, sigY + 20, { align: "center" });
  doc.text("( .................................... )", rightX, sigY + 20, { align: "center" });
}

function getPosLabel(posyandu: number): string {
  return posyandu === 0
    ? "Semua Posyandu (1–4)"
    : `Posyandu ILP ${posyandu}`;
}

export function generateRujukanPdf(
  report: RujukanReportResult,
  posyandu: number,
  bulan: number,
  tahun: number
): GeneratedPdfResult {
  const namaBulan = NAMA_BULAN[bulan - 1] ?? String(bulan);
  const periode = `${namaBulan} ${tahun}`;
  const posLabel = getPosLabel(posyandu);
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const marginX = 10;
  const contentWidth = doc.internal.pageSize.getWidth() - marginX * 2;

  let y = drawBwHeader(
    doc,
    "LAPORAN RUJUKAN & TINDAK LANJUT POSYANDU ILP",
    `${posLabel} · Kelurahan Plosokerep · Klaster Dewasa & Lansia · Periode: ${periode}`,
    marginX,
    contentWidth
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text(
    `Total Dirujuk: ${report.totalDirujuk}   |   Sudah Tindak Lanjut: ${report.sudahTindakLanjut}   |   Belum Tindak Lanjut: ${report.belumTindakLanjut}`,
    marginX,
    y + 2
  );
  y += 6;

  const body: RowInput[] =
    report.rows.length === 0
      ? [[{ content: "Tidak ada sasaran yang dirujuk pada periode ini.", colSpan: 9, styles: { halign: "center" } }]]
      : report.rows.map((r, idx) => {
          const isBelum = !isStatusRujukanSelesai(r.status_rujukan);
          const fill: [number, number, number] | undefined = isBelum ? [254, 249, 231] : undefined;
          const s = fill ? { fillColor: fill } : {};
          return [
            { content: String(idx + 1), styles: { halign: "center", ...s } },
            { content: r.nama, styles: { fontStyle: "bold", ...s } },
            { content: r.nik || "-", styles: { halign: "center", ...s } },
            {
              content: `${r.umurLabel || `${r.umur ?? "-"} th`} / ${r.jk || "-"} / ${r.kelompok}`,
              styles: { halign: "center", ...s },
            },
            { content: formatTanggalID(r.tanggal_rujuk), styles: { halign: "center", ...s } },
            { content: r.tujuan_rujuk, styles: { halign: "center", ...s } },
            { content: r.alasan_diagnosis, styles: s },
            { content: r.status_rujukan, styles: { halign: "center", fontStyle: "bold", ...s } },
            {
              content: r.tanggal_tindak_lanjut ? formatTanggalID(r.tanggal_tindak_lanjut) : "-",
              styles: { halign: "center", ...s },
            },
          ];
        });

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [[
      "No",
      "Nama Sasaran",
      "NIK",
      "Umur/JK/Klaster",
      "Tgl. Rujuk",
      "Tujuan",
      "Alasan Rujuk / Diagnosis",
      "Status Tindak Lanjut",
      "Tgl. TL",
    ]],
    body,
    styles: {
      font: "helvetica",
      fontSize: 7.5,
      cellPadding: 1.8,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: [232, 232, 232],
      textColor: [0, 0, 0],
      fontStyle: "bold",
      halign: "center",
    },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 20);
  drawSignatures(doc, marginX, finalY);
  drawFooters(doc, `Rujukan & Tindak Lanjut · ${posLabel} · Kelurahan Plosokerep · ${periode}`, marginX);
  return triggerDownload(
    doc,
    `Rujukan_Tindak_Lanjut_${sanitizeSeg(posLabel)}_${sanitizeSeg(namaBulan)}_${tahun}.pdf`
  );
}

export function generateTidakHadirPdf(
  report: TidakHadirTabResult,
  posyandu: number,
  bulan: number,
  tahun: number
): GeneratedPdfResult {
  const namaBulan = NAMA_BULAN[bulan - 1] ?? String(bulan);
  const periode = `${namaBulan} ${tahun}`;
  const posLabel = getPosLabel(posyandu);
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const marginX = 10;
  const contentWidth = doc.internal.pageSize.getWidth() - marginX * 2;

  let y = drawBwHeader(
    doc,
    "DAFTAR SASARAN TIDAK HADIR (KUNJUNGAN RUMAH)",
    `${posLabel} · Kelurahan Plosokerep · Klaster Dewasa & Lansia · Periode: ${periode}`,
    marginX,
    contentWidth
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text(
    `Tidak Hadir: ${report.totalTidakHadir} orang   |   Sasaran Aktif: ${report.totalSasaranAktif} orang   |   Sudah Hadir: ${report.totalHadir} orang`,
    marginX,
    y + 2
  );
  y += 6;

  const body: RowInput[] =
    report.rows.length === 0
      ? [[{ content: "Semua sasaran aktif telah hadir pada periode ini.", colSpan: 8, styles: { halign: "center" } }]]
      : report.rows.map((r, idx) => [
          String(idx + 1),
          r.nama,
          r.nik || "-",
          `${r.umurLabel || `${r.umur ?? "-"} th`} / ${r.jk || "-"} / ${r.kelompok}`,
          r.alamat || "-",
          r.rt_rw || "-",
          r.no_hp || "-",
          r.kunjungan_terakhir ? formatTanggalID(r.kunjungan_terakhir) : "Belum pernah",
        ]);

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [["No", "Nama", "NIK", "Umur/JK/Klaster", "Alamat", "RT/RW", "No. HP", "Kunjungan Terakhir"]],
    body,
    styles: {
      font: "helvetica",
      fontSize: 7.5,
      cellPadding: 1.7,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: [232, 232, 232],
      textColor: [0, 0, 0],
      fontStyle: "bold",
      halign: "center",
    },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 20);
  drawSignatures(doc, marginX, finalY);
  drawFooters(doc, `Daftar Tidak Hadir · ${posLabel} · Kelurahan Plosokerep · ${periode}`, marginX);
  return triggerDownload(
    doc,
    `Tidak_Hadir_${sanitizeSeg(posLabel)}_${sanitizeSeg(namaBulan)}_${tahun}.pdf`
  );
}

export function generateSkriningPtmPdf(
  report: SkriningPtmResult,
  posyandu: number,
  bulan: number,
  tahun: number
): GeneratedPdfResult {
  const namaBulan = NAMA_BULAN[bulan - 1] ?? String(bulan);
  const periode = `${namaBulan} ${tahun}`;
  const posLabel = getPosLabel(posyandu);
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const marginX = 10;
  const contentWidth = doc.internal.pageSize.getWidth() - marginX * 2;

  const y = drawBwHeader(
    doc,
    "LAPORAN SKRINING PTM POSYANDU ILP",
    `${posLabel} · Kelurahan Plosokerep · Klaster Dewasa & Lansia · Periode: ${periode}`,
    marginX,
    contentWidth
  );

  const body: RowInput[] = report.rows.map((r) => {
    const c = r.counts;
    const fill: [number, number, number] | undefined = r.bold ? [240, 240, 240] : undefined;
    const st = (halign: "left" | "center") =>
      r.bold ? { fontStyle: "bold" as const, fillColor: fill, halign } : { halign };
    return [
      { content: r.label, styles: st("left") },
      { content: String(c.diperiksa), styles: st("center") },
      { content: formatCountAndPct(c.hipertensi, c.diperiksa), styles: st("center") },
      { content: formatCountAndPct(c.gdsTinggi, c.diperiksa), styles: st("center") },
      { content: formatCountAndPct(c.obesitas, c.diperiksa), styles: st("center") },
      { content: formatCountAndPct(c.lpBerisiko, c.diperiksa), styles: st("center") },
      { content: formatCountAndPct(c.merokok, c.diperiksa), styles: st("center") },
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [[
      "Klaster / Jenis Kelamin",
      "Diperiksa\n(Orang Unik)",
      "Hipertensi\n(TD ≥140/90)",
      "Gula Darah Tinggi\n(GDS ≥200)",
      "Obesitas\n(IMT ≥25)",
      "LP Berisiko\n(>90 L / >80 P)",
      "Merokok",
    ]],
    body,
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: [232, 232, 232],
      textColor: [0, 0, 0],
      fontStyle: "bold",
      halign: "center",
    },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 20);
  drawSignatures(doc, marginX, finalY);
  drawFooters(doc, `Skrining PTM · ${posLabel} · Kelurahan Plosokerep · ${periode}`, marginX);
  return triggerDownload(
    doc,
    `Skrining_PTM_${sanitizeSeg(posLabel)}_${sanitizeSeg(namaBulan)}_${tahun}.pdf`
  );
}

export function generateLansiaSkilasAksPdf(
  report: LansiaSkilasAksResult,
  posyandu: number,
  bulan: number,
  tahun: number
): GeneratedPdfResult {
  const namaBulan = NAMA_BULAN[bulan - 1] ?? String(bulan);
  const periode = `${namaBulan} ${tahun}`;
  const posLabel = getPosLabel(posyandu);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const marginX = 10;
  const contentWidth = doc.internal.pageSize.getWidth() - marginX * 2;

  let y = drawBwHeader(
    doc,
    "LAPORAN LANSIA SKILAS & AKS POSYANDU ILP",
    `${posLabel} · Kelurahan Plosokerep · Periode: ${periode}`,
    marginX,
    contentWidth
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text(`Total Lansia Hadir (Orang Unik): ${report.totalLansiaHadir}`, marginX, y + 2);
  y += 5;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [["Domain SKILAS Bermasalah", "Jumlah", "Persentase dari Lansia Hadir"]],
    body: report.domainStats.map((d) => [d.label, String(d.count), d.pct]),
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 1.8,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.15,
    },
    headStyles: { fillColor: [232, 232, 232], textColor: [0, 0, 0], fontStyle: "bold" },
  });

  y =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 20) + 5;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [["Tingkat Ketergantungan AKS", "Jumlah", "Persentase dari Lansia Hadir"]],
    body: report.aksStats.map((a, idx) => [
      { content: a.label, styles: idx === 0 ? { fontStyle: "bold", fillColor: [240, 240, 240] } : {} },
      { content: String(a.count), styles: { halign: "center", ...(idx === 0 ? { fontStyle: "bold", fillColor: [240, 240, 240] } : {}) } },
      { content: a.pct, styles: { halign: "center", ...(idx === 0 ? { fontStyle: "bold", fillColor: [240, 240, 240] } : {}) } },
    ]),
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 1.8,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.15,
    },
    headStyles: { fillColor: [232, 232, 232], textColor: [0, 0, 0], fontStyle: "bold" },
  });

  y =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 20) + 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text(`Daftar Lansia SKILAS Bermasalah / AKS Tidak Mandiri (${report.daftarBermasalah.length})`, marginX, y);

  autoTable(doc, {
    startY: y + 2.5,
    margin: { left: marginX, right: marginX },
    head: [["No", "Nama Lansia", "Umur / JK", "Domain Bermasalah", "Skor AKS", "Status Rujuk"]],
    body:
      report.daftarBermasalah.length === 0
        ? [[{ content: "Tidak ada lansia dengan SKILAS bermasalah atau AKS tidak mandiri.", colSpan: 6, styles: { halign: "center" } }]]
        : report.daftarBermasalah.map((r, i) => [
            String(i + 1),
            r.nama,
            `${r.umur ?? "-"} th / ${r.jk || "-"}`,
            r.domainBermasalah.length > 0 ? r.domainBermasalah.join(", ") : "-",
            r.skorAksLabel,
            r.rujuk ? `Dirujuk${r.alasanRujuk ? ` (${r.alasanRujuk})` : ""}` : "Tidak Dirujuk",
          ]),
    styles: {
      font: "helvetica",
      fontSize: 7.5,
      cellPadding: 1.7,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.15,
    },
    headStyles: { fillColor: [232, 232, 232], textColor: [0, 0, 0], fontStyle: "bold", halign: "center" },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 20);
  drawSignatures(doc, marginX, finalY);
  drawFooters(doc, `Lansia SKILAS & AKS · ${posLabel} · Kelurahan Plosokerep · ${periode}`, marginX);
  return triggerDownload(
    doc,
    `Lansia_SKILAS_AKS_${sanitizeSeg(posLabel)}_${sanitizeSeg(namaBulan)}_${tahun}.pdf`
  );
}

function cakupanRowPdf(label: string, cell: Cakupan5Cell, bold = false): RowInput {
  const fill: [number, number, number] = [240, 240, 240];
  const st = (halign: "left" | "center") =>
    bold ? { fontStyle: "bold" as const, fillColor: fill, halign } : { halign };
  return [
    { content: label, styles: st("left") },
    { content: String(cell.sasaranRiil), styles: st("center") },
    { content: String(cell.hadir), styles: st("center") },
    { content: cell.pct, styles: st("center") },
    { content: String(cell.belumHadir), styles: st("center") },
  ];
}

export function generateCakupanSasaran5Pdf(
  reports: CakupanSasaran5PosResult[],
  bulan: number,
  tahun: number
): GeneratedPdfResult {
  const namaBulan = NAMA_BULAN[bulan - 1] ?? String(bulan);
  const periode = `${namaBulan} ${tahun}`;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const marginX = 10;
  const contentWidth = doc.internal.pageSize.getWidth() - marginX * 2;

  reports.forEach((rep, idx) => {
    if (idx > 0) doc.addPage();
    const y = drawBwHeader(
      doc,
      "LAPORAN CAKUPAN SASARAN POSYANDU ILP",
      `Posyandu ILP ${rep.posyandu} (${rep.rwLabel}) · Kelurahan Plosokerep · Periode: ${periode}`,
      marginX,
      contentWidth
    );

    const body: RowInput[] = [];
    const dewasa = rep.rows.filter((r) => !r.isLansia);
    const lansia = rep.rows.filter((r) => r.isLansia);
    for (const r of dewasa) {
      body.push(cakupanRowPdf(`${r.kelompok} th · Laki-laki`, r.L));
      body.push(cakupanRowPdf(`${r.kelompok} th · Perempuan`, r.P));
      body.push(cakupanRowPdf(`Subtotal ${r.kelompok} th`, r.subtotal, true));
    }
    body.push(cakupanRowPdf("SUBTOTAL DEWASA (18–59 th)", rep.subtotalDewasa.total, true));
    for (const r of lansia) {
      body.push(cakupanRowPdf(`${r.kelompok} th · Laki-laki`, r.L));
      body.push(cakupanRowPdf(`${r.kelompok} th · Perempuan`, r.P));
      body.push(cakupanRowPdf(`Subtotal ${r.kelompok} th`, r.subtotal, true));
    }
    body.push(cakupanRowPdf("SUBTOTAL LANSIA (60+ th)", rep.subtotalLansia.total, true));
    body.push(cakupanRowPdf("TOTAL POSYANDU · Laki-laki", rep.total.L, true));
    body.push(cakupanRowPdf("TOTAL POSYANDU · Perempuan", rep.total.P, true));
    body.push(cakupanRowPdf(`TOTAL POSYANDU ${rep.posyandu}`, rep.total.total, true));

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [[
        "Kelompok Umur / JK",
        "Sasaran Riil",
        "Hadir Bulan Ini\n(Orang Unik)",
        "Persentase\nCakupan",
        "Belum Hadir",
      ]],
      body,
      styles: {
        font: "helvetica",
        fontSize: 8,
        cellPadding: 1.8,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.15,
      },
      headStyles: { fillColor: [232, 232, 232], textColor: [0, 0, 0], fontStyle: "bold", halign: "center" },
    });

    let afterY =
      ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 20) + 5;
    doc.setFont("helvetica", "italic");
    doc.setFontSize(7.5);
    const noteLines = doc.splitTextToSize(rep.riilNote, contentWidth);
    doc.text(noteLines, marginX, afterY);
    afterY += noteLines.length * 3.5;
    drawSignatures(doc, marginX, afterY);
  });

  const posSeg = reports.length === 1 ? `Pos${reports[0].posyandu}` : "Semua_Posyandu";
  drawFooters(doc, `Cakupan Sasaran · Kelurahan Plosokerep · ${periode}`, marginX);
  return triggerDownload(
    doc,
    `Cakupan_Sasaran_${posSeg}_${sanitizeSeg(namaBulan)}_${tahun}.pdf`
  );
}
