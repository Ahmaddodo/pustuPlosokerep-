import { useCallback, useEffect, useState } from "react";
import { Menu } from "lucide-react";
import { DashboardView } from "./components/DashboardView";
import { BrandMark, LoginView } from "./components/LoginView";
import { PanduanView } from "./components/PanduanView";
import { PlaceholderView } from "./components/PlaceholderView";
import { Sidebar } from "./components/Sidebar";
import { StokObatView } from "./components/StokObatView";
import { Toast, type ToastMessage } from "./components/Toast";
import { PWAOverlays } from "./components/PWAInstallUI";
import { usePWA } from "./hooks/usePWA";
import type { LoginData, PageId, StokFilter, UserInfo } from "./types";
import { getAccessFlags } from "./utils/format";

const STORAGE_TOKEN_KEY = "pustu_token";
const STORAGE_USER_KEY = "pustu_user";

function readStoredAuth(): { token: string; user: UserInfo } | null {
  try {
    const token = localStorage.getItem(STORAGE_TOKEN_KEY);
    const userRaw = localStorage.getItem(STORAGE_USER_KEY);
    if (!token || !userRaw) return null;
    const user = JSON.parse(userRaw) as UserInfo;
    if (!user || !user.username) return null;
    return { token, user };
  } catch {
    return null;
  }
}

export default function App() {
  const [auth, setAuth] = useState<{ token: string; user: UserInfo } | null>(
    () => readStoredAuth()
  );
  const [activePage, setActivePage] = useState<PageId>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Default period: current month & year
  const [bulan, setBulan] = useState<number>(() => new Date().getMonth() + 1);
  const [tahun, setTahun] = useState<number>(() => new Date().getFullYear());
  const [stokInitialFilter, setStokInitialFilter] =
    useState<StokFilter>("semua");

  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((type: "success" | "error", text: string) => {
    setToast({ id: Date.now(), type, text });
  }, []);

  const handleAppInstalled = useCallback(() => {
    showToast("success", "Aplikasi terinstall, buka dari layar utama HP");
  }, [showToast]);

  const pwa = usePWA(handleAppInstalled);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleLoginSuccess = useCallback(
    (data: LoginData) => {
      localStorage.setItem(STORAGE_TOKEN_KEY, data.token);
      localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(data.user));
      setAuth({ token: data.token, user: data.user });
      setActivePage("dashboard");
      showToast(
        "success",
        `Berhasil masuk sebagai ${data.user.nama || data.user.username}.`
      );
    },
    [showToast]
  );

  const handleLogout = useCallback(() => {
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    localStorage.removeItem(STORAGE_USER_KEY);
    setAuth(null);
    setActivePage("dashboard");
    setMobileMenuOpen(false);
    setToast(null);
  }, []);

  const handleChangePeriod = useCallback((nextBulan: number, nextTahun: number) => {
    setBulan(nextBulan);
    setTahun(nextTahun);
  }, []);

  const handleNavigateStok = useCallback((filter: StokFilter) => {
    setStokInitialFilter(filter);
    setActivePage("stok_obat");
  }, []);

  if (!auth) {
    return (
      <>
        <LoginView onLoginSuccess={handleLoginSuccess} pwa={pwa} />
        <PWAOverlays pwa={pwa} />
        <Toast toast={toast} onClose={() => setToast(null)} />
      </>
    );
  }

  const access = getAccessFlags(auth.user.modul);

  const handleNavigate = (page: PageId) => {
    if (access.isLaporanOnly) {
      setActivePage("dashboard");
      return;
    }
    setActivePage(page);
  };

  const renderPage = () => {
    if (access.isLaporanOnly || activePage === "dashboard") {
      return (
        <DashboardView
          token={auth.token}
          user={auth.user}
          bulan={bulan}
          tahun={tahun}
          onChangePeriod={handleChangePeriod}
          onNavigateStok={handleNavigateStok}
          onNavigate={handleNavigate}
          onToast={showToast}
        />
      );
    }

    if (activePage === "stok_obat" && access.canInputStok) {
      return (
        <StokObatView
          token={auth.token}
          user={auth.user}
          bulan={bulan}
          tahun={tahun}
          initialFilter={stokInitialFilter}
          onChangePeriod={handleChangePeriod}
          onToast={showToast}
        />
      );
    }

    if (activePage === "panduan") {
      return <PanduanView />;
    }

    if (
      (activePage === "laporan_resep" ||
        activePage === "posyandu_ilp" ||
        activePage === "laporan_pustu" ||
        activePage === "kelola_user") &&
      access.set.has(activePage)
    ) {
      return <PlaceholderView page={activePage} user={auth.user} />;
    }

    return (
      <DashboardView
        token={auth.token}
        user={auth.user}
        bulan={bulan}
        tahun={tahun}
        onChangePeriod={handleChangePeriod}
        onNavigateStok={handleNavigateStok}
        onNavigate={handleNavigate}
        onToast={showToast}
      />
    );
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#FAF7F2] text-[#162E2A] lg:overflow-x-visible">
      <Sidebar
        user={auth.user}
        activePage={access.isLaporanOnly ? "dashboard" : activePage}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        pwa={pwa}
      />

      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#E5DDD0] bg-white/95 px-4 backdrop-blur-sm lg:hidden print:hidden">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Buka menu navigasi"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5DDD0] bg-[#FCFBF8] text-[#12332D] hover:bg-[#F2EDE3]"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark className="h-8 w-8 shrink-0" />
            <span className="truncate text-sm font-extrabold tracking-tight text-[#12332D]">
              PUSTU PLOSOKEREP
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="w-full max-w-full min-w-0 lg:pl-64 print:pl-0">
        <div className="mx-auto box-border w-full max-w-[1440px] px-3 py-5 sm:px-6 sm:py-7 lg:px-8 print:max-w-none print:p-0">
          {renderPage()}
        </div>
      </main>

      <PWAOverlays pwa={pwa} />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
