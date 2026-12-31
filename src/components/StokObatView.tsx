import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CalendarPlus,
  Check,
  ChevronDown,
  FileDown,
  FileText,
  Loader2,
  MoreVertical,
  PackagePlus,
  Pill,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  buatBulanBaruApi,
  listMasterApi,
  listStokWithMetaApi,
  simpanBatchApi,
  tambahObatApi,
} from "../api";
import type { MasterObat, StokBatch, StokFilter, UserInfo } from "../types";
import {
  computeEdMetaFromDate,
  formatWaktuUpdateWIB,
  getAccessFlags,
  getBatchRowKey,
  getEdStyle,
  groupStokByObat,
  hitungPakaiStok,
  NAMA_BULAN,
  normalizeDateInput,
  toNumber,
} from "../utils/format";
import { EdBadge } from "./EdBadge";
import { Spinner } from "./Spinner";
import { StokObatLaporan } from "./StokObatLaporan";
import {
  generateLaporanStokPdf,
  type GeneratedPdfResult,
} from "../utils/pdfLaporan";
import {
  BuatBulanModal,
  TambahBatchMasterModal,
  TambahObatDariMasterModal,
  TambahObatModal,
} from "./StokObatModals";

interface StokObatViewProps {
  token: string;
  user: UserInfo;
  bulan: number;
  tahun: number;
  initialFilter: StokFilter;
  onChangePeriod: (bulan: number, tahun: number) => void;
  onToast: (type: "success" | "error", text: string) => void;
}

type EditableRow = StokBatch & {
  rowKey: string;
  dirty?: boolean;
  dateEdited?: boolean;
};

const YEARS = [2025, 2026, 2027, 2028, 2029, 2030];

const FILTER_TABS: { id: StokFilter; label: string; shortLabel: string }[] = [
  { id: "semua", label: "Semua", shortLabel: "Semua" },
  { id: "stok_habis", label: "Stok Habis", shortLabel: "Habis" },
  { id: "stok_menipis", label: "Stok Menipis", shortLabel: "Menipis" },
  { id: "hampir_ed", label: "Hampir ED", shortLabel: "Hampir ED" },
  { id: "sudah_ed", label: "Sudah ED", shortLabel: "Sudah ED" },
];

