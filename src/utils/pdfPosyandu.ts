import { jsPDF } from "jspdf";
import autoTable, { type RowInput } from "jspdf-autotable";
import type {
  KunjunganPosyandu,
  LaporanBulananPosyandu,
  SasaranPosyandu,
} from "../posyanduTypes";
import { formatTanggalID, NAMA_BULAN, normalizeDateInput, toNumber } from "./format";
import {
  extractDaftarRujuk,
  getAlasanRujuk,
  getKelompokUsia,
  getTodayISO,
  hitungUmur,
  isItemRujuk,
} from "./posyandu";
import {
  classifyIMT5,
  formatJenisKelaminFull,
  formatPerilakuYaTidak,
  formatRiwayatCardText,
  getAksSummary,
  getEdukasiText,
  getMataInfo,
  getSkilasSummary,
  getTelingaInfo,
  type RekapCounts,
  type RekapitulasiPosyanduResult,
} from "./posyanduLaporan";
import {
  formatPct,
  SASARAN_RIIL_FOOTNOTE,
  type CoverageCell,
  type LaporanDataSasaranResult,
} from "./sasaranRiil";
import type { GeneratedPdfResult } from "./pdfLaporan";
import { getKlasterFromDates } from "./whoAnak";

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

function triggerPdfDownload(doc: jsPDF, namaFile: string): GeneratedPdfResult {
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

function sanitizeFileSegment(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40) || "Data";
}

function valOrDash(v: unknown): string {
  if (v === null || v === undefined) return "-";
  const s = String(v).trim();
  return s || "-";
}

/**
 * A. PDF Hitam-Putih A4 Landscape: Kartu Bantu Pemeriksaan Usia Dewasa dan Lansia (Per Orang)
 */
