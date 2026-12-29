import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  ClipboardList,
  Eye,
  EyeOff,
  FileBarChart2,
  HeartHandshake,
  Loader2,
  Lock,
  LogIn,
  Pill,
  Plus,
  User,
} from "lucide-react";
import { loginApi } from "../api";
import { posyanduLoginApi } from "../posyanduApi";
import type { UnifiedSession } from "../types";
import bannerIlp from "../assets/banner-ilp.webp";
import type { PWAState } from "../hooks/usePWA";
import { PWAInstallCard } from "./PWAInstallUI";
import {
  resolveLoginErrorMessage,
  resolveLoginUsernames,
} from "../utils/session";

interface LoginViewProps {
  onLoginSuccess: (session: UnifiedSession) => void;
  pwa?: PWAState;
}

const MODUL_CHIPS = [
  { label: "Stok Obat", icon: Pill },
  { label: "Laporan Resep", icon: ClipboardList },
  { label: "Posyandu ILP", icon: HeartHandshake },
  { label: "Laporan Pustu", icon: FileBarChart2 },
];

export function BrandMark({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="12" fill="#0D7A6E" />
      <path
        d="M20 9.5C14.2 9.5 9.5 14.2 9.5 20C9.5 25.8 14.2 30.5 20 30.5C25.8 30.5 30.5 25.8 30.5 20C30.5 14.2 25.8 9.5 20 9.5Z"
        fill="#E6F5F1"
        fillOpacity="0.16"
      />
      <path
        d="M17.5 13H22.5V17.5H27V22.5H22.5V27H17.5V22.5H13V17.5H17.5V13Z"
        fill="#FAF7F2"
      />
      <circle cx="29" cy="11" r="4" fill="#F4A5C0" />
    </svg>
  );
}

