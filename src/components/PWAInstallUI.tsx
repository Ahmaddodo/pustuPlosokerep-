import { useState } from "react";
import {
  CheckCircle2,
  Download,
  MoreVertical,
  PlusSquare,
  RefreshCw,
  Share,
  X,
} from "lucide-react";
import { getAppIconUrl, type PWAState } from "../hooks/usePWA";
import { BrandMark } from "./LoginView";

function AppIconThumb({ className = "h-10 w-10" }: { className?: string }) {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return <BrandMark className={`${className} shrink-0 rounded-xl`} />;
  }

  return (
    <img
      src={getAppIconUrl(192)}
      alt="Ikon Pustu Plosokerep"
      onError={() => setImgError(true)}
      className={`${className} shrink-0 rounded-xl border border-[#E5DDD0] bg-[#FFF8E7] object-cover`}
    />
  );
}

interface PWAInstallCardProps {
  pwa: PWAState;
  variant: "login" | "sidebar";
}

export function PWAInstallCard({ pwa, variant }: PWAInstallCardProps) {
  if (pwa.isInstalled) return null;

  // Kartu di halaman depan disembunyikan jika ditutup (7 hari), sudah memilih prompt,
  // atau browser non-iOS belum mengirim event beforeinstallprompt.
  if (variant === "login") {
    if (pwa.isCardDismissed || pwa.hasChosenInstall) return null;
    if (!pwa.canPromptInstall && !pwa.isIOS) return null;

    return (
      <div className="relative flex items-center gap-3 rounded-2xl border border-[#CBE5DF] bg-white p-3 pr-12 shadow-sm">
        <button
          type="button"
          onClick={pwa.dismissCard}
          aria-label="Tutup kartu install"
          className="absolute right-0.5 top-0.5 flex h-11 w-11 items-center justify-center rounded-xl text-[#6B7E79] transition-colors hover:bg-[#F2EDE3] hover:text-[#12332D]"
        >
          <X className="h-4 w-4" />
        </button>

        <AppIconThumb className="h-11 w-11" />

        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold leading-tight text-[#12332D]">
            Install Aplikasi
          </p>
          <p className="mt-0.5 text-xs leading-snug text-[#546B66]">
            Buka lebih cepat dari layar utama HP
          </p>
        </div>

        <button
          type="button"
          onClick={() => pwa.triggerInstall("login")}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0B5D56] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
        >
          <Download className="h-4 w-4 shrink-0" />
          <span>Install</span>
        </button>
      </div>
    );
  }

  // Varian menu samping: tetap tampil kapan saja selama aplikasi belum terinstall
  return (
    <div className="mt-3 rounded-xl border border-[#CBE5DF] bg-[#F2FBF8] p-3">
      <div className="flex items-center gap-2.5">
        <AppIconThumb className="h-9 w-9" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold text-[#12332D]">
            Install Aplikasi
          </p>
          <p className="text-[11px] leading-snug text-[#49645E]">
            Buka lebih cepat dari layar utama HP
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => pwa.triggerInstall("sidebar")}
        className="mt-2.5 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-3 text-sm font-semibold text-white transition-colors hover:bg-[#0B5D56] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>Install</span>
      </button>
    </div>
  );
}

interface PWAOverlaysProps {
  pwa: PWAState;
}