export function generateKartuBantuPdf(
  sasaran: SasaranPosyandu,
  kunjungan12Bulan: KunjunganPosyandu[],
  posyanduLabel: string,
  bulan: number,
  tahun: number
): GeneratedPdfResult {
  const namaBulan = NAMA_BULAN[bulan - 1] ?? String(bulan);
  const periodeLabel = `${namaBulan} ${tahun}`;
  const tanggalCetak = formatTanggalID(getTodayISO());

  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 297
  const pageHeight = doc.internal.pageSize.getHeight(); // 210
  const marginX = 8;
  const contentWidth = pageWidth - marginX * 2; // 281

  const umur = hitungUmur(sasaran.tanggal_lahir, getTodayISO());
  const kelompok =
    getKlasterFromDates(
      sasaran.tanggal_lahir,
      getTodayISO(),
      sasaran.kelompok
    ) ||
    getKelompokUsia(umur) ||
    String(sasaran.kelompok || "");
  const isLansia = kelompok.toLowerCase() === "lansia";
  const hasSkilasOrAks =
    isLansia ||
    kunjungan12Bulan.some(
      (k) => getSkilasSummary(k).hasData || getAksSummary(k).hasData
    );

  // Kop hitam putih tegas
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.rect(marginX, 8, contentWidth, 16);
  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(
    "KARTU BANTU PEMERIKSAAN USIA DEWASA DAN LANSIA",
    pageWidth / 2,
    14.5,
    { align: "center" }
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(
    `${posyanduLabel}  |  Kelurahan Plosokerep  |  Puskesmas Pembantu Plosokerep`,
    pageWidth / 2,
    20.5,
    { align: "center" }
  );

  // Blok Identitas & Riwayat (hitam putih, 4 kolom: label-nilai-label-nilai)
  const alamatFull = [sasaran.alamat, sasaran.rt_rw ? `RT/RW ${sasaran.rt_rw}` : ""]
    .filter(Boolean)
    .join(", ") || "-";

  autoTable(doc, {
    startY: 27,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    theme: "grid",
    body: [
      [
        "Nama Lengkap",
        valOrDash(sasaran.nama),
        "NIK",
        valOrDash(sasaran.nik),
      ],
      [
        "Tanggal Lahir / Umur",
        `${sasaran.tanggal_lahir ? formatTanggalID(sasaran.tanggal_lahir) : "-"} (${umur !== null ? `${umur} th` : "-"} · ${kelompok})`,
        "Jenis Kelamin",
        formatJenisKelaminFull(sasaran.jenis_kelamin),
      ],
      [
        "Alamat / RT-RW",
        alamatFull,
        "No. HP",
        valOrDash(sasaran.no_hp),
      ],
      [
        "Status Perkawinan",
        valOrDash(sasaran.status_perkawinan),
        "Pekerjaan",
        valOrDash(sasaran.pekerjaan),
      ],
      [
        "Riwayat Keluarga",
        formatRiwayatCardText(sasaran.riwayat_keluarga),
        "Riwayat Diri Sendiri",
        formatRiwayatCardText(sasaran.riwayat_diri),
      ],
      [
        "Perilaku Berisiko",
        `Merokok: ${formatPerilakuYaTidak(sasaran.merokok)}  |  Tinggi Gula: ${formatPerilakuYaTidak(sasaran.tinggi_gula)}  |  Tinggi Garam: ${formatPerilakuYaTidak(sasaran.tinggi_garam)}  |  Tinggi Lemak: ${formatPerilakuYaTidak(sasaran.tinggi_lemak)}`,
        "Periode 12 Bln s.d.",
        periodeLabel,
      ],
    ],
    styles: {
      font: "helvetica",
      fontSize: 7.5,
      cellPadding: 1.5,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.2,
      valign: "middle",
    },
    columnStyles: {
      0: { cellWidth: 34, fontStyle: "bold", fillColor: [242, 242, 242] },
      1: { cellWidth: 112 },
      2: { cellWidth: 34, fontStyle: "bold", fillColor: [242, 242, 242] },
      3: { cellWidth: 101 },
    },
  });

  const afterIdY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 68) + 5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(0, 0, 0);
  doc.text(
    `RIWAYAT KUNJUNGAN 12 BULAN TERAKHIR (${kunjungan12Bulan.length} Kunjungan)`,
    marginX,
    afterIdY
  );

  const headRow: string[] = [
    "Tanggal",
    "Jenis",
    "BB",
    "TB",
    "IMT",
    "Kat. IMT",
    "LP",
    "LiLA",
    "TD",
    "GDS",
    "Kol",
    "AU",
    "Mata",
    "Telinga",
    "Keluhan",
    "Penilaian",
    "Edukasi",
    "Rujuk & Alasan",
    "Jadwal Kembali",
  ];
  if (hasSkilasOrAks) {
    headRow.push("SKILAS", "AKS");
  }

  const colCount = headRow.length;
  const bodyRows: RowInput[] =
    kunjungan12Bulan.length === 0
      ? [
          [
            {
              content: "Belum ada kunjungan dalam 12 bulan terakhir.",
              colSpan: colCount,
              styles: { halign: "center", cellPadding: 4 },
            },
          ],
        ]
      : kunjungan12Bulan.map((k) => {
          const imt5 = classifyIMT5(k.bb, k.tb, k.imt, k.kategori_imt);
          const tdStr =
            k.sistol && k.diastol ? `${k.sistol}/${k.diastol}` : "-";
          const mata = getMataInfo(k);
          const telinga = getTelingaInfo(k);
          const rujuk = isItemRujuk(k);
          const alasan = getAlasanRujuk(k);
          const rujukStr = rujuk ? `Ya${alasan ? `: ${alasan}` : ""}` : "Tidak";
          const row: string[] = [
            formatTanggalID(k.tanggal),
            valOrDash(k.jenis_kunjungan || "Baru"),
            valOrDash(k.bb),
            valOrDash(k.tb),
            imt5.value !== null ? imt5.value.toFixed(1) : "-",
            imt5.label,
            valOrDash(k.lingkar_perut),
            valOrDash(k.lila),
            tdStr,
            valOrDash(k.gds),
            valOrDash(k.kolesterol),
            valOrDash(k.asam_urat),
            mata.label,
            telinga.label,
            valOrDash(k.keluhan),
            valOrDash(k.penilaian),
            getEdukasiText(k),
            rujukStr,
            k.jadwal_kembali ? formatTanggalID(normalizeDateInput(k.jadwal_kembali)) : "-",
          ];
          if (hasSkilasOrAks) {
            row.push(getSkilasSummary(k).label, getAksSummary(k).label);
          }
          return row;
        });

  const colStyles: Record<number, { cellWidth: number; halign?: "left" | "center" | "right" }> =
    hasSkilasOrAks
      ? {
          0: { cellWidth: 16, halign: "center" },
          1: { cellWidth: 9, halign: "center" },
          2: { cellWidth: 8, halign: "center" },
          3: { cellWidth: 8, halign: "center" },
          4: { cellWidth: 8, halign: "center" },
          5: { cellWidth: 13, halign: "center" },
          6: { cellWidth: 8, halign: "center" },
          7: { cellWidth: 8, halign: "center" },
          8: { cellWidth: 13, halign: "center" },
          9: { cellWidth: 9, halign: "center" },
          10: { cellWidth: 9, halign: "center" },
          11: { cellWidth: 8, halign: "center" },
          12: { cellWidth: 12, halign: "center" },
          13: { cellWidth: 12, halign: "center" },
          14: { cellWidth: 20, halign: "left" },
          15: { cellWidth: 20, halign: "left" },
          16: { cellWidth: 27, halign: "left" },
          17: { cellWidth: 23, halign: "left" },
          18: { cellWidth: 16, halign: "center" },
          19: { cellWidth: 17, halign: "center" },
          20: { cellWidth: 17, halign: "center" },
        }
      : {
          0: { cellWidth: 17, halign: "center" },
          1: { cellWidth: 10, halign: "center" },
          2: { cellWidth: 9, halign: "center" },
          3: { cellWidth: 9, halign: "center" },
          4: { cellWidth: 9, halign: "center" },
          5: { cellWidth: 14, halign: "center" },
          6: { cellWidth: 9, halign: "center" },
          7: { cellWidth: 9, halign: "center" },
          8: { cellWidth: 14, halign: "center" },
          9: { cellWidth: 10, halign: "center" },
          10: { cellWidth: 10, halign: "center" },
          11: { cellWidth: 9, halign: "center" },
          12: { cellWidth: 14, halign: "center" },
          13: { cellWidth: 14, halign: "center" },
          14: { cellWidth: 24, halign: "left" },
          15: { cellWidth: 24, halign: "left" },
          16: { cellWidth: 32, halign: "left" },
          17: { cellWidth: 27, halign: "left" },
          18: { cellWidth: 17, halign: "center" },
        };

  autoTable(doc, {
    startY: afterIdY + 2,
    margin: { top: 10, left: marginX, right: marginX, bottom: 14 },
    tableWidth: contentWidth,
    showHead: "everyPage",
    theme: "grid",
    head: [headRow],
    body: bodyRows,
    styles: {
      font: "helvetica",
      fontSize: 6.2,
      cellPadding: 1.1,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.15,
      overflow: "linebreak",
      valign: "top",
    },
    headStyles: {
      fillColor: [235, 235, 235],
      textColor: [0, 0, 0],
      fontStyle: "bold",
      halign: "center",
      valign: "middle",
      lineColor: [0, 0, 0],
      lineWidth: 0.2,
    },
    columnStyles: colStyles,
  });

  // Ringkasan temuan SKILAS & AKS untuk Lansia bila ada
  const temuanLansia = kunjungan12Bulan
    .map((k) => {
      const sk = getSkilasSummary(k);
      const ak = getAksSummary(k);
      if (!sk.hasData && !ak.hasData) return null;
      return [
        formatTanggalID(k.tanggal),
        sk.hasData
          ? `${sk.label}${sk.temuan.length > 0 ? `: ${sk.temuan.join("; ")}` : ""}`
          : "-",
        ak.hasData ? ak.label : "-",
      ];
    })
    .filter((r): r is string[] => r !== null);

  if (temuanLansia.length > 0) {
    const skY =
      ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
        ?.finalY ?? 120) + 5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(0, 0, 0);
    doc.text("RINCIAN HASIL SKILAS DAN AKS (LANSIA)", marginX, skY);
    autoTable(doc, {
      startY: skY + 2,
      margin: { top: 10, left: marginX, right: marginX, bottom: 14 },
      tableWidth: contentWidth,
      theme: "grid",
      head: [["Tanggal", "Hasil SKILAS", "Hasil AKS"]],
      body: temuanLansia,
      styles: {
        font: "helvetica",
        fontSize: 7,
        cellPadding: 1.5,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.15,
      },
      headStyles: {
        fillColor: [235, 235, 235],
        textColor: [0, 0, 0],
        fontStyle: "bold",
        halign: "center",
      },
      columnStyles: {
        0: { cellWidth: 28, halign: "center" },
        1: { cellWidth: 205 },
        2: { cellWidth: 48, halign: "center" },
      },
    });
  }

  // Footer nomor halaman
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(0, 0, 0);
    doc.text(
      `Kartu Bantu Dewasa & Lansia · ${posyanduLabel} · Kelurahan Plosokerep · Dicetak ${tanggalCetak}`,
      marginX,
      pageHeight - 5
    );
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 5, {
      align: "right",
    });
  }

  const fileName = `Kartu_Bantu_${sanitizeFileSegment(sasaran.nama)}_${sanitizeFileSegment(namaBulan)}_${tahun}.pdf`;
  return triggerPdfDownload(doc, fileName);
}

