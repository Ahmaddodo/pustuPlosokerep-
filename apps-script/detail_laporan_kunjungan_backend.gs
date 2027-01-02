/**
 * PATCH APPS SCRIPT POSYANDU ILP PUSTU PLOSOKEREP
 * Penyimpanan penuh jawaban kuesioner di kolom `detail_json` +
 * kolom laporan baru di ujung kanan sheet `kunjungan` (setelah `tanggal_tindak_lanjut`).
 *
 * TIDAK menggeser kolom lama!
 *
 * Kolom baru yang ditambahkan otomatis di ujung kanan (bila belum ada):
 * - Anak:
 *     lingkar_kepala, posisi_ukur, bb_u_kategori, tb_u_kategori, bb_tb_kategori,
 *     naik_berat, vitamin_a, obat_cacing, kpsp_hasil, asi_eksklusif
 * - Dewasa/Lansia:
 *     merokok, aktivitas_fisik_kurang, buah_sayur_kurang,
 *     konsumsi_gula_tinggi, konsumsi_garam_tinggi, konsumsi_lemak_tinggi
 *
 * Cara pasang:
 * 1. Salin file ini ke file .gs baru di proyek Apps Script (mis. detail_laporan_kunjungan_backend.gs).
 * 2. Di handler `simpan_kunjungan` (SETELAH baris kunjungan dibuat/ditemukan pada `rowNum`),
 *    panggil satu baris ini:
 *
 *      simpanDetailDanKolomLaporanKunjungan_(sheet, rowNum, payloadKunjungan, body);
 *
 *    PENTING — Cek seluruh kode `simpan_kunjungan` yang menulis `detail_json`!
 *    Jika ada kode yang menulis `{ saran_rujuk: ... }` langsung ke kolom `detail_json`,
 *    ITU yang membuat isi kuesioner hilang dan tersisa hanya `{"saran_rujuk":...}`.
 *    Ganti penulisan langsung itu dengan:
 *
 *      simpanSaranRujukKeDetail_(sheet, rowNum, saranRujukObj);
 *
 *    Dan pastikan TIDAK ada baris lain setelahnya yang menimpa `detail_json` menjadi "{}"!
 *
 * 3. Di fungsi pembaca baris sheet -> objek (yang dipakai `antrian_hari_ini`, `list_kunjungan`,
 *    `riwayat_sasaran`), pastikan `detail` dan `detail_json` keduanya terisi:
 *
 *      if (obj.detail_json && !obj.detail) {
 *        try { obj.detail = JSON.parse(obj.detail_json); } catch (e) { obj.detail = {}; }
 *      }
 *
 * 4. (Opsional) Jalankan `initKolomLaporanKunjungan()` sekali dari editor Apps Script
 *    agar seluruh header kolom baru langsung tampil di sheet `kunjungan`.
 * 5. Deploy ulang Web App: Deploy -> Manage deployments -> Edit -> Version: New version -> Deploy.
 */

var KUNJUNGAN_NEW_REPORT_HEADERS = [
  // Anak (Bayi, Balita, Apras)
  "lingkar_kepala",
  "posisi_ukur",
  "bb_u_kategori",
  "tb_u_kategori",
  "bb_tb_kategori",
  "naik_berat",
  "vitamin_a",
  "obat_cacing",
  "kpsp_hasil",
  "asi_eksklusif",
  // Dewasa & Lansia
  "merokok",
  "aktivitas_fisik_kurang",
  "buah_sayur_kurang",
  "konsumsi_gula_tinggi",
  "konsumsi_garam_tinggi",
  "konsumsi_lemak_tinggi",
];

function initKolomLaporanKunjungan() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("kunjungan");
  if (!sheet) {
    throw new Error('Sheet "kunjungan" tidak ditemukan.');
  }
  return ensureKunjunganReportHeaders_(sheet);
}

/**
 * Menambahkan header `detail_json` (jika belum ada) dan 16 kolom laporan baru
 * tepat di ujung kanan header yang ada (setelah `tanggal_tindak_lanjut`).
 * Tidak pernah menyisipkan atau menggeser kolom lama.
 */
