import { useCallback, useEffect, useState } from "react";
import { Menu } from "lucide-react";
import { DashboardView } from "./components/DashboardView";
import { BrandMark, LoginView, type CombinedLoginResult } from "./components/LoginView";
import { PanduanView } from "./components/PanduanView";
import { PlaceholderView } from "./components/PlaceholderView";
import { PosyanduConnectCard } from "./components/posyandu/PosyanduConnectCard";
import { PosyanduILPView } from "./components/posyandu/PosyanduILPView";
import { PosyanduLaporanView } from "./components/posyandu/PosyanduLaporanView";
import { Sidebar } from "./components/Sidebar";
import { StokObatView } from "./components/StokObatView";
import { Toast, type ToastMessage } from "./components/Toast";
import { PWAOverlays } from "./components/PWAInstallUI";
import { usePWA } from "./hooks/usePWA";
import type { PageId, StokFilter, UserInfo } from "./types";
import type { PosyanduAuthSession } from "./posyanduTypes";
import { getAccessFlags } from "./utils/format";

const STORAGE_TOKEN_KEY = "pustu_token";
const STORAGE_USER_KEY = "pustu_user";
const STORAGE_POSYANDU_KEY = "pustu_posyandu_session";

interface CombinedAuthSession {
  stokToken: string | null;
  stokUser: UserInfo | null;
  posyandu: PosyanduAuthSession | null;
  mergedUser: UserInfo;
}

function hasPosyanduSessionAccess(
  session: PosyanduAuthSession | null | undefined
): session is PosyanduAuthSession {
  if (!session) return false;
  const hasRole = String(session.role || "").trim().length > 0;
  const hasPosyanduValue =
    session.posyandu !== null &&
    session.posyandu !== undefined &&
    !Number.isNaN(Number(session.posyandu));
  return hasRole || hasPosyanduValue;
}

function isPetugasObatAccount(stokUser: UserInfo | null): boolean {
  if (!stokUser) return false;
  return (
    stokUser.role === "petugas_obat" ||
    stokUser.username.toLowerCase() === "petugas.obat"
  );
}

function isAdminOrNakesAccount(
  stokUser: UserInfo | null,
  posyandu: PosyanduAuthSession | null
): boolean {
  const roles = [stokUser?.role, posyandu?.role].map((r) =>
    String(r || "").trim().toLowerCase()
  );
  return roles.some(
    (r) =>
      r === "admin" ||
      r === "perawat" ||
      r === "bidan" ||
      r === "perawat_bidan"
  );
}

function formatPosyanduLabelFromNum(val: number | string | null | undefined): string {
  if (val === null || val === undefined || val === "") return "";
  const num = Number(val);
  if (num === 0) return "SEMUA";
  if (Number.isFinite(num) && num >= 1 && num <= 4) return `POS-${num}`;
  return "";
}

function buildMergedUser(
  stokUser: UserInfo | null,
  posyandu: PosyanduAuthSession | null
): UserInfo {
  const modulSet = new Set<string>();
  const isPetugasObatOnly = isPetugasObatAccount(stokUser);
  const posyanduAccess =
    !isPetugasObatOnly &&
    (hasPosyanduSessionAccess(posyandu) ||
      isAdminOrNakesAccount(stokUser, posyandu));

  if (stokUser && Array.isArray(stokUser.modul)) {
    for (const m of stokUser.modul) {
      if (isPetugasObatOnly && (m === "posyandu_ilp" || m === "laporan_pustu")) {
        continue;
      }
      modulSet.add(m);
    }
  }

  // petugas.obat: hanya Stok Obat / Laporan Resep, menu Posyandu tidak tampil
  // Nilai posyandu = 0 (admin/perawat/bidan) lolos sebagai akses semua posyandu
  if (posyanduAccess) {
    modulSet.add("posyandu_ilp");
    modulSet.add("laporan_pustu");
  }

  if (!stokUser && hasPosyanduSessionAccess(posyandu)) {
    // kader1-4 atau login posyandu saja: hanya Posyandu ILP & Laporan Pustu
    return {
      username: posyandu.username,
      nama: posyandu.nama || posyandu.username,
      role: posyandu.role || "kader_posyandu",
      posyandu_id: formatPosyanduLabelFromNum(posyandu.posyandu),
      modul: ["posyandu_ilp", "laporan_pustu"],
    };
  }

  return {
    username: stokUser?.username || posyandu?.username || "",
    nama: stokUser?.nama || posyandu?.nama || stokUser?.username || "",
    role: stokUser?.role || posyandu?.role || "",
    posyandu_id:
      stokUser?.posyandu_id ||
      formatPosyanduLabelFromNum(posyandu?.posyandu),
    modul: Array.from(modulSet),
  };
}

function readStoredAuth(): CombinedAuthSession | null {
  try {
    const token = localStorage.getItem(STORAGE_TOKEN_KEY);
    const userRaw = localStorage.getItem(STORAGE_USER_KEY);
    const posRaw = localStorage.getItem(STORAGE_POSYANDU_KEY);

    let stokToken: string | null = null;
    let stokUser: UserInfo | null = null;
    if (token && userRaw) {
      const parsedUser = JSON.parse(userRaw) as UserInfo;
      if (parsedUser && parsedUser.username) {
        stokToken = token;
        stokUser = parsedUser;
      }
    }

    let posyandu: PosyanduAuthSession | null = null;
    if (posRaw) {
      const parsedPos = JSON.parse(posRaw) as PosyanduAuthSession;
      if (parsedPos && parsedPos.username && parsedPos.password) {
        posyandu = parsedPos;
      }
    }

    if (!stokUser && !posyandu) return null;

    return {
      stokToken,
      stokUser,
      posyandu,
      mergedUser: buildMergedUser(stokUser, posyandu),
    };
  } catch {
    return null;
  }
}

