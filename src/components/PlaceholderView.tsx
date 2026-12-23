import {
  ClipboardList,
  Clock,
  FileBarChart2,
  HeartHandshake,
  Users,
} from "lucide-react";
import type { PageId, UserInfo } from "../types";
import { LifecycleChips } from "./LifecycleChips";

interface PlaceholderViewProps {
  page: PageId;
  user: UserInfo;
}

const META: Record<
  string,
  { title: string; subtitle: string; showChips?: boolean; showPos?: boolean }
> = {
  laporan_resep: {
    title: "Laporan Resep",
    subtitle:
      "Pencatatan dan rekap pelayanan resep obat pasien Pustu Plosokerep.",
  },
  posyandu_ilp: {
    title: "Posyandu ILP",
    subtitle:
      "Layanan pencatatan terintegrasi seluruh siklus hidup untuk posyandu wilayah Plosokerep.",
    showChips: true,
    showPos: true,
  },
  laporan_pustu: {
    title: "Laporan Pustu",
    subtitle:
      "Rekap laporan bulanan kegiatan pelayanan dan posyandu wilayah binaan.",
    showPos: true,
  },
  kelola_user: {
    title: "Kelola User",
    subtitle:
      "Pengaturan akun petugas, role akses, serta penugasan wilayah posyandu.",
  },
};

export function PlaceholderView({ page, user }: PlaceholderViewProps) {
  const info = META[page] ?? {
    title: "Modul",
    subtitle: "Modul layanan Pustu Plosokerep.",
  };

  const renderIcon = () => {
    switch (page) {
      case "laporan_resep":
        return <ClipboardList className="h-8 w-8 text-[#0D7A6E]" />;
      case "posyandu_ilp":
        return <HeartHandshake className="h-8 w-8 text-[#A83B64]" />;
      case "laporan_pustu":
        return <FileBarChart2 className="h-8 w-8 text-[#0D7A6E]" />;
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

      {info.showPos && user.posyandu_id ? (
        <p className="mt-3 text-sm font-medium text-[#A83B64]">
          Wilayah posyandu Anda:{" "}
          <span className="font-mono font-bold">{user.posyandu_id}</span>
        </p>
      ) : null}

      <div className="mx-auto mt-6 inline-flex items-center gap-2 rounded-xl border border-[#F2C9D8] bg-[#FCE8EF] px-5 py-2.5 text-sm font-bold text-[#9A2F58]">
        <Clock className="h-4 w-4" />
        <span>Tahap berikutnya</span>
      </div>

      {info.showChips ? (
        <div className="mt-8 flex justify-center">
          <LifecycleChips />
        </div>
      ) : null}
    </div>
  );
}
