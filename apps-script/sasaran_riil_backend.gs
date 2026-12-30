/**
 * PATCH APPS SCRIPT POSYANDU ILP PUSTU PLOSOKEREP
 * Tambahkan ke proyek Google Apps Script yang melayani POSYANDU_API_URL
 * (https://script.google.com/macros/s/AKfycbwkIlgT2EJFizG7Jp9L2pml-Gv1Q3feL2PVwz0Pl61wKWtt-AjzvycuM4AVSv8oxBW-/exec)
 *
 * Cara pasang:
 * 1. Buka Apps Script pada spreadsheet Posyandu ILP.
 * 2. Salin fungsi di file ini ke dalam Code.gs (atau file .gs baru).
 * 3. Di router doPost(e), tambahkan:
 *      case "list_sasaran_riil":
 *        return jsonOk(handleListSasaranRiil_(ss, body));
 *      case "simpan_sasaran_riil":
 *        return jsonOk(handleSimpanSasaranRiil_(ss, body, user));
 * 4. Di handler simpan_sasaran, sebelum menulis baris sasaran:
 *      const wilayah = resolvePosyanduWilayah_(
 *        sasaran.rt_rw, sasaran.alamat, user.posyandu || sasaran.posyandu
 *      );
 *      sasaran.posyandu_sasaran = wilayah.posyandu_sasaran;
 *      sasaran.perlu_diperiksa = wilayah.perlu_diperiksa ? "Ya" : "Tidak";
 *    (Pastikan header sheet master_sasaran memiliki kolom: posyandu_sasaran, perlu_diperiksa)
 * 5. Jalankan initSasaranRiilSheet() sekali dari editor (atau otomatis terbuat saat list_sasaran_riil dipanggil).
 * 6. Deploy ulang Web App (Manage deployments -> New version).
 */

var SASARAN_RIIL_SHEET_NAME = "sasaran_riil";
var SASARAN_RIIL_HEADERS = [
  "posyandu",
  "kelompok_umur",
  "laki_laki",
  "perempuan",
  "total",
  "periode",
  "keterangan",
];

var SASARAN_RIIL_SEED = [
  // Posyandu 1 (RW 1-2) = 640
  [1, "19-44", 146, 148, 294, "Pendataan Awal", "Pendataan wilayah RW 1-2 Kelurahan Plosokerep"],
  [1, "45-59", 101, 91, 192, "Pendataan Awal", "Pendataan wilayah RW 1-2 Kelurahan Plosokerep"],
  [1, "60-69", 37, 54, 91, "Pendataan Awal", "Pendataan wilayah RW 1-2 Kelurahan Plosokerep"],
  [1, "70+", 32, 31, 63, "Pendataan Awal", "Pendataan wilayah RW 1-2 Kelurahan Plosokerep"],
  // Posyandu 2 (RW 3) = 404
  [2, "19-44", 92, 91, 183, "Pendataan Awal", "Pendataan wilayah RW 3 Kelurahan Plosokerep"],
  [2, "45-59", 52, 61, 113, "Pendataan Awal", "Pendataan wilayah RW 3 Kelurahan Plosokerep"],
  [2, "60-69", 40, 45, 85, "Pendataan Awal", "Pendataan wilayah RW 3 Kelurahan Plosokerep"],
  [2, "70+", 8, 15, 23, "Pendataan Awal", "Pendataan wilayah RW 3 Kelurahan Plosokerep"],
  // Posyandu 3 (RW 4-6) = 944
  [3, "19-44", 247, 243, 490, "Pendataan Awal", "Pendataan wilayah RW 4-6 Kelurahan Plosokerep"],
  [3, "45-59", 116, 135, 251, "Pendataan Awal", "Pendataan wilayah RW 4-6 Kelurahan Plosokerep"],
  [3, "60-69", 77, 96, 173, "Pendataan Awal", "Pendataan wilayah RW 4-6 Kelurahan Plosokerep"],
  [3, "70+", 15, 15, 30, "Pendataan Awal", "Pendataan wilayah RW 4-6 Kelurahan Plosokerep"],
  // Posyandu 4 (RW 7) = 339
  [4, "19-44", 63, 76, 139, "Pendataan Awal", "Pendataan wilayah RW 7 Kelurahan Plosokerep"],
  [4, "45-59", 64, 69, 133, "Pendataan Awal", "Pendataan wilayah RW 7 Kelurahan Plosokerep"],
  [4, "60-69", 20, 24, 44, "Pendataan Awal", "Pendataan wilayah RW 7 Kelurahan Plosokerep"],
  [4, "70+", 12, 11, 23, "Pendataan Awal", "Pendataan wilayah RW 7 Kelurahan Plosokerep"],
];

function initSasaranRiilSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureSasaranRiilSheet_(ss);
}

function ensureSasaranRiilSheet_(ss) {
  var sheet = ss.getSheetByName(SASARAN_RIIL_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SASARAN_RIIL_SHEET_NAME);
    sheet.appendRow(SASARAN_RIIL_HEADERS);
    sheet.getRange(2, 1, SASARAN_RIIL_SEED.length, SASARAN_RIIL_HEADERS.length)
      .setValues(SASARAN_RIIL_SEED);
  } else if (sheet.getLastRow() < 2) {
    sheet.clear();
    sheet.appendRow(SASARAN_RIIL_HEADERS);
    sheet.getRange(2, 1, SASARAN_RIIL_SEED.length, SASARAN_RIIL_HEADERS.length)
      .setValues(SASARAN_RIIL_SEED);
  }
  return sheet;
}

