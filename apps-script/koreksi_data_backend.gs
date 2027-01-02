/**
 * PATCH APPS SCRIPT POSYANDU ILP PUSTU PLOSOKEREP
 * Mode "Koreksi Data" untuk pasien yang sudah selesai di Meja 5.
 *
 * Cara kerja:
 * - Jika payload `simpan_kunjungan` membawa `koreksi: true` AND `id_kunjungan`
 *   ditemukan di sheet `kunjungan`:
 *     1. Tetap periksa hak akses (kader hanya posyandunya sendiri;
 *        admin/perawat/bidan semua posyandu 1–4).
 *     2. Opsional: pastikan tanggal kunjungan sama dengan `payload.tanggal`
 *        agar kunjungan bulan lalu tidak bisa dikoreksi lewat layar harian.
 *     3. Simpan snapshot kolom status, antrian, dan jejak waktu/petugas
 *        Meja 1, 2, 4, 5 (serta jenis_kunjungan & dibuat_pada/dibuat_oleh).
 *     4. LEWATI penjaga status selesai / penjaga antrian Meja 1/2/4/5.
 *     5. Perbarui baris yang sama di tempat (TIDAK menambah baris baru):
 *        isian form, hasil hitungan skrining, `detail_json`, dan kolom laporan.
 *     6. Kembalikan snapshot kolom terkunci sehingga status tetap "selesai",
 *        pasien tidak kembali ke antrian meja mana pun, dan waktu/petugas
 *        Meja 1/2/4/5 tidak berubah.
 *     7. Perbarui `diubah_pada` dan `dikoreksi_oleh` (serta `diubah_oleh` bila ada).
 * - Jika `koreksi` BUKAN `true` (simpan biasa dari antrian meja):
 *     Penjaga status selesai & penjaga antrian Meja 1/2/4/5 TETAP berlaku penuh
 *     agar dua petugas tidak saling menimpa.
 *
 * Cara pasang di handler `simpan_kunjungan`:
 * 1. Salin file ini ke file .gs baru di proyek Apps Script (koreksi_data_backend.gs).
 * 2. Di awal `simpan_kunjungan`, setelah baris kunjungan ditemukan (`rowNum` >= 2
 *    dan `existingRowObj` terbaca):
 *
 *      var isKoreksi = isKoreksiRequest_(payloadKunjungan, existingRowObj);
 *      var koreksiSnap = null;
 *      if (isKoreksi) {
 *        assertCanKoreksiKunjungan_(user, existingRowObj, payloadKunjungan);
 *        koreksiSnap = snapshotKolomKoreksiTerkunci_(sheet, rowNum);
 *      } else {
 *        // ... penjaga status selesai & penjaga antrian Meja 1/2/4/5 yang SUDAH ADA ...
 *      }
 *
 * 3. Lanjutkan proses normal `simpan_kunjungan` untuk menulis isian form,
 *    menghitung ulang hasil skrining, dan memanggil:
 *      simpanDetailDanKolomLaporanKunjungan_(sheet, rowNum, payloadKunjungan);
 *    (Pastikan saat `isKoreksi`, baris yang diperbarui adalah `rowNum` yang sama
 *     dan tidak pernah memanggil `sheet.appendRow(...)`.)
 *
 * 4. Tepat SEBELUM mengembalikan respons JSON sukses:
 *
 *      if (isKoreksi) {
 *        finalizeKoreksiMetadata_(sheet, rowNum, user, payloadKunjungan, koreksiSnap);
 *      }
 *
 * 5. Deploy ulang Web App:
 *    Deploy -> Manage deployments -> Edit -> Version: New version -> Deploy.
 */

var KOREKSI_LOCKED_COLUMNS_ = [
  "status",
  "meja_terakhir",
  "jenis_kunjungan",
  "dibuat_pada",
  "dibuat_oleh",
  "meja1_pada",
  "meja1_oleh",
  "meja2_pada",
  "meja2_oleh",
  "meja4_pada",
  "meja4_oleh",
  "meja5_pada",
  "meja5_oleh",
  "waktu_selesai",
  "selesai_pada",
  "selesai_oleh",
  "status_rujukan",
  "tanggal_tindak_lanjut",
];

function parsePosyanduNumberKoreksi_(raw) {
  if (raw === null || raw === undefined || raw === "") return 0;
  var num = Number(raw);
  if (isFinite(num) && num >= 1 && num <= 4) return Math.floor(num);
  var m = String(raw).match(/(\d+)/);
  if (m) {
    var parsed = Number(m[1]);
    if (isFinite(parsed) && parsed >= 1 && parsed <= 4) return Math.floor(parsed);
  }
  return 0;
}

function normalizeDateIsoKoreksi_(raw) {
  if (!raw) return "";
  if (Object.prototype.toString.call(raw) === "[object Date]" && !isNaN(raw.getTime())) {
    return Utilities.formatDate(raw, "Asia/Jakarta", "yyyy-MM-dd");
  }
  var s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  var dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    return (
      dmy[3] +
      "-" +
      ("0" + dmy[2]).slice(-2) +
      "-" +
      ("0" + dmy[1]).slice(-2)
    );
  }
  return "";
}