function ensureKunjunganReportHeaders_(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) {
    throw new Error('Sheet "kunjungan" belum memiliki baris header.');
  }
  var headers = sheet
    .getRange(1, 1, 1, lastCol)
    .getValues()[0]
    .map(function (h) {
      return String(h || "").trim();
    });
  var lowerMap = {};
  for (var i = 0; i < headers.length; i++) {
    var key = headers[i].toLowerCase();
    if (key) lowerMap[key] = i + 1; // 1-based column index
  }

  var required = ["detail_json"].concat(KUNJUNGAN_NEW_REPORT_HEADERS);
  var nextCol = lastCol;
  for (var r = 0; r < required.length; r++) {
    var name = required[r];
    var lower = name.toLowerCase();
    if (!lowerMap[lower]) {
      nextCol += 1;
      sheet.getRange(1, nextCol).setValue(name);
      lowerMap[lower] = nextCol;
    }
  }
  return lowerMap;
}

function parseDetailObjectSafe_(raw) {
  if (!raw) return {};
  if (typeof raw === "object" && !Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    var current = raw.trim();
    if (!current || current === "{}") return {};
    for (var i = 0; i < 2; i++) {
      if (typeof current !== "string") break;
      try {
        current = JSON.parse(current);
      } catch (e) {
        return {};
      }
    }
    if (current && typeof current === "object" && !Array.isArray(current)) {
      return current;
    }
  }
  return {};
}

function isPlainObject_(val) {
  return Boolean(val && typeof val === "object" && !Array.isArray(val));
}

function pruneEmptyDetailObj_(obj) {
  if (!isPlainObject_(obj)) return {};
  var out = {};
  for (var k in obj) {
    if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
    var val = obj[k];
    if (val === null || val === undefined) continue;
    if (typeof val === "string") {
      if (val.trim() !== "") out[k] = val;
      continue;
    }
    if (typeof val === "number") {
      if (!isNaN(val) && isFinite(val)) out[k] = val;
      continue;
    }
    if (typeof val === "boolean") {
      out[k] = val;
      continue;
    }
    if (Array.isArray(val)) {
      if (val.length > 0) out[k] = val;
      continue;
    }
    if (isPlainObject_(val)) {
      var nested = pruneEmptyDetailObj_(val);
      if (Object.keys(nested).length > 0) out[k] = nested;
    }
  }
  return out;
}

function mergeDetailSections_(existingObj, incomingObj) {
  var out = {};
  var k;
  var base = isPlainObject_(existingObj) ? existingObj : {};
  var inc = pruneEmptyDetailObj_(incomingObj);
  for (k in base) {
    if (Object.prototype.hasOwnProperty.call(base, k)) {
      out[k] = base[k];
    }
  }
  for (k in inc) {
    if (!Object.prototype.hasOwnProperty.call(inc, k)) continue;
    var nextVal = inc[k];
    var prevVal = out[k];
    if (isPlainObject_(nextVal) && isPlainObject_(prevVal)) {
      out[k] = mergeDetailSections_(prevVal, nextVal);
    } else {
      out[k] = nextVal;
    }
  }
  return out;
}

function extractIncomingDetailRaw_(payload, body) {
  var sources = [payload, body];
  for (var s = 0; s < sources.length; s++) {
    var src = sources[s];
    if (!src || typeof src !== "object") continue;
    if (src.detail_json !== undefined && src.detail_json !== null && src.detail_json !== "") {
      return src.detail_json;
    }
    if (src.detail !== undefined && src.detail !== null && src.detail !== "") {
      return src.detail;
    }
  }
  return null;
}

/**
 * Gunakan fungsi ini saat kode backend menyimpan objek `saran_rujuk`
 * agar TIDAK menimpa `pengukuran`, `ptm`, `puma`, `tbc`, `skilas`, `aks`,
 * `anak`, `asi_mpasi`, `kpsp`, `konsultasi`, dll. di kolom `detail_json`.
 */
function simpanSaranRujukKeDetail_(sheet, rowNum, saranRujukObj) {
  if (!sheet || !rowNum || rowNum < 2 || !isPlainObject_(saranRujukObj)) return;
  var colMap = ensureKunjunganReportHeaders_(sheet);
  var colDetail = colMap["detail_json"];
  if (!colDetail) return;
  var existingRaw = sheet.getRange(rowNum, colDetail).getValue();
  var existingObj = parseDetailObjectSafe_(existingRaw);
  var merged = mergeDetailSections_(existingObj, { saran_rujuk: saranRujukObj });
  sheet.getRange(rowNum, colDetail).setValue(JSON.stringify(merged));
  return merged;
}