function countsToRow(label: string, c: RekapCounts, bold = false): RowInput {
  const vals = [
    c.hadir,
    c.baru,
    c.lama,
    c.imt_sangat_kurus,
    c.imt_kurus,
    c.imt_normal,
    c.imt_gemuk,
    c.imt_obesitas,
    c.lp_berisiko,
    c.lp_tidak_berisiko,
    c.td_normal,
    c.td_tinggi,
    c.gds_normal,
    c.gds_tinggi,
    c.kolesterol_normal,
    c.kolesterol_tinggi,
    c.asam_urat_normal,
    c.asam_urat_tinggi,
    c.puma_rujuk,
    c.gejala_tbc,
    c.skilas_bermasalah,
    c.aks_tidak_mandiri,
    c.gangguan_mata,
    c.gangguan_telinga,
    c.edukasi,
    c.pmt,
    c.dirujuk,
  ];
  const boldFill: [number, number, number] = [240, 240, 240];
  return [
    {
      content: label,
      styles: bold
        ? { fontStyle: "bold", fillColor: boldFill, halign: "left" }
        : { halign: "left" },
    },
    ...vals.map((v) => ({
      content: String(v),
      styles: bold
        ? { fontStyle: "bold" as const, fillColor: boldFill, halign: "center" as const }
        : { halign: "center" as const },
    })),
  ];
}

