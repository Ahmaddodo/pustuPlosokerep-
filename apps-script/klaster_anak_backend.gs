/**
 * PATCH APPS SCRIPT POSYANDU ILP PUSTU PLOSOKEREP
 * Klaster 2: Bayi (0-11 bln), Balita (12-59 bln), Anak Prasekolah / Apras (60-71 bln)
 * Sheet terpisah: "imunisasi_anak"
 * Header persis: id_sasaran, antigen, tanggal, tempat, dicatat_oleh
 *
 * Cara pasang:
 * 1. Buka editor Apps Script pada spreadsheet Posyandu ILP.
 * 2. Salin isi file ini ke file .gs baru (mis. klaster_anak_backend.gs).
 * 3. Di router doPost(e) setelah autentikasi `user`, tambahkan:
 *      case "list_imunisasi_anak":
 *        return jsonOk(handleListImunisasiAnak_(ss, body, user));
 *      case "simpan_imunisasi_anak":
 *        return jsonOk(handleSimpanImunisasiAnak_(ss, body, user));
 * 4. WAJIB perbarui perhitungan klaster di handler `simpan_kunjungan` dan
 *    `simpan_sasaran` memakai helper `resolveKlasterKunjungan_()` dan
 *    `hitungKlasterPosyandu_()` di bawah ini.
 *    - HAPUS semua fallback default `|| "Dewasa"` di Code.gs!
 *    - Di `simpan_kunjungan`:
 *        var payloadKunjungan = body.kunjungan || body;
 *        var idSasaran = String(payloadKunjungan.id_sasaran || "").trim();
 *        var tglPelayanan = normalizeDateISO_(payloadKunjungan.tanggal, ss.getSpreadsheetTimeZone());
 *        var klasterFinal = resolveKlasterKunjungan_(ss, payloadKunjungan, idSasaran, tglPelayanan);
 *        // Simpan `klasterFinal` ke kolom `kelompok` (atau `kluster`) apa adanya.
 *        // JANGAN diganti menjadi "Dewasa" bila kosong!
 *    - Di `simpan_sasaran`:
 *        var tglLahir = normalizeDateISO_(s.tanggal_lahir, ss.getSpreadsheetTimeZone());
 *        var klasterSasaran = normalizeKlasterLabel_(s.kelompok || s.kluster)
 *          || hitungKlasterPosyandu_(tglLahir, "", ss.getSpreadsheetTimeZone());
 *        // Simpan `klasterSasaran` ke kolom `kelompok` tanpa default "Dewasa".
 *    - Di `antrian_hari_ini` & `list_kunjungan`:
 *        // Saat membaca baris kunjungan, bila `tanggal_lahir` sasaran tersedia,
 *        // hitung ulang lewat `hitungKlasterPosyandu_(dob, tglKunjungan, tz)` agar
 *        // kunjungan lama yang terlanjur salah tersimpan sebagai "Dewasa" ikut terkoreksi.
 * 5. (Opsional, sekali jalan) Jalankan `perbaikiKlasterLamaSheet()` dari editor Apps Script
 *    untuk memperbaiki baris lama di sheet `master_sasaran` dan `kunjungan` yang klasternya keliru.
 * 6. Jalankan initImunisasiAnakSheet() sekali dari editor (atau sheet otomatis dibuat saat diakses).
 * 7. Deploy ulang Web App: Deploy -> Manage deployments -> Edit -> Version: New version -> Deploy.
 */

// =========================================================================
// HELPER KLASTER POSYANDU ILP (IDENTIK DENGAN FRONTEND src/utils/whoAnak.ts)
// =========================================================================

function normalizeDateISO_(raw, tz) {
  if (!raw) return "";
  var zone = tz || "Asia/Jakarta";
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    return Utilities.formatDate(raw, zone, "yyyy-MM-dd");
  }
  var s = String(raw).trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s.slice(0, 10);
  var dmy = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(s);
  if (dmy) {
    var dd = Number(dmy[1]);
    var mm = Number(dmy[2]);
    var yy = dmy[3];
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
      return yy + "-" + (mm < 10 ? "0" + mm : String(mm)) + "-" + (dd < 10 ? "0" + dd : String(dd));
    }
  }
  var parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return Utilities.formatDate(parsed, zone, "yyyy-MM-dd");
  }
  return "";
}