/**
 * Dipanggil dari `simpan_kunjungan` setelah `rowNum` (1-based) diketahui.
 * - Menggabungkan `detail_json` lama (termasuk `saran_rujuk`) dengan
 *   `payload.detail_json || payload.detail || body.detail_json || body.detail`
 *   sehingga jawaban Meja 2 tidak tertimpa oleh Meja 4 dan sebaliknya.
 * - Bagian kosong `{}` pada input diabaikan agar tidak menghapus jawaban lama.
 * - Menulis 16 kolom laporan baru hanya jika key tersebut ada di `payload`
 *   (sehingga simpan Meja 5 tidak mengosongkan kolom laporan Meja 2/4).
 */
function simpanDetailDanKolomLaporanKunjungan_(sheet, rowNum, payload, body) {
  if (!sheet || !rowNum || rowNum < 2 || !payload) return;
  var colMap = ensureKunjunganReportHeaders_(sheet);

  // 1. Merge & simpan detail_json
  var colDetail = colMap["detail_json"];
  var incomingRaw = extractIncomingDetailRaw_(payload, body);

  var mergedDetail = null;
  if (colDetail) {
    var existingRaw = sheet.getRange(rowNum, colDetail).getValue();
    var existingObj = parseDetailObjectSafe_(existingRaw);
    if (incomingRaw !== null) {
      var incomingObj = parseDetailObjectSafe_(incomingRaw);
      mergedDetail = mergeDetailSections_(existingObj, incomingObj);
      sheet.getRange(rowNum, colDetail).setValue(JSON.stringify(mergedDetail));
    } else {
      mergedDetail = existingObj;
    }
  }

  // 2. Simpan kolom laporan baru (anak & dewasa/lansia) di ujung kanan
  for (var i = 0; i < KUNJUNGAN_NEW_REPORT_HEADERS.length; i++) {
    var colName = KUNJUNGAN_NEW_REPORT_HEADERS[i];
    var colIdx = colMap[colName.toLowerCase()];
    if (!colIdx) continue;

    var hasDirect = Object.prototype.hasOwnProperty.call(payload, colName);
    var val;
    if (hasDirect) {
      val = payload[colName];
    } else if (colName === "kpsp_hasil" && Object.prototype.hasOwnProperty.call(payload, "kpsp")) {
      val = payload.kpsp;
    } else if (colName === "lingkar_kepala" && mergedDetail && mergedDetail.anak && mergedDetail.anak.lingkar_kepala !== undefined) {
      val = mergedDetail.anak.lingkar_kepala;
    } else if (colName === "posisi_ukur" && mergedDetail && mergedDetail.anak && mergedDetail.anak.posisi_ukur !== undefined) {
      val = mergedDetail.anak.posisi_ukur;
    } else if (colName === "bb_u_kategori" && mergedDetail && mergedDetail.anak && mergedDetail.anak.bb_u_kategori !== undefined) {
      val = mergedDetail.anak.bb_u_kategori;
    } else if (colName === "tb_u_kategori" && mergedDetail && mergedDetail.anak && mergedDetail.anak.tb_u_kategori !== undefined) {
      val = mergedDetail.anak.tb_u_kategori;
    } else if (colName === "bb_tb_kategori" && mergedDetail && mergedDetail.anak && mergedDetail.anak.bb_tb_kategori !== undefined) {
      val = mergedDetail.anak.bb_tb_kategori;
    } else if (colName === "naik_berat" && mergedDetail && mergedDetail.anak && mergedDetail.anak.naik_berat !== undefined) {
      val = mergedDetail.anak.naik_berat;
    } else if (colName === "vitamin_a" && mergedDetail && mergedDetail.vitamin_a && typeof mergedDetail.vitamin_a === "object") {
      val = mergedDetail.vitamin_a.diberikan;
    } else if (colName === "obat_cacing" && mergedDetail && mergedDetail.obat_cacing !== undefined) {
      val = mergedDetail.obat_cacing;
    } else if (colName === "kpsp_hasil" && mergedDetail && mergedDetail.kpsp && typeof mergedDetail.kpsp === "object") {
      val = mergedDetail.kpsp.hasil;
    } else if (colName === "asi_eksklusif" && mergedDetail && mergedDetail.asi_mpasi && mergedDetail.asi_mpasi.asi_eksklusif !== undefined) {
      val = mergedDetail.asi_mpasi.asi_eksklusif;
    } else if (mergedDetail && mergedDetail.ptm && Object.prototype.hasOwnProperty.call(mergedDetail.ptm, colName)) {
      val = mergedDetail.ptm[colName];
    } else {
      continue; // Jangan timpa kolom jika field tidak dikirim pada step ini (mis. Meja 5)
    }

    if (val === null || val === undefined) val = "";
    sheet.getRange(rowNum, colIdx).setValue(val);
  }
}
