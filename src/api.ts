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
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(
      "Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi."
    );
  }

  let json: ApiResponse<T>;
  try {
    json = (await res.json()) as ApiResponse<T>;
  } catch {
    throw new Error(
      `Respons server tidak valid (HTTP ${res.status}). Silakan coba beberapa saat lagi.`
    );
  }

  if (!json || typeof json !== "object") {
    throw new Error("Format respons dari server tidak dikenali.");
  }

  if (!json.ok) {
    throw new Error(json.error || "Terjadi kesalahan pada server.");
  }

  return json.data;
}

export function loginApi(username: string, password: string) {
  return callApi<LoginData>("login", null, { username, password });
}

export function listStokApi(token: string, bulan: number, tahun: number) {
  return callApi<StokBatch[]>("listStok", token, { bulan, tahun });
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
  sisa_fisik: number | "";
  kembali: number;
  jml_ed_keluar: number;
  keterangan: string;
  updated_by: string;
}

export function simpanBatchApi(token: string, payload: SimpanBatchPayload) {
  return callApi<unknown>("simpanBatch", token, { ...payload });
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
