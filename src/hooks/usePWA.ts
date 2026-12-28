import { useCallback, useEffect, useRef, useState } from "react";

export const INSTALL_DISMISSED_KEY = "pustu_install_ditutup";
const DISMISS_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export function getAppBaseUrl(): string {
  const base = import.meta.env.BASE_URL || "./";
  return base.endsWith("/") ? base : `${base}/`;
}

export function getAppIconUrl(size: 192 | 512 = 192): string {
  return `${getAppBaseUrl()}icon-${size}.png`;
}

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const mediaStandalone = window.matchMedia?.("(display-mode: standalone)")?.matches ?? false;
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return mediaStandalone || iosStandalone;
}

function detectIOS(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isIPhoneIPadIPod = /iphone|ipad|ipod/.test(ua);
  const isIPadOS =
    window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1;
  return isIPhoneIPadIPod || isIPadOS;
}

function detectSafariIOS(): boolean {
  if (!detectIOS()) return false;
  return true;
}

function isDismissedRecently(): boolean {
  try {
    const raw = localStorage.getItem(INSTALL_DISMISSED_KEY);
    if (!raw) return false;
    const savedTime = Number(raw);
    const parsedTime = Number.isFinite(savedTime) ? savedTime : Date.parse(raw);
    if (!Number.isFinite(parsedTime)) return false;
    return Date.now() - parsedTime < DISMISS_DURATION_MS;
  } catch {
    return false;
  }
}

export interface PWAState {
  isInstalled: boolean;
  isIOS: boolean;
  canPromptInstall: boolean;
  isCardDismissed: boolean;
  hasChosenInstall: boolean;
  updateAvailable: boolean;
  showIOSGuide: boolean;
  showManualGuide: boolean;
  openIOSGuide: () => void;
  closeIOSGuide: () => void;
  closeManualGuide: () => void;
  dismissCard: () => void;
  triggerInstall: (source: "login" | "sidebar") => Promise<void>;
  applyUpdate: () => void;
}

export function usePWA(onInstalled?: () => void): PWAState {
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [isIOS] = useState<boolean>(() => detectSafariIOS());
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isCardDismissed, setIsCardDismissed] = useState<boolean>(() => isDismissedRecently());
  const [hasChosenInstall, setHasChosenInstall] = useState<boolean>(false);
  const [showIOSGuide, setShowIOSGuide] = useState<boolean>(false);
  const [showManualGuide, setShowManualGuide] = useState<boolean>(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const reloadingRef = useRef(false);
  const onInstalledRef = useRef(onInstalled);

  useEffect(() => {
    onInstalledRef.current = onInstalled;
  }, [onInstalled]);

  // Pantau mode standalone, beforeinstallprompt, dan appinstalled
  useEffect(() => {
    if (typeof window === "undefined") return;

    setIsInstalled(detectStandalone());

    const mql = window.matchMedia?.("(display-mode: standalone)");
    const handleDisplayModeChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    };
    mql?.addEventListener?.("change", handleDisplayModeChange);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setHasChosenInstall(true);
      setShowIOSGuide(false);
      setShowManualGuide(false);
      onInstalledRef.current?.();
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      mql?.removeEventListener?.("change", handleDisplayModeChange);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  // Daftarkan service worker hanya di production; di development bersihkan SW lama agar preview tidak tersangkut cache
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    if (!import.meta.env.PROD) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => {
          regs.forEach((reg) => {
            reg.unregister().catch(() => {});
          });
        })
        .catch(() => {});
      if ("caches" in window) {
        caches
          .keys()
          .then((keys) => {
            keys.forEach((key) => {
              caches.delete(key).catch(() => {});
            });
          })
          .catch(() => {});
      }
      return;
    }

    const swUrl = import.meta.env.BASE_URL + "sw.js";
    let disposed = false;

    const handleControllerChange = () => {
      if (reloadingRef.current) return;
      reloadingRef.current = true;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);

    const registerSW = async () => {
      try {
        const registration = await navigator.serviceWorker.register(swUrl, {
          scope: import.meta.env.BASE_URL,
        });

        if (disposed) return;

        if (registration.waiting && navigator.serviceWorker.controller) {
          setWaitingWorker(registration.waiting);
        }

        registration.addEventListener("updatefound", () => {
          const newWorker = registration.installing;
          if (!newWorker) return;
          newWorker.addEventListener("statechange", () => {
            if (
              newWorker.state === "installed" &&
              navigator.serviceWorker.controller &&
              !disposed
            ) {
              setWaitingWorker(newWorker);
            }
          });
        });

        // Cek pembaruan saat tab kembali aktif
        const checkUpdateOnVisibility = () => {
          if (document.visibilityState === "visible") {
            registration.update().catch(() => {});
          }
        };
        document.addEventListener("visibilitychange", checkUpdateOnVisibility);

        return () => {
          document.removeEventListener("visibilitychange", checkUpdateOnVisibility);
        };
      } catch {
        // Diamkan error registrasi di lingkungan preview yang membatasi SW
        return undefined;
      }
    };

    let cleanupVisibility: (() => void) | undefined;
    registerSW().then((fn) => {
      cleanupVisibility = fn;
    });

    return () => {
      disposed = true;
      cleanupVisibility?.();
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
    };
  }, []);

  const dismissCard = useCallback(() => {
    setIsCardDismissed(true);
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, String(Date.now()));
    } catch {
      // Abaikan jika penyimpanan dibatasi
    }
  }, []);

  const triggerInstall = useCallback(
    async (source: "login" | "sidebar") => {
      if (isInstalled) return;

      if (deferredPrompt) {
        try {
          await deferredPrompt.prompt();
          await deferredPrompt.userChoice;
        } finally {
          // Setelah pengguna memilih, sembunyikan kartu install
          setDeferredPrompt(null);
          setHasChosenInstall(true);
        }
        return;
      }

      if (isIOS) {
        setShowIOSGuide(true);
        return;
      }

      if (source === "sidebar") {
        setShowManualGuide(true);
      }
    },
    [deferredPrompt, isIOS, isInstalled]
  );

  const applyUpdate = useCallback(() => {
    if (!waitingWorker) {
      window.location.reload();
      return;
    }
    waitingWorker.postMessage({ type: "SKIP_WAITING" });
  }, [waitingWorker]);

  return {
    isInstalled,
    isIOS,
    canPromptInstall: Boolean(deferredPrompt),
    isCardDismissed,
    hasChosenInstall,
    updateAvailable: Boolean(waitingWorker),
    showIOSGuide,
    showManualGuide,
    openIOSGuide: () => setShowIOSGuide(true),
    closeIOSGuide: () => setShowIOSGuide(false),
    closeManualGuide: () => setShowManualGuide(false),
    dismissCard,
    triggerInstall,
    applyUpdate,
  };
}