/**
 * Hitung umur dalam BULAN PENUH (identik dengan hitungUmurBulan di frontend).
 * Mengembalikan null bila tanggal lahir tidak valid atau di masa depan.
 */
function hitungUmurBulanPosyandu_(dobRaw, refRaw, tz) {
  var zone = tz || "Asia/Jakarta";
  var dobStr = normalizeDateISO_(dobRaw, zone);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) return null;
  var dobParts = dobStr.split("-");
  var dobY = Number(dobParts[0]);
  var dobM = Number(dobParts[1]);
  var dobD = Number(dobParts[2]);

  var refStr = normalizeDateISO_(refRaw, zone);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(refStr)) {
    refStr = Utilities.formatDate(new Date(), zone, "yyyy-MM-dd");
  }
  var refParts = refStr.split("-");
  var refY = Number(refParts[0]);
  var refM = Number(refParts[1]);
  var refD = Number(refParts[2]);

  if (
    refY < dobY ||
    (refY === dobY && refM < dobM) ||
    (refY === dobY && refM === dobM && refD < dobD)
  ) {
    return null;
  }

  var months = (refY - dobY) * 12 + (refM - dobM);
  if (refD < dobD) {
    months -= 1;
  }
  return months >= 0 ? months : 0;
}

function normalizeKlasterLabel_(raw) {
  var s = String(raw || "").trim().toLowerCase();
  if (s === "bayi") return "Bayi";
  if (s === "balita") return "Balita";
  if (s === "apras" || s.indexOf("prasekolah") !== -1) return "Apras";
  if (s === "dewasa") return "Dewasa";
  if (s === "lansia") return "Lansia";
  return "";
}

/**
 * Hitung klaster usia dari tanggal lahir & tanggal pelayanan.
 * Bayi: 0-11 bln | Balita: 12-59 bln | Apras: 60-71 bln
 * Dewasa: 18-59 thn (216-719 bln) | Lansia: 60+ thn (>=720 bln)
 * TIDAK pernah memakai default "Dewasa"!
 */
function hitungKlasterPosyandu_(dobRaw, refRaw, tz) {
  var bulan = hitungUmurBulanPosyandu_(dobRaw, refRaw, tz);
  if (bulan === null) return "";
  if (bulan <= 11) return "Bayi";
  if (bulan <= 59) return "Balita";
  if (bulan <= 71) return "Apras";
  if (bulan >= 720) return "Lansia";
  if (bulan >= 216) return "Dewasa";
  return "";
}

function lookupTanggalLahirSasaran_(ss, idSasaran, tz) {
  var sidTarget = String(idSasaran || "").trim();
  if (!sidTarget) return "";
  var sheet = ss.getSheetByName("master_sasaran");
  if (!sheet || sheet.getLastRow() < 2) return "";
  var values = sheet.getDataRange().getValues();
  var headers = values[0].map(function (h) {
    return String(h || "").trim().toLowerCase();
  });
  var colId = headers.indexOf("id_sasaran");
  var colDob = headers.indexOf("tanggal_lahir");
  if (colDob === -1) colDob = headers.indexOf("tgl_lahir");
  if (colId === -1 || colDob === -1) return "";
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][colId] || "").trim() === sidTarget) {
      return normalizeDateISO_(values[i][colDob], tz);
    }
  }
  return "";
}

/**
 * Aturan simpan_kunjungan:
 * 1. Bila payload mengirim `kelompok` (atau `kluster`) valid, simpan apa adanya.
 * 2. Bila payload tidak membawa klaster, hitung dari `tanggal_lahir` di `master_sasaran`.
 * 3. JANGAN pernah mengembalikan nilai bawaan "Dewasa" bila tidak diketahui.
 */
function resolveKlasterKunjungan_(ss, payload, idSasaran, tanggalPelayanan) {
  var tz = ss.getSpreadsheetTimeZone() || "Asia/Jakarta";
  var rawFromPayload = payload
    ? payload.kelompok !== undefined && String(payload.kelompok || "").trim() !== ""
      ? payload.kelompok
      : payload.kluster
    : "";
  var dariPayload = normalizeKlasterLabel_(rawFromPayload);
  if (dariPayload) return dariPayload;

  var dob =
    normalizeDateISO_(
      payload && (payload.tanggal_lahir || payload.tgl_lahir),
      tz
    ) || lookupTanggalLahirSasaran_(ss, idSasaran, tz);
  return hitungKlasterPosyandu_(dob, tanggalPelayanan, tz);
}

