import { APPS_SCRIPT_URL } from "./config";
import type {
  ApiResponse,
  LoginData,
  MasterObat,
  PeringatanEdItem,
  StokBatch,
} from "./types";

async function callApi<T>(
  action: string,
  token: string | null,
  payload: Record<string, unknown> = {}
): Promise<T> {
  const body: Record<string, unknown> = {
    action,
    ...(token ? { token } : {}),
    ...payload,
  };

  let res: Response;
  try {
    res = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
    });
  } catch (err) {
    const detail = err instanceof Error && err.message ? ` (${err.message})` : "";
    throw new Error(
      `Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.${detail}`
    );
  }

  let json: ApiResponse<T> & { pesan?: string };
  try {
    json = (await res.json()) as ApiResponse<T> & { pesan?: string };
  } catch {
    throw new Error(
      `Respons server tidak valid (HTTP ${res.status}). Silakan coba beberapa saat lagi.`
    );
  }

  if (!json || typeof json !== "object") {
    throw new Error("Format respons dari server tidak dikenali.");
  }

  if (!json.ok) {
    throw new Error(json.error || json.pesan || "Terjadi kesalahan pada server.");
  }

  return json.data;
}

function normalizeOptionalNumericField(val: unknown): number | string {
  if (val === null || val === undefined || val === "") return "";
  const num = Number(val);
  return Number.isFinite(num) ? num : "";
}

function normalizeNumericField(val: unknown): number {
  if (val === null || val === undefined || val === "") return 0;
  const num = Number(val);
  return Number.isFinite(num) ? num : 0;
}

function normalizeStokBatch(raw: Record<string, unknown>): StokBatch {
  const awal = normalizeNumericField(raw.awal);
  const masuk = normalizeNumericField(raw.masuk);
  const edKeluar = normalizeNumericField(raw.ed_keluar ?? raw.jml_ed_keluar);
  const kembali = normalizeNumericField(raw.kembali);
  const sisa = normalizeOptionalNumericField(raw.sisa ?? raw.sisa_fisik);
  const pakaiRaw = normalizeOptionalNumericField(raw.pakai);
  const pakai =
    pakaiRaw !== ""
      ? pakaiRaw
      : sisa === ""
        ? ""
        : awal + masuk - edKeluar - kembali - Number(sisa);

  return {
    ...(raw as unknown as StokBatch),
    id_batch: String(raw.id_batch ?? ""),
    id_obat: String(raw.id_obat ?? ""),
    nama_obat: String(raw.nama_obat ?? ""),
    satuan: String(raw.satuan ?? ""),
    no_batch: String(raw.no_batch ?? ""),
    tanggal_ed: String(raw.tanggal_ed ?? ""),
    awal,
    masuk,
    ed_keluar: edKeluar,
    kembali,
    pakai,
    sisa,
    // Mirror legacy aliases so DashboardView, StokObatLaporan, and pdfLaporan stay untouched & consistent
    jml_ed_keluar: edKeluar,
    sisa_fisik: sisa,
    keterangan: String(raw.keterangan ?? ""),
    updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
    updated_by: raw.updated_by ? String(raw.updated_by) : undefined,
  };
}

export interface StokListResult {
  rows: StokBatch[];
  updatedAt: string | null;
}

function extractStokListResult(rawData: unknown): StokListResult {
  let rawItems: unknown[] = [];
  let updatedAt: string | null = null;

  if (Array.isArray(rawData)) {
    rawItems = rawData;
  } else if (rawData && typeof rawData === "object") {
    const obj = rawData as Record<string, unknown>;
    if (Array.isArray(obj.items)) rawItems = obj.items;
    else if (Array.isArray(obj.rows)) rawItems = obj.rows;
    else if (Array.isArray(obj.data)) rawItems = obj.data;
    if (typeof obj.updated_at === "string" && obj.updated_at.trim()) {
      updatedAt = obj.updated_at.trim();
    } else if (typeof obj.last_updated === "string" && obj.last_updated.trim()) {
      updatedAt = obj.last_updated.trim();
    }
  }

  const rows = rawItems
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map(normalizeStokBatch);

  if (!updatedAt) {
    for (const r of rows) {
      if (r.updated_at && (!updatedAt || r.updated_at > updatedAt)) {
        updatedAt = r.updated_at;
      }
    }
  }

  return { rows, updatedAt };
}

export function loginApi(username: string, password: string) {
  return callApi<LoginData>("login", null, { username, password });
}

export async function listStokWithMetaApi(
  token: string,
  bulan: number,
  tahun: number
): Promise<StokListResult> {
  const data = await callApi<unknown>("listStok", token, { bulan, tahun });
  return extractStokListResult(data);
}

export async function listStokApi(
  token: string,
  bulan: number,
  tahun: number
): Promise<StokBatch[]> {
  const res = await listStokWithMetaApi(token, bulan, tahun);
  return res.rows;
}

export function listMasterApi(token: string) {
  return callApi<MasterObat[]>("listMaster", token);
}

export function peringatanEdApi(token: string, bulan: number, tahun: number) {
  return callApi<PeringatanEdItem[]>("peringatanED", token, { bulan, tahun });
}

export interface SimpanBatchPayload {
  id_batch: string;
  bulan: number;
  tahun: number;
  id_obat: string;
  nama_obat?: string;
  no_batch: string;
  tanggal_ed: string;
  awal: number;
  masuk: number;
  ed_keluar: number;
  kembali: number;
  pakai: number | "";
  sisa: number | "";
  keterangan: string;
  updated_by: string;
}

export function simpanBatchApi(token: string, payload: SimpanBatchPayload) {
  return callApi<unknown>("simpanBatch", token, {
    ...payload,
    awal: Number(payload.awal) || 0,
    masuk: Number(payload.masuk) || 0,
    ed_keluar: Number(payload.ed_keluar) || 0,
    kembali: Number(payload.kembali) || 0,
    pakai: payload.pakai === "" ? "" : Number(payload.pakai),
    sisa: payload.sisa === "" ? "" : Number(payload.sisa),
  });
}

export interface TambahObatPayload {
  nama_obat: string;
  satuan: string;
  keterangan: string;
}

export function tambahObatApi(token: string, payload: TambahObatPayload) {
  return callApi<unknown>("tambahObat", token, { ...payload });
}

export function buatBulanBaruApi(token: string, bulan: number, tahun: number) {
  return callApi<unknown>("buatBulanBaru", token, { bulan, tahun });
}
