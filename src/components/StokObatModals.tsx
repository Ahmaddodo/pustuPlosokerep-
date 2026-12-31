import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CalendarPlus,
  Loader2,
  PackagePlus,
  Pill,
  Plus,
  Save,
  X,
} from "lucide-react";
import type { MasterObat } from "../types";
import { getNextPeriod, hitungPakai, NAMA_BULAN, toNumber } from "../utils/format";

const YEARS = [2025, 2026, 2027, 2028, 2029, 2030];

interface TambahObatModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    nama_obat: string;
    satuan: string;
    keterangan: string;
  }) => Promise<void>;
}

export function TambahObatModal({
  open,
  onClose,
  onSubmit,
}: TambahObatModalProps) {
  const [namaObat, setNamaObat] = useState("");
  const [satuan, setSatuan] = useState("");
  const [keterangan, setKeterangan] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setNamaObat("");
      setSatuan("");
      setKeterangan("");
      setError(null);
      setSaving(false);
    }
  }, [open]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!namaObat.trim()) {
      setError("Nama obat wajib diisi.");
      return;
    }
    if (!satuan.trim()) {
      setError("Satuan obat wajib diisi (contoh: Tablet, Botol, Strip).");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        nama_obat: namaObat.trim(),
        satuan: satuan.trim(),
        keterangan: keterangan.trim(),
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menambahkan obat baru."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#102622]/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-tambah-obat-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E5DDD0] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#EFEAE0] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Pill className="h-5 w-5 text-[#0D7A6E]" />
            <h2
              id="modal-tambah-obat-title"
              className="text-lg font-bold text-[#12332D]"
            >
              Tambah Obat Baru
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Tutup dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#546B66] hover:bg-[#F5F1E8]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3.5 py-2.5 text-sm text-[#9E1C2B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="tambah-nama-obat"
              className="mb-1.5 block text-sm font-semibold text-[#1E3B36]"
            >
              Nama Obat / Barang <span className="text-[#B4233D]">*</span>
            </label>
            <input
              id="tambah-nama-obat"
              type="text"
              value={namaObat}
              onChange={(e) => setNamaObat(e.target.value)}
              placeholder="Contoh: Paracetamol 500 mg"
              disabled={saving}
              className="min-h-[44px] w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3.5 text-sm text-[#162E2A] focus:border-[#0D7A6E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
            />
          </div>

          <div>
            <label
              htmlFor="tambah-satuan-obat"
              className="mb-1.5 block text-sm font-semibold text-[#1E3B36]"
            >
              Satuan <span className="text-[#B4233D]">*</span>
            </label>
            <input
              id="tambah-satuan-obat"
              type="text"
              value={satuan}
              onChange={(e) => setSatuan(e.target.value)}
              placeholder="Contoh: Tablet, Kapsul, Botol, Tube"
              disabled={saving}
              className="min-h-[44px] w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3.5 text-sm text-[#162E2A] focus:border-[#0D7A6E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
            />
          </div>

          <div>
            <label
              htmlFor="tambah-ket-obat"
              className="mb-1.5 block text-sm font-semibold text-[#1E3B36]"
            >
              Keterangan
            </label>
            <textarea
              id="tambah-ket-obat"
              rows={2}
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              placeholder="Opsional (misal: obat bebas, program ILP, dll.)"
              disabled={saving}
              className="w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3.5 py-2.5 text-sm text-[#162E2A] focus:border-[#0D7A6E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="min-h-[44px] rounded-xl border border-[#D8D0C2] bg-white px-4 text-sm font-semibold text-[#3D5550] hover:bg-[#F6F2EA]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0D7A6E] px-5 text-sm font-semibold text-white hover:bg-[#096259] disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>Simpan Obat</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface BuatBulanModalProps {
  open: boolean;
  currentBulan: number;
  currentTahun: number;
  onClose: () => void;
  onSubmit: (bulan: number, tahun: number) => Promise<void>;
}

export function BuatBulanModal({
  open,
  currentBulan,
  currentTahun,
  onClose,
  onSubmit,
}: BuatBulanModalProps) {
  const next = getNextPeriod(currentBulan, currentTahun);
  const [targetBulan, setTargetBulan] = useState(next.bulan);
  const [targetTahun, setTargetTahun] = useState(next.tahun);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      const n = getNextPeriod(currentBulan, currentTahun);
      setTargetBulan(n.bulan);
      setTargetTahun(n.tahun);
      setError(null);
      setSaving(false);
    }
  }, [open, currentBulan, currentTahun]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSubmit(targetBulan, targetTahun);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal membuat periode bulan baru."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#102622]/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-bulan-baru-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E5DDD0] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#EFEAE0] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <CalendarPlus className="h-5 w-5 text-[#A83B64]" />
            <h2
              id="modal-bulan-baru-title"
              className="text-lg font-bold text-[#12332D]"
            >
              Buat Bulan Berikutnya
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Tutup dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#546B66] hover:bg-[#F5F1E8]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <p className="text-sm leading-relaxed text-[#546B66]">
            Pilih periode bulan tujuan yang akan dibuat berdasarkan saldo akhir batch
            saat ini.
          </p>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3.5 py-2.5 text-sm text-[#9E1C2B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="bulan-tujuan"
                className="mb-1.5 block text-sm font-semibold text-[#1E3B36]"
              >
                Bulan Tujuan
              </label>
              <select
                id="bulan-tujuan"
                value={targetBulan}
                onChange={(e) => setTargetBulan(Number(e.target.value))}
                disabled={saving}
                className="min-h-[44px] w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 text-sm font-semibold text-[#162E2A] focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
              >
                {NAMA_BULAN.map((nama, idx) => (
                  <option key={nama} value={idx + 1}>
                    {nama}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="tahun-tujuan"
                className="mb-1.5 block text-sm font-semibold text-[#1E3B36]"
              >
                Tahun Tujuan
              </label>
              <select
                id="tahun-tujuan"
                value={targetTahun}
                onChange={(e) => setTargetTahun(Number(e.target.value))}
                disabled={saving}
                className="min-h-[44px] w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 font-mono text-sm font-semibold text-[#162E2A] tabular-nums focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
              >
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="min-h-[44px] rounded-xl border border-[#D8D0C2] bg-white px-4 text-sm font-semibold text-[#3D5550] hover:bg-[#F6F2EA]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#A83B64] px-5 text-sm font-semibold text-white hover:bg-[#8E2F53] disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Membuat...</span>
                </>
              ) : (
                <>
                  <CalendarPlus className="h-4 w-4" />
                  <span>Buat Periode</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface TambahBatchMasterModalProps {
  open: boolean;
  masterList: MasterObat[];
  onClose: () => void;
  onSelect: (obat: MasterObat) => void;
}

export function TambahBatchMasterModal({
  open,
  masterList,
  onClose,
  onSelect,
}: TambahBatchMasterModalProps) {
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const firstId =
    masterList.length > 0 &&
    masterList[0]?.id_obat !== undefined &&
    masterList[0]?.id_obat !== null
      ? String(masterList[0].id_obat)
      : "";

  useEffect(() => {
    if (open) {
      setSelectedId(firstId);
      setError(null);
    } else {
      setSelectedId("");
      setError(null);
    }
  }, [open, firstId]);

  if (!open) return null;

  const effectiveSelectedId = selectedId !== "" ? String(selectedId) : firstId;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (masterList.length === 0) {
      setError("Daftar master obat masih kosong.");
      return;
    }
    const obat = masterList.find(
      (m) => String(m.id_obat) === String(effectiveSelectedId)
    );
    if (!obat) {
      setError("Pilih salah satu obat dari daftar master terlebih dahulu.");
      return;
    }
    onSelect(obat);
    setSelectedId("");
    setError(null);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#102622]/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-batch-master-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E5DDD0] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#EFEAE0] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Plus className="h-5 w-5 text-[#0D7A6E]" />
            <h2
              id="modal-batch-master-title"
              className="text-lg font-bold text-[#12332D]"
            >
              Tambah Batch dari Master
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#546B66] hover:bg-[#F5F1E8]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <p className="text-sm leading-relaxed text-[#546B66]">
            Pilih obat dari master untuk menambahkan baris batch baru pada periode ini.
          </p>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3.5 py-2.5 text-sm text-[#9E1C2B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {masterList.length === 0 ? (
            <p className="rounded-xl border border-[#EFEAE0] bg-[#FAF7F2] px-4 py-3 text-sm text-[#546B66]">
              Daftar master obat masih kosong. Tambahkan obat baru terlebih dahulu.
            </p>
          ) : (
            <div>
              <label
                htmlFor="master-obat-select"
                className="mb-1.5 block text-sm font-semibold text-[#1E3B36]"
              >
                Pilih Obat (Master)
              </label>
              <select
                id="master-obat-select"
                value={effectiveSelectedId}
                onChange={(e) => {
                  setSelectedId(String(e.target.value));
                  setError(null);
                }}
                className="min-h-[46px] w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3.5 text-sm font-medium text-[#162E2A] focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
              >
                {masterList.map((m) => (
                  <option key={String(m.id_obat)} value={String(m.id_obat)}>
                    {m.nama_obat} ({m.satuan})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-[#D8D0C2] bg-white px-4 text-sm font-semibold text-[#3D5550] hover:bg-[#F6F2EA]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={masterList.length === 0}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0D7A6E] px-5 text-sm font-semibold text-white hover:bg-[#096259] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>Tambahkan Baris</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface TambahObatDariMasterModalProps {
  open: boolean;
  availableMaster: MasterObat[];
  bulan: number;
  tahun: number;
  onClose: () => void;
  onSubmit: (payload: {
    id_obat: string;
    nama_obat: string;
    no_batch: string;
    tanggal_ed: string;
    masuk: number;
    sisa_fisik: number;
  }) => Promise<void>;
}

export function TambahObatDariMasterModal({
  open,
  availableMaster,
  bulan,
  tahun,
  onClose,
  onSubmit,
}: TambahObatDariMasterModalProps) {
  const [selectedId, setSelectedId] = useState("");
  const [noBatch, setNoBatch] = useState("");
  const [tanggalEd, setTanggalEd] = useState("");
  const [masuk, setMasuk] = useState("0");
  const [sisaFisik, setSisaFisik] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedId(availableMaster[0]?.id_obat || "");
      setNoBatch("");
      setTanggalEd("");
      setMasuk("0");
      setSisaFisik("");
      setSaving(false);
      setError(null);
    }
  }, [open, availableMaster]);

  if (!open) return null;

  const selectedObat = availableMaster.find((m) => m.id_obat === selectedId);
  const calc = hitungPakai(0, masuk, sisaFisik, 0, 0);
  const periodeLabel = `${NAMA_BULAN[bulan - 1] ?? bulan} ${tahun}`;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedObat) {
      setError("Pilih salah satu obat dari daftar master terlebih dahulu.");
      return;
    }
    if (!noBatch.trim()) {
      setError("No Batch wajib diisi.");
      return;
    }
    if (!tanggalEd) {
      setError("Tanggal ED wajib diisi.");
      return;
    }
    if (sisaFisik === "") {
      setError("Sisa Fisik wajib diisi.");
      return;
    }
    if (calc.isNegative) {
      setError("Sisa melebihi total, cek hitungan.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        id_obat: selectedObat.id_obat,
        nama_obat: selectedObat.nama_obat,
        no_batch: noBatch.trim(),
        tanggal_ed: tanggalEd,
        masuk: toNumber(masuk),
        sisa_fisik: toNumber(sisaFisik),
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan obat dari master."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#102622]/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-obat-dari-master-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E5DDD0] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#EFEAE0] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <PackagePlus className="h-5 w-5 text-[#0D7A6E]" />
            <div>
              <h2
                id="modal-obat-dari-master-title"
                className="text-lg font-bold text-[#12332D]"
              >
                Tambah Obat dari Master
              </h2>
              <p className="text-xs text-[#647B76]">
                Periode {periodeLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Tutup dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#546B66] hover:bg-[#F5F1E8]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3.5 py-2.5 text-sm text-[#9E1C2B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {availableMaster.length === 0 ? (
            <div className="rounded-xl border border-[#EFEAE0] bg-[#FAF7F2] px-4 py-4 text-sm text-[#546B66]">
              Semua obat pada daftar master sudah memiliki baris batch di periode{" "}
              <strong>{periodeLabel}</strong>. Gunakan tombol{" "}
              <strong>Tambah Batch</strong> pada kelompok obat terkait bila ada
              kiriman batch baru.
            </div>
          ) : (
            <>
              <p className="text-sm leading-relaxed text-[#546B66]">
                Menampilkan obat master yang belum memiliki baris batch pada{" "}
                <strong>{periodeLabel}</strong>. Nilai Awal, Kembali, dan ED Keluar
                otomatis <strong>0</strong>.
              </p>

              <div>
                <label
                  htmlFor="obat-dari-master-select"
                  className="mb-1.5 block text-sm font-semibold text-[#1E3B36]"
                >
                  Pilih Obat <span className="text-[#B4233D]">*</span>
                </label>
                <select
                  id="obat-dari-master-select"
                  value={selectedId}
                  onChange={(e) => setSelectedId(e.target.value)}
                  disabled={saving}
                  className="min-h-[46px] w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3.5 text-sm font-medium text-[#162E2A] focus:border-[#0D7A6E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
                >
                  {availableMaster.map((m) => (
                    <option key={m.id_obat} value={m.id_obat}>
                      {m.nama_obat} ({m.satuan})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="obat-master-no-batch"
                    className="mb-1.5 block text-sm font-semibold text-[#1E3B36]"
                  >
                    No Batch <span className="text-[#B4233D]">*</span>
                  </label>
                  <input
                    id="obat-master-no-batch"
                    type="text"
                    value={noBatch}
                    onChange={(e) => setNoBatch(e.target.value)}
                    placeholder="Contoh: B2601A"
                    disabled={saving}
                    className="min-h-[44px] w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3.5 font-mono text-sm text-[#162E2A] focus:border-[#0D7A6E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="obat-master-tanggal-ed"
                    className="mb-1.5 block text-sm font-semibold text-[#1E3B36]"
                  >
                    Tanggal ED <span className="text-[#B4233D]">*</span>
                  </label>
                  <input
                    id="obat-master-tanggal-ed"
                    type="date"
                    value={tanggalEd}
                    onChange={(e) => setTanggalEd(e.target.value)}
                    disabled={saving}
                    className="min-h-[44px] w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3.5 font-mono text-sm text-[#162E2A] focus:border-[#0D7A6E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="obat-master-masuk"
                    className="mb-1.5 block text-sm font-semibold text-[#1E3B36]"
                  >
                    Masuk
                  </label>
                  <input
                    id="obat-master-masuk"
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={masuk}
                    onChange={(e) => setMasuk(e.target.value)}
                    disabled={saving}
                    className="min-h-[44px] w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3.5 text-right font-mono text-base font-semibold text-[#162E2A] tabular-nums focus:border-[#0D7A6E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="obat-master-sisa"
                    className="mb-1.5 block text-sm font-bold text-[#0D7A6E]"
                  >
                    Sisa Fisik <span className="text-[#B4233D]">*</span>
                  </label>
                  <input
                    id="obat-master-sisa"
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={sisaFisik}
                    onChange={(e) => setSisaFisik(e.target.value)}
                    placeholder="0"
                    disabled={saving}
                    className={`min-h-[44px] w-full rounded-xl border-2 bg-white px-3.5 text-right font-mono text-base font-bold tabular-nums focus:outline-none focus:ring-2 ${
                      calc.isNegative
                        ? "border-[#C62839] text-[#B4233D] focus:ring-[#C62839]/25"
                        : "border-[#0D7A6E] text-[#0D7A6E] focus:ring-[#0D7A6E]/20"
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 rounded-xl border border-[#E8E1D5] bg-[#FAF7F2] px-3 py-2.5 text-center">
                <div>
                  <p className="text-[11px] font-medium text-[#647B76]">Awal</p>
                  <p className="font-mono text-sm font-bold text-[#3D5550] tabular-nums">
                    0
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#647B76]">Kembali</p>
                  <p className="font-mono text-sm font-bold text-[#3D5550] tabular-nums">
                    0
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#647B76]">
                    ED Keluar
                  </p>
                  <p className="font-mono text-sm font-bold text-[#3D5550] tabular-nums">
                    0
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#0D7A6E]">Pakai</p>
                  <p
                    className={`font-mono text-sm font-bold tabular-nums ${
                      calc.isNegative ? "text-[#B4233D]" : "text-[#0D7A6E]"
                    }`}
                  >
                    {calc.value === null ? "—" : calc.value}
                  </p>
                </div>
              </div>

              {calc.isNegative ? (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFE4E6] px-3.5 py-2 text-sm font-semibold text-[#B4233D]"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Sisa melebihi total, cek hitungan</span>
                </div>
              ) : null}
            </>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="min-h-[44px] rounded-xl border border-[#D8D0C2] bg-white px-4 text-sm font-semibold text-[#3D5550] hover:bg-[#F6F2EA]"
            >
              Batal
            </button>
            {availableMaster.length > 0 ? (
              <button
                type="submit"
                disabled={saving || calc.isNegative}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0D7A6E] px-5 text-sm font-semibold text-white hover:bg-[#096259] disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    <span>Simpan</span>
                  </>
                )}
              </button>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}
