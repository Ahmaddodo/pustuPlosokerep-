import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, LogOut, Menu } from "lucide-react";
import { DashboardView } from "./components/DashboardView";
import { BrandMark, LoginView } from "./components/LoginView";
import { PanduanView } from "./components/PanduanView";
import { PlaceholderView } from "./components/PlaceholderView";
import { PosyanduILPView } from "./components/posyandu/PosyanduILPView";
import { PosyanduLaporanView } from "./components/posyandu/PosyanduLaporanView";
import { Sidebar } from "./components/Sidebar";
import { StokObatView } from "./components/StokObatView";
import { Toast, type ToastMessage } from "./components/Toast";
import { PWAOverlays } from "./components/PWAInstallUI";
import { usePWA } from "./hooks/usePWA";
import type { PageId, StokFilter, UnifiedSession } from "./types";
import { getAccessFlags } from "./utils/format";
import {
  buildMergedUser,
  canAccessPosyandu,
  clearUnifiedSession,
  getInitialPage,
  hasStokSession,
  isKaderSession,
  isPetugasObatSession,
  readStoredSession,
  saveUnifiedSession,
  toPosyanduAuthSession,
} from "./utils/session";

interface PosyanduSessionNoticeProps {
  moduleLabel: string;
  username: string;
  errorDetail?: string | null;
  onLogout: () => void;
}

