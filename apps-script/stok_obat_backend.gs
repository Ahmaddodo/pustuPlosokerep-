/**  
 * PATCH APPS SCRIPT STOK OBAT PUSTU PLOSOKEREP
 * Tambahkan / perbarui di proyek Google Apps Script yang melayani APPS_SCRIPT_URL
 * (https://script.google.com/macros/s/AKfycbyl8zCLJfYmbXZ2AhYH4gwHynkTZHw_v3KhkDyya066BS8urQzBNNhXkx1taqYDYEZH/exec)
 *
 * Sheet asli: stok_batch (BUKAN stok_bulanan)
 * Header persis stok_batch:
 *   id_batch, bulan, tahun, id_obat, nama_obat, no_batch, tanggal_ed,
 *   awal, masuk, sisa_fisik, kembali, jml_ed_keluar, pakai_otomatis, keterangan
 *
 * Ketentuan yang ditangani file ini:
 * 1. Semua rujukan memakai sheet stok_batch dan master_obat yang sudah ada.
 *    Tidak membuat sheet baru dan tidak mengganti nama sheet/header.
 * 2. Pemetaan kolom berdasarkan NAMA HEADER baris 1 (bukan urutan kolom):
 *      - frontend sisa      <-> header sisa_fisik
 *      - frontend ed_keluar <-> header jml_ed_keluar
 *      - frontend pakai     <-> header pakai_otomatis
 * 3. Nilai pakai dari frontend TIDAK dipercaya — selalu dihitung ulang di backend:
 *      pakai_otomatis = (awal + masuk) - sisa_fisik - kembali - jml_ed_keluar
 * 4. nama_obat selalu ditulis sebagai teks (hasil pencarian master_obat),
 *    pakai_otomatis selalu ditulis sebagai angka murni (tanpa rumus "=").
 * 5. Semua pemanggilan SpreadsheetApp memakai huruf S besar.
 * 6. Error dikembalikan apa adanya di { ok: false, error: err.message }.
 */

var STOK_SHEET_NAME = "stok_batch";
var MASTER_OBAT_SHEET_NAME = "master_obat";

var STOK_PAKAI_BG_COLOR = "#E6F5F1";
var STOK_PAKAI_HEADER_COLOR = "#CFEBE3";
var STOK_PAKAI_FONT_COLOR = "#0A5A50";
var STOK_PAKAI_NOTE =
  "Dihitung otomatis oleh server: (Awal + Masuk) - Sisa - Kembali - ED. JANGAN diedit manual.";

/**
 * Mengembalikan peta nama_header (huruf kecil, di-trim) -> indeks kolom (0-based).
 */
function getHeaderMap_(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) {
    throw new Error("Baris header sheet " + sheet.getName() + " masih kosong.");
  }
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    var key = String(headers[i] || "").trim().toLowerCase();
    if (key) {
      map[key] = i;
    }
  }
  return map;
}

/**
 * Mengambil indeks kolom wajib berdasarkan nama header.
 */
function requireColIndex_(headerMap, fieldName) {
  var key = String(fieldName).trim().toLowerCase();
  if (headerMap.hasOwnProperty(key)) return headerMap[key];
  throw new Error(
    'Kolom header "' + fieldName + '" tidak ditemukan di sheet.'
  );
}

/**
 * Mengambil indeks kolom opsional (-1 jika tidak ada pada header).
 */
function optionalColIndex_(headerMap, fieldName) {
  var key = String(fieldName).trim().toLowerCase();
  if (headerMap.hasOwnProperty(key)) return headerMap[key];
  return -1;
}

/**
 * Mengubah nilai input menjadi angka murni (number), bukan teks.
 */
function toStrictNumber_(val, fieldLabel) {
  if (val === null || val === undefined || val === "") return 0;
  if (typeof val === "number") {
    if (!isFinite(val)) {
      throw new Error('Nilai "' + fieldLabel + '" bukan angka yang valid.');
    }
    return val;
  }
  var cleaned = String(val).trim().replace(",", ".");
  if (cleaned === "") return 0;
  var num = Number(cleaned);
  if (!isFinite(num)) {
    throw new Error('Nilai "' + fieldLabel + '" harus berupa angka.');
  }
  return num;
}

/**
 * Membaca peta id_obat -> nama_obat (teks) dari sheet master_obat yang sudah ada.
 */
