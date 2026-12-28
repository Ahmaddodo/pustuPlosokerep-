import { useState, type FormEvent } from "react";
import { AlertCircle, HeartHandshake, Loader2, LogIn, LogOut } from "lucide-react";
import { posyanduLoginApi } from "../../posyanduApi";
import type { PosyanduAuthSession } from "../../posyanduTypes";

interface PosyanduConnectCardProps {
  defaultUsername: string;
  onConnected: (session: PosyanduAuthSession) => void;
  onLogout: () => void;
}

export function PosyanduConnectCard({
  defaultUsername,
  onConnected,
  onLogout,
}: PosyanduConnectCardProps) {
  const [username, setUsername] = useState(defaultUsername);
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Masukkan username dan password akun Posyandu ILP Anda.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const session = await posyanduLoginApi(username.trim(), password);
      onConnected(session);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menghubungkan ke server Posyandu."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-[#E5DDD0] bg-white p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FCE8EF] text-[#A83B64]">
          <HeartHandshake className="h-6 w-6" />
        </span>
        <div>
          <h1 className="text-lg font-bold text-[#12332D]">
            Hubungkan Sesi Posyandu ILP
          </h1>
          <p className="text-xs text-[#546B66]">
            Masukkan ulang password akun Anda untuk membuka pelayanan Dewasa &amp; Lansia.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#1E3B36]">
            Username
          </label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            className="box-border h-11 w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#1E3B36]">
            Password
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            placeholder="Masukkan password"
            className="box-border h-11 w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
          />
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3 py-2 text-xs font-medium text-[#9E1C2B]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C62839]" />
            <span>{error}</span>
          </div>
        ) : null}

        <button
          type="submit"
          disabled={loading}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white hover:bg-[#0B5D56] disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Menghubungkan...</span>
            </>
          ) : (
            <>
              <LogIn className="h-4 w-4" />
              <span>Buka Posyandu ILP</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#E8D0D8] bg-[#FFF5F8] px-4 text-sm font-semibold text-[#9A2F58] hover:bg-[#FCE8EF]"
        >
          <LogOut className="h-4 w-4" />
          <span>Logout &amp; Masuk Ulang</span>
        </button>
      </form>
    </div>
  );
}