/**
 * B. PDF Hitam-Putih A4 Landscape: Rekapitulasi Bulanan Dewasa dan Lansia (Kemenkes)
 * Satu tabel per posyandu per bulan.
 */
export function generateRekapitulasiKemenkesPdf(
  rekapList: RekapitulasiPosyanduResult[],
  bulan: number,
  tahun: number
): GeneratedPdfResult {
  const namaBulan = NAMA_BULAN[bulan - 1] ?? String(bulan);
  const periodeLabel = `${namaBulan} ${tahun}`;
  const tanggalCetak = formatTanggalID(getTodayISO());

  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 297
  const pageHeight = doc.internal.pageSize.getHeight(); // 210
  const marginX = 7;
  const contentWidth = pageWidth - marginX * 2; // 283

  rekapList.forEach((rekap, idx) => {
    if (idx > 0) doc.addPage();
    const posLabel = `Posyandu ILP ${rekap.posyandu} Plosokerep`;

    // Kop hitam putih tegas
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.rect(marginX, 8, contentWidth, 16);
    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(
      "REKAPITULASI BULANAN POSYANDU ILP DEWASA DAN LANSIA",
      pageWidth / 2,
      14.5,
      { align: "center" }
    );
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(
      `${posLabel}  |  Kelurahan Plosokerep  |  Periode: ${periodeLabel}`,
      pageWidth / 2,
      20.5,
      { align: "center" }
    );

    const headRows: RowInput[] = [
      [
        { content: "Klaster / JK", rowSpan: 2, styles: { valign: "middle" } },
        { content: "Sasaran", colSpan: 3 },
        { content: "IMT", colSpan: 5 },
        { content: "LP", colSpan: 2 },
        { content: "TD", colSpan: 2 },
        { content: "GDS", colSpan: 2 },
        { content: "Kolesterol", colSpan: 2 },
        { content: "Asam Urat", colSpan: 2 },
        { content: "Skrining", colSpan: 6 },
        { content: "Layanan", colSpan: 3 },
      ],
      [
        "Hdr",
        "Baru",
        "Lama",
        "SK",
        "K",
        "N",
        "G",
        "Ob",
        "Ber",
        "Tdk",
        "N",
        "T",
        "N",
        "T",
        "N",
        "T",
        "N",
        "T",
        "PUMA",
        "TBC",
        "SKLS",
        "AKS",
        "Mata",
        "Tlga",
        "Edu",
        "PMT",
        "Rjk",
      ],
    ];

    const bodyRows: RowInput[] = [
      countsToRow("Dewasa - Laki-laki", rekap.dewasaL),
      countsToRow("Dewasa - Perempuan", rekap.dewasaP),
      countsToRow("Subtotal Dewasa", rekap.dewasaSubtotal, true),
      countsToRow("Lansia - Laki-laki", rekap.lansiaL),
      countsToRow("Lansia - Perempuan", rekap.lansiaP),
      countsToRow("Subtotal Lansia", rekap.lansiaSubtotal, true),
      countsToRow("TOTAL (Dewasa + Lansia)", rekap.total, true),
    ];

    const numColWidth = (contentWidth - 36) / 27; // ~9.15mm each
    const colStyles: Record<number, { cellWidth: number; halign?: "left" | "center" }> = {
      0: { cellWidth: 36, halign: "left" },
    };
    for (let i = 1; i <= 27; i += 1) {
      colStyles[i] = { cellWidth: numColWidth, halign: "center" };
    }

    autoTable(doc, {
      startY: 28,
      margin: { left: marginX, right: marginX },
      tableWidth: contentWidth,
      theme: "grid",
      head: headRows,
      body: bodyRows,
      styles: {
        font: "helvetica",
        fontSize: 6.3,
        cellPadding: 1.4,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.18,
        valign: "middle",
      },
      headStyles: {
        fillColor: [232, 232, 232],
        textColor: [0, 0, 0],
        fontStyle: "bold",
        halign: "center",
        fontSize: 5.8,
        cellPadding: 1.1,
        lineColor: [0, 0, 0],
        lineWidth: 0.2,
      },
      columnStyles: colStyles,
    });

    let y =
      ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
        ?.finalY ?? 80) + 3.5;

    doc.setFont("helvetica", "italic");
    doc.setFontSize(6.5);
    doc.setTextColor(0, 0, 0);
    doc.text(
      "Keterangan: Hdr=Hadir, SK=Sangat Kurus, K=Kurus, N=Normal, G=Gemuk, Ob=Obesitas, LP Ber/Tdk=Lingkar Perut Berisiko/Tidak, T=Tinggi, PUMA=PUMA Rujuk, TBC=Gejala TBC, SKLS=SKILAS Bermasalah, AKS=AKS Tdk Mandiri, Tlga=Gangg. Telinga, Edu=Edukasi, Rjk=Dirujuk.",
      marginX,
      y
    );

    if (rekap.source === "backend_only" && rekap.backendRingkasan) {
      y += 4;
      const b = rekap.backendRingkasan;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.text(
        `Catatan: Rincian kunjungan per baris belum tersedia dari server. Ringkasan laporan_bulanan: Hadir=${toNumber(b.total_hadir)}, Dewasa=${toNumber(b.dewasa)}, Lansia=${toNumber(b.lansia)}, TD Tinggi=${toNumber(b.td_tinggi)}, GDS Tinggi=${toNumber(b.gds_tinggi)}, Obesitas=${toNumber(b.obesitas)}, Dirujuk=${toNumber(b.total_dirujuk)}.`,
        marginX,
        y
      );
    }

    y += 7;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text(
      `DAFTAR NAMA SASARAN DIRUJUK (${rekap.daftarRujuk.length})`,
      marginX,
      y
    );

    const rujukBody: RowInput[] =
      rekap.daftarRujuk.length === 0
        ? [
            [
              {
                content: `Tidak ada sasaran yang dirujuk pada ${periodeLabel}.`,
                colSpan: 6,
                styles: { halign: "center", cellPadding: 3 },
              },
            ],
          ]
        : rekap.daftarRujuk.map((r, rIdx) => [
            String(rIdx + 1),
            String(r.nama || "-"),
            String(r.nik || "-"),
            `${r.umur ?? "-"} th / ${String(r.jenis_kelamin || "-")} / ${String(r.kelompok || "-")}`,
            r.tanggal ? formatTanggalID(String(r.tanggal)) : "-",
            String(r.alasan_rujuk || r.alasan || "-"),
          ]);

    autoTable(doc, {
      startY: y + 2,
      margin: { top: 10, left: marginX, right: marginX, bottom: 14 },
      tableWidth: contentWidth,
      showHead: "everyPage",
      theme: "grid",
      head: [["No", "Nama Sasaran", "NIK", "Umur / JK / Klaster", "Tanggal", "Alasan Rujuk"]],
      body: rujukBody,
      styles: {
        font: "helvetica",
        fontSize: 7.2,
        cellPadding: 1.5,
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
      columnStyles: {
        0: { cellWidth: 10, halign: "center" },
        1: { cellWidth: 56, halign: "left", fontStyle: "bold" },
        2: { cellWidth: 36, halign: "center" },
        3: { cellWidth: 42, halign: "center" },
        4: { cellWidth: 26, halign: "center" },
        5: { cellWidth: 113, halign: "left" },
      },
    });

    // Tanda tangan
    let sigY =
      ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
        ?.finalY ?? y + 20) + 10;
    if (sigY + 26 > pageHeight - 12) {
      doc.addPage();
      sigY = 20;
    }

    const leftX = marginX + 55;
    const rightX = pageWidth - marginX - 55;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(`Plosokerep, ${tanggalCetak}`, rightX, sigY, { align: "center" });
    doc.setFont("helvetica", "bold");
    doc.text("Kader Posyandu", leftX, sigY + 4.5, { align: "center" });
    doc.text("Perawat / Bidan Wilayah", rightX, sigY + 4.5, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.text("( ........................................ )", leftX, sigY + 20, { align: "center" });
    doc.text("( ........................................ )", rightX, sigY + 20, { align: "center" });
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(0, 0, 0);
    doc.text(
      `Rekapitulasi Bulanan Posyandu ILP Dewasa & Lansia · Kelurahan Plosokerep · ${periodeLabel} · Dicetak ${tanggalCetak}`,
      marginX,
      pageHeight - 5
    );
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 5, {
      align: "right",
    });
  }

  const posSeg =
    rekapList.length === 1 ? `Pos${rekapList[0].posyandu}` : "Semua_Posyandu";
  const fileName = `Rekap_Kemenkes_${posSeg}_${sanitizeFileSegment(namaBulan)}_${tahun}.pdf`;
  return triggerPdfDownload(doc, fileName);
}

