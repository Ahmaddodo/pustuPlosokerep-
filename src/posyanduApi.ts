import { POSYANDU_API_URL } from "./config";
import type {
  AntrianHariIniData,
  ImunisasiAnakRecord,
  KunjunganPosyandu,
  LaporanBulananPosyandu,
  PosyanduApiResponse,
  PosyanduAuthSession,
  PosyanduLoginResponseData,
  SasaranPosyandu,
  SasaranRiilRow,
} from "./posyanduTypes";
import { normalizeDateInput } from "./utils/format";

async function callPosyanduApi<T>(
  action: string,
  username: string,
  password: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  const body = {
    username,
    password,
    action,
    ...payload,
  };

  let res: Response;
  try {
    res = await fetch(POSYANDU_API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(
      "Tidak dapat terhubung ke server Posyandu. Periksa koneksi internet lalu coba lagi."
    );
  }

  let json: PosyanduApiResponse<T>;
  try {
    json = (await res.json()) as PosyanduApiResponse<T>;
  } catch {
    throw new Error(
      `Respons server Posyandu tidak valid (HTTP ${res.status}).`
    );
  }

  if (!json || typeof json !== "object") {
    throw new Error("Format respons server Posyandu tidak dikenali.");
  }

  if (!json.ok) {
    throw new Error(json.pesan || json.error || "Terjadi kesalahan pada server Posyandu.");
  }

  return json.data;
}

function parsePosyanduNumber(
  rawPos: unknown,
  role: string,
  username: string
): number {
  if (rawPos !== null && rawPos !== undefined && rawPos !== "") {
    const num = Number(rawPos);
    if (Number.isFinite(num)) return num;
    const match = String(rawPos).match(/(\d+)/);
    if (match) return Number(match[1]);
  }
  const roleLower = role.toLowerCase();
  const uLower = username.trim().toLowerCase();
  if (roleLower.includes("kader")) {
    const pMatch = uLower.match(/^posyandu([1-4])\.plosokerep$/);
    if (pMatch) return Number(pMatch[1]);
  }
  return 0;
}

export async function posyanduLoginApi(
  username: string,
  password: string
): Promise<PosyanduAuthSession> {
  let res: Response;
  try {
    res = await fetch(POSYANDU_API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        username,
        password,
        action: "login",
      }),
    });
  } catch {
    throw new Error(
      "Tidak dapat terhubung ke server Posyandu. Periksa koneksi internet lalu coba lagi."
    );
  }

  let json: PosyanduApiResponse<PosyanduLoginResponseData> &
    Record<string, unknown>;
  try {
    json = (await res.json()) as PosyanduApiResponse<PosyanduLoginResponseData> &
      Record<string, unknown>;
  } catch {
    throw new Error(
      `Respons server Posyandu tidak valid (HTTP ${res.status}).`
    );
  }

  if (!json || typeof json !== "object") {
    throw new Error("Format respons server Posyandu tidak dikenali.");
  }

  if (!json.ok) {
    throw new Error(
      String(
        json.pesan || json.error || "Username atau password Posyandu salah."
      )
    );
  }

  const rawData =
    json.data && typeof json.data === "object"
      ? (json.data as Record<string, unknown>)
      : json;
  const userObj =
    rawData.user && typeof rawData.user === "object"
      ? (rawData.user as Record<string, unknown>)
      : rawData;

  const resolvedUsername = String(userObj.username || username);
  const resolvedRole = String(userObj.role || rawData.role || "kader");
  const rawPos =
    userObj.posyandu ??
    userObj.posyandu_id ??
    rawData.posyandu ??
    rawData.posyandu_id;
  const posNum = parsePosyanduNumber(rawPos, resolvedRole, resolvedUsername);

  return {
    username: resolvedUsername,
    password,
    nama: String(userObj.nama || rawData.nama || resolvedUsername),
    role: resolvedRole,
    posyandu: posNum,
  };
}

export async function listSasaranApi(
  auth: PosyanduAuthSession,
  posyandu: number
): Promise<SasaranPosyandu[]> {
  const data = await callPosyanduApi<SasaranPosyandu[] | { items?: SasaranPosyandu[]; list?: SasaranPosyandu[] }>(
    "list_sasaran",
    auth.username,
    auth.password,
    { posyandu }
  );
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  if (data && Array.isArray(data.list)) return data.list;
  return [];
}