export default function App() {
  const [auth, setAuth] = useState<CombinedAuthSession | null>(() =>
    readStoredAuth()
  );
  const [activePage, setActivePage] = useState<PageId>(() => {
    const initial = readStoredAuth();
    if (initial && !initial.stokToken && initial.posyandu) {
      return "posyandu_ilp";
    }
    return "dashboard";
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

  const handleLoginSuccess = useCallback(
    (data: CombinedLoginResult) => {
      if (data.stok) {
        localStorage.setItem(STORAGE_TOKEN_KEY, data.stok.token);
        localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(data.stok.user));
      } else {
        localStorage.removeItem(STORAGE_TOKEN_KEY);
        localStorage.removeItem(STORAGE_USER_KEY);
      }

      if (data.posyandu) {
        localStorage.setItem(
          STORAGE_POSYANDU_KEY,
          JSON.stringify(data.posyandu)
        );
      } else {
        localStorage.removeItem(STORAGE_POSYANDU_KEY);
      }

      const stokToken = data.stok?.token || null;
      const stokUser = data.stok?.user || null;
      const posyandu = data.posyandu || null;
      const mergedUser = buildMergedUser(stokUser, posyandu);

      setAuth({ stokToken, stokUser, posyandu, mergedUser });
      setActivePage(!stokToken && posyandu ? "posyandu_ilp" : "dashboard");
      showToast(
        "success",
        `Berhasil masuk sebagai ${mergedUser.nama || mergedUser.username}.`
      );
    },
    [showToast]
  );

  const handlePosyanduConnected = useCallback(
    (session: PosyanduAuthSession) => {
      localStorage.setItem(STORAGE_POSYANDU_KEY, JSON.stringify(session));
      setAuth((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          posyandu: session,
          mergedUser: buildMergedUser(prev.stokUser, session),
        };
      });
      showToast("success", "Sesi Posyandu ILP berhasil terhubung.");
    },
    [showToast]
  );

  const handleLogout = useCallback(() => {
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    localStorage.removeItem(STORAGE_USER_KEY);
    localStorage.removeItem(STORAGE_POSYANDU_KEY);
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

  const access = getAccessFlags(auth.mergedUser.modul);
  const hasStokSession = Boolean(auth.stokToken && auth.stokUser);
  const isPetugasObat = isPetugasObatAccount(auth.stokUser);
  const hasPosyanduSession = hasPosyanduSessionAccess(auth.posyandu);
  const canUsePosyandu =
    !isPetugasObat &&
    (hasPosyanduSession ||
      isAdminOrNakesAccount(auth.stokUser, auth.posyandu));

  const handleNavigate = (page: PageId) => {
    if (access.isLaporanOnly && page !== "laporan_resep") {
      setActivePage("dashboard");
      return;
    }
    setActivePage(page);
  };

  const renderPage = () => {
    if (activePage === "posyandu_ilp" && canUsePosyandu) {
      if (hasPosyanduSession && auth.posyandu) {
        return <PosyanduILPView auth={auth.posyandu} onToast={showToast} />;
      }
      return (
        <PosyanduConnectCard
          defaultUsername={auth.mergedUser.username}
          onConnected={handlePosyanduConnected}
          onLogout={handleLogout}
        />
      );
    }

    if (activePage === "laporan_pustu" && canUsePosyandu) {
      if (hasPosyanduSession && auth.posyandu) {
        return <PosyanduLaporanView auth={auth.posyandu} onToast={showToast} />;
      }
      return (
        <PosyanduConnectCard
          defaultUsername={auth.mergedUser.username}
          onConnected={handlePosyanduConnected}
          onLogout={handleLogout}
        />
      );
    }

    if (!hasStokSession && canUsePosyandu && hasPosyanduSession && auth.posyandu) {
      if (activePage === "panduan") {
        return <PanduanView />;
      }
      return <PosyanduILPView auth={auth.posyandu} onToast={showToast} />;
    }

    if (
      (access.isLaporanOnly || activePage === "dashboard") &&
      auth.stokToken &&
      auth.stokUser
    ) {
      return (
        <DashboardView
          token={auth.stokToken}
          user={auth.mergedUser}
          bulan={bulan}
          tahun={tahun}
          onChangePeriod={handleChangePeriod}
          onNavigateStok={handleNavigateStok}
          onNavigate={handleNavigate}
          onToast={showToast}
        />
      );
    }

    if (activePage === "stok_obat" && access.canInputStok && auth.stokToken) {
      return (
        <StokObatView
          token={auth.stokToken}
          user={auth.mergedUser}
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
      (activePage === "laporan_resep" || activePage === "kelola_user") &&
      access.set.has(activePage)
    ) {
      return <PlaceholderView page={activePage} user={auth.mergedUser} />;
    }

    if (auth.stokToken) {
      return (
        <DashboardView
          token={auth.stokToken}
          user={auth.mergedUser}
          bulan={bulan}
          tahun={tahun}
          onChangePeriod={handleChangePeriod}
          onNavigateStok={handleNavigateStok}
          onNavigate={handleNavigate}
          onToast={showToast}
        />
      );
    }

    return <PanduanView />;
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#FAF7F2] text-[#162E2A] lg:overflow-x-visible">
      <Sidebar
        user={auth.mergedUser}
        activePage={
          access.isLaporanOnly && activePage !== "laporan_resep"
            ? "dashboard"
            : activePage
        }
        onNavigate={handleNavigate}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        pwa={pwa}
        hasStokSession={hasStokSession}
        hasPosyanduAccess={canUsePosyandu}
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
