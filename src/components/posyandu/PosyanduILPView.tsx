import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  HeartHandshake,
  Loader2,
  Lock,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import {
  antrianHariIniApi,
  hapusKunjunganApi,
  listSasaranApi,
} from "../../posyanduApi";
import type {
  AntrianHariIniData,
  KunjunganPosyandu,
  MejaAktif,
  PosyanduAuthSession,
  SasaranPosyandu,
} from "../../posyanduTypes";
import { formatTanggalID } from "../../utils/format";
import {
  ANTRIAN_POLL_INTERVAL_MS,
  buildActiveLockKey,
  clearLocalActivePatientLock,
  formatStatusConflictMessage,
  getActiveLocksStorageKey,
  getAlasanRujuk,
  getOrCreateTabSessionId,
  getPosyanduRoleLabel,
  getQueueItemProcessingInfo,
  getTodayISO,
  isItemRujuk,
  isStatusConflictError,
  POSYANDU_LIST,
  readLocalActivePatientLocks,
  setLocalActivePatientLock,
  type ActivePatientLock,
} from "../../utils/posyandu";
import { Meja1Pendaftaran } from "./Meja1Pendaftaran";
import { Meja2Pengukuran } from "./Meja2Pengukuran";
import { Meja3Ringkasan } from "./Meja3Ringkasan";
import { Meja4Pelayanan } from "./Meja4Pelayanan";
import { Meja5Penyuluhan } from "./Meja5Penyuluhan";
import { JenisBadge, KelompokBadge } from "./PosyanduFormControls";

interface PosyanduILPViewProps {
  auth: PosyanduAuthSession;
  onToast: (type: "success" | "error", text: string) => void;
}

const EMPTY_ANTRIAN: AntrianHariIniData = {
  meja2: [],
  meja4: [],
  meja5: [],
  selesai: [],
};

function upsertBySasaran(
  list: KunjunganPosyandu[],
  item: KunjunganPosyandu
): KunjunganPosyandu[] {
  const id = String(item.id_sasaran);
  const idx = list.findIndex((r) => String(r.id_sasaran) === id);
  if (idx === -1) return [item, ...list];
  const copy = [...list];
  copy[idx] = { ...copy[idx], ...item };
  return copy;
}

function removeBySasaran(
  list: KunjunganPosyandu[],
  idSasaran: string
): KunjunganPosyandu[] {
  return list.filter((r) => String(r.id_sasaran) !== String(idSasaran));
}