function getKunjunganHeaderMapKoreksi_(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) return {};
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    var key = String(headers[i] || "").trim().toLowerCase();
    if (key) map[key] = i + 1; // 1-based
  }
  return map;
}

function ensureKoreksiHeaders_(sheet) {
  var map = getKunjunganHeaderMapKoreksi_(sheet);
  var lastCol = sheet.getLastColumn();
  var needed = ["diubah_pada", "dikoreksi_oleh", "diubah_oleh"];
  for (var i = 0; i < needed.length; i++) {
    var name = needed[i];
    if (!map[name]) {
      lastCol += 1;
      sheet.getRange(1, lastCol).setValue(name);
      map[name] = lastCol;
    }
  }
  return map;
}

function isKoreksiRequest_(payload, existingRowObj) {
  if (!payload || !existingRowObj) return false;
  var flag =
    payload.koreksi === true ||
    String(payload.koreksi || "").trim().toLowerCase() === "true";
  if (!flag) return false;

  var reqId = String(payload.id_kunjungan || "").trim();
  var rowId = String(existingRowObj.id_kunjungan || "").trim();
  return Boolean(reqId && rowId && reqId === rowId);
}

function assertCanKoreksiKunjungan_(user, existingRowObj, payload) {
  var role = String((user && user.role) || "").trim().toLowerCase();
  var isAdminPerawatBidan =
    role.indexOf("admin") !== -1 ||
    role.indexOf("perawat") !== -1 ||
    role.indexOf("bidan") !== -1;
  var isKader = role.indexOf("kader") !== -1;

  if (!isAdminPerawatBidan && !isKader) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin untuk mengoreksi data kunjungan."
    );
  }

  var rowPos = parsePosyanduNumberKoreksi_(existingRowObj.posyandu);
  if (isKader && !isAdminPerawatBidan) {
    var userPos = parsePosyanduNumberKoreksi_(
      (user && (user.posyandu || user.posyandu_id)) || ""
    );
    if (!userPos || (rowPos && rowPos !== userPos)) {
      throw new Error(
        "Akses ditolak: Kader hanya dapat mengoreksi kunjungan di Posyandu " +
          (userPos || "sendiri") +
          "."
      );
    }
  }

  // Batasi koreksi hanya untuk kunjungan pada tanggal pelayanan yang dibuka
  var reqTanggal = normalizeDateIsoKoreksi_(payload && payload.tanggal);
  var rowTanggal = normalizeDateIsoKoreksi_(existingRowObj && existingRowObj.tanggal);
  if (reqTanggal && rowTanggal && reqTanggal !== rowTanggal) {
    throw new Error(
      "Koreksi ditolak: tanggal kunjungan (" +
        rowTanggal +
        ") tidak sesuai dengan tanggal pelayanan yang dibuka (" +
        reqTanggal +
        ")."
    );
  }
}

function snapshotKolomKoreksiTerkunci_(sheet, rowNum) {
  var map = getKunjunganHeaderMapKoreksi_(sheet);
  var snap = {};
  for (var i = 0; i < KOREKSI_LOCKED_COLUMNS_.length; i++) {
    var colKey = KOREKSI_LOCKED_COLUMNS_[i];
    var colIdx = map[colKey];
    if (colIdx) {
      snap[colKey] = sheet.getRange(rowNum, colIdx).getValue();
    }
  }
  return snap;
}

function finalizeKoreksiMetadata_(sheet, rowNum, user, payload, snapshot) {
  var map = ensureKoreksiHeaders_(sheet);

  // 1. Kembalikan seluruh kolom status/antrian/waktu/petugas Meja 1/2/4/5
  if (snapshot) {
    for (var colKey in snapshot) {
      if (!Object.prototype.hasOwnProperty.call(snapshot, colKey)) continue;
      var colIdx = map[colKey];
      if (colIdx) {
        sheet.getRange(rowNum, colIdx).setValue(snapshot[colKey]);
      }
    }
  }

  // Pastikan status tetap selesai jika kolom status tersedia
  if (map["status"] && (!snapshot || !String(snapshot["status"] || "").trim())) {
    sheet.getRange(rowNum, map["status"]).setValue("selesai");
  }

  // 2. Catat waktu ubah dan siapa yang mengoreksi
  var nowStr = Utilities.formatDate(
    new Date(),
    "Asia/Jakarta",
    "yyyy-MM-dd'T'HH:mm:ss+07:00"
  );
  var actor = String(
    (user && (user.nama || user.username)) ||
      (payload && (payload.dikoreksi_oleh || payload.diubah_oleh)) ||
      ""
  ).trim();

  if (map["diubah_pada"]) {
    sheet.getRange(rowNum, map["diubah_pada"]).setValue(nowStr);
  }
  if (map["dikoreksi_oleh"] && actor) {
    sheet.getRange(rowNum, map["dikoreksi_oleh"]).setValue(actor);
  }
  if (map["diubah_oleh"] && actor) {
    sheet.getRange(rowNum, map["diubah_oleh"]).setValue(actor);
  }

  return {
    diubah_pada: nowStr,
    dikoreksi_oleh: actor,
    diubah_oleh: actor,
  };
}
