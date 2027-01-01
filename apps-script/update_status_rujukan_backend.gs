/**
 * PATCH APPS SCRIPT POSYANDU ILP PUSTU PLOSOKEREP
 * Aksi baru: "update_status_rujukan"
 *
 * Tambahkan ke proyek Google Apps Script yang melayani POSYANDU_API_URL
 * (https://script.google.com/macros/s/AKfycbwkIlgT2EJFizG7Jp9L2pml-Gv1Q3feL2PVwz0Pl61wKWtt-AjzvycuM4AVSv8oxBW-/exec)
 *
 * Cara pasang:
 * 1. Buka editor Apps Script pada spreadsheet Posyandu ILP.
 * 2. Salin seluruh isi file ini ke dalam file .gs baru (mis. update_status_rujukan_backend.gs)
 *    atau tempelkan ke bawah Code.gs.
 * 3. Di router doPost(e) (setelah autentikasi `user`), tambahkan case baru:
 *      case "update_status_rujukan":
 *        return jsonOk(handleUpdateStatusRujukan_(ss, body, user));
 *    PENTING: Case ini sengaja TIDAK menjalankan penjaga status selesai atau penjaga
 *    antrian Meja 1/2/4/5, karena tindak lanjut rujukan diubah setelah pelayanan selesai.
 * 4. Jangan mengubah case "simpan_kunjungan" maupun penjaga antrian Meja 1/2/4/5 yang sudah ada.
 * 5. Deploy ulang Web App: Deploy -> Manage deployments -> Edit -> Version: New version -> Deploy.
 */

var STATUS_RUJUKAN_ALLOWED_ = [
  "Belum ke Faskes",
  "Sudah ke Pustu",
  "Sudah ke Puskesmas",
];

function parsePosyanduNumberRujukan_(raw) {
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

function resolveStatusRujukanValue_(raw) {
  var s = String(raw === null || raw === undefined ? "" : raw).trim();
  for (var i = 0; i < STATUS_RUJUKAN_ALLOWED_.length; i++) {
    if (STATUS_RUJUKAN_ALLOWED_[i].toLowerCase() === s.toLowerCase()) {
      return STATUS_RUJUKAN_ALLOWED_[i];
    }
  }
  throw new Error(
    "Status tindak lanjut rujukan tidak valid. Gunakan salah satu: " +
      STATUS_RUJUKAN_ALLOWED_.join(", ") +
      "."
  );
}

function ensureColumnHeader_(sheet, headersLower, headerName) {
  var key = headerName.toLowerCase();
  var idx = headersLower.indexOf(key);
  if (idx !== -1) return idx;
  var newColOneBased = sheet.getLastColumn() + 1;
  sheet.getRange(1, newColOneBased).setValue(headerName);
  headersLower.push(key);
  return newColOneBased - 1;
}

function handleUpdateStatusRujukan_(ss, body, user) {
  // 1. Pemeriksaan hak akses berdasarkan peran
  var role = String((user && user.role) || "").trim().toLowerCase();
  var isAdminPerawatBidan =
    role.indexOf("admin") !== -1 ||
    role.indexOf("perawat") !== -1 ||
    role.indexOf("bidan") !== -1;
  var isKader = role.indexOf("kader") !== -1;

  if (!isAdminPerawatBidan && !isKader) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin untuk mengubah status tindak lanjut rujukan."
    );
  }

  // 2. Validasi parameter masukan
  var idKunjungan = String((body && body.id_kunjungan) || "").trim();
  if (!idKunjungan) {
    throw new Error("Parameter id_kunjungan wajib diisi.");
  }

  var statusRujukan = resolveStatusRujukanValue_(body && body.status_rujukan);
  var rawTanggalTL = String(
    body && body.tanggal_tindak_lanjut !== undefined && body.tanggal_tindak_lanjut !== null
      ? body.tanggal_tindak_lanjut
      : ""
  ).trim();

  var tanggalTL = "";
  if (statusRujukan !== "Belum ke Faskes" && rawTanggalTL !== "") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawTanggalTL)) {
      throw new Error(
        "Format tanggal_tindak_lanjut tidak valid. Gunakan format YYYY-MM-DD."
      );
    }
    tanggalTL = rawTanggalTL;
  }

  // 3. Cari baris kunjungan dan perbarui HANYA 2 kolom rujukan (tanpa penjaga antrian)
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = ss.getSheetByName("kunjungan");
    if (!sheet) {
      throw new Error("Sheet 'kunjungan' tidak ditemukan di spreadsheet.");
    }

    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow < 2 || lastCol < 1) {
      throw new Error("Sheet 'kunjungan' belum memiliki data kunjungan.");
    }

    var headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var headersLower = headerRow.map(function (h) {
      return String(h === null || h === undefined ? "" : h).trim().toLowerCase();
    });

    var colId = headersLower.indexOf("id_kunjungan");
    if (colId === -1) {
      throw new Error("Kolom 'id_kunjungan' tidak ditemukan pada sheet 'kunjungan'.");
    }
    var colPosyandu = headersLower.indexOf("posyandu");

    var colStatusRujukan = ensureColumnHeader_(sheet, headersLower, "status_rujukan");
    var colTanggalTL = ensureColumnHeader_(sheet, headersLower, "tanggal_tindak_lanjut");

    var dataValues = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    var targetRowOneBased = -1;
    var rowPosyandu = 0;

    for (var i = 0; i < dataValues.length; i++) {
      var cellId = String(
        dataValues[i][colId] === null || dataValues[i][colId] === undefined
          ? ""
          : dataValues[i][colId]
      ).trim();
      if (cellId === idKunjungan) {
        targetRowOneBased = i + 2;
        if (colPosyandu !== -1) {
          rowPosyandu = parsePosyanduNumberRujukan_(dataValues[i][colPosyandu]);
        }
        break;
      }
    }

    if (targetRowOneBased === -1) {
      throw new Error(
        "Data kunjungan dengan id_kunjungan '" + idKunjungan + "' tidak ditemukan."
      );
    }

    // 4. Pembatasan posyandu khusus kader
    if (isKader && !isAdminPerawatBidan) {
      var userPosyandu = parsePosyanduNumberRujukan_(user && user.posyandu);
      if (!userPosyandu || !rowPosyandu || userPosyandu !== rowPosyandu) {
        throw new Error(
          "Akses ditolak: kader hanya boleh mengubah tindak lanjut rujukan posyandunya sendiri."
        );
      }
    }

    // 5. Tulis HANYA kolom status_rujukan dan tanggal_tindak_lanjut
    sheet
      .getRange(targetRowOneBased, colStatusRujukan + 1)
      .setValue(statusRujukan);

    var tglCell = sheet.getRange(targetRowOneBased, colTanggalTL + 1);
    tglCell.setNumberFormat("@");
    tglCell.setValue(tanggalTL);

    // 6. Catat log aktivitas jika helper tersedia (opsional, tidak menggagalkan penyimpanan)
    try {
      if (typeof appendLogAktivitas_ === "function") {
        appendLogAktivitas_(
          ss,
          user,
          "update_status_rujukan",
          idKunjungan +
            " -> " +
            statusRujukan +
            (tanggalTL ? " (" + tanggalTL + ")" : "")
        );
      }
    } catch (_logErr) {
      // Abaikan error log agar penyimpanan tetap berhasil
    }

    return {
      id_kunjungan: idKunjungan,
      posyandu: rowPosyandu,
      status_rujukan: statusRujukan,
      tanggal_tindak_lanjut: tanggalTL,
    };
  } finally {
    lock.releaseLock();
  }
}