function handleListSasaranRiil_(ss, body) {
  var sheet = ensureSasaranRiilSheet_(ss);
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  var headers = values[0].map(function (h) { return String(h).trim(); });
  var filterPos = Number(body.posyandu || 0);
  var rows = [];

  for (var i = 1; i < values.length; i++) {
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      obj[headers[j]] = values[i][j];
    }
    obj.posyandu = Number(obj.posyandu || 0);
    obj.laki_laki = Number(obj.laki_laki || 0);
    obj.perempuan = Number(obj.perempuan || 0);
    obj.total = obj.laki_laki + obj.perempuan;
    if (filterPos >= 1 && filterPos <= 4 && obj.posyandu !== filterPos) continue;
    rows.push(obj);
  }
  return rows;
}

function canEditSasaranRiilRole_(role) {
  var r = String(role || "").toLowerCase();
  if (r.indexOf("kader") !== -1) return false;
  return r.indexOf("admin") !== -1 || r.indexOf("perawat") !== -1 || r.indexOf("bidan") !== -1;
}

function appendLogAktivitas_(ss, user, aksi, detail) {
  var logSheet = ss.getSheetByName("log_aktivitas");
  if (!logSheet) {
    logSheet = ss.insertSheet("log_aktivitas");
    logSheet.appendRow(["waktu", "username", "role", "aksi", "detail"]);
  }
  logSheet.appendRow([
    new Date(),
    user && user.username ? user.username : "",
    user && user.role ? user.role : "",
    aksi,
    detail,
  ]);
}

function handleSimpanSasaranRiil_(ss, body, user) {
  if (!canEditSasaranRiilRole_(user && user.role)) {
    throw new Error("Akses ditolak: hanya admin, perawat, atau bidan yang boleh mengubah sasaran riil.");
  }
  var incoming = body.sasaran_riil;
  if (!Array.isArray(incoming) || incoming.length === 0) {
    throw new Error("Data sasaran_riil kosong atau tidak valid.");
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = ensureSasaranRiilSheet_(ss);
    var oldValues = sheet.getDataRange().getValues();
    var oldTotal = 0;
    for (var o = 1; o < oldValues.length; o++) {
      oldTotal += Number(oldValues[o][2] || 0) + Number(oldValues[o][3] || 0);
    }

    var outRows = [];
    var newTotal = 0;
    for (var i = 0; i < incoming.length; i++) {
      var r = incoming[i];
      var pos = Number(r.posyandu || 0);
      var klp = String(r.kelompok_umur || "").trim();
      var l = Math.max(0, Math.round(Number(r.laki_laki || 0)));
      var p = Math.max(0, Math.round(Number(r.perempuan || 0)));
      var t = l + p;
      newTotal += t;
      outRows.push([
        pos,
        klp,
        l,
        p,
        t,
        String(r.periode || "").trim(),
        String(r.keterangan || body.keterangan || "").trim(),
      ]);
    }

    sheet.clearContents();
    sheet.appendRow(SASARAN_RIIL_HEADERS);
    sheet.getRange(2, 1, outRows.length, SASARAN_RIIL_HEADERS.length).setValues(outRows);

    var ketLog = String(body.keterangan || "Perubahan sasaran riil wilayah");
    appendLogAktivitas_(
      ss,
      user,
      "ubah_sasaran_riil",
      ketLog + " (Total lama: " + oldTotal + " -> baru: " + newTotal + ")"
    );

    return {
      updated: outRows.length,
      total: newTotal,
      sasaran_riil: handleListSasaranRiil_(ss, {}),
    };
  } finally {
    lock.releaseLock();
  }
}

function resolvePosyanduWilayah_(rtRw, alamat, fallbackPosyandu) {
  var rtRwStr = String(rtRw || "").trim();
  var alamatStr = String(alamat || "").trim();
  var rw = null;

  var rwExplicit = /rw[\s.:/-]*0*(\d{1,3})/i;
  var candidates = [rtRwStr, alamatStr];
  for (var i = 0; i < candidates.length; i++) {
    var m = rwExplicit.exec(candidates[i]);
    if (m) {
      rw = Number(m[1]);
      break;
    }
  }
  if (rw === null && rtRwStr) {
    var slash = /^\s*(?:rt[\s.:/-]*)?0*\d{1,3}\s*[/\\-]\s*0*(\d{1,3})\s*$/i.exec(rtRwStr);
    if (slash) rw = Number(slash[1]);
  }

  var mapped = null;
  if (rw === 1 || rw === 2) mapped = 1;
  else if (rw === 3) mapped = 2;
  else if (rw === 4 || rw === 5 || rw === 6) mapped = 3;
  else if (rw === 7) mapped = 4;

  var fb = Number(fallbackPosyandu);
  if (fb < 1 || fb > 4) fb = 1;

  if (mapped !== null) {
    return { rw: rw, posyandu_sasaran: mapped, perlu_diperiksa: false };
  }
  return { rw: rw, posyandu_sasaran: fb, perlu_diperiksa: true };
}