export function PosyanduILPView({ auth, onToast }: PosyanduILPViewProps) {
  const todayISO = useMemo(() => getTodayISO(), []);
  const posyanduNum =
    auth.posyandu !== null && auth.posyandu !== undefined
      ? Number(auth.posyandu)
      : 0;
  const isKaderLocked =
    Number.isInteger(posyanduNum) && posyanduNum >= 1 && posyanduNum <= 4;

  const [posyandu, setPosyandu] = useState<number>(() =>
    isKaderLocked ? posyanduNum : 1
  );
  const [tanggal, setTanggal] = useState<string>(todayISO);
  const [activeTab, setActiveTab] = useState<MejaAktif>(1);
  const [filterKelompok, setFilterKelompok] = useState<"semua" | "Dewasa" | "Lansia">("semua");

  const [sasaranList, setSasaranList] = useState<SasaranPosyandu[]>([]);
  const [loadingSasaran, setLoadingSasaran] = useState(false);

  const [antrian, setAntrian] = useState<AntrianHariIniData>(EMPTY_ANTRIAN);
  const [loadingAntrian, setLoadingAntrian] = useState(false);
  const [refreshingAntrian, setRefreshingAntrian] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedItem, setSelectedItem] = useState<KunjunganPosyandu | null>(null);
  const [isMeja1FormOpen, setIsMeja1FormOpen] = useState(false);
  const [viewSelesaiItem, setViewSelesaiItem] =
    useState<KunjunganPosyandu | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showSelesaiList, setShowSelesaiList] = useState(true);
  const [localLocks, setLocalLocks] = useState<Record<string, ActivePatientLock>>(
    () => readLocalActivePatientLocks()
  );

  const tabIdRef = useRef<string>(getOrCreateTabSessionId());
  const antrianReqIdRef = useRef(0);
  const antrianInFlightRef = useRef(false);
  const deletingRef = useRef<Set<string>>(new Set());

  const currentUserIdentifiers = useMemo(
    () =>
      [auth.username, auth.nama]
        .map((v) => String(v || "").trim())
        .filter(Boolean),
    [auth.username, auth.nama]
  );

  const isAnyFormOpen =
    (activeTab === 1 && isMeja1FormOpen) ||
    (activeTab !== 1 && selectedItem !== null);

  const loadSasaran = useCallback(async () => {
    setLoadingSasaran(true);
    try {
      const rows = await listSasaranApi(auth, posyandu);
      setSasaranList(rows);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal memuat daftar sasaran.";
      setErrorMsg(msg);
      onToast("error", msg);
    } finally {
      setLoadingSasaran(false);
    }
  }, [auth, posyandu, onToast]);

  const loadAntrian = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = Boolean(options?.silent);
      if (tanggal > todayISO) {
        if (!silent) {
          setErrorMsg("Tanggal pelayanan tidak boleh melebihi hari ini.");
        }
        return;
      }
      const reqId = ++antrianReqIdRef.current;
      antrianInFlightRef.current = true;
      if (silent) {
        setRefreshingAntrian(true);
      } else {
        setLoadingAntrian(true);
        setErrorMsg(null);
      }
      try {
        const data = await antrianHariIniApi(auth, tanggal, posyandu);
        if (reqId === antrianReqIdRef.current) {
          setAntrian(data);
        }
      } catch (err) {
        if (!silent && reqId === antrianReqIdRef.current) {
          const msg =
            err instanceof Error
              ? err.message
              : "Gagal memuat antrian hari ini.";
          setErrorMsg(msg);
          onToast("error", msg);
        }
      } finally {
        if (reqId === antrianReqIdRef.current) {
          antrianInFlightRef.current = false;
          setLoadingAntrian(false);
          setRefreshingAntrian(false);
        }
      }
    },
    [auth, tanggal, posyandu, todayISO, onToast]
  );

  const reloadAntrianSilent = useCallback(() => {
    void loadAntrian({ silent: true });
  }, [loadAntrian]);

  // Daftar sasaran diambil sekali per posyandu
  useEffect(() => {
    setSelectedItem(null);
    loadSasaran();
  }, [loadSasaran]);

  // Antrian diambil saat posyandu & tanggal berubah
  useEffect(() => {
    setSelectedItem(null);
    void loadAntrian({ silent: false });
  }, [loadAntrian]);

  // Muat ulang otomatis antrian tiap 20 detik, berhenti saat form pasien sedang dibuka/diisi
  useEffect(() => {
    if (isAnyFormOpen) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      if (antrianInFlightRef.current) return;
      if (deletingRef.current.size > 0) return;
      void loadAntrian({ silent: true });
    }, ANTRIAN_POLL_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [isAnyFormOpen, loadAntrian]);

  // Sinkronisasi tanda pasien sedang dibuka antar-tab pada browser yang sama
  useEffect(() => {
    const syncLocks = () => {
      setLocalLocks(readLocalActivePatientLocks());
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === getActiveLocksStorageKey()) {
        syncLocks();
      }
    };
    window.addEventListener("storage", handleStorage);
    const pruneTimer = window.setInterval(syncLocks, 30_000);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.clearInterval(pruneTimer);
    };
  }, []);

  // Tandai pasien yang sedang dibuka form-nya oleh user ini (heartbeat lokal antar-tab)
  useEffect(() => {
    if (!selectedItem || activeTab === 1) return;
    const lockKey = buildActiveLockKey(
      posyandu,
      tanggal,
      activeTab,
      String(selectedItem.id_sasaran)
    );
    const tabId = tabIdRef.current;
    const publish = () => {
      setLocalActivePatientLock({
        key: lockKey,
        posyandu,
        tanggal,
        meja: activeTab,
        id_sasaran: String(selectedItem.id_sasaran),
        id_kunjungan: selectedItem.id_kunjungan
          ? String(selectedItem.id_kunjungan)
          : undefined,
        tabId,
        petugas: auth.nama || auth.username,
        updatedAt: Date.now(),
      });
      setLocalLocks(readLocalActivePatientLocks());
    };
    const release = () => {
      clearLocalActivePatientLock(lockKey, tabId);
      setLocalLocks(readLocalActivePatientLocks());
    };

    publish();
    const heartbeat = window.setInterval(publish, 30_000);
    window.addEventListener("beforeunload", release);
    return () => {
      window.clearInterval(heartbeat);
      window.removeEventListener("beforeunload", release);
      release();
    };
  }, [selectedItem, activeTab, posyandu, tanggal, auth.nama, auth.username]);

  const registeredIdsToday = useMemo(() => {
    const ids = new Set<string>();
    for (const r of [
      ...antrian.meja2,
      ...antrian.meja4,
      ...antrian.meja5,
      ...antrian.selesai,
    ]) {
      if (r.id_sasaran) ids.add(String(r.id_sasaran));
    }
    return ids;
  }, [antrian]);

  const handleDateChange = (nextDate: string) => {
    if (!nextDate) return;
    if (nextDate > todayISO) {
      setErrorMsg("Tanggal pelayanan tidak boleh melebihi hari ini.");
      onToast("error", "Tanggal pelayanan tidak boleh melebihi hari ini.");
      return;
    }
    setErrorMsg(null);
    setTanggal(nextDate);
  };

  // Setelah simpan meja berhasil, perbarui state & langsung muat ulang antrian dari server
  const handleRegisteredToMeja2 = (kunjungan: KunjunganPosyandu) => {
    setAntrian((prev) => {
      const id = String(kunjungan.id_sasaran);
      // Jika sudah ada di meja4/meja5/selesai hari ini, jangan duplikat ke meja2
      const alreadyAdvanced =
        prev.meja4.some((r) => String(r.id_sasaran) === id) ||
        prev.meja5.some((r) => String(r.id_sasaran) === id) ||
        prev.selesai.some((r) => String(r.id_sasaran) === id);
      if (alreadyAdvanced) return prev;
      return {
        ...prev,
        meja2: upsertBySasaran(prev.meja2, kunjungan),
      };
    });
    void loadAntrian({ silent: true });
  };

  const handleMeja2Saved = (updated: KunjunganPosyandu) => {
    const id = String(updated.id_sasaran);
    setAntrian((prev) => ({
      ...prev,
      meja2: removeBySasaran(prev.meja2, id),
      meja4: upsertBySasaran(prev.meja4, updated),
    }));
    setSelectedItem(null);
    void loadAntrian({ silent: true });
  };

  const handleMeja4Saved = (updated: KunjunganPosyandu) => {
    const id = String(updated.id_sasaran);
    setAntrian((prev) => ({
      ...prev,
      meja4: removeBySasaran(prev.meja4, id),
      meja5: upsertBySasaran(prev.meja5, updated),
    }));
    setSelectedItem(null);
    void loadAntrian({ silent: true });
  };

  const handleMeja5Saved = (updated: KunjunganPosyandu) => {
    const id = String(updated.id_sasaran);
    setAntrian((prev) => ({
      ...prev,
      meja5: removeBySasaran(prev.meja5, id),
      selesai: upsertBySasaran(prev.selesai, updated),
    }));
    setSelectedItem(null);
    void loadAntrian({ silent: true });
  };

  async function handleDeleteKunjungan(item: KunjunganPosyandu) {
    const idKunjungan = String(item.id_kunjungan || "");
    if (!idKunjungan) {
      onToast("error", "ID kunjungan tidak ditemukan.");
      return;
    }
    if (deletingRef.current.has(idKunjungan)) return;
    deletingRef.current.add(idKunjungan);
    setDeletingId(idKunjungan);
    try {
      await hapusKunjunganApi(auth, idKunjungan, {
        id_sasaran: String(item.id_sasaran),
        tanggal,
        posyandu,
      });
      const sid = String(item.id_sasaran);
      setAntrian((prev) => ({
        meja2: removeBySasaran(prev.meja2, sid),
        meja4: removeBySasaran(prev.meja4, sid),
        meja5: removeBySasaran(prev.meja5, sid),
        selesai: removeBySasaran(prev.selesai, sid),
      }));
      if (viewSelesaiItem && String(viewSelesaiItem.id_sasaran) === sid) {
        setViewSelesaiItem(null);
      }
      onToast("success", `Kunjungan ${item.nama || "sasaran"} dihapus.`);
      void loadAntrian({ silent: true });
    } catch (err) {
      if (isStatusConflictError(err)) {
        const conflictMsg = formatStatusConflictMessage(err);
        setErrorMsg(conflictMsg);
        onToast("error", conflictMsg);
        void loadAntrian({ silent: true });
      } else {
        const msg =
          err instanceof Error ? err.message : "Gagal menghapus kunjungan.";
        onToast("error", msg);
      }
    } finally {
      deletingRef.current.delete(idKunjungan);
      setDeletingId(null);
    }
  }

  const tabs: {
    id: MejaAktif;
    shortTitle: string;
    subtitle: string;
    count: number | null;
  }[] = [
    { id: 1, shortTitle: "Meja 1", subtitle: "Daftar", count: null },
    { id: 2, shortTitle: "Meja 2", subtitle: "Ukur", count: antrian.meja2.length },
    { id: 4, shortTitle: "Meja 4", subtitle: "Layanan", count: antrian.meja4.length },
    { id: 5, shortTitle: "Meja 5", subtitle: "Edukasi", count: antrian.meja5.length },
  ];

  const baseQueueList =
    activeTab === 2
      ? antrian.meja2
      : activeTab === 4
        ? antrian.meja4
        : activeTab === 5
          ? antrian.meja5
          : [];

  const currentQueueList = useMemo(() => {
    if (filterKelompok === "semua") return baseQueueList;
    return baseQueueList.filter(
      (item) =>
        String(item.kelompok || "").toLowerCase() ===
        filterKelompok.toLowerCase()
    );
  }, [baseQueueList, filterKelompok]);

  const selectedProcessingInfo = useMemo(() => {
    if (!selectedItem || activeTab === 1) return null;
    const lockKey = buildActiveLockKey(
      posyandu,
      tanggal,
      activeTab,
      String(selectedItem.id_sasaran)
    );
    return getQueueItemProcessingInfo(
      selectedItem,
      activeTab,
      currentUserIdentifiers,
      localLocks[lockKey],
      tabIdRef.current
    );
  }, [
    selectedItem,
    activeTab,
    posyandu,
    tanggal,
    currentUserIdentifiers,
    localLocks,
  ]);

  return (
    <div className="box-border w-full max-w-full min-w-0 space-y-3 overflow-x-clip lg:overflow-x-visible">
      {/* Header & kontrol Posyandu + Tanggal */}
      <section className="box-border w-full max-w-full rounded-2xl border border-[#E5DDD0] bg-white p-[14px] sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FCE8EF] text-[#A83B64]">
                <HeartHandshake className="h-5 w-5" />
              </span>
              <h1 className="text-[20px] font-extrabold leading-tight tracking-tight text-[#12332D] sm:text-2xl">
                Posyandu ILP
              </h1>
              <span className="rounded-lg border border-[#F2C9D8] bg-[#FCE8EF] px-2 py-0.5 text-[13px] font-bold text-[#9A2F58] sm:text-[11px]">
                Dewasa &amp; Lansia
              </span>
            </div>
            <p className="mt-1 text-[13px] text-[#546B66] sm:text-xs">
              {auth.nama} · {getPosyanduRoleLabel(auth.role)} ·{" "}
              {isKaderLocked ? `Posyandu ${posyanduNum}` : "Semua Posyandu (1–4)"}
            </p>
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-[14px] sm:mt-3 sm:grid-cols-12 sm:gap-2">
          <div className="min-w-0 sm:col-span-5">
            <label className="mb-[6px] flex items-center gap-1 text-[15px] font-medium text-[#3D5550] sm:mb-1 sm:text-[11px] sm:font-semibold">
              <span>Posyandu</span>
              {isKaderLocked ? <Lock className="h-3.5 w-3.5 text-[#A83B64] sm:h-3 sm:w-3" /> : null}
            </label>
            <select
              value={posyandu}
              disabled={isKaderLocked}
              onChange={(e) => setPosyandu(Number(e.target.value))}
              className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-[14px] py-[12px] text-[16px] font-semibold text-[#12332D] focus:border-[#0F766E] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F3EFE6] disabled:text-[#546B66] sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
            >
              {POSYANDU_LIST.map((num) => (
                <option key={num} value={num}>
                  Posyandu ILP {num} Plosokerep
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0 sm:col-span-4">
            <label className="mb-[6px] block text-[15px] font-medium text-[#3D5550] sm:mb-1 sm:text-[11px] sm:font-semibold">
              Tanggal Pelayanan
            </label>
            <input
              type="date"
              value={tanggal}
              max={todayISO}
              onChange={(e) => handleDateChange(e.target.value)}
              className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-[14px] py-[12px] text-[16px] font-semibold text-[#12332D] focus:border-[#0F766E] focus:bg-white focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
            />
          </div>

          <div className="flex items-end sm:col-span-3">
            <button
              type="button"
              onClick={() => {
                void loadSasaran();
                void loadAntrian({ silent: false });
              }}
              disabled={loadingAntrian || loadingSasaran || refreshingAntrian}
              className="flex h-[52px] w-full items-center justify-center gap-2 rounded-xl border border-[#CBE5DF] bg-[#F2FBF8] px-3 text-[16px] font-bold text-[#0D6B5F] transition-colors hover:bg-[#E6F5F1] disabled:opacity-60 sm:h-11 sm:text-sm"
            >
              <RefreshCw
                className={`h-4 w-4 shrink-0 ${
                  loadingAntrian || loadingSasaran || refreshingAntrian
                    ? "animate-spin"
                    : ""
                }`}
              />
              <span>Muat Ulang</span>
            </button>
          </div>
        </div>

        {/* Baris siklus hidup ringkas: pelayanan Dewasa & Lansia langsung terbuka */}
        <div
          aria-label="Siklus hidup Posyandu ILP"
          className="mt-3.5 grid grid-cols-2 gap-2 sm:mt-3 sm:flex sm:flex-wrap sm:gap-1.5"
        >
          {(
            [
              { label: "Ibu Hamil", enabled: false },
              { label: "Bayi & Balita", enabled: false },
              { label: "Anak Sekolah", enabled: false },
              { label: "Remaja", enabled: false },
              { label: "Dewasa", enabled: true },
              { label: "Lansia", enabled: true },
            ] as const
          ).map((chip) => {
            if (!chip.enabled) {
              return (
                <span
                  key={chip.label}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-1 text-center text-[13px] font-medium text-[#8A948F] opacity-75 sm:min-h-9 sm:text-[11px]"
                >
                  {chip.label}
                </span>
              );
            }
            const active =
              filterKelompok === "semua" || filterKelompok === chip.label;
            return (
              <button
                key={chip.label}
                type="button"
                onClick={() =>
                  setFilterKelompok((prev) =>
                    prev === chip.label ? "semua" : chip.label
                  )
                }
                className={`inline-flex min-h-[48px] items-center justify-center rounded-lg border px-2.5 py-1 text-center text-[15px] font-bold transition-colors sm:min-h-9 sm:text-[11px] ${
                  filterKelompok === chip.label
                    ? chip.label === "Lansia"
                      ? "border-[#A83B64] bg-[#A83B64] text-white"
                      : "border-[#0F766E] bg-[#0F766E] text-white"
                    : active
                      ? chip.label === "Lansia"
                        ? "border-[#F2C9D8] bg-[#FCE8EF] text-[#9A2F58]"
                        : "border-[#BEE3DA] bg-[#E7F5F1] text-[#0D6B5F]"
                      : "border-[#D8D0C2] bg-white text-[#546B66]"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </section>

      {errorMsg ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3.5 py-2.5 text-[13px] font-medium text-[#9E1C2B] sm:text-sm"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C62839]" />
          <span className="break-words">{errorMsg}</span>
        </div>
      ) : null}

      {/* 4 Tab Meja sama lebar (TANPA scroll samping & TANPA Meja 3) */}
      <nav
        aria-label="Alur meja Posyandu"
        className="sticky top-16 z-10 grid w-full max-w-full grid-cols-4 gap-1.5 rounded-2xl border border-[#E5DDD0] bg-[#FAF7F2]/95 p-1.5 backdrop-blur-xs lg:top-2"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setSelectedItem(null);
              }}
              className={`relative flex min-h-[56px] flex-col items-center justify-center rounded-xl border px-0.5 py-1.5 text-center transition-colors sm:min-h-12 sm:px-1 ${
                active
                  ? "border-[#0F766E] bg-[#0F766E] text-white shadow-xs"
                  : "border-[#DFD8CA] bg-white text-[#2F4843] hover:bg-[#F5F1E8]"
              }`}
            >
              {tab.count !== null ? (
                <span
                  className={`absolute -top-1.5 -right-1 inline-flex min-w-[20px] items-center justify-center rounded-full border border-white px-1 py-0.5 text-[11px] font-extrabold leading-none shadow-xs sm:hidden ${
                    active
                      ? "bg-[#A83B64] text-white"
                      : tab.count > 0
                        ? "bg-[#FCE8EF] text-[#9A2F58]"
                        : "bg-[#EFEAE0] text-[#546B66]"
                  }`}
                >
                  {tab.count}
                </span>
              ) : null}
              <span className="flex items-center justify-center gap-1 whitespace-nowrap text-[15px] font-bold leading-tight sm:text-xs">
                <span>{tab.shortTitle}</span>
                {tab.count !== null ? (
                  <span
                    className={`hidden min-w-[18px] items-center justify-center rounded-full px-1 py-0.5 text-[10px] font-extrabold leading-none sm:inline-flex ${
                      active
                        ? "bg-white text-[#0F766E]"
                        : tab.count > 0
                          ? "bg-[#FCE8EF] text-[#9A2F58]"
                          : "bg-[#EFEAE0] text-[#6B7E79]"
                    }`}
                  >
                    {tab.count}
                  </span>
                ) : null}
              </span>
              <span
                className={`mt-0.5 whitespace-nowrap text-[13px] leading-tight sm:text-[10px] sm:leading-none ${
                  active ? "text-[#D6F0EA]" : "text-[#647B76]"
                }`}
              >
                {tab.subtitle}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Isi Tab Aktif */}
      {activeTab === 1 ? (
        <Meja1Pendaftaran
          auth={auth}
          posyandu={posyandu}
          tanggal={tanggal}
          sasaranList={sasaranList}
          loadingSasaran={loadingSasaran}
          registeredIdsToday={registeredIdsToday}
          filterKelompok={filterKelompok}
          onSasaranCreated={(s) =>
            setSasaranList((prev) => {
              const sid = String(s.id_sasaran);
              return [s, ...prev.filter((item) => String(item.id_sasaran) !== sid)];
            })
          }
          onRegisteredToMeja2={handleRegisteredToMeja2}
          onReloadAntrian={reloadAntrianSilent}
          onFormOpenChange={setIsMeja1FormOpen}
          onToast={onToast}
        />
      ) : selectedItem ? (
        activeTab === 2 ? (
          <Meja2Pengukuran
            key={`m2-${selectedItem.id_kunjungan || selectedItem.id_sasaran}`}
            auth={auth}
            posyandu={posyandu}
            tanggal={tanggal}
            item={selectedItem}
            otherUserProcessingLabel={
              selectedProcessingInfo?.isProcessingByOther ||
              selectedProcessingInfo?.isMovedOrDone
                ? selectedProcessingInfo.label
                : null
            }
            onCancel={() => setSelectedItem(null)}
            onSaved={handleMeja2Saved}
            onConflict={reloadAntrianSilent}
            onToast={onToast}
          />
        ) : activeTab === 4 ? (
          <Meja4Pelayanan
            key={`m4-${selectedItem.id_kunjungan || selectedItem.id_sasaran}`}
            auth={auth}
            posyandu={posyandu}
            tanggal={tanggal}
            item={selectedItem}
            otherUserProcessingLabel={
              selectedProcessingInfo?.isProcessingByOther ||
              selectedProcessingInfo?.isMovedOrDone
                ? selectedProcessingInfo.label
                : null
            }
            onCancel={() => setSelectedItem(null)}
            onSaved={handleMeja4Saved}
            onConflict={reloadAntrianSilent}
            onToast={onToast}
          />
        ) : (
          <Meja5Penyuluhan
            key={`m5-${selectedItem.id_kunjungan || selectedItem.id_sasaran}`}
            auth={auth}
            posyandu={posyandu}
            tanggal={tanggal}
            item={selectedItem}
            otherUserProcessingLabel={
              selectedProcessingInfo?.isProcessingByOther ||
              selectedProcessingInfo?.isMovedOrDone
                ? selectedProcessingInfo.label
                : null
            }
            onCancel={() => setSelectedItem(null)}
            onSaved={handleMeja5Saved}
            onConflict={reloadAntrianSilent}
            onToast={onToast}
          />
        )
      ) : (
        <div className="space-y-2.5 sm:space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <p className="text-[13px] font-semibold text-[#546B66] sm:text-xs">
              Antrian Meja {activeTab} ({currentQueueList.length}) ·{" "}
              {formatTanggalID(tanggal)}
            </p>
            <p className="text-[13px] text-[#6B7E79] sm:text-[11px]">
              Meja 3 berjalan otomatis
            </p>
          </div>

          {loadingAntrian ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5DDD0] bg-white py-10 text-[15px] text-[#546B66] sm:text-sm">
              <Loader2 className="h-4 w-4 animate-spin text-[#0F766E]" />
              <span>Memuat antrian...</span>
            </div>
          ) : currentQueueList.length === 0 ? (
            <div className="rounded-2xl border border-[#E5DDD0] bg-white px-4 py-8 text-center text-[15px] text-[#546B66] sm:text-sm">
              Tidak ada antrian di Meja {activeTab} saat ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-2">
              {currentQueueList.map((item) => {
                const rujuk = isItemRujuk(item);
                const alasanRujuk = getAlasanRujuk(item);
                const lockKey = buildActiveLockKey(
                  posyandu,
                  tanggal,
                  activeTab,
                  String(item.id_sasaran)
                );
                const processingInfo = getQueueItemProcessingInfo(
                  item,
                  activeTab,
                  currentUserIdentifiers,
                  localLocks[lockKey],
                  tabIdRef.current
                );
                return (
                  <button
                    key={item.id_kunjungan || `${item.id_sasaran}-${activeTab}`}
                    type="button"
                    onClick={() => setSelectedItem(item)}
                    className={`flex min-h-[64px] w-full items-center justify-between gap-3 rounded-2xl border p-[14px] text-left transition-colors sm:min-h-[72px] sm:p-3.5 ${
                      rujuk
                        ? "border-l-4 border-[#F5C2C7] border-l-[#C62839] bg-[#FFF9F9] hover:border-[#C62839]"
                        : processingInfo.isProcessingByOther ||
                            processingInfo.isMovedOrDone
                          ? "border-l-4 border-[#F3D892] border-l-[#B7791F] bg-[#FFFDF7] hover:border-[#B7791F]"
                          : "border-[#E5DDD0] bg-white hover:border-[#0F766E]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[16px] font-bold leading-snug text-[#12332D] break-words sm:text-sm">
                          {item.nama || item.id_sasaran}
                        </span>
                        <JenisBadge jenis={item.jenis_kunjungan} />
                        <KelompokBadge kelompok={item.kelompok} />
                      </div>
                      <p className="mt-1 text-[13px] text-[#546B66] sm:text-xs">
                        {item.umur ? `${item.umur} th · ` : ""}
                        {item.bb ? `BB ${item.bb} kg` : "Belum diukur"}
                        {item.sistol && item.diastol
                          ? ` · TD ${item.sistol}/${item.diastol}`
                          : ""}
                      </p>
                      {processingInfo.label ? (
                        <p className="mt-1 inline-flex items-center gap-1 text-[13px] font-bold text-[#9A6200] sm:text-[11px]">
                          <Clock className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
                          <span className="truncate">{processingInfo.label}</span>
                        </p>
                      ) : null}
                      {rujuk ? (
                        <p className="mt-1 inline-flex items-center gap-1 text-[13px] font-bold text-[#B4233D] sm:text-[11px]">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
                          <span className="truncate">
                            Dirujuk{alasanRujuk ? `: ${alasanRujuk}` : ""}
                          </span>
                        </p>
                      ) : null}
                    </div>
                    <ChevronRight className="h-5 w-5 shrink-0 text-[#0F766E]" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Daftar Selesai Hari Ini */}
      {!selectedItem ? (
        <section className="rounded-2xl border border-[#CBE5DF] bg-[#F5FBF9] p-[14px] sm:p-4">
          <button
            type="button"
            onClick={() => setShowSelesaiList((p) => !p)}
            className="flex min-h-[48px] w-full items-center justify-between gap-2 text-left sm:min-h-11"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0D7A6E]" />
              <h2 className="text-[17px] font-bold text-[#12332D] sm:text-base">
                Selesai Hari Ini ({antrian.selesai.length})
              </h2>
            </div>
            <span className="text-[13px] font-semibold text-[#0D6B5F] sm:text-xs">
              {showSelesaiList ? "Sembunyikan" : "Tampilkan"}
            </span>
          </button>

          {showSelesaiList ? (
            antrian.selesai.length === 0 ? (
              <p className="mt-2 text-[13px] text-[#546B66] sm:text-xs">
                Belum ada pelayanan yang selesai hari ini.
              </p>
            ) : (
              <div className="mt-2.5 space-y-2.5 sm:space-y-2">
                {antrian.selesai.map((item) => {
                  const rujuk = isItemRujuk(item);
                  const idK = String(item.id_kunjungan || "");
                  return (
                    <div
                      key={idK || item.id_sasaran}
                      className="flex min-h-[56px] flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE8E4] bg-white p-[14px] sm:min-h-0 sm:p-3"
                    >
                      <button
                        type="button"
                        onClick={() => setViewSelesaiItem(item)}
                        className="min-h-[44px] min-w-0 flex-1 text-left sm:min-h-0"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[16px] font-bold leading-snug text-[#12332D] break-words sm:text-sm">
                            {item.nama || item.id_sasaran}
                          </span>
                          <JenisBadge jenis={item.jenis_kunjungan} />
                          <KelompokBadge kelompok={item.kelompok} />
                          {rujuk ? (
                            <span className="rounded-md bg-[#FDECEE] px-1.5 py-0.5 text-[13px] font-bold text-[#B4233D] sm:text-[10px]">
                              Dirujuk
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-[13px] text-[#546B66] sm:text-xs">
                          TD {item.sistol || "-"}/{item.diastol || "-"} · BB{" "}
                          {item.bb || "-"} kg · GDS {item.gds || "-"}
                        </p>
                      </button>

                      {idK ? (
                        <button
                          type="button"
                          disabled={deletingId === idK}
                          onClick={() => handleDeleteKunjungan(item)}
                          aria-label={`Hapus kunjungan ${item.nama || ""}`}
                          className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] text-[#B4233D] hover:bg-[#FDECEE] disabled:opacity-50 sm:h-11 sm:w-11"
                        >
                          {deletingId === idK ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )
          ) : null}
        </section>
      ) : null}

      {/* Modal detail kartu bantu (Meja 3) untuk pasien selesai */}
      {viewSelesaiItem ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#102622]/50 p-3 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#E5DDD0] bg-white p-[14px] shadow-xl sm:p-5">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-[17px] font-bold text-[#12332D] break-words sm:text-lg">
                  {viewSelesaiItem.nama || viewSelesaiItem.id_sasaran}
                </h3>
                <p className="text-[13px] text-[#546B66] sm:text-xs">
                  Kartu Bantu Pelayanan · {formatTanggalID(viewSelesaiItem.tanggal || tanggal)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewSelesaiItem(null)}
                aria-label="Tutup detail"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#546B66] hover:bg-[#F5F1E8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <Meja3Ringkasan item={viewSelesaiItem} title="Ringkasan Hasil & Riwayat" />
            {(viewSelesaiItem.kesepakatan || viewSelesaiItem.edukasi || viewSelesaiItem.keterangan) ? (
              <div className="mt-3 space-y-1.5 rounded-2xl border border-[#E5DDD0] bg-[#FAF7F2] p-[14px] text-[13px] text-[#162E2A] sm:p-3 sm:text-xs">
                {viewSelesaiItem.edukasi ? (
                  <p><span className="font-bold">Edukasi:</span> {String(viewSelesaiItem.edukasi)}</p>
                ) : null}
                {viewSelesaiItem.kesepakatan ? (
                  <p><span className="font-bold">Kesepakatan:</span> {String(viewSelesaiItem.kesepakatan)}</p>
                ) : null}
                {viewSelesaiItem.keterangan ? (
                  <p><span className="font-bold">Keterangan:</span> {String(viewSelesaiItem.keterangan)}</p>
                ) : null}
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => setViewSelesaiItem(null)}
              className="mt-4 flex h-[52px] w-full items-center justify-center rounded-xl bg-[#0F766E] text-[16px] font-bold text-white sm:h-11 sm:text-sm"
            >
              Tutup
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