function PosyanduSessionNotice({
  moduleLabel,
  username,
  errorDetail,
  onLogout,
}: PosyanduSessionNoticeProps) {
  return (
    <div className="mx-auto w-full max-w-lg rounded-2xl border border-[#F5C2C7] bg-white p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFF5F5] text-[#C62839]">
          <AlertCircle className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-[#12332D]">
            Sesi {moduleLabel} Tidak Tersedia
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-[#3D5550]">
            Akun <span className="font-semibold text-[#12332D]">{username}</span>{" "}
            belum memiliki sesi aktif ke server Posyandu ILP. Modul ini tidak
            meminta login terpisah — silakan logout lalu masuk kembali melalui
            halaman login utama.
          </p>
          {errorDetail ? (
            <p className="mt-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3 py-2 text-xs font-medium text-[#9E1C2B]">
              Detail: {errorDetail}
            </p>
          ) : null}
        </div>
      </div>

      <button
        type="button"
        onClick={onLogout}
        className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white transition-colors hover:bg-[#0B5D56]"
      >
        <LogOut className="h-4 w-4" />
        <span>Logout &amp; Masuk Ulang</span>
      </button>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState<UnifiedSession | null>(() =>
    readStoredSession()
  );
  const [activePage, setActivePage] = useState<PageId>(() => {
    const initial = readStoredSession();
    return initial ? getInitialPage(initial) : "dashboard";
  });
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

  const mergedUser = useMemo(
    () => (session ? buildMergedUser(session) : null),
    [session]
  );

  const posyanduAuth = useMemo(
    () => toPosyanduAuthSession(session),
    [session]
  );

  const handleLoginSuccess = useCallback(
    (nextSession: UnifiedSession) => {
      saveUnifiedSession(nextSession);
      const user = buildMergedUser(nextSession);
      setSession(nextSession);
      setActivePage(getInitialPage(nextSession));
      setMobileMenuOpen(false);
      showToast(
        "success",
        `Berhasil masuk sebagai ${user.nama || user.username}.`
      );
    },
    [showToast]
  );

  const handleLogout = useCallback(() => {
    clearUnifiedSession();
    setSession(null);
    setActivePage("dashboard");
    setMobileMenuOpen(false);
    setToast(null);
  }, []);

  const handleChangePeriod = useCallback(
    (nextBulan: number, nextTahun: number) => {
      setBulan(nextBulan);
      setTahun(nextTahun);
    },
    []
  );

  const handleNavigateStok = useCallback((filter: StokFilter) => {
    setStokInitialFilter(filter);
    setActivePage("stok_obat");
  }, []);

  if (!session || !mergedUser) {
    return (
      <>
        <LoginView onLoginSuccess={handleLoginSuccess} pwa={pwa} />
        <PWAOverlays pwa={pwa} />
        <Toast toast={toast} onClose={() => setToast(null)} />
      </>
    );
  }

  const access = getAccessFlags(mergedUser.modul);
  const stokReady = hasStokSession(session);
  const stokToken = session.stok?.token || null;
  const isPetugasObat = isPetugasObatSession(session);
  const isKader = isKaderSession(session);
  const canUsePosyandu = canAccessPosyandu(session);

  const handleNavigate = (page: PageId) => {
    if (isPetugasObat) {
      setActivePage("dashboard");
      return;
    }
    if (isKader) {
      if (
        page === "posyandu_ilp" ||
        page === "laporan_pustu" ||
        page === "panduan"
      ) {
        setActivePage(page);
      } else {
        setActivePage("posyandu_ilp");
      }
      return;
    }
    if (access.isLaporanOnly && page !== "laporan_resep") {
      setActivePage("dashboard");
      return;
    }
    setActivePage(page);
  };

  const resolvedActivePage: PageId = isPetugasObat
    ? "dashboard"
    : isKader &&
        activePage !== "posyandu_ilp" &&
        activePage !== "laporan_pustu" &&
        activePage !== "panduan"
      ? "posyandu_ilp"
      : access.isLaporanOnly && activePage !== "laporan_resep"
        ? "dashboard"
        : activePage;

  const renderPage = () => {
    if (isPetugasObat) {
      if (stokToken) {
        return (
          <DashboardView
            token={stokToken}
            user={mergedUser}
            bulan={bulan}
            tahun={tahun}
            onChangePeriod={handleChangePeriod}
            onNavigateStok={handleNavigateStok}
            onNavigate={handleNavigate}
            onToast={showToast}
          />
        );
      }
      return (
        <PosyanduSessionNotice
          moduleLabel="Dashboard Stok Obat"
          username={session.username}
          onLogout={handleLogout}
        />
      );
    }

    if (resolvedActivePage === "posyandu_ilp") {
      if (posyanduAuth) {
        return (
          <PosyanduILPView
            key={`ilp-${posyanduAuth.username}-${posyanduAuth.posyandu}`}
            auth={posyanduAuth}
            onToast={showToast}
          />
        );
      }
      return (
        <PosyanduSessionNotice
          moduleLabel="Posyandu ILP"
          username={session.username}
          errorDetail={session.posyanduError}
          onLogout={handleLogout}
        />
      );
    }

    if (resolvedActivePage === "laporan_pustu") {
      if (posyanduAuth) {
        return (
          <PosyanduLaporanView
            key={`lap-${posyanduAuth.username}-${posyanduAuth.posyandu}`}
            auth={posyanduAuth}
            onToast={showToast}
          />
        );
      }
      return (
        <PosyanduSessionNotice
          moduleLabel="Laporan Pustu"
          username={session.username}
          errorDetail={session.posyanduError}
          onLogout={handleLogout}
        />
      );
    }

    if (resolvedActivePage === "panduan") {
      return <PanduanView />;
    }

    if (isKader) {
      if (posyanduAuth) {
        return (
          <PosyanduILPView
            key={`ilp-${posyanduAuth.username}-${posyanduAuth.posyandu}`}
            auth={posyanduAuth}
            onToast={showToast}
          />
        );
      }
      return (
        <PosyanduSessionNotice
          moduleLabel="Posyandu ILP"
          username={session.username}
          errorDetail={session.posyanduError}
          onLogout={handleLogout}
        />
      );
    }

    if ((access.isLaporanOnly || resolvedActivePage === "dashboard") && stokToken) {
      return (
        <DashboardView
          token={stokToken}
          user={mergedUser}
          bulan={bulan}
          tahun={tahun}
          onChangePeriod={handleChangePeriod}
          onNavigateStok={handleNavigateStok}
          onNavigate={handleNavigate}
          onToast={showToast}
        />
      );
    }

    if (resolvedActivePage === "stok_obat" && access.canInputStok && stokToken) {
      return (
        <StokObatView
          token={stokToken}
          user={mergedUser}
          bulan={bulan}
          tahun={tahun}
          initialFilter={stokInitialFilter}
          onChangePeriod={handleChangePeriod}
          onToast={showToast}
        />
      );
    }

    if (
      (resolvedActivePage === "laporan_resep" ||
        resolvedActivePage === "kelola_user") &&
      access.set.has(resolvedActivePage)
    ) {
      return <PlaceholderView page={resolvedActivePage} user={mergedUser} />;
    }

    if (stokToken) {
      return (
        <DashboardView
          token={stokToken}
          user={mergedUser}
          bulan={bulan}
          tahun={tahun}
          onChangePeriod={handleChangePeriod}
          onNavigateStok={handleNavigateStok}
          onNavigate={handleNavigate}
          onToast={showToast}
        />
      );
    }

    if (posyanduAuth) {
      return (
        <PosyanduILPView
          key={`ilp-${posyanduAuth.username}-${posyanduAuth.posyandu}`}
          auth={posyanduAuth}
          onToast={showToast}
        />
      );
    }

    return <PanduanView />;
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#FAF7F2] text-[#162E2A] lg:overflow-x-visible">
      <Sidebar
        user={mergedUser}
        activePage={resolvedActivePage}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        pwa={pwa}
        hasStokSession={stokReady}
        hasPosyanduAccess={canUsePosyandu}
        isPetugasObat={isPetugasObat}
        isKader={isKader}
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