export function simpanSasaranApi(
  auth: PosyanduAuthSession,
  sasaran: Record<string, unknown>
): Promise<SasaranPosyandu> {
  return callPosyanduApi<SasaranPosyandu>(
    "simpan_sasaran",
    auth.username,
    auth.password,
    { sasaran }
  );
}

export async function listAntrianApi(
  auth: PosyanduAuthSession,
  meja: 2 | 4 | 5,
  tanggal: string,
  posyandu: number
): Promise<KunjunganPosyandu[]> {
  const data = await callPosyanduApi<
    KunjunganPosyandu[] | { items?: KunjunganPosyandu[]; list?: KunjunganPosyandu[] }
  >("list_antrian", auth.username, auth.password, {
    meja,
    tanggal,
    posyandu,
  });
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  if (data && Array.isArray(data.list)) return data.list;
  return [];
}

export async function antrianHariIniApi(
  auth: PosyanduAuthSession,
  tanggal: string,
  posyandu: number
): Promise<AntrianHariIniData> {
  try {
    const data = await callPosyanduApi<Partial<AntrianHariIniData>>(
      "antrian_hari_ini",
      auth.username,
      auth.password,
      { tanggal, posyandu }
    );
    return {
      meja2: Array.isArray(data?.meja2) ? data.meja2 : [],
      meja4: Array.isArray(data?.meja4) ? data.meja4 : [],
      meja5: Array.isArray(data?.meja5) ? data.meja5 : [],
      selesai: Array.isArray(data?.selesai) ? data.selesai : [],
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : "";
    const looksLikeUnknownAction =
      msg.includes("action") ||
      msg.includes("tidak dikenal") ||
      msg.includes("tidak tersedia") ||
      msg.includes("unknown");
    if (!looksLikeUnknownAction) {
      throw err;
    }

    const [meja2, meja4, meja5, semuaKunjungan] = await Promise.all([
      listAntrianApi(auth, 2, tanggal, posyandu),
      listAntrianApi(auth, 4, tanggal, posyandu),
      listAntrianApi(auth, 5, tanggal, posyandu),
      listKunjunganApi(auth, { tanggal, posyandu }).catch(() => []),
    ]);

    const selesai = semuaKunjungan.filter(
      (k) => String(k.status || "").toLowerCase() === "selesai"
    );

    return { meja2, meja4, meja5, selesai };
  }
}

export async function listKunjunganApi(
  auth: PosyanduAuthSession,
  params: { id_sasaran?: string; tanggal?: string; posyandu?: number; bulan?: number; tahun?: number }
): Promise<KunjunganPosyandu[]> {
  const data = await callPosyanduApi<KunjunganPosyandu[] | { items?: KunjunganPosyandu[]; list?: KunjunganPosyandu[] }>(
    "list_kunjungan",
    auth.username,
    auth.password,
    params
  );
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  if (data && Array.isArray(data.list)) return data.list;
  return [];
}

export async function fetchSavedKunjunganApi(
  auth: PosyanduAuthSession,
  params: {
    posyandu: number;
    tanggal: string;
    id_sasaran: string;
    id_kunjungan?: string;
  }
): Promise<KunjunganPosyandu | null> {
  const targetIdKunjungan = String(params.id_kunjungan || "").trim();
  const targetSasaran = String(params.id_sasaran || "").trim();
  const targetTanggal = normalizeDateInput(params.tanggal);

  const pickMatch = (rows: KunjunganPosyandu[]): KunjunganPosyandu | null => {
    if (!rows.length) return null;
    if (targetIdKunjungan) {
      const byId = rows.find(
        (r) => String(r?.id_kunjungan || "").trim() === targetIdKunjungan
      );
      if (byId) return byId;
    }
    const bySasaranTanggal = rows.filter((r) => {
      const sid = String(r?.id_sasaran || "").trim();
      const tgl = normalizeDateInput(r?.tanggal);
      return sid === targetSasaran && (!targetTanggal || tgl === targetTanggal);
    });
    if (bySasaranTanggal.length > 0) {
      return bySasaranTanggal[bySasaranTanggal.length - 1];
    }
    const bySasaran = rows.filter(
      (r) => String(r?.id_sasaran || "").trim() === targetSasaran
    );
    return bySasaran.length > 0 ? bySasaran[bySasaran.length - 1] : null;
  };

  let rows = await listKunjunganApi(auth, {
    id_sasaran: targetSasaran,
    tanggal: targetTanggal,
    posyandu: params.posyandu,
  });
  let match = pickMatch(rows);
  if (match) return match;

  rows = await listKunjunganApi(auth, {
    tanggal: targetTanggal,
    posyandu: params.posyandu,
  });
  match = pickMatch(rows);
  if (match) return match;

  return null;
}

function extractKunjunganArray(data: unknown): KunjunganPosyandu[] {
  if (Array.isArray(data)) return data as KunjunganPosyandu[];
  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if (Array.isArray(obj.kunjungan)) return obj.kunjungan as KunjunganPosyandu[];
    if (Array.isArray(obj.riwayat)) return obj.riwayat as KunjunganPosyandu[];
    if (Array.isArray(obj.riwayat_sasaran)) return obj.riwayat_sasaran as KunjunganPosyandu[];
    if (Array.isArray(obj.items)) return obj.items as KunjunganPosyandu[];
    if (Array.isArray(obj.list)) return obj.list as KunjunganPosyandu[];
  }
  return [];
}

