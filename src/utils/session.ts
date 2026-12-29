import type {
  PageId,
  UnifiedSession,
  UserInfo,
} from "../types";
import type { PosyanduAuthSession } from "../posyanduTypes";

export const STORAGE_SESSION_KEY = "pustu_session";
export const LEGACY_STORAGE_TOKEN_KEY = "pustu_token";
export const LEGACY_STORAGE_USER_KEY = "pustu_user";
export const LEGACY_STORAGE_POSYANDU_KEY = "pustu_posyandu_session";

export const KADER_STOK_TO_POSYANDU: Record<string, string> = {
  "posyandu1.plosokerep": "kader1",
  "posyandu2.plosokerep": "kader2",
  "posyandu3.plosokerep": "kader3",
  "posyandu4.plosokerep": "kader4",
};

export const KADER_POSYANDU_TO_STOK: Record<string, string> = {
  kader1: "posyandu1.plosokerep",
  kader2: "posyandu2.plosokerep",
  kader3: "posyandu3.plosokerep",
  kader4: "posyandu4.plosokerep",
};

export function resolveLoginUsernames(inputUsername: string): {
  stokUsername: string;
  posyanduUsername: string;
} {
  const trimmed = inputUsername.trim();
  const lower = trimmed.toLowerCase();
  if (lower in KADER_STOK_TO_POSYANDU) {
    return {
      stokUsername: lower,
      posyanduUsername: KADER_STOK_TO_POSYANDU[lower],
    };
  }
  if (lower in KADER_POSYANDU_TO_STOK) {
    return {
      stokUsername: KADER_POSYANDU_TO_STOK[lower],
      posyanduUsername: lower,
    };
  }
  return {
    stokUsername: trimmed,
    posyanduUsername: trimmed,
  };
}

function getKaderPosyanduNumberFromUsername(username: string): number | null {
  const lower = username.trim().toLowerCase();
  const kaderMatch = /^kader([1-4])$/.exec(lower);
  if (kaderMatch) return Number(kaderMatch[1]);
  const stokMatch = /^posyandu([1-4])\.plosokerep$/.exec(lower);
  if (stokMatch) return Number(stokMatch[1]);
  return null;
}

function safeStorage(): Storage | null {
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    return null;
  }
  return null;
}

export function clearLegacySessionKeys(): void {
  const store = safeStorage();
  if (!store) return;
  store.removeItem(LEGACY_STORAGE_TOKEN_KEY);
  store.removeItem(LEGACY_STORAGE_USER_KEY);
  store.removeItem(LEGACY_STORAGE_POSYANDU_KEY);
}

export function saveUnifiedSession(session: UnifiedSession): void {
  const store = safeStorage();
  if (!store) return;
  clearLegacySessionKeys();
  store.setItem(STORAGE_SESSION_KEY, JSON.stringify(session));
}

export function clearUnifiedSession(): void {
  const store = safeStorage();
  if (!store) return;
  store.removeItem(STORAGE_SESSION_KEY);
  clearLegacySessionKeys();
}

export function hasStokSession(
  session: UnifiedSession | null | undefined
): boolean {
  return Boolean(
    session?.stok &&
      session.stok.token &&
      session.stok.user &&
      session.stok.user.username
  );
}

export function hasPosyanduSession(
  session: UnifiedSession | null | undefined
): boolean {
  const pos = session?.posyandu;
  if (!pos) return false;
  const hasRole = String(pos.role || "").trim().length > 0;
  const hasPosyanduValue =
    pos.posyandu !== null &&
    pos.posyandu !== undefined &&
    !Number.isNaN(Number(pos.posyandu));
  return hasRole || hasPosyanduValue;
}

