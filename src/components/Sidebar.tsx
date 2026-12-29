import {
  BookOpen,
  ClipboardList,
  FileBarChart2,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Pill,
  Users,
  X,
} from "lucide-react";
import type { ComponentType } from "react";
import type { ModuleName, PageId, UserInfo } from "../types";
import { formatRoleLabel, getAccessFlags } from "../utils/format";
import { BrandMark } from "./LoginView";
import bannerIlp from "../assets/banner-ilp.webp";
import type { PWAState } from "../hooks/usePWA";
import { PWAInstallCard } from "./PWAInstallUI";

interface NavItem {
  id: PageId;
  label: string;
  icon: ComponentType<{ className?: string }>;
  requiredModule?: ModuleName;
}

const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  {
    id: "stok_obat",
    label: "Stok Obat",
    icon: Pill,
    requiredModule: "stok_obat",
  },
  {
    id: "laporan_resep",
    label: "Laporan Resep",
    icon: ClipboardList,
    requiredModule: "laporan_resep",
  },
  {
    id: "posyandu_ilp",
    label: "Posyandu ILP",
    icon: HeartHandshake,
    requiredModule: "posyandu_ilp",
  },
  {
    id: "laporan_pustu",
    label: "Laporan Pustu",
    icon: FileBarChart2,
    requiredModule: "laporan_pustu",
  },
  {
    id: "kelola_user",
    label: "Kelola User",
    icon: Users,
    requiredModule: "kelola_user",
  },
  { id: "panduan", label: "Panduan", icon: BookOpen },
];

interface SidebarProps {
  user: UserInfo;
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  pwa?: PWAState;
  hasStokSession?: boolean;
  hasPosyanduAccess?: boolean;
  isPetugasObat?: boolean;
  isKader?: boolean;
}

export function Sidebar({
  user,
  activePage,
  onNavigate,
  onLogout,
  mobileOpen,
  onCloseMobile,
  pwa,
  hasStokSession = true,
  hasPosyanduAccess = false,
  isPetugasObat = false,
  isKader = false,
}: SidebarProps) {
  const access = getAccessFlags(user.modul);

  const visibleItems = isPetugasObat
    ? NAV_ITEMS.filter((item) => item.id === "dashboard")
    : isKader
      ? NAV_ITEMS.filter(
          (item) =>
            item.id === "posyandu_ilp" ||
            item.id === "laporan_pustu" ||
            item.id === "panduan"
        )
      : access.isLaporanOnly
        ? NAV_ITEMS.filter(
            (item) =>
              item.id === "dashboard" ||
              (item.requiredModule ? access.set.has(item.requiredModule) : false)
          )
        : NAV_ITEMS.filter((item) => {
            if (item.id === "dashboard" && !hasStokSession) return false;
            if (
              (item.id === "posyandu_ilp" || item.id === "laporan_pustu") &&
              hasPosyanduAccess
            ) {
              return true;
            }
            if (!item.requiredModule) return true;
            return access.set.has(item.requiredModule);
          });

  const handleSelect = (page: PageId) => {
    onNavigate(page);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-[#E5DDD0]">
      {/* Brand header */}
      <div className="flex items-center justify-between gap-3 border-b border-[#EFEAE0] px-5 py-5">
        <div className="flex items-center gap-3 min-w-0">
          <BrandMark className="h-9 w-9 shrink-0" />
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold tracking-tight text-[#12332D]">
              PUSTU PLOSOKEREP
            </p>
            <p className="truncate text-xs text-[#647B76]">Posyandu ILP</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-[#546B66] hover:bg-[#F5F1E8] lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Small ILP banner under title */}
      <div className="px-4 pt-3 pb-1">
        <div className="overflow-hidden rounded-xl border border-[#E5DDD0] bg-[#EAF6F3]">
          <img
            src={bannerIlp}
            alt="Banner Posyandu ILP Pustu Plosokerep"
            className="h-24 w-full object-cover object-center"
          />
        </div>
      </div>

      {/* Navigation */}
      <nav
        aria-label="Menu utama"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
      >
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition-colors whitespace-nowrap ${
                active
                  ? "bg-[#E6F5F1] text-[#0A6258]"
                  : "text-[#3D5550] hover:bg-[#F6F2EA] hover:text-[#12332D]"
              }`}
            >
              <Icon
                className={`h-5 w-5 shrink-0 ${
                  active ? "text-[#0D7A6E]" : "text-[#6D827D]"
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* User profile & logout */}
      <div className="border-t border-[#EFEAE0] bg-[#FCFBF8] p-4">
        <div className="rounded-xl border border-[#E8E1D5] bg-white p-3.5">
          <p className="truncate text-sm font-bold text-[#12332D]">
            {user.nama || user.username}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#546B66]">
            <span>{formatRoleLabel(user.role)}</span>
            {user.posyandu_id ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-medium text-[#A83B64]">
                  {user.posyandu_id}
                </span>
              </>
            ) : null}
          </div>
        </div>
        {pwa ? <PWAInstallCard pwa={pwa} variant="sidebar" /> : null}
        <button
          type="button"
          onClick={onLogout}
          className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E8D0D8] bg-[#FFF5F8] px-4 py-2.5 text-sm font-semibold text-[#9A2F58] transition-colors hover:bg-[#FCE8EF]"
        >
          <LogOut className="h-4 w-4" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed left sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64 print:hidden">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden print:hidden">
          <div
            className="fixed inset-0 bg-[#102622]/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      ) : null}
    </>
  );
}