function loadMasterObatNameMap_(ss) {
  var masterSheet = ss.getSheetByName(MASTER_OBAT_SHEET_NAME);
  if (!masterSheet) {
    throw new Error('Sheet "' + MASTER_OBAT_SHEET_NAME + '" tidak ditemukan.');
  }
  var lastRow = masterSheet.getLastRow();
  var lastCol = masterSheet.getLastColumn();
  var map = {};
  if (lastRow < 2 || lastCol < 1) return map;

  var headerMap = getHeaderMap_(masterSheet);
  var idCol = requireColIndex_(headerMap, "id_obat");
  var namaCol = requireColIndex_(headerMap, "nama_obat");
  var values = masterSheet.getRange(2, 1, lastRow - 1, lastCol).getValues();

  for (var i = 0; i < values.length; i++) {
    var idObat = String(values[i][idCol] || "").trim();
    if (!idObat) continue;
    map[idObat] = String(values[i][namaCol] || "").trim();
  }
  return map;
}

/**
 * Memastikan kolom pakai_otomatis diberi warna berbeda, catatan peringatan,
 * dan proteksi peringatan saja (tanpa menulis rumus).
 */
function stylePakaiColumn_(sheet, pakaiCol0) {
  var col1 = pakaiCol0 + 1;
  var headerCell = sheet.getRange(1, col1);
  headerCell
    .setBackground(STOK_PAKAI_HEADER_COLOR)
    .setFontColor(STOK_PAKAI_FONT_COLOR)
    .setFontWeight("bold")
    .setNote(STOK_PAKAI_NOTE);

  var lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    sheet
      .getRange(2, col1, lastRow - 1, 1)
      .setBackground(STOK_PAKAI_BG_COLOR)
      .setFontColor(STOK_PAKAI_FONT_COLOR)
      .setFontWeight("bold")
      .setNumberFormat("0");
  }

  try {
    var protections = sheet.getProtections(SpreadsheetApp.ProtectionType.RANGE);
    var alreadyProtected = false;
    for (var i = 0; i < protections.length; i++) {
      if (protections[i].getDescription() === "kolom_pakai_otomatis") {
        alreadyProtected = true;
        break;
      }
    }
    if (!alreadyProtected) {
      var colRange = sheet.getRange(1, col1, sheet.getMaxRows(), 1);
      var prot = colRange.protect().setDescription("kolom_pakai_otomatis");
      prot.setWarningOnly(true);
    }
  } catch (_err) {
    // Abaikan jika izin proteksi tidak tersedia
  }
}

/**
 * Handler simpanBatch — menulis ke sheet stok_batch berdasarkan NAMA HEADER asli.
 * nama_obat ditulis sebagai teks dari master_obat (fallback ke body.nama_obat).
 * pakai_otomatis dihitung ulang dan ditulis sebagai angka murni (tanpa rumus "=").
 */
