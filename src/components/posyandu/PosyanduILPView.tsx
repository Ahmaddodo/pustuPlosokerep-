import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileBarChart2,
  HeartHandshake,
  Loader2,
  Lock,
  Pencil,
  RefreshCw,
  X,
} from "lucide-react";
import {
  antrianHariIniApi,
  listSasaranApi,
} from "../../posyanduApi";
import type {
  AntrianHariIniData,
  KunjunganPosyandu,
  MejaAktif,
  PosyanduAuthSession,
  SasaranPosyandu,
} from "../../posyanduTypes";
import { formatTanggalID, normalizeDateInput } from "../../utils/format";
import {
  ANTRIAN_POLL_INTERVAL_MS,
  buildActiveLockKey,
  clearLocalActivePatientLock,
  filterSelesaiByTanggal,
  getActiveLocksStorageKey,
  getAlasanRujuk,
  getKelompokUsia,
  getKunjunganTanggal,
  getOrCreateTabSessionId,
  getPosyanduRoleLabel,
  getQueueItemProcessingInfo,
  getTodayISO,
  hitungUmur,
  isItemRujuk,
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
import { PosyanduLaporanView } from "./PosyanduLaporanView";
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

function isIdLikeString(value: string, idSasaran: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (idSasaran && trimmed.toLowerCase() === idSasaran.toLowerCase()) return true;
  return /^S-[a-f0-9]{6,}$/i.test(trimmed);
}

export function resolveSelesaiCardData(
  item: KunjunganPosyandu,
  sasaranById: Map<string, SasaranPosyandu>,
  tanggalPelayanan: string
): {
  displayName: string;
  umurKlusterText: string;
  enrichedItem: KunjunganPosyandu;
} {
  const idSasaran = String(item.id_sasaran || "").trim();
  const master = idSasaran ? sasaranById.get(idSasaran) : undefined;

  const masterNama = String(master?.nama ?? "").trim();
  const itemNama = String(item.nama ?? "").trim();

  const resolvedNama =
    masterNama && !isIdLikeString(masterNama, idSasaran)
      ? masterNama
      : itemNama && !isIdLikeString(itemNama, idSasaran)
        ? itemNama
        : "";
  const displayName = resolvedNama || "Memuat nama...";

  const rawBirth =
    master?.tanggal_lahir ||
    (typeof master?.tgl_lahir === "string" ? master.tgl_lahir : "") ||
    item.tanggal_lahir ||
    (typeof item.tgl_lahir === "string" ? item.tgl_lahir : "");
  const birthStr = String(rawBirth || "").trim();

  const refDate = String(tanggalPelayanan || item.tanggal || "").trim();
  const umurFromDob = birthStr ? hitungUmur(birthStr, refDate) : null;
  const fallbackUmurRaw = item.umur ?? master?.umur;
  const fallbackUmurNum =
    fallbackUmurRaw !== undefined &&
    fallbackUmurRaw !== null &&
    fallbackUmurRaw !== ""
      ? Number(fallbackUmurRaw)
      : NaN;
  const umur =
    umurFromDob !== null
      ? umurFromDob
      : Number.isFinite(fallbackUmurNum) && fallbackUmurNum >= 0
        ? Math.floor(fallbackUmurNum)
        : null;

  const kelompok =
    getKelompokUsia(umur) ||
    String(item.kelompok || master?.kelompok || "").trim();

  const parts: string[] = [];
  if (umur !== null) parts.push(`${umur} tahun`);
  if (kelompok) parts.push(kelompok);
  const umurKlusterText = parts.join(" · ");

  const enrichedItem: KunjunganPosyandu = {
    ...item,
    ...(resolvedNama ? { nama: resolvedNama } : { nama: "" }),
    ...(birthStr ? { tanggal_lahir: birthStr } : {}),
    ...(umur !== null ? { umur } : {}),
    ...(kelompok ? { kelompok } : {}),
  };

  return { displayName, umurKlusterText, enrichedItem };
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
  const [showLaporan, setShowLaporan] = useState(false);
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
  const [editingSelesaiItem, setEditingSelesaiItem] =
    useState<KunjunganPosyandu | null>(null);
  const [editingSelesaiMeja, setEditingSelesaiMeja] = useState<2 | 4 | 5>(2);
  const [showSelesaiList, setShowSelesaiList] = useState(true);
  const [localLocks, setLocalLocks] = useState<Record<string, ActivePatientLock>>(
    () => readLocalActivePatientLocks()
  );

  const tabIdRef = useRef<string>(getOrCreateTabSessionId());
  const antrianReqIdRef = useRef(0);
  const antrianInFlightRef = useRef(false);

  const currentUserIdentifiers = useMemo(
    () =>
      [auth.username, auth.nama]
        .map((v) => String(v || "").trim())
        .filter(Boolean),
    [auth.username, auth.nama]
  );

  const isAnyFormOpen =
    editingSelesaiItem !== null ||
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
    setEditingSelesaiItem(null);
    loadSasaran();
  }, [loadSasaran]);

  // Antrian diambil saat posyandu & tanggal berubah
  useEffect(() => {
    setSelectedItem(null);
    setEditingSelesaiItem(null);
    void loadAntrian({ silent: false });
  }, [loadAntrian]);

  // Muat ulang otomatis antrian tiap 20 detik, berhenti saat form pasien sedang dibuka/diisi
  useEffect(() => {
    if (isAnyFormOpen) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      if (antrianInFlightRef.current) return;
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
    const targetDate = normalizeDateInput(tanggal);
    const ids = new Set<string>();
    if (!targetDate) return ids;
    for (const r of [
      ...antrian.meja2,
      ...antrian.meja4,
      ...antrian.meja5,
      ...antrian.selesai,
    ]) {
      if (!r?.id_sasaran) continue;
      if (getKunjunganTanggal(r) === targetDate) {
        ids.add(String(r.id_sasaran).trim());
      }
    }
    return ids;
  }, [antrian, tanggal]);

  const handleDateChange = (nextDate: string) => {
    const normalized = normalizeDateInput(nextDate);
    if (!normalized) return;
    if (normalized > todayISO) {
      setErrorMsg("Tanggal pelayanan tidak boleh melebihi hari ini");
      onToast("error", "Tanggal pelayanan tidak boleh melebihi hari ini");
      setTanggal(todayISO);
      return;
    }
    setErrorMsg(null);
    setTanggal(normalized);
  };

  // Setelah simpan meja berhasil, perbarui state & langsung muat ulang antrian dari server
  const handleRegisteredToMeja2 = (kunjungan: KunjunganPosyandu) => {
    const targetDate = normalizeDateInput(tanggal);
    setAntrian((prev) => {
      const id = String(kunjungan.id_sasaran).trim();
      // Jika sudah ada di meja4/meja5/selesai pada tanggal pelayanan yang sama, jangan duplikat ke meja2
      const alreadyAdvancedSameDay =
        prev.meja4.some(
          (r) =>
            String(r.id_sasaran).trim() === id &&
            getKunjunganTanggal(r) === targetDate
        ) ||
        prev.meja5.some(
          (r) =>
            String(r.id_sasaran).trim() === id &&
            getKunjunganTanggal(r) === targetDate
        ) ||
        prev.selesai.some(
          (r) =>
            String(r.id_sasaran).trim() === id &&
            getKunjunganTanggal(r) === targetDate
        );
      if (alreadyAdvancedSameDay) return prev;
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

  const handleOpenEditSelesai = (item: KunjunganPosyandu) => {
    setViewSelesaiItem(null);
    setSelectedItem(null);
    setEditingSelesaiMeja(2);
    setEditingSelesaiItem(item);
  };

  const handleSelesaiEdited = (updated: KunjunganPosyandu) => {
    const original = editingSelesaiItem;
    const lockedIdKunjungan = String(
      original?.id_kunjungan || updated.id_kunjungan || ""
    ).trim();
    const lockedTanggal =
      (original ? getKunjunganTanggal(original) : "") ||
      getKunjunganTanggal(updated) ||
      tanggal;
    const lockedJenis: "Baru" | "Lama" =
      String((original || updated).jenis_kunjungan || "")
        .trim()
        .toLowerCase() === "lama"
        ? "Lama"
        : "Baru";
    const merged: KunjunganPosyandu = {
      ...original,
      ...updated,
      ...(lockedIdKunjungan ? { id_kunjungan: lockedIdKunjungan } : {}),
      id_sasaran: original?.id_sasaran ?? updated.id_sasaran,
      tanggal: lockedTanggal,
      jenis_kunjungan: lockedJenis,
      status: "selesai",
    };

    setAntrian((prev) => {
      const targetSasaranId = String(merged.id_sasaran || "").trim();
      const idx = prev.selesai.findIndex((r) => {
        const ridK = String(r.id_kunjungan || "").trim();
        if (lockedIdKunjungan && ridK) {
          return ridK === lockedIdKunjungan;
        }
        return String(r.id_sasaran || "").trim() === targetSasaranId;
      });
      const nextSelesai =
        idx >= 0
          ? prev.selesai.map((r, i) => (i === idx ? { ...r, ...merged } : r))
          : [merged, ...prev.selesai];
      return {
        ...prev,
        selesai: nextSelesai,
      };
    });
    setEditingSelesaiItem(null);
    void loadAntrian({ silent: true });
  };

  const sasaranById = useMemo(() => {
    const map = new Map<string, SasaranPosyandu>();
    for (const s of sasaranList) {
      const id = String(s.id_sasaran || "").trim();
      if (id) map.set(id, s);
    }
    return map;
  }, [sasaranList]);

  const selesaiEntries = useMemo(
    () =>
      filterSelesaiByTanggal(antrian.selesai, tanggal).map((item) => ({
        raw: item,
        ...resolveSelesaiCardData(item, sasaranById, tanggal),
      })),
    [antrian.selesai, sasaranById, tanggal]
  );

  const isSelectedToday = normalizeDateInput(tanggal) === todayISO;
  const selesaiTitle = isSelectedToday
    ? `Selesai Hari Ini (${selesaiEntries.length})`
    : `Selesai ${formatTanggalID(tanggal)} (${selesaiEntries.length})`;

  const viewSelesaiDisplay = useMemo(() => {
    if (!viewSelesaiItem) return null;
    return resolveSelesaiCardData(viewSelesaiItem, sasaranById, tanggal);
  }, [viewSelesaiItem, sasaranById, tanggal]);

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

  if (showLaporan) {
    return (
      <PosyanduLaporanView
        auth={auth}
        onToast={onToast}
        initialPosyandu={posyandu}
        onBack={() => setShowLaporan(false)}
      />
    );
  }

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
          <button
            type="button"
            onClick={() => setShowLaporan(true)}
            className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#0F766E] bg-[#E6F5F1] px-3.5 text-sm font-bold text-[#0A6258] transition-colors hover:bg-[#D5EEE7]"
          >
            <FileBarChart2 className="h-4 w-4 shrink-0" />
            <span>Laporan</span>
          </button>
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
                setEditingSelesaiItem(null);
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

      {/* Isi Tab Aktif atau Form Edit Kunjungan Selesai */}
      {editingSelesaiItem ? (
        <div className="space-y-3">
          <div className="rounded-2xl border border-[#0F766E]/30 bg-[#F2FBF8] p-[14px] sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#0F766E] px-2 py-0.5 text-[12px] font-bold text-white sm:text-[11px]">
                    <Pencil className="h-3 w-3" />
                    <span>Edit Kunjungan Selesai</span>
                  </span>
                  <JenisBadge jenis={editingSelesaiItem.jenis_kunjungan} />
                </div>
                <p className="mt-1 text-[13px] font-medium text-[#1E3B36] sm:text-xs">
                  {editingSelesaiItem.nama || editingSelesaiItem.id_sasaran} ·{" "}
                  {formatTanggalID(getKunjunganTanggal(editingSelesaiItem) || tanggal)} ·
                  Status tetap Selesai &amp; jenis kunjungan tidak berubah
                </p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 2, label: "Meja 2 · Ukur" },
                  { id: 4, label: "Meja 4 · Layanan" },
                  { id: 5, label: "Meja 5 · Edukasi" },
                ] as const
              ).map((m) => {
                const active = editingSelesaiMeja === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setEditingSelesaiMeja(m.id)}
                    className={`min-h-[44px] rounded-xl border px-2 py-1.5 text-[13px] font-bold transition-colors sm:min-h-10 sm:text-xs ${
                      active
                        ? "border-[#0F766E] bg-[#0F766E] text-white"
                        : "border-[#CBE5DF] bg-white text-[#0D6B5F] hover:bg-[#E6F5F1]"
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {editingSelesaiMeja === 2 ? (
            <Meja2Pengukuran
              key={`edit-m2-${editingSelesaiItem.id_kunjungan || editingSelesaiItem.id_sasaran}`}
              auth={auth}
              posyandu={posyandu}
              tanggal={getKunjunganTanggal(editingSelesaiItem) || tanggal}
              item={editingSelesaiItem}
              sasaranMaster={
                sasaranById.get(String(editingSelesaiItem.id_sasaran || "").trim()) ??
                null
              }
              onCancel={() => setEditingSelesaiItem(null)}
              onSaved={handleSelesaiEdited}
              onConflict={reloadAntrianSilent}
              onToast={onToast}
              editMode
            />
          ) : editingSelesaiMeja === 4 ? (
            <Meja4Pelayanan
              key={`edit-m4-${editingSelesaiItem.id_kunjungan || editingSelesaiItem.id_sasaran}`}
              auth={auth}
              posyandu={posyandu}
              tanggal={getKunjunganTanggal(editingSelesaiItem) || tanggal}
              item={editingSelesaiItem}
              sasaranMaster={
                sasaranById.get(String(editingSelesaiItem.id_sasaran || "").trim()) ??
                null
              }
              onCancel={() => setEditingSelesaiItem(null)}
              onSaved={handleSelesaiEdited}
              onConflict={reloadAntrianSilent}
              onToast={onToast}
              editMode
            />
          ) : (
            <Meja5Penyuluhan
              key={`edit-m5-${editingSelesaiItem.id_kunjungan || editingSelesaiItem.id_sasaran}`}
              auth={auth}
              posyandu={posyandu}
              tanggal={getKunjunganTanggal(editingSelesaiItem) || tanggal}
              item={editingSelesaiItem}
              onCancel={() => setEditingSelesaiItem(null)}
              onSaved={handleSelesaiEdited}
              onConflict={reloadAntrianSilent}
              onToast={onToast}
              editMode
            />
          )}
        </div>
      ) : activeTab === 1 ? (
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
            sasaranMaster={
              sasaranById.get(String(selectedItem.id_sasaran || "").trim()) ??
              null
            }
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
            sasaranMaster={
              sasaranById.get(String(selectedItem.id_sasaran || "").trim()) ??
              null
            }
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
      {!selectedItem && !editingSelesaiItem ? (
        <section className="rounded-2xl border border-[#CBE5DF] bg-[#F5FBF9] p-[14px] sm:p-4">
          <button
            type="button"
            onClick={() => setShowSelesaiList((p) => !p)}
            aria-expanded={showSelesaiList}
            className="flex min-h-[48px] w-full items-center justify-between gap-2 text-left sm:min-h-11"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0D7A6E]" />
              <h2 className="text-[17px] font-bold text-[#12332D] sm:text-base">
                {selesaiTitle}
              </h2>
            </div>
            <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold text-[#0D6B5F] sm:text-xs">
              {showSelesaiList
                ? "Sembunyikan"
                : `Tampilkan (${selesaiEntries.length})`}
            </span>
          </button>

          {showSelesaiList ? (
            selesaiEntries.length === 0 ? (
              <p className="mt-2 text-[13px] text-[#546B66] sm:text-xs">
                {isSelectedToday
                  ? "Belum ada pelayanan yang selesai hari ini."
                  : `Belum ada pelayanan yang selesai pada ${formatTanggalID(tanggal)}.`}
              </p>
            ) : (
              <div className="mt-2.5 space-y-2.5 sm:space-y-2">
                {selesaiEntries.map(({ raw, displayName, umurKlusterText, enrichedItem }) => {
                  const rujuk = isItemRujuk(enrichedItem);
                  const idK = String(raw.id_kunjungan || "");
                  return (
                    <div
                      key={idK || raw.id_sasaran}
                      className="flex min-h-[56px] w-full items-center justify-between gap-2.5 rounded-xl border border-[#DCE8E4] bg-white p-[14px] transition-colors hover:border-[#0F766E] sm:min-h-0 sm:p-3"
                    >
                      <button
                        type="button"
                        onClick={() => setViewSelesaiItem(enrichedItem)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex w-full flex-wrap items-center gap-1.5">
                          <span className="text-[16px] font-bold leading-snug text-[#12332D] break-words sm:text-sm">
                            {displayName}
                          </span>
                          <JenisBadge jenis={enrichedItem.jenis_kunjungan} />
                          {rujuk ? (
                            <span className="rounded-md bg-[#FDECEE] px-1.5 py-0.5 text-[13px] font-bold text-[#B4233D] sm:text-[10px]">
                              Dirujuk
                            </span>
                          ) : null}
                        </div>
                        {umurKlusterText ? (
                          <p className="mt-0.5 text-[13px] font-medium text-[#3D5550] sm:text-xs">
                            {umurKlusterText}
                          </p>
                        ) : null}
                        <p className="mt-0.5 text-[13px] text-[#546B66] sm:text-xs">
                          TD {raw.sistol || "-"}/{raw.diastol || "-"} · BB{" "}
                          {raw.bb || "-"} kg · GDS {raw.gds || "-"}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEditSelesai(enrichedItem)}
                        aria-label={`Edit kunjungan ${displayName}`}
                        className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#0F766E]/30 bg-[#F2FBF8] px-3.5 text-[14px] font-bold text-[#0F766E] transition-colors hover:bg-[#E1F4EF] sm:min-h-9 sm:px-3 sm:text-xs"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )
          ) : null}
        </section>
      ) : null}

      {/* Modal detail kartu bantu (Meja 3) untuk pasien selesai */}
      {viewSelesaiItem && viewSelesaiDisplay ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#102622]/50 p-3 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#E5DDD0] bg-white p-[14px] shadow-xl sm:p-5">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-[17px] font-bold text-[#12332D] break-words sm:text-lg">
                  {viewSelesaiDisplay.displayName}
                </h3>
                <p className="text-[13px] text-[#546B66] sm:text-xs">
                  {viewSelesaiDisplay.umurKlusterText
                    ? `${viewSelesaiDisplay.umurKlusterText} · `
                    : ""}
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
            <Meja3Ringkasan item={viewSelesaiDisplay.enrichedItem} title="Ringkasan Hasil & Riwayat" />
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
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleOpenEditSelesai(viewSelesaiDisplay.enrichedItem)}
                className="flex h-[52px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#0F766E] bg-[#F2FBF8] text-[16px] font-bold text-[#0F766E] transition-colors hover:bg-[#E1F4EF] sm:h-11 sm:text-sm"
              >
                <Pencil className="h-4 w-4" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => setViewSelesaiItem(null)}
                className="flex h-[52px] w-full items-center justify-center rounded-xl bg-[#0F766E] text-[16px] font-bold text-white sm:h-11 sm:text-sm"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