export async function riwayatSasaranApi(
  auth: PosyanduAuthSession,
  id_sasaran: string
): Promise<KunjunganPosyandu[]> {
  try {
    const data = await callPosyanduApi<unknown>(
      "riwayat_sasaran",
      auth.username,
      auth.password,
      { id_sasaran }
    );
    return extractKunjunganArray(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : "";
    const looksLikeUnknownAction =
      msg.includes("action") ||
      msg.includes("tidak dikenal") ||
      msg.includes("tidak tersedia") ||
      msg.includes("unknown");
    if (!looksLikeUnknownAction) {
      throw err;
    }
    return listKunjunganApi(auth, { id_sasaran });
  }
}

export function simpanKunjunganApi(
  auth: PosyanduAuthSession,
  kunjungan: Record<string, unknown>
): Promise<KunjunganPosyandu> {
  return callPosyanduApi<KunjunganPosyandu>(
    "simpan_kunjungan",
    auth.username,
    auth.password,
    { kunjungan }
  );
}

export function updateStatusRujukanApi(
  auth: PosyanduAuthSession,
  params: {
    id_kunjungan: string;
    status_rujukan: string;
    tanggal_tindak_lanjut: string;
  }
): Promise<{
  id_kunjungan?: string;
  posyandu?: number;
  status_rujukan?: string;
  tanggal_tindak_lanjut?: string;
}> {
  return callPosyanduApi(
    "update_status_rujukan",
    auth.username,
    auth.password,
    {
      id_kunjungan: params.id_kunjungan,
      status_rujukan: params.status_rujukan,
      tanggal_tindak_lanjut: params.tanggal_tindak_lanjut,
    }
  );
}

export function hapusKunjunganApi(
  auth: PosyanduAuthSession,
  id_kunjungan: string,
  extra: { id_sasaran?: string; tanggal?: string; posyandu?: number } = {}
): Promise<unknown> {
  return callPosyanduApi<unknown>(
    "hapus_kunjungan",
    auth.username,
    auth.password,
    { id_kunjungan, ...extra }
  );
}

export function laporanBulananApi(
  auth: PosyanduAuthSession,
  posyandu: number,
  bulan: number,
  tahun: number
): Promise<LaporanBulananPosyandu> {
  return callPosyanduApi<LaporanBulananPosyandu>(
    "laporan_bulanan",
    auth.username,
    auth.password,
    { posyandu, bulan, tahun }
  );
}

export async function listSasaranRiilApi(
  auth: PosyanduAuthSession,
  posyandu?: number
): Promise<SasaranRiilRow[]> {
  const payload: Record<string, unknown> = {};
  if (posyandu && posyandu >= 1 && posyandu <= 4) {
    payload.posyandu = posyandu;
  }
  const data = await callPosyanduApi<unknown>(
    "list_sasaran_riil",
    auth.username,
    auth.password,
    payload
  );

  if (!Array.isArray(data)) {
    throw new Error("Format data list_sasaran_riil dari server bukan array.");
  }

  return data
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((r) => {
      const laki = Number(r.laki_laki ?? 0);
      const perempuan = Number(r.perempuan ?? 0);
      const safeLaki = Number.isFinite(laki) ? laki : 0;
      const safePerempuan = Number.isFinite(perempuan) ? perempuan : 0;
      const rawTotal = r.total;
      const parsedTotal =
        rawTotal !== undefined && rawTotal !== null && rawTotal !== ""
          ? Number(rawTotal)
          : NaN;
      return {
        posyandu: Number(r.posyandu),
        kelompok_umur: String(r.kelompok_umur ?? "").trim() as SasaranRiilRow["kelompok_umur"],
        laki_laki: safeLaki,
        perempuan: safePerempuan,
        total: Number.isFinite(parsedTotal) ? parsedTotal : safeLaki + safePerempuan,
        periode: String(r.periode ?? "").trim(),
        keterangan: String(r.keterangan ?? "").trim(),
      };
    });
}

export function simpanSasaranRiilApi(
  auth: PosyanduAuthSession,
  rows: SasaranRiilRow[],
  keterangan?: string
): Promise<{ updated?: number; total?: number; sasaran_riil?: SasaranRiilRow[] }> {
  const trimmedKet = keterangan?.trim();
  const cleanRows = rows.map((r) => {
    const laki = Math.max(0, Math.round(Number(r.laki_laki) || 0));
    const perempuan = Math.max(0, Math.round(Number(r.perempuan) || 0));
    return {
      posyandu: Number(r.posyandu),
      kelompok_umur: String(r.kelompok_umur ?? "").trim(),
      laki_laki: laki,
      perempuan,
      total: laki + perempuan,
      periode: String(r.periode ?? "").trim(),
      keterangan: String(r.keterangan ?? trimmedKet ?? "").trim(),
    };
  });

  return callPosyanduApi<{ updated?: number; total?: number; sasaran_riil?: SasaranRiilRow[] }>(
    "simpan_sasaran_riil",
    auth.username,
    auth.password,
    {
      sasaran_riil: cleanRows,
      ...(trimmedKet ? { keterangan: trimmedKet } : {}),
    }
  );
}

export async function listImunisasiAnakApi(
  auth: PosyanduAuthSession,
  params: { id_sasaran?: string; posyandu?: number } = {}
): Promise<ImunisasiAnakRecord[]> {
  const payload: Record<string, unknown> = {};
  if (params.id_sasaran) payload.id_sasaran = params.id_sasaran;
  if (params.posyandu && params.posyandu >= 1 && params.posyandu <= 4) {
    payload.posyandu = params.posyandu;
  }
  const data = await callPosyanduApi<
    ImunisasiAnakRecord[] | { items?: ImunisasiAnakRecord[]; list?: ImunisasiAnakRecord[] }
  >("list_imunisasi_anak", auth.username, auth.password, payload);

  const list = Array.isArray(data)
    ? data
    : data && Array.isArray(data.items)
      ? data.items
      : data && Array.isArray(data.list)
        ? data.list
        : [];

  return list
    .filter((r) => Boolean(r && r.id_sasaran && r.antigen))
    .map((r) => ({
      id_sasaran: String(r.id_sasaran).trim(),
      antigen: String(r.antigen).trim(),
      tanggal: String(r.tanggal || "").trim(),
      tempat: String(r.tempat || "").trim(),
      dicatat_oleh: String(r.dicatat_oleh || "").trim(),
    }));
}

export function simpanImunisasiAnakApi(
  auth: PosyanduAuthSession,
  params: {
    id_sasaran: string;
    posyandu?: number;
    entries: { antigen: string; tanggal: string; tempat?: string }[];
  }
): Promise<{
  id_sasaran: string;
  updated: number;
  deleted: number;
  records: ImunisasiAnakRecord[];
}> {
  return callPosyanduApi(
    "simpan_imunisasi_anak",
    auth.username,
    auth.password,
    {
      id_sasaran: params.id_sasaran,
      ...(params.posyandu ? { posyandu: params.posyandu } : {}),
      entries: params.entries,
    }
  );
}


