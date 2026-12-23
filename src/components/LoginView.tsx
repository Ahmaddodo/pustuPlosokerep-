import { useState, type FormEvent } from "react";
import { AlertCircle, Eye, EyeOff, Loader2, LogIn } from "lucide-react";
import { loginApi } from "../api";
import type { LoginData } from "../types";
import { LifecycleChips } from "./LifecycleChips";
import bannerIlp from "../assets/banner-ilp.webp";

interface LoginViewProps {
  onLoginSuccess: (data: LoginData) => void;
}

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

export function LoginView({ onLoginSuccess }: LoginViewProps) {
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
      const data = await loginApi(u, password);
      onLoginSuccess(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal masuk. Silakan coba lagi."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] px-4 py-6 sm:px-6 lg:flex lg:flex-col lg:items-center lg:justify-center lg:py-10">
      <div className="mx-auto w-full max-w-5xl space-y-5">
        <div className="overflow-hidden rounded-2xl border border-[#E5DDD0] bg-[#EAF6F3] shadow-sm">
          <img
            src={bannerIlp}
            alt="Ilustrasi layanan Posyandu ILP Pustu Plosokerep untuk seluruh siklus hidup"
            className="h-[140px] w-full object-cover object-center sm:h-[200px] lg:h-[220px]"
          />
        </div>

        <div className="grid w-full overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white shadow-sm lg:grid-cols-12">
        {/* Left Posyandu ILP Panel */}
        <div className="flex flex-col justify-between bg-[#0D7A6E] p-7 text-white sm:p-10 lg:col-span-6">
          <div>
            <div className="flex items-center gap-3.5">
              <BrandMark className="h-12 w-12 shrink-0" />
              <div>
                <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                  PUSTU PLOSOKEREP
                </h1>
                <p className="text-sm text-[#D6F0EA]">
                  Sistem Layanan &amp; Stok Obat Posyandu ILP
                </p>
              </div>
            </div>

            <h2 className="mt-10 text-2xl font-bold leading-snug text-balance sm:text-3xl">
              Pencatatan stok obat per batch yang rapi dan mudah dipakai.
            </h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#D8F0EA] sm:text-base">
              Hitung sisa fisik langsung di rak, sistem otomatis menghitung pemakaian,
              serta mengingatkan batch dengan tanggal kedaluwarsa terdekat (FEFO).
            </p>
          </div>

          <div className="mt-10 border-t border-white/15 pt-6">
            <p className="mb-3 text-xs font-medium text-[#D6F0EA]">
              Cakupan Siklus Hidup Posyandu ILP
            </p>
            <LifecycleChips compact />
          </div>
        </div>

        {/* Right Login Form */}
        <div className="flex flex-col justify-center p-7 sm:p-10 lg:col-span-6">
          <div className="mx-auto w-full max-w-sm">
            <h2 className="text-2xl font-bold text-[#162E2A]">Masuk Petugas</h2>
            <p className="mt-1.5 text-sm text-[#546B66]">
              Gunakan akun username dan password Pustu Plosokerep Anda.
            </p>

            {error ? (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-4 py-3 text-sm text-[#9E1C2B]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C62839]" />
                <span>{error}</span>
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="login-username"
                  className="mb-1.5 block text-sm font-semibold text-[#1E3B36]"
                >
                  Username
                </label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username"
                  disabled={loading}
                  className="min-h-[46px] w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-4 text-base text-[#162E2A] placeholder:text-[#8A948F] focus:border-[#0D7A6E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20 disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-sm font-semibold text-[#1E3B36]"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    disabled={loading}
                    className="min-h-[46px] w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] pl-4 pr-12 text-base text-[#162E2A] placeholder:text-[#8A948F] focus:border-[#0D7A6E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20 disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? "Sembunyikan password" : "Lihat password"
                    }
                    className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#546B66] hover:bg-[#EFEBE2] hover:text-[#162E2A]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0D7A6E] px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-[#096259] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D7A6E] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="h-5 w-5" />
                    <span>Masuk</span>
                  </>
                )}
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-[#6B7E79]">
              Wilayah kerja POS-1 s.d. POS-4 · Puskesmas Pembantu Plosokerep
            </p>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
