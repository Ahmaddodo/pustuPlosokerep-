import {
  ClipboardList,
  Clock,
  Users,
} from "lucide-react";
import type { PageId, UserInfo } from "../types";

interface PlaceholderViewProps {
  page: PageId;
  user: UserInfo;
}

const META: Record<string, { title: string; subtitle: string }> = {
  laporan_resep: {
    title: "Laporan Resep",
    subtitle:
      "Pencatatan dan rekap pelayanan resep obat pasien Pustu Plosokerep.",
  },
  kelola_user: {
    title: "Kelola User",
    subtitle:
      "Pengaturan akun petugas, role akses, serta penugasan wilayah posyandu.",
  },
};

export function PlaceholderView({ page }: PlaceholderViewProps) {
  const info = META[page] ?? {
    title: "Modul",
    subtitle: "Modul layanan Pustu Plosokerep.",
  };

  const renderIcon = () => {
    switch (page) {
      case "laporan_resep":
        return <ClipboardList className="h-8 w-8 text-[#0D7A6E]" />;
      case "kelola_user":
        return <Users className="h-8 w-8 text-[#0D7A6E]" />;
      default:
        return <Clock className="h-8 w-8 text-[#0D7A6E]" />;
    }
  };

  return (
    <div className="rounded-2xl border border-[#E5DDD0] bg-white p-8 text-center sm:p-12">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6]">
        {renderIcon()}
      </div>
      <h1 className="mt-5 text-2xl font-bold tracking-tight text-[#12332D] sm:text-3xl">
        {info.title}
      </h1>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#546B66] sm:text-base">
        {info.subtitle}
      </p>
      <div className="mx-auto mt-6 inline-flex items-center gap-2 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] px-5 py-2.5 text-sm font-semibold text-[#3D5550]">
        <Clock className="h-4 w-4" />
        <span>Segera hadir</span>
      </div>
    </div>
  );
}