export function StokObatView({
  token,
  user,
  bulan,
  tahun,
  initialFilter,
  onChangePeriod,
  onToast,
}: StokObatViewProps) {
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [masterList, setMasterList] = useState<MasterObat[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savingKeys, setSavingKeys] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<StokFilter>(initialFilter);
  const [search, setSearch] = useState("");
  const access = getAccessFlags(user.modul);
  const [openTambahObat, setOpenTambahObat] = useState(false);
  const [openObatDariMaster, setOpenObatDariMaster] = useState(false);
  const [openBuatBulan, setOpenBuatBulan] = useState(false);
  const [openBatchMaster, setOpenBatchMaster] = useState(false);
  const [viewMode, setViewMode] = useState<"input" | "laporan">("input");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfReady, setPdfReady] = useState<GeneratedPdfResult | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [expandedGroupKey, setExpandedGroupKey] = useState<string | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [savedKeys, setSavedKeys] = useState<Record<string, boolean>>({});
  const [saveErrors, setSaveErrors] = useState<Record<string, string>>({});
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const draftCounterRef = useRef(1);
  const savingRef = useRef<Record<string, boolean>>({});
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const groupRefs = useRef<Record<string, HTMLElement | null>>({});
  const advanceTimersRef = useRef<number[]>([]);
  const filteredGroupsRef = useRef<ReturnType<typeof groupStokByObat>>([]);

  useEffect(() => {
    return () => {
      if (pdfReady?.url) URL.revokeObjectURL(pdfReady.url);
    };
  }, [pdfReady]);

  useEffect(() => {
    return () => {
      for (const id of advanceTimersRef.current) window.clearTimeout(id);
      advanceTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    setPdfReady(null);
    setPdfError(null);
    setExpandedGroupKey(null);
    setMoreMenuOpen(false);
  }, [bulan, tahun]);

  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  useEffect(() => {
    setExpandedGroupKey(null);
  }, [filter]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(e.target as Node)
      ) {
        setMoreMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [moreMenuOpen]);

  const toEditableRows = useCallback((items: StokBatch[]): EditableRow[] => {
    return items.map((item, idx) => {
      const edVal = item.ed_keluar ?? item.jml_ed_keluar ?? 0;
      const sisaRaw = item.sisa ?? item.sisa_fisik;
      const sisaVal = sisaRaw === null || sisaRaw === undefined ? "" : sisaRaw;
      return {
        ...item,
        tanggal_ed: normalizeDateInput(item.tanggal_ed),
        no_batch: item.no_batch ?? "",
        keterangan: item.keterangan ?? "",
        awal: item.awal ?? 0,
        masuk: item.masuk ?? 0,
        ed_keluar: edVal,
        kembali: item.kembali ?? 0,
        sisa: sisaVal,
        sisa_fisik: sisaVal,
        jml_ed_keluar: edVal,
        rowKey: getBatchRowKey(item, idx),
        dirty: false,
        dateEdited: false,
        isNew: !item.id_batch,
      };
    });
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [stokRes, masterRes] = await Promise.allSettled([
      listStokWithMetaApi(token, bulan, tahun),
      listMasterApi(token),
    ]);

    if (stokRes.status === "fulfilled") {
      const list = Array.isArray(stokRes.value.rows) ? stokRes.value.rows : [];
      setRows(toEditableRows(list));
      setSaveErrors({});
      setLastUpdatedAt(
        formatWaktuUpdateWIB(stokRes.value.updatedAt || new Date())
      );
    } else {
      setRows([]);
      const msg =
        stokRes.reason instanceof Error
          ? stokRes.reason.message
          : "Gagal memuat data stok obat.";
      setError(msg);
      onToast("error", msg);
    }

    if (masterRes.status === "fulfilled") {
      setMasterList(Array.isArray(masterRes.value) ? masterRes.value : []);
    }

    setLoading(false);
  }, [token, bulan, tahun, toEditableRows, onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const updateField = (
    rowKey: string,
    field: keyof StokBatch,
    value: string
  ) => {
    setSaveErrors((prev) => {
      if (!prev[rowKey]) return prev;
      const next = { ...prev };
      delete next[rowKey];
      return next;
    });
    setRows((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey) return row;
        const updated: EditableRow = {
          ...row,
          [field]: value,
          dirty: true,
        };
        // Keep canonical and legacy fields synchronized in memory
        if (field === "ed_keluar" || field === "jml_ed_keluar") {
          updated.ed_keluar = value;
          updated.jml_ed_keluar = value;
        }
        if (field === "sisa" || field === "sisa_fisik") {
          updated.sisa = value;
          updated.sisa_fisik = value;
        }
        if (field === "tanggal_ed") {
          const meta = computeEdMetaFromDate(value);
          updated.ed_level = meta.ed_level;
          updated.ed_sisa_hari = meta.ed_sisa_hari;
          updated.dateEdited = true;
        }
        return updated;
      })
    );
  };

  const addBatchToGroup = (id_obat: string, nama_obat: string, satuan: string) => {
    const seq = draftCounterRef.current++;
    const newRow: EditableRow = {
      rowKey: `draft-${seq}-${id_obat}`,
      id_batch: "",
      id_obat,
      nama_obat,
      satuan,
      no_batch: "",
      tanggal_ed: "",
      awal: 0,
      masuk: 0,
      ed_keluar: 0,
      kembali: 0,
      pakai: "",
      sisa: "",
      sisa_fisik: "",
      jml_ed_keluar: 0,
      keterangan: "",
      ed_level: "aman",
      ed_sisa_hari: null,
      isNew: true,
      dirty: true,
    };
    setRows((prev) => [...prev, newRow]);
    setFilter("semua");
    setExpandedGroupKey(id_obat || nama_obat);
    onToast("success", `Baris batch baru ditambahkan untuk ${nama_obat}. Isi data lalu tekan Simpan.`);
  };

  const removeDraftRow = (rowKey: string) => {
    setRows((prev) => prev.filter((r) => r.rowKey !== rowKey));
    setSaveErrors((prev) => {
      if (!prev[rowKey]) return prev;
      const next = { ...prev };
      delete next[rowKey];
      return next;
    });
  };

  const handleSaveRow = async (row: EditableRow, groupKey?: string) => {
    if (savingRef.current[row.rowKey]) return;

    const edVal = row.ed_keluar ?? row.jml_ed_keluar ?? 0;
    const sisaVal = row.sisa ?? row.sisa_fisik ?? "";
    const calc = hitungPakaiStok(
      row.awal,
      row.masuk,
      edVal,
      row.kembali,
      sisaVal
    );

    if (calc.isNegative) {
      const msg = "Sisa melebihi stok, periksa hitungan fisik";
      setSaveErrors((prev) => ({ ...prev, [row.rowKey]: msg }));
      onToast("error", msg);
      return;
    }

    if (!row.id_obat) {
      const msg = "ID obat tidak ditemukan pada baris ini.";
      setSaveErrors((prev) => ({ ...prev, [row.rowKey]: msg }));
      onToast("error", msg);
      return;
    }

    if (row.isNew && !row.no_batch.trim()) {
      const msg = "Mohon isi No. Batch untuk batch baru.";
      setSaveErrors((prev) => ({ ...prev, [row.rowKey]: msg }));
      onToast("error", msg);
      return;
    }

    savingRef.current[row.rowKey] = true;
    setSavingKeys((prev) => ({ ...prev, [row.rowKey]: true }));
    setSaveErrors((prev) => {
      if (!prev[row.rowKey]) return prev;
      const next = { ...prev };
      delete next[row.rowKey];
      return next;
    });

    try {
      const sisaPayload: number | "" =
        sisaVal === "" || sisaVal === null || sisaVal === undefined
          ? ""
          : toNumber(sisaVal);
      const pakaiPayload: number | "" =
        sisaPayload === "" ? "" : (calc.value ?? 0);

      await simpanBatchApi(token, {
        id_batch: row.id_batch || "",
        bulan,
        tahun,
        id_obat: row.id_obat,
        nama_obat: row.nama_obat,
        no_batch: row.no_batch.trim(),
        tanggal_ed: normalizeDateInput(row.tanggal_ed),
        awal: toNumber(row.awal),
        masuk: toNumber(row.masuk),
        ed_keluar: toNumber(edVal),
        kembali: toNumber(row.kembali),
        pakai: pakaiPayload,
        sisa: sisaPayload,
        keterangan: (row.keterangan || "").trim(),
        updated_by: user.username,
      });

      onToast(
        "success",
        `Batch ${row.no_batch || "(baru)"} — ${row.nama_obat} berhasil disimpan.`
      );

      // Refresh stock directly from backend (cache: no-store) to get recomputed pakai & metadata
      const freshRes = await listStokWithMetaApi(token, bulan, tahun);
      const freshEditable = toEditableRows(
        Array.isArray(freshRes.rows) ? freshRes.rows : []
      );
      setRows(freshEditable);
      setLastUpdatedAt(
        formatWaktuUpdateWIB(freshRes.updatedAt || new Date())
      );

      // Show "Tersimpan" checkmark for 2s; on mobile auto-close and open next medicine
      const targetSavedKeys = [row.rowKey];
      if (row.isNew) {
        const matched = freshEditable.find(
          (item) =>
            item.id_obat === row.id_obat &&
            item.no_batch.trim() === row.no_batch.trim()
        );
        if (matched && matched.rowKey !== row.rowKey) {
          targetSavedKeys.push(matched.rowKey);
        }
      }

      setSavedKeys((prev) => {
        const next = { ...prev };
        for (const k of targetSavedKeys) next[k] = true;
        return next;
      });

      const resolvedGroupKey = groupKey || row.id_obat || row.nama_obat;
      const timerId = window.setTimeout(() => {
        setSavedKeys((prev) => {
          const next = { ...prev };
          for (const k of targetSavedKeys) delete next[k];
          return next;
        });

        if (window.innerWidth < 1024 && resolvedGroupKey) {
          const currentList = filteredGroupsRef.current;
          const idx = currentList.findIndex((g) => g.key === resolvedGroupKey);
          const nextGroup = idx >= 0 ? currentList[idx + 1] : undefined;
          if (nextGroup) {
            setExpandedGroupKey(nextGroup.key);
            window.setTimeout(() => {
              groupRefs.current[nextGroup.key]?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              });
            }, 60);
          } else {
            setExpandedGroupKey(null);
          }
        }
      }, 2000);
      advanceTimersRef.current.push(timerId);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Gagal menyimpan data batch.";
      setSaveErrors((prev) => ({ ...prev, [row.rowKey]: msg }));
      onToast("error", msg);
    } finally {
      delete savingRef.current[row.rowKey];
      setSavingKeys((prev) => {
        const next = { ...prev };
        delete next[row.rowKey];
        return next;
      });
    }
  };

  const handleTambahObat = async (payload: {
    nama_obat: string;
    satuan: string;
    keterangan: string;
  }) => {
    await tambahObatApi(token, payload);
    onToast("success", `Obat "${payload.nama_obat}" berhasil ditambahkan.`);
    await loadData();
  };

  const handleTambahObatDariMaster = async (payload: {
    id_obat: string;
    nama_obat: string;
    no_batch: string;
    tanggal_ed: string;
    masuk: number;
    sisa_fisik: number;
  }) => {
    const calc = hitungPakaiStok(0, payload.masuk, 0, 0, payload.sisa_fisik);
    await simpanBatchApi(token, {
      id_batch: "",
      bulan,
      tahun,
      id_obat: payload.id_obat,
      nama_obat: payload.nama_obat,
      no_batch: payload.no_batch,
      tanggal_ed: normalizeDateInput(payload.tanggal_ed),
      awal: 0,
      masuk: payload.masuk,
      ed_keluar: 0,
      kembali: 0,
      pakai: calc.value ?? 0,
      sisa: payload.sisa_fisik,
      keterangan: "",
      updated_by: user.username,
    });
    onToast(
      "success",
      `Obat "${payload.nama_obat}" (batch ${payload.no_batch}) berhasil ditambahkan ke periode ${NAMA_BULAN[bulan - 1] ?? bulan} ${tahun}.`
    );
    await loadData();
  };

  const availableMasterObat = useMemo(() => {
    const existingIds = new Set<string>();
    const existingNames = new Set<string>();
    for (const r of rows) {
      if (r.isNew) continue;
      if (r.id_obat) existingIds.add(String(r.id_obat).trim());
      if (r.nama_obat) existingNames.add(r.nama_obat.trim().toLowerCase());
    }
    return masterList
      .filter((m) => {
        const idMatch = m.id_obat && existingIds.has(String(m.id_obat).trim());
        const nameMatch =
          m.nama_obat && existingNames.has(m.nama_obat.trim().toLowerCase());
        return !idMatch && !nameMatch;
      })
      .sort((a, b) =>
        a.nama_obat.localeCompare(b.nama_obat, "id", { sensitivity: "base" })
      );
  }, [masterList, rows]);

  const handleBuatBulan = async (targetBulan: number, targetTahun: number) => {
    await buatBulanBaruApi(token, targetBulan, targetTahun);
    onToast(
      "success",
      `Periode ${NAMA_BULAN[targetBulan - 1]} ${targetTahun} berhasil dibuat.`
    );
    onChangePeriod(targetBulan, targetTahun);
  };

  const allGroups = useMemo(() => groupStokByObat(rows), [rows]);

  const counts = useMemo(() => {
    return {
      semua: allGroups.length,
      stok_habis: allGroups.filter((g) => g.isStokHabis).length,
      stok_menipis: allGroups.filter((g) => g.isStokMenipis).length,
      hampir_ed: allGroups.filter((g) => g.hasHampirEd).length,
      sudah_ed: allGroups.filter((g) => g.hasSudahEd).length,
    };
  }, [allGroups]);

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allGroups
      .filter((group) => {
        if (filter === "stok_habis" && !group.isStokHabis) return false;
        if (filter === "stok_menipis" && !group.isStokMenipis) return false;
        if (filter === "hampir_ed" && !group.hasHampirEd) return false;
        if (filter === "sudah_ed" && !group.hasSudahEd) return false;
        if (!q) return true;
        const matchName = group.nama_obat.toLowerCase().includes(q);
        const matchBatch = group.batches.some((b) =>
          String(b.no_batch || "").toLowerCase().includes(q)
        );
        return matchName || matchBatch;
      })
      .map((group) => {
        // When filtering by ED, only show matching batches so officers spot them immediately
        if (filter === "hampir_ed") {
          return {
            ...group,
            batches: group.batches.filter((b) => b.ed_level === "hampir_ed"),
          };
        }
        if (filter === "sudah_ed") {
          return {
            ...group,
            batches: group.batches.filter((b) => b.ed_level === "sudah_ed"),
          };
        }
        return group;
      });
  }, [allGroups, filter, search]);

  filteredGroupsRef.current = filteredGroups;

  const progressStats = useMemo(() => {
    const total = allGroups.length;
    const filled = allGroups.filter((group) =>
      group.batches.every(
        (b) =>
          b.sisa_fisik !== "" &&
          b.sisa_fisik !== null &&
          b.sisa_fisik !== undefined
      )
    ).length;
    const percent = total > 0 ? Math.round((filled / total) * 100) : 0;
    return { total, filled, percent };
  }, [allGroups]);

  const periodeLabel = `${NAMA_BULAN[bulan - 1] ?? bulan} ${tahun}`;

  const handleDownloadPdfClick = async () => {
    setPdfError(null);
    const savedRows = rows.filter((r) => !r.isNew);
    if (savedRows.length === 0) {
      const msg = "Tidak ada data bulan ini";
      setPdfError(msg);
      onToast("error", msg);
      return;
    }
    setPdfBusy(true);
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 30));
      const result = generateLaporanStokPdf(rows, bulan, tahun);
      setPdfReady((prev) => {
        if (prev?.url && prev.url !== result.url) {
          URL.revokeObjectURL(prev.url);
        }
        return result;
      });
      onToast("success", `PDF ${result.filename} siap diunduh.`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const fullMsg =
        message === "Tidak ada data bulan ini"
          ? message
          : `Gagal membuat PDF: ${message}`;
      setPdfError(fullMsg);
      onToast("error", fullMsg);
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div
      className={`box-border w-full max-w-full min-w-0 space-y-2 overflow-x-clip lg:space-y-5 lg:overflow-x-visible ${
        viewMode === "laporan" ? "pb-20 lg:pb-0 print:pb-0" : ""
      }`}
    >
      {/* Header & Main Actions */}
      <div className="box-border w-full max-w-full min-w-0 rounded-2xl border border-[#E5DDD0] bg-white p-3 lg:p-6 print:hidden">
        <div className="flex flex-col gap-2.5 lg:gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 lg:block">
              <h1 className="text-xl font-bold tracking-tight text-[#12332D] lg:text-3xl">
                Stok Obat
              </h1>
              <span className="inline-flex items-center rounded-md border border-[#BBE2D8] bg-[#E6F5F1] px-2 py-0.5 text-[11px] font-semibold text-[#0A6258] lg:hidden">
                {periodeLabel}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#546B66] lg:hidden">
              {viewMode === "laporan"
                ? "Laporan stok per batch · Metode FEFO"
                : "Urutan: Awal, Masuk, ED, Kembali, Pakai, Sisa."}
            </p>
            <p className="mt-1 hidden text-sm text-[#546B66] lg:block">
              Periode <strong>{periodeLabel}</strong> · Isi{" "}
              <strong className="text-[#0D7A6E]">Awal, Masuk, ED, Kembali, Sisa</strong>{" "}
              — kolom <strong>Pakai</strong> dihitung otomatis.
            </p>
            {lastUpdatedAt ? (
              <p className="mt-1 text-[11px] font-medium text-[#0A6258] lg:text-xs">
                Terakhir diperbarui: <span className="font-mono">{lastUpdatedAt}</span>
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center lg:gap-2.5">
            {/* Baris 1 di HP: Bulan & Tahun berdampingan */}
            <div className="flex w-full items-center gap-2 lg:w-auto lg:gap-2.5">
              <select
                aria-label="Pilih bulan"
                value={bulan}
                onChange={(e) => onChangePeriod(Number(e.target.value), tahun)}
                className="h-11 min-w-0 flex-1 rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 text-sm font-semibold text-[#162E2A] focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20 lg:min-h-[44px] lg:flex-none lg:px-3.5"
              >
                {NAMA_BULAN.map((nama, idx) => (
                  <option key={nama} value={idx + 1}>
                    {nama}
                  </option>
                ))}
              </select>

              <select
                aria-label="Pilih tahun"
                value={tahun}
                onChange={(e) => onChangePeriod(bulan, Number(e.target.value))}
                className="h-11 min-w-0 flex-1 rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 font-mono text-sm font-semibold text-[#162E2A] tabular-nums focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20 lg:min-h-[44px] lg:flex-none lg:px-3.5"
              >
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            {/* Baris 2 di HP: Muat Ulang, Cetak Laporan, Unduh PDF berdampingan */}
            <div className="flex w-full items-center gap-1.5 sm:gap-2 lg:w-auto lg:gap-2.5">
              <button
                type="button"
                onClick={() => void loadData()}
                disabled={loading}
                className="inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-1 text-[11px] font-semibold tracking-tight text-[#12332D] transition-colors hover:bg-[#F2EDE3] disabled:opacity-60 whitespace-nowrap sm:text-xs sm:tracking-normal lg:min-h-[44px] lg:flex-none lg:gap-2 lg:px-4 lg:text-sm"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 shrink-0 lg:h-4 lg:w-4 ${loading ? "animate-spin" : ""}`}
                />
                <span>Muat Ulang</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                disabled={loading}
                className="inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl border border-[#BBE2D8] bg-[#E6F5F1] px-1 text-[11px] font-semibold tracking-tight text-[#0A6258] transition-colors hover:bg-[#D5EFE8] disabled:opacity-60 whitespace-nowrap sm:text-xs sm:tracking-normal lg:min-h-[44px] lg:flex-none lg:gap-2 lg:px-4 lg:text-sm"
              >
                <Printer className="h-3.5 w-3.5 shrink-0 lg:h-4 lg:w-4" />
                <span>Cetak Laporan</span>
              </button>

              <button
                type="button"
                onClick={() => void handleDownloadPdfClick()}
                disabled={loading || pdfBusy}
                className="inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl border border-[#F0C2D3] bg-[#FCE8EF] px-1 text-[11px] font-semibold tracking-tight text-[#9A2F58] transition-colors hover:bg-[#F9D8E4] disabled:opacity-60 whitespace-nowrap sm:text-xs sm:tracking-normal lg:min-h-[44px] lg:flex-none lg:gap-2 lg:px-4 lg:text-sm"
              >
                {pdfBusy ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin lg:h-4 lg:w-4" />
                ) : (
                  <FileDown className="h-3.5 w-3.5 shrink-0 lg:h-4 lg:w-4" />
                )}
                <span>{pdfBusy ? "Membuat PDF..." : "Unduh PDF"}</span>
              </button>
            </div>
          </div>
        </div>

        {pdfError ? (
          <div
            role="alert"
            className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3 py-2.5 text-xs font-medium text-[#9E1C2B] lg:mt-4 lg:gap-3 lg:px-4 lg:py-3 lg:text-sm"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#C62839]" />
              <span>{pdfError}</span>
            </div>
            <button
              type="button"
              onClick={() => setPdfError(null)}
              aria-label="Tutup pesan error PDF"
              className="rounded-lg p-1 hover:bg-[#FFE3E6]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {pdfReady ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BBE2D8] bg-[#F2FBF8] px-3 py-2.5 text-xs text-[#0B5A50] lg:mt-4 lg:gap-3 lg:px-4 lg:py-3 lg:text-sm">
            <a
              href={pdfReady.url}
              download={pdfReady.filename}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-bold underline decoration-[#0D7A6E] underline-offset-2 hover:text-[#08443D]"
            >
              <FileDown className="h-4 w-4 shrink-0 text-[#0D7A6E]" />
              <span>PDF siap, klik di sini untuk mengunduh</span>
            </a>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-[#2D5E55] lg:text-xs">
                {pdfReady.filename}
              </span>
              <button
                type="button"
                onClick={() => setPdfReady(null)}
                aria-label="Tutup tautan unduhan PDF"
                className="rounded-lg p-1 text-[#2D5E55] hover:bg-[#D9EFE9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Action buttons & Mode toggle row */}
        <div className="mt-2.5 flex flex-col gap-2 border-t border-[#EFEAE0] pt-2.5 lg:mt-4 lg:flex-row lg:items-center lg:justify-between lg:gap-3 lg:pt-4">
          {/* Baris 3 di HP: + Tambah Obat & menu titik tiga (disembunyikan di Mode Laporan) */}
          {viewMode === "input" ? (
          <div className="flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setOpenTambahObat(true)}
              className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0D7A6E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#096259] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Obat</span>
            </button>

            <div className="relative shrink-0" ref={moreMenuRef}>
              <button
                type="button"
                aria-label="Menu aksi lainnya"
                aria-haspopup="menu"
                aria-expanded={moreMenuOpen}
                onClick={() => setMoreMenuOpen((prev) => !prev)}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] text-[#12332D] transition-colors hover:bg-[#F2EDE3]"
              >
                <MoreVertical className="h-5 w-5" />
              </button>

              {moreMenuOpen ? (
                <div
                  role="menu"
                  className="absolute right-0 top-12 z-30 w-60 overflow-hidden rounded-xl border border-[#E5DDD0] bg-white py-1 shadow-lg"
                >
                  {viewMode === "input" && access.hasStokObat ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setOpenObatDariMaster(true);
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium text-[#12332D] hover:bg-[#E6F5F1]"
                    >
                      <PackagePlus className="h-4 w-4 shrink-0 text-[#0D7A6E]" />
                      <span>Tambah Obat dari Master</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setOpenBatchMaster(true);
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium text-[#12332D] hover:bg-[#E6F5F1]"
                  >
                    <PackagePlus className="h-4 w-4 shrink-0 text-[#0A6258]" />
                    <span>Tambah Batch (Master)</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setOpenBuatBulan(true);
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium text-[#9A2F58] hover:bg-[#FCE8EF]"
                  >
                    <CalendarPlus className="h-4 w-4 shrink-0 text-[#9A2F58]" />
                    <span>Buat Bulan Berikutnya</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>
          ) : null}

          {/* Desktop (lg+): semua tombol tambah tampil sejajar seperti sebelumnya */}
          <div className="hidden flex-wrap items-center gap-2.5 lg:flex">
            <button
              type="button"
              onClick={() => setOpenTambahObat(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0D7A6E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#096259] whitespace-nowrap"
            >
              <Pill className="h-4 w-4" />
              <span>Tambah Obat</span>
            </button>

            {viewMode === "input" && access.hasStokObat ? (
              <button
                type="button"
                onClick={() => setOpenObatDariMaster(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#0D7A6E] bg-white px-4 text-sm font-semibold text-[#0A6258] transition-colors hover:bg-[#E6F5F1] whitespace-nowrap"
              >
                <PackagePlus className="h-4 w-4" />
                <span>Tambah Obat dari Master</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setOpenBatchMaster(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#BBE2D8] bg-[#E6F5F1] px-4 text-sm font-semibold text-[#0A6258] transition-colors hover:bg-[#D5EFE8] whitespace-nowrap"
            >
              <PackagePlus className="h-4 w-4" />
              <span>Tambah Batch (Master)</span>
            </button>

            <button
              type="button"
              onClick={() => setOpenBuatBulan(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#F0C2D3] bg-[#FCE8EF] px-4 text-sm font-semibold text-[#9A2F58] transition-colors hover:bg-[#F9D8E4] whitespace-nowrap"
            >
              <CalendarPlus className="h-4 w-4" />
              <span>Buat Bulan Berikutnya</span>
            </button>
          </div>

          <div
            role="group"
            aria-label="Mode tampilan Stok Obat"
            className="box-border grid w-full max-w-full min-w-0 grid-cols-2 rounded-xl border border-[#D8D0C2] bg-[#FAF7F2] p-1 lg:inline-flex lg:w-auto lg:self-auto"
          >
            <button
              type="button"
              aria-pressed={viewMode === "input"}
              onClick={() => setViewMode("input")}
              className={`inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold transition-colors whitespace-nowrap lg:h-auto lg:min-h-[38px] lg:px-3.5 ${
                viewMode === "input"
                  ? "bg-white text-[#0A6258] shadow-xs"
                  : "text-[#546B66] hover:text-[#12332D]"
              }`}
            >
              <span className="truncate">Mode Input</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "laporan"}
              onClick={() => setViewMode("laporan")}
              className={`inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold transition-colors whitespace-nowrap lg:h-auto lg:min-h-[38px] lg:px-3.5 ${
                viewMode === "laporan"
                  ? "bg-[#0D7A6E] text-white shadow-xs"
                  : "text-[#546B66] hover:text-[#12332D]"
              }`}
            >
              <FileText className="h-4 w-4 shrink-0" />
              <span className="truncate">Mode Laporan</span>
            </button>
          </div>
        </div>
      </div>

      {/* Search, Quick Filter & Progress Bar (sticky di HP saat scroll) */}
      <div
        className={`sticky top-16 z-20 box-border w-full max-w-full min-w-0 border-b border-[#E5DDD0] bg-[#FAF7F2]/95 py-2 backdrop-blur-xs lg:static lg:z-auto lg:flex lg:flex-row lg:items-center lg:justify-between lg:gap-3 lg:rounded-2xl lg:border lg:bg-white lg:p-4 lg:backdrop-blur-none print:hidden ${
          viewMode === "laporan" ? "hidden lg:hidden" : ""
        }`}
      >
        <div className="box-border w-full max-w-full min-w-0 space-y-2 lg:flex lg:w-full lg:flex-row lg:items-center lg:justify-between lg:gap-3 lg:space-y-0">
          <div className="box-border w-full max-w-full min-w-0 lg:max-w-xs">
            <div className="relative w-full max-w-full min-w-0">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7E79]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama obat atau no. batch..."
                aria-label="Cari nama obat"
                className="box-border h-11 w-full max-w-full min-w-0 rounded-xl border border-[#D8D0C2] bg-white pl-10 pr-4 text-sm text-[#162E2A] placeholder:text-[#8A948F] focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20 lg:bg-[#FCFBF8] lg:focus:bg-white"
              />
            </div>

            {/* Progres pengisian (HP) */}
            <div className="mt-1.5 flex w-full max-w-full min-w-0 items-center gap-2 lg:hidden">
              <span className="flex-none whitespace-nowrap text-[11px] font-medium text-[#4A635E] tabular-nums">
                Sudah diisi{" "}
                <strong className="text-[#0D7A6E]">{progressStats.filled}</strong>{" "}
                dari {progressStats.total}
              </span>
              <div
                aria-hidden="true"
                className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#E5DDD0]"
              >
                <div
                  className="h-full rounded-full bg-[#0D7A6E] transition-all duration-300"
                  style={{ width: `${progressStats.percent}%` }}
                />
              </div>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Filter cepat stok obat"
            className="box-border grid w-full max-w-full min-w-0 grid-cols-5 gap-1.5 sm:flex sm:flex-wrap sm:items-center lg:w-auto"
          >
            {FILTER_TABS.map((tab) => {
              const active = filter === tab.id;
              const count = counts[tab.id];
              const isEmptyCount = count === 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`box-border flex min-h-12 w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-center font-semibold transition-colors sm:inline-flex sm:h-auto sm:min-h-[40px] sm:w-auto sm:flex-row sm:gap-2 sm:px-3.5 sm:py-0 sm:text-sm sm:whitespace-nowrap ${
                    isEmptyCount && !active ? "opacity-60" : ""
                  } ${
                    active
                      ? tab.id === "sudah_ed"
                        ? "bg-[#7A1020] text-white"
                        : tab.id === "hampir_ed"
                          ? "bg-[#B4233D] text-white"
                          : tab.id === "stok_menipis"
                            ? "bg-[#9A6200] text-white"
                            : tab.id === "stok_habis"
                              ? "bg-[#B4233D] text-white"
                              : "bg-[#0D7A6E] text-white"
                      : "border border-[#E5DDD0] bg-white text-[#3D5550] hover:bg-[#F0EAE0] lg:bg-[#FAF7F2]"
                  }`}
                >
                  <span className="text-[11px] leading-tight sm:hidden">
                    {tab.shortLabel}
                  </span>
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span
                    className={`font-mono text-sm font-bold leading-tight tabular-nums sm:text-xs sm:font-semibold ${
                      active ? "opacity-95" : "text-[#4A635E] sm:text-[#6B7E79]"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Error banner */}
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-4 py-3.5 text-sm text-[#9E1C2B] print:hidden"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#C62839]" />
          <div className="flex-1">
            <p className="font-semibold">Gagal memuat data stok obat</p>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
      ) : null}

      {/* Content */}
      {loading ? (
        <div className="rounded-2xl border border-[#E5DDD0] bg-white py-16 print:hidden">
          <Spinner label={`Memuat data stok ${periodeLabel}...`} size="lg" />
        </div>
      ) : filteredGroups.length === 0 ? (
        <div
          className={`box-border w-full max-w-full rounded-2xl border border-[#E5DDD0] bg-white px-4 py-8 text-center lg:px-6 lg:py-14 print:hidden ${
            viewMode === "laporan" ? "hidden" : ""
          }`}
        >
          <p className="text-base font-bold text-[#12332D] lg:text-lg">
            Tidak ada data obat yang cocok
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm leading-snug text-[#546B66] lg:mt-1.5">
            {rows.length === 0
              ? `Belum ada data batch untuk ${periodeLabel}. Anda bisa menambah obat atau membuat bulan baru.`
              : "Coba ubah filter atau kata kunci pencarian nama obat."}
          </p>
          {filter !== "semua" || search ? (
            <button
              type="button"
              onClick={() => {
                setFilter("semua");
                setSearch("");
              }}
              className="mt-3 inline-flex h-11 items-center rounded-xl border border-[#D8D0C2] bg-[#FAF7F2] px-4 text-sm font-semibold text-[#12332D] hover:bg-[#EFEAE0] lg:mt-4"
            >
              Tampilkan Semua Obat
            </button>
          ) : null}
        </div>
      ) : (
        <div
          className={`box-border flex w-full max-w-full min-w-0 flex-col gap-2 lg:gap-5 print:hidden ${
            viewMode === "laporan" ? "hidden" : ""
          }`}
        >
          {filteredGroups.map((group) => {
            const isExpanded = expandedGroupKey === group.key;
            return (
            <section
              key={group.key}
              ref={(el) => {
                groupRefs.current[group.key] = el;
              }}
              className={`box-border w-full max-w-full min-w-0 scroll-mt-52 overflow-hidden rounded-2xl border bg-white transition-colors ${
                isExpanded
                  ? "border-[#9CD1C5] lg:border-[#E5DDD0]"
                  : "border-[#E5DDD0]"
              }`}
            >
              {/* Mobile Accordion Header (< lg) */}
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() =>
                  setExpandedGroupKey((prev) =>
                    prev === group.key ? null : group.key
                  )
                }
                className={`box-border flex min-h-[56px] w-full max-w-full min-w-0 items-center justify-between gap-2 px-3 py-2 text-left transition-colors lg:hidden ${
                  isExpanded
                    ? "border-b border-[#CFE8E2] bg-[#EDF8F5]"
                    : "bg-white hover:bg-[#FAF7F2]"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className="min-w-0 break-words text-sm font-bold leading-snug text-[#12332D]">
                      {group.nama_obat}
                    </span>
                    {group.isStokHabis ? (
                      <span className="inline-flex shrink-0 items-center rounded bg-[#FDECEE] px-1.5 py-0.5 text-[10px] font-semibold text-[#B4233D]">
                        Habis
                      </span>
                    ) : group.isStokMenipis ? (
                      <span className="inline-flex shrink-0 items-center rounded bg-[#FEF6E0] px-1.5 py-0.5 text-[10px] font-semibold text-[#9A6200]">
                        Menipis
                      </span>
                    ) : null}
                    {group.hasSudahEd ? (
                      <span className="inline-flex shrink-0 items-center rounded bg-[#7A1020] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        Sudah ED
                      </span>
                    ) : group.hasHampirEd ? (
                      <span className="inline-flex shrink-0 items-center rounded bg-[#FCE8EF] px-1.5 py-0.5 text-[10px] font-semibold text-[#B4233D]">
                        Hampir ED
                      </span>
                    ) : null}
                  </div>
                  <p className="truncate text-[11px] text-[#647B76]">
                    {group.batches.length} batch
                    {group.satuan ? ` · ${group.satuan}` : ""}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <div className="text-right leading-none">
                    <span
                      className={`font-mono text-lg font-bold tabular-nums ${
                        group.totalSisa <= 0
                          ? "text-[#B4233D]"
                          : "text-[#0D7A6E]"
                      }`}
                    >
                      {group.totalSisa}
                    </span>
                    {group.satuan ? (
                      <span className="ml-1 text-[10px] font-medium text-[#647B76]">
                        {group.satuan}
                      </span>
                    ) : null}
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#546B66] transition-transform duration-200 ${
                      isExpanded ? "rotate-180 text-[#0D7A6E]" : ""
                    }`}
                  />
                </div>
              </button>

              {/* Desktop Group Header (lg+) */}
              <div className="hidden flex-row items-center justify-between border-b border-[#EFEAE0] bg-[#FAF7F2] px-6 py-4 lg:flex">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <h2 className="text-xl font-bold text-[#12332D]">
                      {group.nama_obat}
                    </h2>
                    {group.satuan ? (
                      <span className="text-sm font-medium text-[#647B76]">
                        · {group.satuan}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-xs text-[#647B76]">
                    {group.batches.length} batch tercatat
                    {group.isStokHabis ? (
                      <span className="ml-2 font-semibold text-[#B4233D]">
                        · Stok Habis
                      </span>
                    ) : group.isStokMenipis ? (
                      <span className="ml-2 font-semibold text-[#9A6200]">
                        · Stok Menipis
                      </span>
                    ) : null}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div className="rounded-xl border border-[#E2DACB] bg-white px-3.5 py-2 text-right">
                    <p className="text-[11px] font-semibold text-[#647B76]">
                      Total Sisa Semua Batch
                    </p>
                    <p
                      className={`font-mono text-2xl font-bold leading-tight tabular-nums ${
                        group.totalSisa <= 0
                          ? "text-[#B4233D]"
                          : "text-[#0D7A6E]"
                      }`}
                    >
                      {group.totalSisa}
                      {group.satuan ? (
                        <span className="ml-1.5 font-sans text-xs font-medium text-[#647B76]">
                          {group.satuan}
                        </span>
                      ) : null}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      addBatchToGroup(
                        group.id_obat,
                        group.nama_obat,
                        group.satuan
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#BBE2D8] bg-[#E6F5F1] px-4 text-sm font-semibold text-[#0A6258] transition-colors hover:bg-[#D5EFE8] whitespace-nowrap"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tambah Batch</span>
                  </button>
                </div>
              </div>

              {/* Unified Batch Input Cards — Identical 6 textboxes order on HP (2x3) & Desktop (1x6) */}
              <div className={isExpanded ? "block" : "hidden lg:block"}>
                {/* Mobile small header inside accordion */}
                <div className="flex items-center justify-between gap-2 border-b border-[#EFEAE0] bg-[#FAF7F2]/60 px-3 py-2 lg:hidden">
                  <span className="text-[11px] font-semibold text-[#546B66]">
                    Daftar batch ({group.batches.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      addBatchToGroup(
                        group.id_obat,
                        group.nama_obat,
                        group.satuan
                      )
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#BBE2D8] bg-[#E6F5F1] px-2.5 text-xs font-semibold text-[#0A6258] hover:bg-[#D5EFE8] whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Tambah Batch</span>
                  </button>
                </div>

                <div className="divide-y divide-[#EAE2D6]">
                  {group.batches.map((b, idx) => {
                    const row = b as EditableRow;
                    const key = row.rowKey || getBatchRowKey(row, idx);
                    const isFefo =
                      group.fefoBatchKey === getBatchRowKey(row, idx) &&
                      !row.isNew;
                    const edVal = row.ed_keluar ?? row.jml_ed_keluar ?? 0;
                    const sisaVal = row.sisa ?? row.sisa_fisik ?? "";
                    const calc = hitungPakaiStok(
                      row.awal,
                      row.masuk,
                      edVal,
                      row.kembali,
                      sisaVal
                    );
                    const edStyle = getEdStyle(row.ed_level);
                    const isSaving = Boolean(savingKeys[key]);
                    const isSaved = Boolean(savedKeys[key]);
                    const rowSaveError = saveErrors[key];

                    return (
                      <div
                        key={key}
                        className={`box-border w-full max-w-full min-w-0 space-y-3 p-3 transition-colors lg:px-6 lg:py-4 ${
                          calc.isNegative
                            ? "bg-[#FFF1F2]"
                            : row.isNew
                              ? "bg-[#F4FBF9]"
                              : edStyle.rowTint || "bg-white"
                        }`}
                      >
                        {/* Baris label batch & badge */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-[#3D5550]">
                              Batch {idx + 1}
                              {row.no_batch ? ` · ${row.no_batch}` : ""}
                            </span>
                            {isFefo ? (
                              <span className="inline-flex items-center rounded bg-[#FCE8EF] px-1.5 py-0.5 text-[10px] font-bold text-[#9A2F58]">
                                Pakai dulu (FEFO)
                              </span>
                            ) : null}
                            {row.isNew ? (
                              <span className="inline-flex items-center rounded bg-[#E6F5F1] px-1.5 py-0.5 text-[10px] font-semibold text-[#0A6258]">
                                Batch baru
                              </span>
                            ) : null}
                            {row.tanggal_ed ? (
                              <EdBadge
                                level={row.ed_level}
                                sisaHari={row.ed_sisa_hari}
                                compact
                              />
                            ) : null}
                          </div>

                          {row.isNew ? (
                            <button
                              type="button"
                              onClick={() => removeDraftRow(key)}
                              disabled={isSaving}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#F5C2C7] bg-[#FFF5F5] px-2.5 text-xs font-semibold text-[#B4233D] hover:bg-[#FFE3E6]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Hapus Baris</span>
                            </button>
                          ) : null}
                        </div>

                        {/* 6 Textbox Berurutan Persis: Awal, Masuk, ED, Kembali, Pakai, Sisa */}
                        {/* HP: 2 kolom x 3 baris | Desktop: 6 kolom x 1 baris */}
                        <div className="box-border grid w-full max-w-full min-w-0 grid-cols-2 gap-2.5 lg:grid-cols-6 lg:gap-3">
                          {/* 1. Awal (editable, selalu tampil di HP & desktop) */}
                          <div className="min-w-0">
                            <label
                              htmlFor={`awal-${key}`}
                              className="mb-1 block text-xs font-bold text-[#3D5550]"
                            >
                              Awal
                            </label>
                            <input
                              id={`awal-${key}`}
                              type="number"
                              min="0"
                              inputMode="numeric"
                              value={row.awal}
                              onChange={(e) =>
                                updateField(key, "awal", e.target.value)
                              }
                              aria-label="Awal"
                              placeholder="0"
                              className="box-border h-12 w-full max-w-full min-w-0 rounded-xl border border-[#D8D0C2] bg-white px-3 text-right font-mono text-lg font-semibold text-[#162E2A] tabular-nums focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20 lg:h-11 lg:text-base"
                            />
                          </div>

                          {/* 2. Masuk */}
                          <div className="min-w-0">
                            <label
                              htmlFor={`masuk-${key}`}
                              className="mb-1 block text-xs font-bold text-[#3D5550]"
                            >
                              Masuk
                            </label>
                            <input
                              id={`masuk-${key}`}
                              type="number"
                              min="0"
                              inputMode="numeric"
                              value={row.masuk}
                              onChange={(e) =>
                                updateField(key, "masuk", e.target.value)
                              }
                              aria-label="Masuk"
                              placeholder="0"
                              className="box-border h-12 w-full max-w-full min-w-0 rounded-xl border border-[#D8D0C2] bg-white px-3 text-right font-mono text-lg font-semibold text-[#162E2A] tabular-nums focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20 lg:h-11 lg:text-base"
                            />
                          </div>

                          {/* 3. ED (jumlah ED/rusak, BUKAN tanggal) */}
                          <div className="min-w-0">
                            <label
                              htmlFor={`ed-${key}`}
                              className="mb-1 block text-xs font-bold text-[#3D5550]"
                            >
                              ED <span className="font-normal text-[#6B7E79]">(jml)</span>
                            </label>
                            <input
                              id={`ed-${key}`}
                              type="number"
                              min="0"
                              inputMode="numeric"
                              value={edVal}
                              onChange={(e) =>
                                updateField(key, "ed_keluar", e.target.value)
                              }
                              aria-label="ED (jumlah obat ED atau rusak)"
                              placeholder="0"
                              className="box-border h-12 w-full max-w-full min-w-0 rounded-xl border border-[#D8D0C2] bg-white px-3 text-right font-mono text-lg font-semibold text-[#162E2A] tabular-nums focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20 lg:h-11 lg:text-base"
                            />
                          </div>

                          {/* 4. Kembali */}
                          <div className="min-w-0">
                            <label
                              htmlFor={`kembali-${key}`}
                              className="mb-1 block text-xs font-bold text-[#3D5550]"
                            >
                              Kembali
                            </label>
                            <input
                              id={`kembali-${key}`}
                              type="number"
                              min="0"
                              inputMode="numeric"
                              value={row.kembali}
                              onChange={(e) =>
                                updateField(key, "kembali", e.target.value)
                              }
                              aria-label="Kembali"
                              placeholder="0"
                              className="box-border h-12 w-full max-w-full min-w-0 rounded-xl border border-[#D8D0C2] bg-white px-3 text-right font-mono text-lg font-semibold text-[#162E2A] tabular-nums focus:border-[#0D7A6E] focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20 lg:h-11 lg:text-base"
                            />
                          </div>

                          {/* 5. Pakai (otomatis, TIDAK bisa diinput) */}
                          <div className="min-w-0">
                            <label
                              htmlFor={`pakai-${key}`}
                              className={`mb-1 block text-xs font-bold ${
                                calc.isNegative ? "text-[#B4233D]" : "text-[#0A6258]"
                              }`}
                            >
                              Pakai <span className="font-normal text-[#6B7E79]">(auto)</span>
                            </label>
                            <input
                              id={`pakai-${key}`}
                              type="text"
                              readOnly
                              aria-readonly="true"
                              tabIndex={-1}
                              value={calc.value === null ? "" : String(calc.value)}
                              placeholder="—"
                              aria-label="Pakai (otomatis, tidak dapat diedit)"
                              className={`box-border h-12 w-full max-w-full min-w-0 cursor-not-allowed rounded-xl border px-3 text-right font-mono text-lg font-bold tabular-nums focus:outline-none lg:h-11 lg:text-base ${
                                calc.isNegative
                                  ? "border-[#C62839] bg-[#FFE4E6] text-[#B4233D]"
                                  : "border-[#BBE2D8] bg-[#EDF7F4] text-[#0A5A50]"
                              }`}
                            />
                          </div>

                          {/* 6. Sisa (hitung fisik di rak) */}
                          <div className="min-w-0">
                            <label
                              htmlFor={`sisa-${key}`}
                              className={`mb-1 block text-xs font-bold ${
                                calc.isNegative ? "text-[#B4233D]" : "text-[#0D7A6E]"
                              }`}
                            >
                              Sisa
                            </label>
                            <input
                              id={`sisa-${key}`}
                              type="number"
                              min="0"
                              inputMode="numeric"
                              value={sisaVal}
                              onChange={(e) =>
                                updateField(key, "sisa", e.target.value)
                              }
                              aria-label="Sisa fisik di rak"
                              placeholder="0"
                              className={`box-border h-12 w-full max-w-full min-w-0 rounded-xl border-2 bg-white px-3 text-right font-mono text-lg font-bold tabular-nums focus:outline-none focus:ring-2 lg:h-11 lg:text-base ${
                                calc.isNegative
                                  ? "border-[#C62839] text-[#B4233D] focus:ring-[#C62839]/25"
                                  : "border-[#0D7A6E] text-[#0D7A6E] focus:ring-[#0D7A6E]/20"
                              }`}
                            />
                          </div>
                        </div>

                        {/* Pesan peringatan bila Pakai negatif */}
                        {calc.isNegative ? (
                          <div
                            role="alert"
                            className="flex items-center gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFE4E6] px-3 py-2 text-xs font-bold text-[#B4233D] lg:text-sm"
                          >
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            <span>Sisa melebihi stok, periksa hitungan fisik</span>
                          </div>
                        ) : null}

                        {/* Pesan error asli dari backend bila simpan gagal */}
                        {rowSaveError && !calc.isNegative ? (
                          <div
                            role="alert"
                            className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3 py-2 text-xs font-semibold text-[#9E1C2B] lg:text-sm"
                          >
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>{rowSaveError}</span>
                          </div>
                        ) : null}

                        {/* Tanggal ED per batch, No. Batch, Keterangan, dan Tombol Simpan terpisah di bawah */}
                        <div className="box-border grid w-full max-w-full min-w-0 grid-cols-1 gap-2 border-t border-[#EFEAE0] pt-2.5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr_auto] lg:items-end lg:gap-3">
                          <div className="min-w-0">
                            <label className="mb-1 block text-[11px] font-semibold text-[#546B66]">
                              No. Batch
                            </label>
                            <input
                              type="text"
                              value={row.no_batch}
                              onChange={(e) =>
                                updateField(key, "no_batch", e.target.value)
                              }
                              placeholder="Contoh: B2601A"
                              aria-label="No. Batch"
                              className="box-border h-10 w-full max-w-full min-w-0 rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 font-mono text-xs font-medium text-[#162E2A] focus:border-[#0D7A6E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
                            />
                          </div>

                          <div className="min-w-0">
                            <label className="mb-1 block text-[11px] font-semibold text-[#546B66]">
                              Tanggal ED Batch
                            </label>
                            <input
                              type="date"
                              value={normalizeDateInput(row.tanggal_ed)}
                              onChange={(e) =>
                                updateField(key, "tanggal_ed", e.target.value)
                              }
                              aria-label="Tanggal ED Batch"
                              className="box-border h-10 w-full max-w-full min-w-0 rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-2.5 font-mono text-xs text-[#162E2A] focus:border-[#0D7A6E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
                            />
                          </div>

                          <div className="min-w-0 sm:col-span-2 lg:col-span-1">
                            <label className="mb-1 block text-[11px] font-semibold text-[#546B66]">
                              Keterangan
                            </label>
                            <input
                              type="text"
                              value={row.keterangan}
                              onChange={(e) =>
                                updateField(key, "keterangan", e.target.value)
                              }
                              placeholder="Catatan opsional..."
                              aria-label="Keterangan"
                              className="box-border h-10 w-full max-w-full min-w-0 rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-3 text-xs text-[#162E2A] focus:border-[#0D7A6E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D7A6E]/20"
                            />
                          </div>

                          <div className="sm:col-span-2 lg:col-span-1">
                            <button
                              type="button"
                              onClick={() => void handleSaveRow(row, group.key)}
                              disabled={isSaving || calc.isNegative}
                              className={`inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap lg:h-10 lg:w-auto lg:min-w-[120px] ${
                                isSaved
                                  ? "bg-[#0B6E4F] text-white"
                                  : row.dirty
                                    ? "bg-[#0D7A6E] text-white hover:bg-[#096259]"
                                    : "bg-[#0D7A6E] text-white hover:bg-[#096259] lg:border lg:border-[#0D7A6E] lg:bg-[#E6F5F1] lg:text-[#0A6258] lg:hover:bg-[#0D7A6E] lg:hover:text-white"
                              }`}
                            >
                              {isSaving ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : isSaved ? (
                                <Check className="h-4 w-4" />
                              ) : (
                                <Save className="h-4 w-4" />
                              )}
                              <span>
                                {isSaving
                                  ? "Menyimpan..."
                                  : isSaved
                                    ? "Tersimpan"
                                    : "Simpan"}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
            );
          })}
        </div>
      )}

      {/* Mode Laporan (selalu ada di DOM agar Cetak/PDF bekerja dari kedua mode) */}
      {!loading ? (
        <div className={viewMode === "laporan" ? "block" : "hidden print:block"}>
          <StokObatLaporan rows={rows} bulan={bulan} tahun={tahun} />
        </div>
      ) : null}

      {/* Tombol lengket bawah di HP khusus Mode Laporan */}
      {viewMode === "laporan" ? (
        <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-2 border-t border-[#E5DDD0] bg-white px-3 py-2.5 shadow-[0_-4px_16px_rgba(18,51,45,0.08)] lg:hidden print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={loading}
            className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#BBE2D8] bg-[#E6F5F1] px-3 text-xs font-bold text-[#0A6258] transition-colors hover:bg-[#D5EFE8] disabled:opacity-60 whitespace-nowrap"
          >
            <Printer className="h-4 w-4 shrink-0" />
            <span>Cetak Laporan</span>
          </button>

          <button
            type="button"
            onClick={() => void handleDownloadPdfClick()}
            disabled={loading || pdfBusy}
            className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#A83B64] px-3 text-xs font-bold text-white transition-colors hover:bg-[#8E2F53] disabled:opacity-60 whitespace-nowrap"
          >
            {pdfBusy ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <FileDown className="h-4 w-4 shrink-0" />
            )}
            <span>{pdfBusy ? "Membuat PDF..." : "Unduh PDF"}</span>
          </button>
        </div>
      ) : null}

      {/* Modals */}
      <TambahObatModal
        open={openTambahObat}
        onClose={() => setOpenTambahObat(false)}
        onSubmit={handleTambahObat}
      />

      <TambahObatDariMasterModal
        open={openObatDariMaster}
        availableMaster={availableMasterObat}
        bulan={bulan}
        tahun={tahun}
        onClose={() => setOpenObatDariMaster(false)}
        onSubmit={handleTambahObatDariMaster}
      />

      <BuatBulanModal
        open={openBuatBulan}
        currentBulan={bulan}
        currentTahun={tahun}
        onClose={() => setOpenBuatBulan(false)}
        onSubmit={handleBuatBulan}
      />

      <TambahBatchMasterModal
        open={openBatchMaster}
        masterList={masterList}
        onClose={() => setOpenBatchMaster(false)}
        onSelect={(obat) =>
          addBatchToGroup(obat.id_obat, obat.nama_obat, obat.satuan)
        }
      />
    </div>
  );
}
