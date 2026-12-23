import {
  AlertTriangle,
  Calculator,
  CalendarCheck2,
  ClipboardCheck,
  PackagePlus,
  Send,
} from "lucide-react";
import { EdBadge } from "./EdBadge";
import { LifecycleChips } from "./LifecycleChips";

const LANGKAH = [
  {
    nomor: "01",
    judul: "Hitung sisa fisik per batch di rak",
    deskripsi:
      "Buka rak obat lalu hitung jumlah fisik masing-masing batch secara terpisah berdasarkan Nomor Batch dan Tanggal ED. Jangan digabung bila tanggal ED berbeda.",
    icon: ClipboardCheck,
  },
  {
    nomor: "02",
    judul: "Input angka Sisa Fisik saja",
    deskripsi:
      "Pada menu Stok Obat, masukkan jumlah hasil hitungan ke kolom Sisa Fisik. Petugas TIDAK perlu menghitung atau menginput pemakaian secara manual. Jika ada obat masuk baru, retur/kembali, atau dikeluarkan karena ED, isi kolom yang sesuai.",
    icon: Calculator,
  },
  {
    nomor: "03",
    judul: "Sistem otomatis menghitung kolom Pakai",
    deskripsi:
      "Kolom Pakai bersifat otomatis dengan rumus: (Awal + Masuk) − Sisa Fisik − Kembali − ED/Keluar. Jika hasilnya negatif, baris akan diberi peringatan merah \"Sisa melebihi total, cek hitungan\" — periksa kembali hitungan di rak atau angka Masuk.",
    icon: AlertTriangle,
  },
  {
    nomor: "04",
    judul: "Dahulukan batch ED terdekat (FEFO)",
    deskripsi:
      "Sistem mengurutkan batch dari tanggal ED paling dekat di paling atas dan memberi label \"Pakai dulu (FEFO)\". Selalu ambil dan distribusikan obat dari batch tersebut terlebih dahulu.",
    icon: CalendarCheck2,
  },
  {
    nomor: "05",
    judul: "Laporkan batch Hampir ED ke apotik",
    deskripsi:
      "Pantau panel Peringatan ED Terdekat di Dashboard atau filter Hampir ED / Sudah ED di Stok Obat. Segera laporkan batch Hampir ED (≤ 1 bulan) ke apotik atau Puskesmas induk, dan pisahkan batch Sudah ED dari rak pelayanan.",
    icon: Send,
  },
  {
    nomor: "06",
    judul: "Tambah batch kiriman baru & buka bulan berikutnya",
    deskripsi:
      "Jika datang kiriman baru dengan tanggal ED berbeda, klik \"Tambah Batch\" di kelompok obat tersebut lalu simpan. Di awal bulan baru, klik \"Buat Bulan Berikutnya\" untuk memindahkan sisa akhir menjadi stok Awal bulan tujuan.",
    icon: PackagePlus,
  },
];

export function PanduanView() {
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#E5DDD0] bg-white p-5 sm:p-6">
        <h1 className="text-2xl font-bold tracking-tight text-[#12332D] sm:text-3xl">
          Panduan Petugas Pustu Plosokerep
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#546B66] sm:text-base">
          Ikuti langkah berikut saat melakukan pencatatan stok obat per batch dengan metode
          hitung sisa dan prinsip FEFO (First Expired, First Out).
        </p>
      </div>

      {/* Steps grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {LANGKAH.map((item) => {
          const Icon = item.icon;
          return (
            <article
              key={item.nomor}
              className="rounded-2xl border border-[#E5DDD0] bg-white p-5 sm:p-6"
            >
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E6F5F1] text-[#0D7A6E]">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-mono text-xs font-semibold text-[#0D7A6E]">
                    Langkah {item.nomor}
                  </p>
                  <h2 className="mt-0.5 text-base font-bold text-[#12332D] sm:text-lg">
                    {item.judul}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#4A635E]">
                    {item.deskripsi}
                  </p>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Formula callout */}
      <section className="rounded-2xl border border-[#BEE3DA] bg-[#F2FBF8] p-5 sm:p-6">
        <h2 className="text-lg font-bold text-[#0B5A50]">
          Rumus Otomatis Pemakaian
        </h2>
        <div className="mt-3 overflow-x-auto rounded-xl border border-[#CFE9E2] bg-white px-4 py-3.5 font-mono text-sm font-semibold text-[#12332D] sm:text-base">
          Pakai = (Awal + Masuk) − Sisa Fisik − Kembali − ED/Keluar
        </div>
        <p className="mt-3 text-sm text-[#2D5E55]">
          Pastikan selalu menekan tombol <strong>Simpan</strong> di baris batch yang telah diubah
          agar data langsung tersimpan ke Google Sheets.
        </p>
      </section>

      {/* ED Badge Legend */}
      <section className="rounded-2xl border border-[#E5DDD0] bg-white p-5 sm:p-6">
        <h2 className="text-lg font-bold text-[#12332D]">
          Arti Warna Status Expired Date (ED)
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#EFEAE0] bg-[#FCFBF8] p-4">
            <EdBadge level="aman" sisaHari={180} />
            <p className="mt-2 text-xs text-[#546B66]">
              Masa berlaku masih lebih dari 3 bulan.
            </p>
          </div>
          <div className="rounded-xl border border-[#EFEAE0] bg-[#FCFBF8] p-4">
            <EdBadge level="hati_hati" sisaHari={60} />
            <p className="mt-2 text-xs text-[#546B66]">
              Sisa masa berlaku 1 hingga 3 bulan. Siapkan penggunaan lebih dulu.
            </p>
          </div>
          <div className="rounded-xl border border-[#F2C9D0] bg-[#FFF8F8] p-4">
            <EdBadge level="hampir_ed" sisaHari={25} />
            <p className="mt-2 text-xs text-[#8C4D59]">
              Kurang dari atau sama dengan 1 bulan. Laporkan ke apotik.
            </p>
          </div>
          <div className="rounded-xl border border-[#D8B4BA] bg-[#FDF2F4] p-4">
            <EdBadge level="sudah_ed" sisaHari={-10} />
            <p className="mt-2 text-xs text-[#7A3540]">
              Sudah melewati tanggal ED. Pisahkan segera dari rak obat aktif.
            </p>
          </div>
        </div>
      </section>

      {/* ILP Lifecycle info */}
      <section className="rounded-2xl border border-[#E5DDD0] bg-white p-5 sm:p-6">
        <h2 className="text-lg font-bold text-[#12332D]">
          Sasaran Posyandu ILP Pustu Plosokerep
        </h2>
        <p className="mt-1.5 text-sm text-[#546B66]">
          Melayani seluruh siklus hidup masyarakat di wilayah kerja POS-1 sampai POS-4.
        </p>
        <div className="mt-4">
          <LifecycleChips />
        </div>
      </section>
    </div>
  );
}