function coverageRowToPdf(
  label: string,
  cell: CoverageCell,
  bold = false
): RowInput {
  const fill: [number, number, number] = [240, 240, 240];
  const s = (halign: "left" | "center") =>
    bold ? { fontStyle: "bold" as const, fillColor: fill, halign } : { halign };
  return [
    { content: label, styles: s("left") },
    { content: String(cell.riil), styles: s("center") },
    { content: String(cell.terdaftar), styles: s("center") },
    { content: String(cell.hadirBulanIni), styles: s("center") },
    { content: formatPct(cell.cakupanRiilPct), styles: s("center") },
    { content: formatPct(cell.cakupanTerdaftarPct), styles: s("center") },
    { content: String(cell.hadirKumulatif), styles: s("center") },
    { content: formatPct(cell.cakupanKumulatifRiilPct), styles: s("center") },
  ];
}

/**
 * C & D. PDF Hitam-Putih A4 Landscape: Laporan Data Sasaran (Dua Penyebut) + Daftar Tidak Hadir
 */
export function generateLaporanDataSasaranPdf(
  report: LaporanDataSasaranResult,
  bulan: number,
  tahun: number
): GeneratedPdfResult {
  const namaBulan = NAMA_BULAN[bulan - 1] ?? String(bulan);
  const periodeLabel = `${namaBulan} ${tahun}`;
  const tanggalCetak = formatTanggalID(getTodayISO());

  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 8;
  const contentWidth = pageWidth - marginX * 2;

  report.perPosyandu.forEach((posReport, idx) => {
    if (idx > 0) doc.addPage();

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.rect(marginX, 8, contentWidth, 16);
    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(
      "LAPORAN DATA SASARAN & CAKUPAN (DUA PENYEBUT)",
      pageWidth / 2,
      14.5,
      { align: "center" }
    );
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(
      `Posyandu ILP ${posReport.posyandu} (${posReport.rwLabel})  |  Kelurahan Plosokerep  |  Periode: ${periodeLabel}`,
      pageWidth / 2,
      20.5,
      { align: "center" }
    );

    const bodyRows: RowInput[] = [];
    for (const r of posReport.rows) {
      bodyRows.push(coverageRowToPdf(`${r.kelompok_umur} th - Laki-laki`, r.L));
      bodyRows.push(coverageRowToPdf(`${r.kelompok_umur} th - Perempuan`, r.P));
      bodyRows.push(coverageRowToPdf(`Subtotal ${r.kelompok_umur} th`, r.total, true));
    }
    bodyRows.push(coverageRowToPdf(`Total Pos ${posReport.posyandu} - Laki-laki`, posReport.totalL, true));
    bodyRows.push(coverageRowToPdf(`Total Pos ${posReport.posyandu} - Perempuan`, posReport.totalP, true));
    bodyRows.push(coverageRowToPdf(`TOTAL POSYANDU ${posReport.posyandu}`, posReport.total, true));

    if (idx === report.perPosyandu.length - 1 && report.perPosyandu.length > 1) {
      bodyRows.push(coverageRowToPdf("TOTAL KELURAHAN (L)", report.kelurahanTotalL, true));
      bodyRows.push(coverageRowToPdf("TOTAL KELURAHAN (P)", report.kelurahanTotalP, true));
      bodyRows.push(coverageRowToPdf("TOTAL KELURAHAN (RW 1-7)", report.kelurahanTotal, true));
    }

    autoTable(doc, {
      startY: 28,
      margin: { left: marginX, right: marginX },
      tableWidth: contentWidth,
      theme: "grid",
      head: [
        [
          "Kelompok Umur / JK",
          "Sasaran Riil",
          "Terdaftar Aktif",
          "Hadir Bulan Ini",
          "Cakupan Riil (%)",
          "Cakupan Terdaftar (%)",
          `Kumulatif Jan–${namaBulan.slice(0, 3)}`,
          "Cakupan Kum. Riil (%)",
        ],
      ],
      body: bodyRows,
      styles: {
        font: "helvetica",
        fontSize: 7.5,
        cellPadding: 1.5,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.18,
      },
      headStyles: {
        fillColor: [232, 232, 232],
        textColor: [0, 0, 0],
        fontStyle: "bold",
        halign: "center",
      },
      columnStyles: {
        0: { cellWidth: 61, halign: "left" },
        1: { cellWidth: 28, halign: "center" },
        2: { cellWidth: 30, halign: "center" },
        3: { cellWidth: 30, halign: "center" },
        4: { cellWidth: 32, halign: "center" },
        5: { cellWidth: 34, halign: "center" },
        6: { cellWidth: 32, halign: "center" },
        7: { cellWidth: 34, halign: "center" },
      },
    });

    let y =
      ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
        ?.finalY ?? 95) + 4;
    doc.setFont("helvetica", "italic");
    doc.setFontSize(7);
    doc.text(SASARAN_RIIL_FOOTNOTE, marginX, y);

    y += 7;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text(
      `DAFTAR TIDAK HADIR / KUNJUNGAN RUMAH (${posReport.tidakHadir.length} orang)`,
      marginX,
      y
    );
    y += 4;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text(
      `Terdaftar ${posReport.total.terdaftar} dari sasaran riil ${posReport.total.riil}, belum terdata ${posReport.belumTerdata} orang.`,
      marginX,
      y
    );

    const thBody: RowInput[] =
      posReport.tidakHadir.length === 0
        ? [
            [
              {
                content: "Semua sasaran terdaftar aktif telah hadir bulan ini.",
                colSpan: 6,
                styles: { halign: "center", cellPadding: 3 },
              },
            ],
          ]
        : posReport.tidakHadir.map((item, i) => [
            String(i + 1),
            item.nama,
            item.nik || "-",
            `${item.umur ?? "-"} th / ${item.jenis_kelamin || "-"} / ${item.kelompok_umur || "-"}`,
            [item.alamat, item.rt_rw ? `RT/RW ${item.rt_rw}` : ""].filter(Boolean).join(", ") || "-",
            `${item.no_hp || "-"}${item.kunjungan_terakhir ? ` · Kunj. terakhir: ${formatTanggalID(item.kunjungan_terakhir)}` : ""}`,
          ]);

    autoTable(doc, {
      startY: y + 2,
      margin: { top: 10, left: marginX, right: marginX, bottom: 14 },
      tableWidth: contentWidth,
      showHead: "everyPage",
      theme: "grid",
      head: [["No", "Nama Sasaran", "NIK", "Umur / JK / Klp", "Alamat / RT-RW", "No. HP & Kunj. Terakhir"]],
      body: thBody,
      styles: {
        font: "helvetica",
        fontSize: 7,
        cellPadding: 1.4,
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
      columnStyles: {
        0: { cellWidth: 10, halign: "center" },
        1: { cellWidth: 52, halign: "left", fontStyle: "bold" },
        2: { cellWidth: 34, halign: "center" },
        3: { cellWidth: 40, halign: "center" },
        4: { cellWidth: 78, halign: "left" },
        5: { cellWidth: 67, halign: "left" },
      },
    });
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(0, 0, 0);
    doc.text(
      `Laporan Data Sasaran Dua Penyebut · Kelurahan Plosokerep · ${periodeLabel} · Dicetak ${tanggalCetak}`,
      marginX,
      pageHeight - 5
    );
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 5, {
      align: "right",
    });
  }

  const posSeg =
    report.perPosyandu.length === 1
      ? `Pos${report.perPosyandu[0].posyandu}`
      : "Semua_Posyandu";
  const fileName = `Data_Sasaran_Cakupan_${posSeg}_${sanitizeFileSegment(namaBulan)}_${tahun}.pdf`;
  return triggerPdfDownload(doc, fileName);
}