export function LoginView({ onLoginSuccess, pwa }: LoginViewProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const u = username.trim();
    if (!u || !password) {
      setError("Silakan isi username dan password terlebih dahulu.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { stokUsername, posyanduUsername } = resolveLoginUsernames(u);

      const [stokResult, posyanduResult] = await Promise.allSettled([
        loginApi(stokUsername, password),
        posyanduLoginApi(posyanduUsername, password),
      ]);

      const stokData =
        stokResult.status === "fulfilled" ? stokResult.value : null;
      const posyanduData =
        posyanduResult.status === "fulfilled" ? posyanduResult.value : null;
      const stokErr =
        stokResult.status === "rejected" && stokResult.reason instanceof Error
          ? stokResult.reason.message
          : "";
      const posErr =
        posyanduResult.status === "rejected" &&
        posyanduResult.reason instanceof Error
          ? posyanduResult.reason.message
          : "";

      if (!stokData && !posyanduData) {
        setError(resolveLoginErrorMessage(stokErr, posErr));
        return;
      }

      const unifiedSession: UnifiedSession = {
        username: stokData?.user.username || posyanduData?.username || u,
        password,
        stok: stokData
          ? {
              username: stokData.user.username || stokUsername,
              role: stokData.user.role,
              token: stokData.token,
              user: stokData.user,
            }
          : null,
        posyandu: posyanduData
          ? {
              username: posyanduData.username || posyanduUsername,
              role: posyanduData.role,
              posyandu: posyanduData.posyandu,
              nama: posyanduData.nama,
            }
          : null,
        posyanduError: posyanduData ? null : posErr || null,
      };

      onLoginSuccess(unifiedSession);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal masuk. Silakan coba lagi."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] px-4 py-3 sm:py-6 lg:flex lg:items-center lg:justify-center lg:px-6 lg:py-8">
      <div className="mx-auto w-full max-w-5xl space-y-2.5 sm:space-y-4 lg:space-y-0">
        {/* Banner Posyandu ILP (HP & Tablet) */}
        <div className="overflow-hidden rounded-2xl border border-[#E5DDD0] bg-[#EAF6F3] shadow-sm lg:hidden">
          <img
            src={bannerIlp}
            alt="Ilustrasi layanan Posyandu ILP Pustu Plosokerep"
            className="h-28 w-full object-cover object-center sm:h-36 lg:h-44"
          />
        </div>

        {/* Kartu utama: 1 kartu ringkas di HP, 2 kolom di laptop (lg+) */}
        <div className="overflow-hidden rounded-3xl border border-[#E5DDD0] bg-white shadow-md lg:grid lg:grid-cols-12">
          {/* Kolom Kiri Laptop (lg+): Banner memenuhi tinggi kartu + gradasi hijau transparan */}
          <div className="relative hidden overflow-hidden bg-[#0F766E] lg:col-span-7 lg:flex lg:min-h-[470px] lg:flex-col lg:justify-end">
            <img
              src={bannerIlp}
              alt="Ilustrasi layanan Posyandu ILP Pustu Plosokerep"
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-[#0F766E]/95 via-[#0F766E]/55 to-[#0F766E]/10"
              aria-hidden="true"
            />
            <div className="relative z-10 p-7 text-white">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0F766E] ring-2 ring-white/40">
                  <Plus className="h-6 w-6 stroke-[2.8] text-white" />
                </span>
                <div>
                  <h1 className="text-2xl font-extrabold tracking-tight leading-tight">
                    PUSTU PLOSOKEREP
                  </h1>
                  <p className="text-xs font-medium text-[#D6F0EA]">
                    Puskesmas Pembantu Plosokerep · Posyandu ILP
                  </p>
                </div>
              </div>

              <p className="mt-3 max-w-md text-sm leading-snug text-[#F0FAF8]">
                Stok obat per batch, laporan resep, dan pelayanan Posyandu ILP 1-4 dalam satu tempat.
              </p>

              <div className="mt-3.5 flex flex-wrap gap-2" aria-label="Modul layanan">
                {MODUL_CHIPS.map(({ label, icon: Icon }) => (
                  <span
                    key={label}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#F4C6D7] bg-[#FCE8EF]/95 px-2.5 py-1 text-xs font-semibold text-[#9A2F58]"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{label}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Kolom Kanan (Laptop) / Isi Kartu (HP & Tablet) */}
          <div className="p-4 sm:p-6 lg:col-span-5 lg:flex lg:flex-col lg:justify-center lg:p-8">
            {/* Header ringkas (HP & Tablet) */}
            <div className="lg:hidden">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0F766E] text-white shadow-xs">
                  <Plus className="h-5 w-5 stroke-[2.8]" />
                </span>
                <div className="min-w-0">
                  <h1 className="truncate text-lg font-extrabold tracking-tight text-[#12332D] leading-tight">
                    PUSTU PLOSOKEREP
                  </h1>
                  <p className="truncate text-xs text-[#546B66]">
                    Puskesmas Pembantu Plosokerep · Posyandu ILP
                  </p>
                </div>
              </div>

              <p className="mt-2.5 text-[13px] leading-snug text-[#3D5550]">
                Stok obat per batch, laporan resep, dan pelayanan Posyandu ILP 1-4 dalam satu tempat.
              </p>

              <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Modul layanan">
                {MODUL_CHIPS.map(({ label, icon: Icon }) => (
                  <span
                    key={label}
                    className="inline-flex items-center gap-1 rounded-full border border-[#F4C6D7] bg-[#FCE8EF] px-2.5 py-0.5 text-[11px] font-semibold text-[#9A2F58]"
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    <span>{label}</span>
                  </span>
                ))}
              </div>

              <div className="my-3.5 border-t border-[#EFEAE0]" />
            </div>

            {/* Form Login */}
            <div className="mx-auto w-full max-w-sm">
              <h2 className="text-base font-bold text-[#162E2A] lg:text-lg">
                Masuk Petugas
              </h2>

              <form onSubmit={handleSubmit} className="mt-3 space-y-3">
                <div>
                  <label
                    htmlFor="login-username"
                    className="mb-1 block text-xs font-semibold text-[#1E3B36]"
                  >
                    Username
                  </label>
                  <div className="relative">
                    <User
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7E79]"
                      aria-hidden="true"
                    />
                    <input
                      id="login-username"
                      type="text"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Masukkan username"
                      disabled={loading}
                      className="h-12 w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] pl-10 pr-4 text-sm text-[#162E2A] placeholder:text-[#8A948F] focus:border-[#0F766E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="mb-1 block text-xs font-semibold text-[#1E3B36]"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7E79]"
                      aria-hidden="true"
                    />
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan password"
                      disabled={loading}
                      className="h-12 w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] pl-10 pr-12 text-sm text-[#162E2A] placeholder:text-[#8A948F] focus:border-[#0F766E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 disabled:opacity-60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword ? "Sembunyikan password" : "Lihat password"
                      }
                      className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#546B66] hover:bg-[#EFEBE2] hover:text-[#162E2A]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {error ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3.5 py-2.5 text-xs font-medium text-[#9E1C2B] sm:text-sm"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C62839]" />
                    <span>{error}</span>
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={loading}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0B5D56] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Memproses...</span>
                    </>
                  ) : (
                    <>
                      <LogIn className="h-4 w-4" />
                      <span>Masuk</span>
                    </>
                  )}
                </button>
              </form>

              <p className="mt-3 text-center text-[11px] leading-snug text-[#6B7E79]">
                Akses sesuai peran: admin, perawat/bidan, petugas obat, kader Posyandu 1-4
              </p>
            </div>
          </div>
        </div>

        {pwa ? (
          <div className="mx-auto w-full max-w-md lg:pt-3">
            <PWAInstallCard pwa={pwa} variant="login" />
          </div>
        ) : null}
      </div>
    </div>
  );
}