export function PWAOverlays({ pwa }: PWAOverlaysProps) {
  return (
    <>
      {/* Jendela petunjuk bergambar untuk iPhone / iPad Safari */}
      {pwa.showIOSGuide ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#102622]/50 p-3 sm:items-center sm:p-4 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
        >
          <div className="w-full max-w-sm rounded-3xl border border-[#E5DDD0] bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <AppIconThumb className="h-10 w-10" />
                <div className="min-w-0">
                  <h2
                    id="ios-install-title"
                    className="text-base font-bold text-[#12332D]"
                  >
                    Cara Install di iPhone / iPad
                  </h2>
                  <p className="text-xs text-[#546B66]">
                    Buka dari Safari lalu ikuti 3 langkah ini
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={pwa.closeIOSGuide}
                aria-label="Tutup petunjuk"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#546B66] hover:bg-[#F5F1E8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <ol className="mt-4 space-y-2.5">
              <li className="flex items-center gap-3 rounded-2xl border border-[#EAE3D7] bg-[#FCFBF8] p-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E6F5F1] text-[#0F766E]">
                  <Share className="h-5 w-5" />
                </span>
                <p className="text-sm leading-snug text-[#162E2A]">
                  <span className="font-bold">1.</span> Ketuk tombol{" "}
                  <span className="font-semibold text-[#0F766E]">Bagikan</span> di
                  bawah layar Safari.
                </p>
              </li>

              <li className="flex items-center gap-3 rounded-2xl border border-[#EAE3D7] bg-[#FCFBF8] p-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E6F5F1] text-[#0F766E]">
                  <PlusSquare className="h-5 w-5" />
                </span>
                <p className="text-sm leading-snug text-[#162E2A]">
                  <span className="font-bold">2.</span> Geser menu lalu pilih{" "}
                  <span className="font-semibold text-[#0F766E]">
                    &ldquo;Tambah ke Layar Utama&rdquo;
                  </span>
                  .
                </p>
              </li>

              <li className="flex items-center gap-3 rounded-2xl border border-[#EAE3D7] bg-[#FCFBF8] p-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E6F5F1] text-[#0F766E]">
                  <CheckCircle2 className="h-5 w-5" />
                </span>
                <p className="text-sm leading-snug text-[#162E2A]">
                  <span className="font-bold">3.</span> Ketuk{" "}
                  <span className="font-semibold text-[#0F766E]">
                    &ldquo;Tambah&rdquo;
                  </span>{" "}
                  di pojok kanan atas.
                </p>
              </li>
            </ol>

            <button
              type="button"
              onClick={pwa.closeIOSGuide}
              className="mt-4 flex h-11 w-full items-center justify-center rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B5D56]"
            >
              Mengerti
            </button>
          </div>
        </div>
      ) : null}

      {/* Petunjuk cadangan jika tombol menu samping diklik sebelum prompt browser siap */}
      {pwa.showManualGuide ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#102622]/50 p-3 sm:items-center sm:p-4 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="manual-install-title"
        >
          <div className="w-full max-w-sm rounded-3xl border border-[#E5DDD0] bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <AppIconThumb className="h-10 w-10" />
                <div className="min-w-0">
                  <h2
                    id="manual-install-title"
                    className="text-base font-bold text-[#12332D]"
                  >
                    Cara Install Aplikasi
                  </h2>
                  <p className="text-xs text-[#546B66]">
                    Lewat menu browser Chrome
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={pwa.closeManualGuide}
                aria-label="Tutup petunjuk"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#546B66] hover:bg-[#F5F1E8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <ol className="mt-4 space-y-2.5">
              <li className="flex items-center gap-3 rounded-2xl border border-[#EAE3D7] bg-[#FCFBF8] p-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E6F5F1] text-[#0F766E]">
                  <MoreVertical className="h-5 w-5" />
                </span>
                <p className="text-sm leading-snug text-[#162E2A]">
                  <span className="font-bold">1.</span> Ketuk menu{" "}
                  <span className="font-semibold text-[#0F766E]">
                    titik tiga
                  </span>{" "}
                  di pojok kanan atas Chrome.
                </p>
              </li>

              <li className="flex items-center gap-3 rounded-2xl border border-[#EAE3D7] bg-[#FCFBF8] p-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E6F5F1] text-[#0F766E]">
                  <Download className="h-5 w-5" />
                </span>
                <p className="text-sm leading-snug text-[#162E2A]">
                  <span className="font-bold">2.</span> Pilih{" "}
                  <span className="font-semibold text-[#0F766E]">
                    &ldquo;Install aplikasi&rdquo;
                  </span>{" "}
                  atau &ldquo;Tambahkan ke layar utama&rdquo;.
                </p>
              </li>
            </ol>

            <button
              type="button"
              onClick={pwa.closeManualGuide}
              className="mt-4 flex h-11 w-full items-center justify-center rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B5D56]"
            >
              Mengerti
            </button>
          </div>
        </div>
      ) : null}

      {/* Pemberitahuan pembaruan versi service worker (tidak reload otomatis) */}
      {pwa.updateAvailable ? (
        <div
          className="fixed bottom-4 left-3 right-3 z-40 mx-auto max-w-md sm:left-auto sm:right-6 sm:bottom-6 print:hidden"
          role="status"
          aria-live="polite"
        >
          <button
            type="button"
            onClick={pwa.applyUpdate}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-[#0B5D56] bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-[#0B5D56] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
          >
            <RefreshCw className="h-4 w-4 shrink-0" />
            <span>Ada pembaruan, ketuk untuk memuat ulang</span>
          </button>
        </div>
      ) : null}
    </>
  );
}