/**
 * Jalankan manual SEKALI dari editor Apps Script untuk memperbaiki klaster lama
 * yang terlanjur salah tersimpan (misalnya anak 2 tahun tersimpan "Dewasa").
 */
function perbaikiKlasterLamaSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tz = ss.getSpreadsheetTimeZone() || "Asia/Jakarta";
  var dobById = {};

  var sMaster = ss.getSheetByName("master_sasaran");
  if (sMaster && sMaster.getLastRow() >= 2) {
    var mVals = sMaster.getDataRange().getValues();
    var mHead = mVals[0].map(function (h) {
      return String(h || "").trim().toLowerCase();
    });
    var mId = mHead.indexOf("id_sasaran");
    var mDob = mHead.indexOf("tanggal_lahir");
    if (mDob === -1) mDob = mHead.indexOf("tgl_lahir");
    var mKlp = mHead.indexOf("kelompok");
    if (mKlp === -1) mKlp = mHead.indexOf("kluster");
    var todayStr = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");

    for (var i = 1; i < mVals.length; i++) {
      var sid = mId !== -1 ? String(mVals[i][mId] || "").trim() : "";
      var dob = mDob !== -1 ? normalizeDateISO_(mVals[i][mDob], tz) : "";
      if (sid && dob) dobById[sid] = dob;
      if (mKlp !== -1 && dob) {
        var klpBaru = hitungKlasterPosyandu_(dob, todayStr, tz);
        var klpLama = String(mVals[i][mKlp] || "").trim();
        if (klpBaru !== klpLama) {
          sMaster.getRange(i + 1, mKlp + 1).setValue(klpBaru);
        }
      }
    }
  }

  var sKunj = ss.getSheetByName("kunjungan");
  if (sKunj && sKunj.getLastRow() >= 2) {
    var kVals = sKunj.getDataRange().getValues();
    var kHead = kVals[0].map(function (h) {
      return String(h || "").trim().toLowerCase();
    });
    var kId = kHead.indexOf("id_sasaran");
    var kTgl = kHead.indexOf("tanggal");
    var kDob = kHead.indexOf("tanggal_lahir");
    if (kDob === -1) kDob = kHead.indexOf("tgl_lahir");
    var kKlp = kHead.indexOf("kelompok");
    if (kKlp === -1) kKlp = kHead.indexOf("kluster");

    if (kKlp !== -1) {
      for (var r = 1; r < kVals.length; r++) {
        var sidK = kId !== -1 ? String(kVals[r][kId] || "").trim() : "";
        var tglK = kTgl !== -1 ? normalizeDateISO_(kVals[r][kTgl], tz) : "";
        var dobK =
          (kDob !== -1 ? normalizeDateISO_(kVals[r][kDob], tz) : "") ||
          dobById[sidK] ||
          "";
        if (!dobK) continue;
        var klpSeharusnya = hitungKlasterPosyandu_(dobK, tglK, tz);
        var klpSekarang = String(kVals[r][kKlp] || "").trim();
        if (klpSeharusnya !== klpSekarang) {
          sKunj.getRange(r + 1, kKlp + 1).setValue(klpSeharusnya);
        }
      }
    }
  }
}

var IMUNISASI_SHEET_NAME = "imunisasi_anak";
var IMUNISASI_HEADERS = [
  "id_sasaran",
  "antigen",
  "tanggal",
  "tempat",
  "dicatat_oleh",
];

function initImunisasiAnakSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureImunisasiAnakSheet_(ss);
}

function ensureImunisasiAnakSheet_(ss) {
  var sheet = ss.getSheetByName(IMUNISASI_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(IMUNISASI_SHEET_NAME);
    sheet.appendRow(IMUNISASI_HEADERS);
  } else if (sheet.getLastRow() < 1) {
    sheet.appendRow(IMUNISASI_HEADERS);
  }
  return sheet;
}

