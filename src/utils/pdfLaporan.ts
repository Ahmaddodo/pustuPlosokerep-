import { jsPDF } from "jspdf";
import autoTable, { type RowInput } from "jspdf-autotable";
import type { StokBatch } from "../types";
import {
  formatTanggalID,
  groupStokByObat,
  NAMA_BULAN,
  toNumber,
} from "./format";

export interface GeneratedPdfResult {
  url: string;
  filename: string;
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

export function generateLaporanStokPdf(
  rows: StokBatch[],
  bulan: number,
  tahun: number
): GeneratedPdfResult {
  const savedRows = rows.filter((r) => !r.isNew);
  if (savedRows.length === 0) {
    throw new Error("Tidak ada data bulan ini");
  }
  const groups = groupStokByObat(savedRows);
  if (groups.length === 0) {
    throw new Error("Tidak ada data bulan ini");
  }

  const namaBulan = NAMA_BULAN[bulan - 1] ?? String(bulan);
  const periodeLabel = `${namaBulan} ${tahun}`;
  const tanggalCetak = formatTanggalCetakHariIni();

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

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 10;
  const contentWidth = pageWidth - marginX * 2; // 190mm

  // Kop Posyandu ILP (halaman 1)
  doc.setFillColor(13, 122, 110); // #0D7A6E
  doc.rect(marginX, 10, contentWidth, 16, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("LAPORAN STOK OBAT PUSTU PLOSOKEREP", marginX + 4, 17);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Periode: ${periodeLabel}`, marginX + 4, 22.8);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("Posyandu ILP · Metode FEFO", pageWidth - marginX - 4, 16.5, {
    align: "right",
  });
  doc.setFont("helvetica", "normal");
  doc.text(`Tanggal cetak: ${tanggalCetak}`, pageWidth - marginX - 4, 22.2, {
    align: "right",
  });

  // Soft pink sub-bar
  doc.setFillColor(252, 232, 239); // #FCE8EF
  doc.rect(marginX, 26, contentWidth, 6, "F");
  doc.setDrawColor(240, 194, 211); // #F0C2D3
  doc.setLineWidth(0.2);
  doc.line(marginX, 26, marginX + contentWidth, 26);

  doc.setTextColor(140, 38, 76); // #8C264C
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text("Puskesmas Pembantu Plosokerep", marginX + 4, 30);
  doc.text("Wilayah Kerja POS-1 s.d. POS-4", pageWidth - marginX - 4, 30, {
    align: "right",
  });

  const body: RowInput[] = [];

  if (groups.length === 0) {
    body.push([
      {
        content: `Belum ada data stok obat untuk periode ${periodeLabel}.`,
        colSpan: 11,
        styles: { halign: "center", textColor: [84, 107, 102], cellPadding: 6 },
      },
    ]);
  } else {
    groups.forEach((group, groupIdx) => {
      const hasMultiple = group.batches.length >= 2;
      const zebraFill: [number, number, number] =
        groupIdx % 2 === 1 ? [252, 251, 248] : [255, 255, 255];

      group.batches.forEach((batch, batchIdx) => {
        const isEdFlag =
          batch.ed_level === "hampir_ed" || batch.ed_level === "sudah_ed";
        const pakaiStr =
          batch.pakai === null ||
          batch.pakai === undefined ||
          batch.pakai === ""
            ? "-"
            : String(toNumber(batch.pakai));
        const sisaStr =
          batch.sisa_fisik === null ||
          batch.sisa_fisik === undefined ||
          batch.sisa_fisik === ""
            ? "-"
            : String(toNumber(batch.sisa_fisik));
        const edStr = `${formatTanggalID(batch.tanggal_ed)}${isEdFlag ? " *" : ""}`;

        const row: RowInput = [];

        if (batchIdx === 0) {
          row.push({
            content: String(groupIdx + 1),
            rowSpan: group.batches.length,
            styles: { halign: "center", valign: "top", fillColor: zebraFill },
          });
          row.push({
            content: group.nama_obat,
            rowSpan: group.batches.length,
            styles: {
              halign: "left",
              valign: "top",
              fontStyle: "bold",
              textColor: [18, 51, 45],
              fillColor: zebraFill,
            },
          });
          row.push({
            content: group.satuan || "-",
            rowSpan: group.batches.length,
            styles: {
              halign: "center",
              valign: "top",
              textColor: [74, 99, 94],
              fillColor: zebraFill,
            },
          });
        }

        row.push(
          {
            content: batch.no_batch || "-",
            styles: { halign: "center", fillColor: zebraFill },
          },
          {
            content: edStr,
            styles: {
              halign: "center",
              fillColor: zebraFill,
              fontStyle: isEdFlag ? "bold" : "normal",
              textColor: isEdFlag ? [158, 28, 43] : [22, 46, 42],
            },
          },
          {
            content: String(toNumber(batch.awal)),
            styles: { halign: "right", fillColor: zebraFill },
          },
          {
            content: String(toNumber(batch.masuk)),
            styles: { halign: "right", fillColor: zebraFill },
          },
          {
            content: pakaiStr,
            styles: {
              halign: "right",
              fontStyle: "bold",
              textColor: [10, 90, 80],
              fillColor: [245, 251, 249],
            },
          },
          {
            content: String(toNumber(batch.kembali)),
            styles: { halign: "right", fillColor: zebraFill },
          },
          {
            content: String(toNumber(batch.jml_ed_keluar)),
            styles: { halign: "right", fillColor: zebraFill },
          },
          {
            content: sisaStr,
            styles: {
              halign: "right",
              fontStyle: "bold",
              textColor: [140, 38, 76],
              fillColor: [255, 247, 250],
            },
          }
        );

        body.push(row);
      });

      if (hasMultiple) {
        const subtotalPakai = group.batches.reduce(
          (sum, b) => sum + getBatchPakai(b),
          0
        );
        const subtotalSisa = group.batches.reduce(
          (sum, b) => sum + getBatchSisa(b),
          0
        );

        body.push([
          {
            content: `Subtotal ${group.nama_obat} (${group.batches.length} batch)`,
            colSpan: 7,
            styles: {
              halign: "right",
              fontStyle: "bold",
              fillColor: [243, 239, 230],
              textColor: [18, 51, 45],
            },
          },
          {
            content: String(subtotalPakai),
            styles: {
              halign: "right",
              fontStyle: "bold",
              fillColor: [226, 242, 238],
              textColor: [10, 90, 80],
            },
          },
          {
            content: "",
            colSpan: 2,
            styles: { fillColor: [243, 239, 230] },
          },
          {
            content: String(subtotalSisa),
            styles: {
              halign: "right",
              fontStyle: "bold",
              fillColor: [252, 232, 239],
              textColor: [140, 38, 76],
            },
          },
        ]);
      }
    });
  }

  autoTable(doc, {
    startY: 35,
    margin: { top: 10, right: marginX, bottom: 14, left: marginX },
    tableWidth: 190,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    theme: "grid",
    head: [
      [
        "No",
        "Nama Sediaan",
        "Satuan",
        "No Batch",
        "Tanggal ED",
        "Awal",
        "Masuk",
        "Pakai",
        "Kembali",
        "ED Keluar",
        "Sisa",
      ],
    ],
    body,
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      cellPadding: { top: 1.5, right: 1.2, bottom: 1.5, left: 1.2 },
      lineColor: [208, 218, 214],
      lineWidth: 0.15,
      textColor: [22, 46, 42],
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: [237, 246, 244],
      textColor: [14, 63, 55],
      fontStyle: "bold",
      fontSize: 8.5,
      halign: "center",
      valign: "middle",
      lineColor: [179, 206, 200],
      lineWidth: 0.2,
      cellPadding: { top: 1.8, right: 0.8, bottom: 1.8, left: 0.8 },
    },
    // Total tepat 190mm: 8+52+15+20+20+12+12+12+14+14+11 = 190
    columnStyles: {
      0: { cellWidth: 8, halign: "center" }, // No
      1: { cellWidth: 52, halign: "left" }, // Nama Sediaan
      2: { cellWidth: 15, halign: "center" }, // Satuan
      3: { cellWidth: 20, halign: "center" }, // No Batch
      4: { cellWidth: 20, halign: "center" }, // Tanggal ED
      5: { cellWidth: 12, halign: "right" }, // Awal
      6: { cellWidth: 12, halign: "right" }, // Masuk
      7: { cellWidth: 12, halign: "right" }, // Pakai
      8: { cellWidth: 14, halign: "right" }, // Kembali
      9: { cellWidth: 14, halign: "right" }, // ED Keluar
      10: { cellWidth: 11, halign: "right" }, // Sisa
    },
    didParseCell(data) {
      if (data.section === "head") {
        if (data.column.index === 1) {
          data.cell.styles.halign = "left";
        } else if (data.column.index === 7) {
          data.cell.styles.fillColor = [220, 238, 233];
          data.cell.styles.textColor = [10, 90, 80];
        } else if (data.column.index === 10) {
          data.cell.styles.fillColor = [252, 232, 239];
          data.cell.styles.textColor = [140, 38, 76];
        }
      }
      // Pastikan angka tidak terpotong ke baris baru
      if (data.section === "body" && data.column.index >= 5 && data.column.index <= 10) {
        data.cell.styles.overflow = "visible";
      }
    },
  });

  // Ringkasan, catatan kaki, dan tanda tangan
  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 45;

  const footerBlockHeight = 58;
  let y = finalY + 6;
  if (y + footerBlockHeight > pageHeight - 14) {
    doc.addPage();
    y = 12;
  }

  // Ringkasan box (7 kolom)
  const summaryItems = [
    { label: "Jenis Obat", value: String(summaryValueOrZero(groups.length)), color: [18, 51, 45] as [number, number, number] },
    { label: "Jumlah Batch", value: String(totalBatch), color: [18, 51, 45] as [number, number, number] },
    { label: "Stok Habis", value: String(stokHabis), color: [180, 35, 61] as [number, number, number] },
    { label: "Hampir ED", value: String(hampirEd), color: [180, 35, 61] as [number, number, number] },
    { label: "Sudah ED", value: String(sudahEd), color: [122, 16, 32] as [number, number, number] },
    { label: "Total Pakai", value: String(totalPakai), color: [10, 90, 80] as [number, number, number] },
    { label: "Total Sisa", value: String(totalSisa), color: [140, 38, 76] as [number, number, number] },
  ];

  doc.setFillColor(250, 247, 242);
  doc.setDrawColor(213, 221, 217);
  doc.setLineWidth(0.2);
  doc.rect(marginX, y, contentWidth, 14, "FD");

  const cellW = contentWidth / summaryItems.length;
  summaryItems.forEach((item, idx) => {
    const cx = marginX + idx * cellW + 2.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(84, 107, 102);
    doc.text(item.label, cx, y + 5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(item.color[0], item.color[1], item.color[2]);
    doc.text(item.value, cx, y + 11.2);
  });

  // Catatan kaki
  y += 19;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(74, 99, 94);
  doc.text(
    "Pakai dihitung dari sisa fisik: (Awal + Masuk) - Sisa - Kembali - ED Keluar.",
    marginX,
    y
  );
  doc.text(
    "* Hampir/sudah ED, dahulukan dipakai atau kembalikan ke apotik.",
    marginX,
    y + 4
  );

  // Tanda tangan
  y += 12;
  const leftSigX = marginX + 42;
  const rightSigX = pageWidth - marginX - 42;

  doc.setFontSize(8.5);
  doc.setTextColor(74, 99, 94);
  doc.text(`Plosokerep, ${tanggalCetak}`, rightSigX, y, { align: "center" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(18, 51, 45);
  doc.text("Petugas Obat", leftSigX, y + 5, { align: "center" });
  doc.text("Perawat/Bidan Wilayah", rightSigX, y + 5, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(61, 85, 80);
  doc.text("( ........................................ )", leftSigX, y + 23, {
    align: "center",
  });
  doc.text("( ........................................ )", rightSigX, y + 23, {
    align: "center",
  });

  // Nomor halaman di setiap halaman
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(107, 126, 121);
    doc.text(
      `Laporan Stok Obat Pustu Plosokerep · ${periodeLabel}`,
      marginX,
      pageHeight - 5.5
    );
    doc.text(
      `Halaman ${p} dari ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 5.5,
      { align: "right" }
    );
  }

  const safeBulan = namaBulan.replace(/\s+/g, "_");
  const namaFile = `Laporan_Stok_Obat_${safeBulan}_${tahun}.pdf`;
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
    // Biarkan tautan cadangan di UI tetap bisa diklik pengguna
  }

  return { url, filename: namaFile };
}

function summaryValueOrZero(n: number): number {
  return Number.isFinite(n) ? n : 0;
}