function handleSimpanBatchSync_(body, user) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(STOK_SHEET_NAME);
  if (!sheet) {
    throw new Error('Sheet "' + STOK_SHEET_NAME + '" tidak ditemukan.');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var headerMap = getHeaderMap_(sheet);
    var cols = {
      id_batch: requireColIndex_(headerMap, "id_batch"),
      bulan: requireColIndex_(headerMap, "bulan"),
      tahun: requireColIndex_(headerMap, "tahun"),
      id_obat: requireColIndex_(headerMap, "id_obat"),
      nama_obat: requireColIndex_(headerMap, "nama_obat"),
      no_batch: requireColIndex_(headerMap, "no_batch"),
      tanggal_ed: requireColIndex_(headerMap, "tanggal_ed"),
      awal: requireColIndex_(headerMap, "awal"),
      masuk: requireColIndex_(headerMap, "masuk"),
      sisa_fisik: requireColIndex_(headerMap, "sisa_fisik"),
      kembali: requireColIndex_(headerMap, "kembali"),
      jml_ed_keluar: requireColIndex_(headerMap, "jml_ed_keluar"),
      pakai_otomatis: requireColIndex_(headerMap, "pakai_otomatis"),
      keterangan: requireColIndex_(headerMap, "keterangan"),
      updated_by: optionalColIndex_(headerMap, "updated_by"),
      updated_at: optionalColIndex_(headerMap, "updated_at"),
    };

    var idObat = String(body.id_obat || "").trim();
    if (!idObat) {
      throw new Error("id_obat wajib diisi.");
    }

    // Pemetaan field frontend -> header asli stok_batch
    var awal = toStrictNumber_(body.awal, "awal");
    var masuk = toStrictNumber_(body.masuk, "masuk");
    var jmlEdKeluar = toStrictNumber_(body.ed_keluar, "ed_keluar");
    var kembali = toStrictNumber_(body.kembali, "kembali");
    var sisaRaw = body.sisa;
    var hasSisa = sisaRaw !== "" && sisaRaw !== null && sisaRaw !== undefined;
    var sisaFisik = hasSisa ? toStrictNumber_(sisaRaw, "sisa") : "";

    // Hitung ulang pakai_otomatis di server — nilai body.pakai dari frontend TIDAK dipercaya
    var pakaiOtomatis = hasSisa
      ? (awal + masuk) - sisaFisik - kembali - jmlEdKeluar
      : "";
    if (hasSisa && pakaiOtomatis < 0) {
      throw new Error("Sisa melebihi stok, periksa hitungan fisik");
    }

    // Cari nama_obat teks dari master_obat
    var namaObatText = String(body.nama_obat || "").trim();
    var masterSheet = ss.getSheetByName(MASTER_OBAT_SHEET_NAME);
    if (masterSheet) {
      var masterMap = loadMasterObatNameMap_(ss);
      if (masterMap.hasOwnProperty(idObat) && masterMap[idObat]) {
        namaObatText = masterMap[idObat];
      }
    }

    var idBatch = String(body.id_batch || "").trim();
    var targetRow = -1;
    var lastRow = sheet.getLastRow();

    if (idBatch && lastRow >= 2) {
      var idValues = sheet.getRange(2, cols.id_batch + 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < idValues.length; i++) {
        if (String(idValues[i][0] || "").trim() === idBatch) {
          targetRow = i + 2;
          break;
        }
      }
    }

    if (targetRow === -1) {
      targetRow = Math.max(lastRow + 1, 2);
      if (!idBatch) {
        idBatch = "B-" + Utilities.getUuid().slice(0, 8);
      }
    }

    var nowIso = new Date().toISOString();
    var setCell = function (col0, val, numFmt) {
      if (col0 < 0) return;
      var c = sheet.getRange(targetRow, col0 + 1);
      c.setValue(val);
      if (numFmt) c.setNumberFormat(numFmt);
    };

    setCell(cols.id_batch, idBatch);
    setCell(cols.bulan, Number(body.bulan), "0");
    setCell(cols.tahun, Number(body.tahun), "0");
    setCell(cols.id_obat, idObat);
    // nama_obat ditulis sebagai teks biasa (tanpa rumus)
    setCell(cols.nama_obat, String(namaObatText), "@");
    setCell(cols.no_batch, String(body.no_batch || "").trim());
    setCell(cols.tanggal_ed, String(body.tanggal_ed || "").trim());

    // Semua kolom jumlah ditulis sebagai angka murni, pakai_otomatis sebagai angka (tanpa rumus "=")
    setCell(cols.awal, awal, "0");
    setCell(cols.masuk, masuk, "0");
    setCell(cols.sisa_fisik, sisaFisik === "" ? "" : sisaFisik, "0");
    setCell(cols.kembali, kembali, "0");
    setCell(cols.jml_ed_keluar, jmlEdKeluar, "0");
    setCell(cols.pakai_otomatis, pakaiOtomatis === "" ? "" : pakaiOtomatis, "0");
    setCell(cols.keterangan, String(body.keterangan || "").trim());

    setCell(cols.updated_by, String(body.updated_by || (user && user.username) || "").trim());
    setCell(cols.updated_at, nowIso);

    stylePakaiColumn_(sheet, cols.pakai_otomatis);

    return {
      id_batch: idBatch,
      id_obat: idObat,
      nama_obat: String(namaObatText),
      awal: awal,
      masuk: masuk,
      ed_keluar: jmlEdKeluar,
      kembali: kembali,
      pakai: pakaiOtomatis,
      sisa: sisaFisik,
      updated_at: nowIso,
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Handler listStok — membaca sheet stok_batch berdasarkan NAMA HEADER asli,
 * lalu memetakan sisa_fisik -> sisa, jml_ed_keluar -> ed_keluar, pakai_otomatis -> pakai.
 */
function handleListStokSync_(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(STOK_SHEET_NAME);
  if (!sheet) {
    throw new Error('Sheet "' + STOK_SHEET_NAME + '" tidak ditemukan.');
  }

  var headerMap = getHeaderMap_(sheet);
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2) {
    return { items: [], updated_at: new Date().toISOString() };
  }

  var bulanCol = requireColIndex_(headerMap, "bulan");
  var tahunCol = requireColIndex_(headerMap, "tahun");
  var targetBulan = Number(body.bulan || 0);
  var targetTahun = Number(body.tahun || 0);

  var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var keys = Object.keys(headerMap);
  var items = [];
  var latestUpdated = "";

  for (var r = 0; r < values.length; r++) {
    var row = values[r];
    if (targetBulan && Number(row[bulanCol]) !== targetBulan) continue;
    if (targetTahun && Number(row[tahunCol]) !== targetTahun) continue;

    var obj = {};
    for (var k = 0; k < keys.length; k++) {
      var name = keys[k];
      obj[name] = row[headerMap[name]];
    }

    var awal = toStrictNumber_(obj.awal, "awal");
    var masuk = toStrictNumber_(obj.masuk, "masuk");
    var jmlEdKeluar = toStrictNumber_(obj.jml_ed_keluar, "jml_ed_keluar");
    var kembali = toStrictNumber_(obj.kembali, "kembali");
    var hasSisa =
      obj.sisa_fisik !== "" && obj.sisa_fisik !== null && obj.sisa_fisik !== undefined;
    var sisaFisik = hasSisa ? toStrictNumber_(obj.sisa_fisik, "sisa_fisik") : "";
    var pakaiOtomatis = hasSisa
      ? (awal + masuk) - sisaFisik - kembali - jmlEdKeluar
      : "";

    obj.awal = awal;
    obj.masuk = masuk;
    obj.ed_keluar = jmlEdKeluar;
    obj.kembali = kembali;
    obj.pakai = pakaiOtomatis;
    obj.sisa = sisaFisik;
    obj.sisa_fisik = sisaFisik;
    obj.jml_ed_keluar = jmlEdKeluar;
    obj.pakai_otomatis = pakaiOtomatis;

    if (obj.updated_at) {
      var uStr = String(obj.updated_at);
      if (uStr > latestUpdated) latestUpdated = uStr;
    }

    items.push(obj);
  }

  return {
    items: items,
    updated_at: latestUpdated || new Date().toISOString(),
  };
}

/**
 * Memperbaiki kolom nama_obat dan pakai_otomatis di sheet stok_batch TANPA RUMUS.
 * - Baris dengan id_obat kosong dilewati.
 * - nama_obat diisi teks hasil pencarian dari master_obat.
 * - pakai_otomatis diisi angka: (awal + masuk) - sisa_fisik - kembali - jml_ed_keluar.
 */
function repairPakaiColumnFormulas() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(STOK_SHEET_NAME);
  if (!sheet) {
    throw new Error('Sheet "' + STOK_SHEET_NAME + '" tidak ditemukan.');
  }

  var headerMap = getHeaderMap_(sheet);
  var cols = {
    id_obat: requireColIndex_(headerMap, "id_obat"),
    nama_obat: requireColIndex_(headerMap, "nama_obat"),
    awal: requireColIndex_(headerMap, "awal"),
    masuk: requireColIndex_(headerMap, "masuk"),
    sisa_fisik: requireColIndex_(headerMap, "sisa_fisik"),
    kembali: requireColIndex_(headerMap, "kembali"),
    jml_ed_keluar: requireColIndex_(headerMap, "jml_ed_keluar"),
    pakai_otomatis: requireColIndex_(headerMap, "pakai_otomatis"),
  };

  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2) {
    stylePakaiColumn_(sheet, cols.pakai_otomatis);
    return;
  }

  var masterMap = loadMasterObatNameMap_(ss);
  var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();

  var namaOut = [];
  var pakaiOut = [];

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var idObat = String(row[cols.id_obat] || "").trim();

    // Lewati baris yang id_obat-nya kosong (pertahankan isi sel apa adanya)
    if (!idObat) {
      namaOut.push([row[cols.nama_obat]]);
      pakaiOut.push([row[cols.pakai_otomatis]]);
      continue;
    }

    var namaText = masterMap.hasOwnProperty(idObat)
      ? masterMap[idObat]
      : String(row[cols.nama_obat] || "").trim();

    var awal = toStrictNumber_(row[cols.awal], "awal");
    var masuk = toStrictNumber_(row[cols.masuk], "masuk");
    var rawSisa = row[cols.sisa_fisik];
    var hasSisa = rawSisa !== "" && rawSisa !== null && rawSisa !== undefined;
    var sisaFisik = hasSisa ? toStrictNumber_(rawSisa, "sisa_fisik") : "";
    var kembali = toStrictNumber_(row[cols.kembali], "kembali");
    var jmlEdKeluar = toStrictNumber_(row[cols.jml_ed_keluar], "jml_ed_keluar");

    var pakaiVal = hasSisa
      ? (awal + masuk) - sisaFisik - kembali - jmlEdKeluar
      : "";

    namaOut.push([String(namaText)]);
    pakaiOut.push([pakaiVal]);
  }

  var rowCount = values.length;
  var namaRange = sheet.getRange(2, cols.nama_obat + 1, rowCount, 1);
  namaRange.setNumberFormat("@").setValues(namaOut);

  var pakaiRange = sheet.getRange(2, cols.pakai_otomatis + 1, rowCount, 1);
  pakaiRange.setNumberFormat("0").setValues(pakaiOut);

  stylePakaiColumn_(sheet, cols.pakai_otomatis);
}