function parsePosyanduAnak_(raw) {
  if (raw === null || raw === undefined || raw === "") return 0;
  var num = Number(raw);
  if (isFinite(num) && num >= 1 && num <= 4) return Math.floor(num);
  var m = String(raw).match(/(\d+)/);
  if (m) {
    var p = Number(m[1]);
    if (isFinite(p) && p >= 1 && p <= 4) return Math.floor(p);
  }
  return 0;
}

function getSasaranPosyanduMap_(ss) {
  var map = {};
  var sheet = ss.getSheetByName("master_sasaran");
  if (!sheet || sheet.getLastRow() < 2) return map;
  var values = sheet.getDataRange().getValues();
  var headers = values[0].map(function (h) {
    return String(h || "").trim().toLowerCase();
  });
  var colId = headers.indexOf("id_sasaran");
  var colPos = headers.indexOf("posyandu");
  if (colId === -1 || colPos === -1) return map;
  for (var i = 1; i < values.length; i++) {
    var sid = String(values[i][colId] || "").trim();
    if (!sid) continue;
    map[sid] = parsePosyanduAnak_(values[i][colPos]);
  }
  return map;
}

function handleListImunisasiAnak_(ss, body, user) {
  var sheet = ensureImunisasiAnakSheet_(ss);
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];

  var headers = values[0].map(function (h) {
    return String(h || "").trim().toLowerCase();
  });
  var colId = headers.indexOf("id_sasaran");
  var colAntigen = headers.indexOf("antigen");
  var colTanggal = headers.indexOf("tanggal");
  var colTempat = headers.indexOf("tempat");
  var colDicatat = headers.indexOf("dicatat_oleh");

  var filterId = String((body && body.id_sasaran) || "").trim();
  var filterPos = parsePosyanduAnak_(body && body.posyandu);

  var role = String((user && user.role) || "").trim().toLowerCase();
  var isKader = role.indexOf("kader") !== -1;
  var isAdminPerawatBidan =
    role.indexOf("admin") !== -1 ||
    role.indexOf("perawat") !== -1 ||
    role.indexOf("bidan") !== -1;
  var userPos = parsePosyanduAnak_(user && user.posyandu);

  var sasaranPosMap = null;
  if (filterPos > 0 || (isKader && !isAdminPerawatBidan)) {
    sasaranPosMap = getSasaranPosyanduMap_(ss);
  }

  var out = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    var sid = colId !== -1 ? String(row[colId] || "").trim() : "";
    var ant = colAntigen !== -1 ? String(row[colAntigen] || "").trim() : "";
    if (!sid || !ant) continue;
    if (filterId && sid !== filterId) continue;

    if (sasaranPosMap) {
      var posOfChild = sasaranPosMap[sid] || 0;
      if (isKader && !isAdminPerawatBidan && userPos > 0 && posOfChild !== userPos) {
        continue;
      }
      if (filterPos > 0 && posOfChild !== filterPos) continue;
    }

    var rawTgl = colTanggal !== -1 ? row[colTanggal] : "";
    var tglStr = "";
    if (rawTgl instanceof Date) {
      var tz = ss.getSpreadsheetTimeZone() || "Asia/Jakarta";
      tglStr = Utilities.formatDate(rawTgl, tz, "yyyy-MM-dd");
    } else {
      tglStr = String(rawTgl || "").trim();
    }

    out.push({
      id_sasaran: sid,
      antigen: ant,
      tanggal: tglStr,
      tempat: colTempat !== -1 ? String(row[colTempat] || "").trim() : "",
      dicatat_oleh: colDicatat !== -1 ? String(row[colDicatat] || "").trim() : "",
    });
  }
  return out;
}

