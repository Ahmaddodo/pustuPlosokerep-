import { jsPDF } from "jspdf";
import autoTable, { type RowInput } from "jspdf-autotable";
import type { LaporanBulananPosyandu } from "../posyanduTypes";
import { formatTanggalID, NAMA_BULAN, toNumber } from "./format";
import { extractDaftarRujuk } from "./posyandu";
import type { GeneratedPdfResult } from "./pdfLaporan";

function formatTanggalCetakHariIni(): string {
  const now = new Date();
  return `${now.getDate()} ${NAMA_BULAN[now.getMonth()] ?? ""} ${now.getFullYear()}`;
}

export function generateLaporanPosyanduPdf(
  laporan: LaporanBulananPosyandu,
  posyandu: number,
  bulan: number,
  tahun: number
): GeneratedPdfResult {
  const namaBulan = NAMA_BULAN[bulan - 1] ?? String(bulan);
  const periodeLabel = `${namaBulan} ${tahun}`;
  const posLabel = posyandu === 0 ? "Semua Posyandu (1–4)" : `Posyandu ${posyandu}`;
  const tanggalCetak = formatTanggalCetakHariIni();
  const daftarRujuk = extractDaftarRujuk(laporan);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 12;
  const contentWidth = pageWidth - marginX * 2; // 186mm

  // Kop Laporan (sesuai gaya laporan stok obat)
  doc.setFillColor(13, 122, 110); // #0D7A6E
  doc.rect(marginX, 10, contentWidth, 16, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("LAPORAN BULANAN POSYANDU ILP", marginX + 4, 17);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`${posLabel} · Periode: ${periodeLabel}`, marginX + 4, 22.8);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("Dewasa & Lansia", pageWidth - marginX - 4, 16.5, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.text(`Tanggal cetak: ${tanggalCetak}`, pageWidth - marginX - 4, 22.2, {
    align: "right",
  });

  // Sub-bar pink lembut
  doc.setFillColor(252, 232, 239); // #FCE8EF
  doc.rect(marginX, 26, contentWidth, 6, "F");
  doc.setDrawColor(240, 194, 211);
  doc.setLineWidth(0.2);
  doc.line(marginX, 26, marginX + contentWidth, 26);

  doc.setTextColor(140, 38, 76);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text("Puskesmas Pembantu Plosokerep", marginX + 4, 30);
  doc.text("Skrining & Pelayanan Terintegrasi", pageWidth - marginX - 4, 30, {
    align: "right",
  });

  // Tabel ringkasan indikator
  doc.setTextColor(18, 51, 45);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("A. Ringkasan Capaian Pelayanan", marginX, 39);

  const summaryRows: RowInput[] = [
    ["Total Hadir", String(toNumber(laporan.total_hadir)), "Kurus (IMT < 18,5)", String(toNumber(laporan.kurus))],
    ["Dewasa (18–59 th)", String(toNumber(laporan.dewasa)), "Lingkar Perut Berisiko", String(toNumber(laporan.lingkar_perut_berisiko))],
    ["Lansia (≥ 60 th)", String(toNumber(laporan.lansia)), "PUMA Rujuk", String(toNumber(laporan.puma_rujuk))],
    ["TD Tinggi (≥140/90)", String(toNumber(laporan.td_tinggi)), "Suspek TBC", String(toNumber(laporan.suspek_tbc))],
    ["GDS Tinggi (≥200)", String(toNumber(laporan.gds_tinggi)), "SKILAS Rujuk", String(toNumber(laporan.skilas_rujuk))],
    ["Obesitas (IMT ≥ 25)", String(toNumber(laporan.obesitas)), "AKS Tidak Mandiri", String(toNumber(laporan.aks_tidak_mandiri))],
    ["Gemuk (IMT 23–24,9)", String(toNumber(laporan.gemuk)), "Total Dirujuk", String(toNumber(laporan.total_dirujuk))],
  ];

  autoTable(doc, {
    startY: 42,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    theme: "grid",
    head: [["Indikator", "Jumlah", "Indikator", "Jumlah"]],
    body: summaryRows,
    styles: {
      font: "helvetica",
      fontSize: 9,
      cellPadding: 2.5,
      lineColor: [208, 218, 214],
      lineWidth: 0.2,
      textColor: [22, 46, 42],
    },
    headStyles: {
      fillColor: [237, 246, 244],
      textColor: [14, 63, 55],
      fontStyle: "bold",
      halign: "center",
    },
    columnStyles: {
      0: { cellWidth: 68, halign: "left" },
      1: { cellWidth: 25, halign: "right", fontStyle: "bold" },
      2: { cellWidth: 68, halign: "left" },
      3: { cellWidth: 25, halign: "right", fontStyle: "bold" },
    },
    didParseCell(data) {
      if (data.section === "body" && data.row.index === 6 && data.column.index >= 2) {
        data.cell.styles.fillColor = [252, 232, 239];
        data.cell.styles.textColor = [154, 47, 88];
        data.cell.styles.fontStyle = "bold";
      }
    },
  });

  // Tabel daftar dirujuk
  let y =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 100) + 8;

  doc.setTextColor(18, 51, 45);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(`B. Daftar Sasaran Dirujuk (${daftarRujuk.length})`, marginX, y);

  const rujukBody: RowInput[] =
    daftarRujuk.length === 0
      ? [
          [
            {
              content: "Tidak ada sasaran dirujuk pada periode ini.",
              colSpan: 5,
              styles: { halign: "center", textColor: [84, 107, 102], cellPadding: 5 },
            },
          ],
        ]
      : daftarRujuk.map((r, idx) => [
          String(idx + 1),
          String(r.nama || "-"),
          `${r.umur ?? "-"}${r.kelompok ? ` (${r.kelompok})` : ""}`,
          r.tanggal ? formatTanggalID(String(r.tanggal)) : "-",
          String(r.alasan_rujuk || r.alasan || "-"),
        ]);

  autoTable(doc, {
    startY: y + 3,
    margin: { top: 12, left: marginX, right: marginX, bottom: 16 },
    tableWidth: contentWidth,
    showHead: "everyPage",
    theme: "grid",
    head: [["No", "Nama Sasaran", "Umur / Klp", "Tanggal", "Alasan Rujuk"]],
    body: rujukBody,
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      cellPadding: 2.2,
      lineColor: [208, 218, 214],
      lineWidth: 0.15,
      textColor: [22, 46, 42],
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: [252, 232, 239],
      textColor: [140, 38, 76],
      fontStyle: "bold",
      halign: "center",
    },
    columnStyles: {
      0: { cellWidth: 10, halign: "center" },
      1: { cellWidth: 46, halign: "left", fontStyle: "bold" },
      2: { cellWidth: 28, halign: "center" },
      3: { cellWidth: 24, halign: "center" },
      4: { cellWidth: 78, halign: "left" },
    },
  });

  // Tanda tangan
  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? y + 30;
  let sigY = finalY + 12;
  if (sigY + 32 > pageHeight - 14) {
    doc.addPage();
    sigY = 20;
  }

  const leftX = marginX + 42;
  const rightX = pageWidth - marginX - 42;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(74, 99, 94);
  doc.text(`Plosokerep, ${tanggalCetak}`, rightX, sigY, { align: "center" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(18, 51, 45);
  doc.text("Kader Posyandu", leftX, sigY + 5, { align: "center" });
  doc.text("Perawat/Bidan Wilayah", rightX, sigY + 5, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(61, 85, 80);
  doc.text("( ........................................ )", leftX, sigY + 23, { align: "center" });
  doc.text("( ........................................ )", rightX, sigY + 23, { align: "center" });

  // Nomor halaman
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(107, 126, 121);
    doc.text(
      `Laporan Posyandu ILP Pustu Plosokerep · ${posLabel} · ${periodeLabel}`,
      marginX,
      pageHeight - 6
    );
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 6, {
      align: "right",
    });
  }

  const safeBulan = namaBulan.replace(/\s+/g, "_");
  const safePos = posyandu === 0 ? "Semua" : `Pos${posyandu}`;
  const namaFile = `Laporan_Posyandu_${safePos}_${safeBulan}_${tahun}.pdf`;
  const blob = doc.output("blob");
  const url = URL.createObjectURL(blob);

  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = namaFile;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    // Tautan cadangan tetap tersedia di UI
  }

  return { url, filename: namaFile };
}