export function readStoredSession(): UnifiedSession | null {
  const store = safeStorage();
  if (!store) return null;
  try {
    const raw = store.getItem(STORAGE_SESSION_KEY);
    if (!raw) {
      // Hapus sesi lama terpisah agar pengguna masuk sekali lewat login gabungan
      clearLegacySessionKeys();
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<UnifiedSession>;
    if (
      !parsed ||
      typeof parsed.username !== "string" ||
      !parsed.username.trim() ||
      typeof parsed.password !== "string" ||
      !parsed.password
    ) {
      clearUnifiedSession();
      return null;
    }

    const mappedDefaults = resolveLoginUsernames(parsed.username);

    const normalized: UnifiedSession = {
      username: parsed.username,
      password: parsed.password,
      stok:
        parsed.stok &&
        parsed.stok.token &&
        parsed.stok.user &&
        parsed.stok.user.username
          ? {
              username: String(
                parsed.stok.username ||
                  parsed.stok.user.username ||
                  mappedDefaults.stokUsername
              ),
              role: String(parsed.stok.role || parsed.stok.user.role || ""),
              token: parsed.stok.token,
              user: parsed.stok.user,
            }
          : null,
      posyandu:
        parsed.posyandu &&
        (String(parsed.posyandu.role || "").trim().length > 0 ||
          (parsed.posyandu.posyandu !== null &&
            parsed.posyandu.posyandu !== undefined &&
            !Number.isNaN(Number(parsed.posyandu.posyandu))))
          ? {
              username: String(
                parsed.posyandu.username || mappedDefaults.posyanduUsername
              ),
              role: String(parsed.posyandu.role || "kader"),
              posyandu: Number(parsed.posyandu.posyandu ?? 0),
              nama: String(parsed.posyandu.nama || parsed.username),
            }
          : null,
      posyanduError:
        typeof parsed.posyanduError === "string" ? parsed.posyanduError : null,
    };

    if (!hasStokSession(normalized) && !hasPosyanduSession(normalized)) {
      clearUnifiedSession();
      return null;
    }

    return normalized;
  } catch {
    clearUnifiedSession();
    return null;
  }
}

export function toPosyanduAuthSession(
  session: UnifiedSession | null | undefined
): PosyanduAuthSession | null {
  if (!session || !hasPosyanduSession(session) || !session.posyandu) {
    return null;
  }
  const posUsername =
    session.posyandu.username ||
    resolveLoginUsernames(session.username).posyanduUsername;
  const rawNum = Number(session.posyandu.posyandu ?? 0);
  const posNum =
    rawNum >= 1 && rawNum <= 4
      ? rawNum
      : getKaderPosyanduNumberFromUsername(posUsername) ?? rawNum;

  return {
    username: posUsername,
    password: session.password,
    nama:
      session.posyandu.nama ||
      session.stok?.user.nama ||
      posUsername,
    role: session.posyandu.role,
    posyandu: Number.isFinite(posNum) ? posNum : 0,
  };
}

export function isPetugasObatSession(
  session: UnifiedSession | null | undefined
): boolean {
  if (!session) return false;
  const stokRole = String(session.stok?.role || session.stok?.user.role || "")
    .trim()
    .toLowerCase();
  const uname = (session.stok?.username || session.username)
    .trim()
    .toLowerCase();
  if (stokRole === "petugas_obat" || uname === "petugas.obat") {
    return true;
  }
  return false;
}

export function isAdminOrNakesSession(
  session: UnifiedSession | null | undefined
): boolean {
  if (!session) return false;
  const roles = [
    session.stok?.role,
    session.stok?.user.role,
    session.posyandu?.role,
  ].map((r) => String(r || "").trim().toLowerCase());
  return roles.some(
    (r) =>
      r === "admin" ||
      r === "perawat" ||
      r === "bidan" ||
      r === "perawat_bidan"
  );
}

export function isKaderSession(
  session: UnifiedSession | null | undefined
): boolean {
  if (!session) return false;
  if (isPetugasObatSession(session)) return false;
  if (isAdminOrNakesSession(session)) return false;
  const roles = [
    session.stok?.role,
    session.stok?.user.role,
    session.posyandu?.role,
  ].map((r) => String(r || "").trim().toLowerCase());
  const candidates = [
    session.username,
    session.stok?.username || "",
    session.posyandu?.username || "",
  ];
  if (roles.some((r) => r.includes("kader"))) return true;
  if (candidates.some((u) => getKaderPosyanduNumberFromUsername(u) !== null)) {
    return true;
  }
  return !hasStokSession(session) && hasPosyanduSession(session);
}

export function canAccessPosyandu(
  session: UnifiedSession | null | undefined
): boolean {
  if (!session) return false;
  if (isPetugasObatSession(session)) return false;
  return (
    hasPosyanduSession(session) ||
    isKaderSession(session) ||
    isAdminOrNakesSession(session)
  );
}

export function formatPosyanduLabelFromNum(
  val: number | string | null | undefined
): string {
  if (val === null || val === undefined || val === "") return "";
  const num = Number(val);
  if (num === 0) return "SEMUA";
  if (Number.isFinite(num) && num >= 1 && num <= 4) return `POS-${num}`;
  return "";
}

export function buildMergedUser(session: UnifiedSession): UserInfo {
  const stokUser = session.stok?.user || null;
  const pos = session.posyandu || null;
  const isPetugasObat = isPetugasObatSession(session);
  const isKader = isKaderSession(session);
  const posyanduAccess = canAccessPosyandu(session);

  if (isKader && !hasStokSession(session)) {
    const inferredNum =
      pos && pos.posyandu >= 1 && pos.posyandu <= 4
        ? pos.posyandu
        : getKaderPosyanduNumberFromUsername(
            pos?.username || session.username
          ) ?? pos?.posyandu;
    return {
      username: pos?.username || session.username,
      nama: pos?.nama || session.username,
      role: pos?.role || "kader_posyandu",
      posyandu_id: formatPosyanduLabelFromNum(inferredNum),
      modul: ["posyandu_ilp", "laporan_pustu"],
    };
  }

  const modulSet = new Set<string>();
  if (stokUser && Array.isArray(stokUser.modul)) {
    for (const m of stokUser.modul) {
      if (isPetugasObat && (m === "posyandu_ilp" || m === "laporan_pustu")) {
        continue;
      }
      if (
        isKader &&
        (m === "dashboard" ||
          m === "stok_obat" ||
          m === "laporan_stok" ||
          m === "laporan_resep" ||
          m === "kelola_user")
      ) {
        continue;
      }
      modulSet.add(m);
    }
  }

  if (posyanduAccess) {
    modulSet.add("posyandu_ilp");
    modulSet.add("laporan_pustu");
  }

  const inferredPosLabel = formatPosyanduLabelFromNum(
    pos?.posyandu && pos.posyandu >= 1 && pos.posyandu <= 4
      ? pos.posyandu
      : isKader
        ? getKaderPosyanduNumberFromUsername(pos?.username || session.username)
        : pos?.posyandu
  );

  return {
    username: stokUser?.username || session.username,
    nama: stokUser?.nama || pos?.nama || session.username,
    role: stokUser?.role || pos?.role || "",
    posyandu_id: stokUser?.posyandu_id || inferredPosLabel,
    modul: Array.from(modulSet),
  };
}

export function getInitialPage(session: UnifiedSession): PageId {
  if (isPetugasObatSession(session)) return "dashboard";
  if (isKaderSession(session)) return "posyandu_ilp";
  if (hasStokSession(session)) return "dashboard";
  if (canAccessPosyandu(session)) return "posyandu_ilp";
  return "panduan";
}

function isNetworkErrorMessage(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes("tidak dapat terhubung") ||
    lower.includes("network") ||
    lower.includes("failed to fetch") ||
    lower.includes("koneksi") ||
    lower.includes("respons server tidak valid")
  );
}

export function resolveLoginErrorMessage(
  stokErr: string,
  posErr: string
): string {
  const bothNetwork =
    Boolean(stokErr) &&
    Boolean(posErr) &&
    isNetworkErrorMessage(stokErr) &&
    isNetworkErrorMessage(posErr);
  if (bothNetwork) {
    return "Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.";
  }
  return "Username atau password salah. Silakan coba lagi.";
}