function handleSimpanImunisasiAnak_(ss, body, user) {
  var role = String((user && user.role) || "").trim().toLowerCase();
  var isKader = role.indexOf("kader") !== -1;
  var isAdminPerawatBidan =
    role.indexOf("admin") !== -1 ||
    role.indexOf("perawat") !== -1 ||
    role.indexOf("bidan") !== -1;
  if (!isKader && !isAdminPerawatBidan) {
    throw new Error("Akses ditolak: peran tidak memiliki izin mencatat imunisasi.");
  }

  var idSasaran = String((body && body.id_sasaran) || "").trim();
  if (!idSasaran) {
    throw new Error("Parameter id_sasaran wajib diisi.");
  }

  var entries = body && body.entries;
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error("Daftar antigen imunisasi kosong.");
  }

  // Verifikasi kepemilikan posyandu untuk kader
  var sasaranPosMap = getSasaranPosyanduMap_(ss);
  var childPos = sasaranPosMap[idSasaran] || parsePosyanduAnak_(body && body.posyandu);
  if (isKader && !isAdminPerawatBidan) {
    var userPos = parsePosyanduAnak_(user && user.posyandu);
    if (!userPos || !childPos || userPos !== childPos) {
      throw new Error(
        "Akses ditolak: kader hanya boleh mencatat imunisasi anak di posyandunya sendiri."
      );
    }
  }

  var dicatatOleh = String(
    (user && (user.nama || user.username)) || ""
  ).trim();
  var defaultTempat = childPos > 0 ? "Posyandu ILP " + childPos : "Posyandu ILP";

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = ensureImunisasiAnakSheet_(ss);
    var values = sheet.getDataRange().getValues();
    var headers = values[0].map(function (h) {
      return String(h || "").trim().toLowerCase();
    });
    var colId = headers.indexOf("id_sasaran");
    var colAntigen = headers.indexOf("antigen");
    var colTanggal = headers.indexOf("tanggal");
    var colTempat = headers.indexOf("tempat");
    var colDicatat = headers.indexOf("dicatat_oleh");

    // Petakan baris yang sudah ada untuk id_sasaran ini: antigenLower -> rowNumber (1-based)
    var existingRows = {};
    for (var i = 1; i < values.length; i++) {
      var sid = String(values[i][colId] || "").trim();
      var ant = String(values[i][colAntigen] || "").trim().toLowerCase();
      if (sid === idSasaran && ant) {
        existingRows[ant] = i + 1;
      }
    }

    var rowsToDelete = [];
    var updated = 0;
    var deleted = 0;

    for (var e = 0; e < entries.length; e++) {
      var entry = entries[e] || {};
      var antName = String(entry.antigen || "").trim();
      if (!antName) continue;
      var antKey = antName.toLowerCase();
      var tgl = String(entry.tanggal || "").trim();
      var tempat = String(entry.tempat || defaultTempat).trim();

      if (!tgl) {
        if (existingRows[antKey]) {
          rowsToDelete.push(existingRows[antKey]);
          delete existingRows[antKey];
          deleted++;
        }
        continue;
      }

      if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) {
        throw new Error(
          "Format tanggal imunisasi untuk " + antName + " harus YYYY-MM-DD."
        );
      }

      if (existingRows[antKey]) {
        var rNum = existingRows[antKey];
        var tCell = sheet.getRange(rNum, colTanggal + 1);
        tCell.setNumberFormat("@");
        tCell.setValue(tgl);
        if (colTempat !== -1) sheet.getRange(rNum, colTempat + 1).setValue(tempat);
        if (colDicatat !== -1) sheet.getRange(rNum, colDicatat + 1).setValue(dicatatOleh);
        updated++;
      } else {
        var newRow = new Array(IMUNISASI_HEADERS.length);
        for (var c = 0; c < newRow.length; c++) newRow[c] = "";
        newRow[colId] = idSasaran;
        newRow[colAntigen] = antName;
        newRow[colTanggal] = tgl;
        if (colTempat !== -1) newRow[colTempat] = tempat;
        if (colDicatat !== -1) newRow[colDicatat] = dicatatOleh;
        sheet.appendRow(newRow);
        var appendedRow = sheet.getLastRow();
        sheet.getRange(appendedRow, colTanggal + 1).setNumberFormat("@").setValue(tgl);
        existingRows[antKey] = appendedRow;
        updated++;
      }
    }

    // Hapus dari baris bawah ke atas agar indeks tidak bergeser
    rowsToDelete.sort(function (a, b) {
      return b - a;
    });
    for (var d = 0; d < rowsToDelete.length; d++) {
      sheet.deleteRow(rowsToDelete[d]);
    }

    return {
      id_sasaran: idSasaran,
      updated: updated,
      deleted: deleted,
      records: handleListImunisasiAnak_(ss, { id_sasaran: idSasaran }, user),
    };
  } finally {
    lock.releaseLock();
  }
}
