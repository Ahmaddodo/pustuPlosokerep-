import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  History,
  Loader2,
  Save,
} from "lucide-react";
import {
  fetchSavedKunjunganApi,
  riwayatSasaranApi,
  simpanKunjunganApi,
} from "../../posyanduApi";
import type {
  KunjunganPosyandu,
  PosyanduAuthSession,
  SasaranPosyandu,
} from "../../posyanduTypes";
import { formatTanggalID } from "../../utils/format";
import {
  clearDraft,
  compactDetailPayload,
  compareDetailSections,
  extractLockedStatusLabel,
  extractRiwayatList,
  findLastPreviousTB,
  getDetailSectionKeys,
  getDraftKey,
  getKunjunganDetail,
  getKunjunganTanggal,
  isLingkarPerutBerisiko,
  isStatusConflictError,
  loadDraft,
  previewIMT,
  previewTD,
  saveDraft,
  tentukanJenisKunjungan,
  type PreviousTBInfo,
} from "../../utils/posyandu";
import {
  DetailJsonBadge,
  JenisBadge,
  KelompokBadge,
  LockedQueueActions,
  LockedQueueNotice,
} from "./PosyanduFormControls";
import { RiwayatPemeriksaanModal } from "./RiwayatPemeriksaanModal";

interface Meja2PengukuranProps {
  auth: PosyanduAuthSession;
  posyandu: number;
  tanggal: string;
  item: KunjunganPosyandu;
  sasaranMaster?: SasaranPosyandu | null;
  otherUserProcessingLabel?: string | null;
  lockedStatusMessage?: string | null;
  onKoreksiData?: (() => void) | null;
  onCancel: () => void;
  onSaved: (updated: KunjunganPosyandu) => void;
  onConflict?: () => void;
  onToast: (type: "success" | "error", text: string) => void;
  editMode?: boolean;
}

interface Meja2FormState {
  bb: string;
  tb: string;
  lingkar_perut: string;
  lila: string;
  sistol: string;
  diastol: string;
}

export function Meja2Pengukuran({
  auth,
  posyandu,
  tanggal,
  item,
  sasaranMaster,
  otherUserProcessingLabel,
  lockedStatusMessage,
  onKoreksiData,
  onCancel,
  onSaved,
  onConflict,
  onToast,
  editMode = false,
}: Meja2PengukuranProps) {
  const effectiveTanggal = editMode
    ? getKunjunganTanggal(item) || tanggal
    : tanggal;
  const draftKey = getDraftKey(posyandu, effectiveTanggal, 2, String(item.id_sasaran));

  const initialDraft = useMemo(
    () => (editMode ? null : loadDraft<Meja2FormState>(draftKey)),
    [draftKey, editMode]
  );
  const initialRiwayat = useMemo(() => extractRiwayatList(item), [item]);
  const initialLastTb = useMemo(
    () =>
      editMode ? null : findLastPreviousTB(item, initialRiwayat, effectiveTanggal),
    [editMode, item, initialRiwayat, effectiveTanggal]
  );

  const hadDraftTbRef = useRef<boolean>(
    Boolean(initialDraft && String(initialDraft.tb || "").trim() !== "")
  );
  const tbTouchedRef = useRef<boolean>(false);

  const [form, setForm] = useState<Meja2FormState>(() => {
    if (initialDraft) {
      return {
        bb: String(initialDraft.bb ?? ""),
        tb: String(initialDraft.tb ?? ""),
        lingkar_perut: String(initialDraft.lingkar_perut ?? ""),
        lila: String(initialDraft.lila ?? ""),
        sistol: String(initialDraft.sistol ?? ""),
        diastol: String(initialDraft.diastol ?? ""),
      };
    }
    const det = getKunjunganDetail(item);
    const peng = det.pengukuran || {};
    const existingTodayTb =
      item.tb !== undefined && item.tb !== null && String(item.tb).trim() !== ""
        ? String(item.tb).trim()
        : peng.tb !== undefined && peng.tb !== null && String(peng.tb).trim() !== ""
          ? String(peng.tb).trim()
          : "";
    return {
      bb: item.bb ? String(item.bb) : peng.bb ? String(peng.bb) : "",
      tb: existingTodayTb || initialLastTb?.tb || "",
      lingkar_perut: item.lingkar_perut
        ? String(item.lingkar_perut)
        : peng.lingkar_perut
          ? String(peng.lingkar_perut)
          : "",
      lila: item.lila ? String(item.lila) : peng.lila ? String(peng.lila) : "",
      sistol: item.sistol
        ? String(item.sistol)
        : peng.sistol
          ? String(peng.sistol)
          : "",
      diastol: item.diastol
        ? String(item.diastol)
        : peng.diastol
          ? String(peng.diastol)
          : "",
    };
  });

  const [inheritedTbInfo, setInheritedTbInfo] = useState<PreviousTBInfo | null>(
    () =>
      !editMode &&
      !hadDraftTbRef.current &&
      !(item.tb !== undefined && item.tb !== null && String(item.tb).trim() !== "")
        ? initialLastTb
        : null
  );

  const [saving, setSaving] = useState(false);
  const [hasConflict, setHasConflict] = useState(false);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saveDiag, setSaveDiag] = useState<{
    sentKeys: string[];
    serverKeys: string[] | null;
    missingKeys: string[] | null;
    readbackFailed: boolean;
  } | null>(null);
  const savingRef = useRef(false);
  const conflictNotifiedRef = useRef(false);

  const isLockedReadOnly =
    !editMode && (hasConflict || Boolean(lockedStatusMessage));
  const activeLockedMessage = isLockedReadOnly
    ? lockedStatusMessage ||
      conflictNotice ||
      "Status pasien sudah berubah atau sudah diproses meja lain"
    : null;

  const [showRiwayatModal, setShowRiwayatModal] = useState(false);
  const [riwayat, setRiwayat] = useState<KunjunganPosyandu[]>(() => initialRiwayat);
  const [riwayatLoaded, setRiwayatLoaded] = useState<boolean>(
    () => initialRiwayat.length > 0
  );
  const [loadingRiwayat, setLoadingRiwayat] = useState(false);
  const [riwayatError, setRiwayatError] = useState<string | null>(null);
  const fullRiwayatFetchedRef = useRef(false);

  useEffect(() => {
    if (editMode) return;
    if (isLockedReadOnly) {
      clearDraft(draftKey);
      return;
    }
    saveDraft(draftKey, form);
  }, [draftKey, editMode, isLockedReadOnly, form]);

  const imt = useMemo(() => previewIMT(form.bb, form.tb), [form.bb, form.tb]);
  const td = useMemo(() => previewTD(form.sistol, form.diastol), [form.sistol, form.diastol]);
  const lpRisk = useMemo(
    () => isLingkarPerutBerisiko(form.lingkar_perut, item.jenis_kelamin),
    [form.lingkar_perut, item.jenis_kelamin]
  );

  const pendingDetailPreview = useMemo(
    () =>
      compactDetailPayload({
        pengukuran: {
          bb: form.bb === "" ? "" : Number(form.bb),
          tb: form.tb === "" ? "" : Number(form.tb),
          lingkar_perut:
            form.lingkar_perut === "" ? "" : Number(form.lingkar_perut),
          lila: form.lila === "" ? "" : Number(form.lila),
          sistol: form.sistol === "" ? "" : Number(form.sistol),
          diastol: form.diastol === "" ? "" : Number(form.diastol),
          imt: imt.value,
          kategori_imt: imt.kategori !== "-" ? imt.kategori : "",
          label_td: td.label !== "-" ? td.label : "",
        },
      }),
    [form, imt.value, imt.kategori, td.label]
  );
  const pendingDetailKeys = useMemo(
    () => getDetailSectionKeys(pendingDetailPreview),
    [pendingDetailPreview]
  );

  useEffect(() => {
    let cancelled = false;
    setLoadingRiwayat(true);
    setRiwayatError(null);
    riwayatSasaranApi(auth, String(item.id_sasaran))
      .then((rows) => {
        if (cancelled) return;
        fullRiwayatFetchedRef.current = true;
        setRiwayat(rows);
        setRiwayatLoaded(true);
        if (!editMode) {
          const lastTb = findLastPreviousTB(item, rows, effectiveTanggal);
          if (lastTb && !tbTouchedRef.current && !hadDraftTbRef.current) {
            const hasTodayTb =
              item.tb !== undefined && item.tb !== null && String(item.tb).trim() !== "";
            if (!hasTodayTb) {
              setForm((prev) =>
                prev.tb.trim() === "" ? { ...prev, tb: lastTb.tb } : prev
              );
              setInheritedTbInfo(lastTb);
            }
          }
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setRiwayatLoaded(true);
        setRiwayatError(
          err instanceof Error ? err.message : "Gagal memuat riwayat pemeriksaan."
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingRiwayat(false);
      });
    return () => {
      cancelled = true;
    };
  }, [auth, editMode, item, effectiveTanggal]);

  const openRiwayatModal = () => {
    setShowRiwayatModal(true);
    if (!fullRiwayatFetchedRef.current && !loadingRiwayat) {
      setLoadingRiwayat(true);
      setRiwayatError(null);
      riwayatSasaranApi(auth, String(item.id_sasaran))
        .then((rows) => {
          fullRiwayatFetchedRef.current = true;
          setRiwayat(rows);
          setRiwayatLoaded(true);
        })
        .catch((err) => {
          setRiwayatError(
            err instanceof Error ? err.message : "Gagal memuat riwayat pemeriksaan."
          );
        })
        .finally(() => {
          setLoadingRiwayat(false);
        });
    }
  };

  const jenisKunjungan: "Baru" | "Lama" = useMemo(() => {
    if (editMode) {
      return String(item.jenis_kunjungan || "").trim().toLowerCase() === "lama"
        ? "Lama"
        : "Baru";
    }
    if (riwayatLoaded || riwayat.length > 0) {
      return tentukanJenisKunjungan(item, riwayat, effectiveTanggal);
    }
    return String(item.jenis_kunjungan || "").trim().toLowerCase() === "lama"
      ? "Lama"
      : "Baru";
  }, [editMode, item, riwayat, riwayatLoaded, effectiveTanggal]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (savingRef.current || isLockedReadOnly) return;
    setErrorMsg(null);

    const bbNum = Number(form.bb);
    const tbNum = Number(form.tb);
    const lpNum = Number(form.lingkar_perut);
    const lilaNum = Number(form.lila);
    const sistolNum = Number(form.sistol);
    const diastolNum = Number(form.diastol);

    if (form.bb.trim() === "" || !Number.isFinite(bbNum) || bbNum <= 0) {
      setErrorMsg("Berat badan wajib diisi.");
      return;
    }
    if (form.tb.trim() === "" || !Number.isFinite(tbNum) || tbNum <= 0) {
      setErrorMsg("Tinggi badan wajib diisi.");
      return;
    }
    if (form.lingkar_perut.trim() === "" || !Number.isFinite(lpNum) || lpNum <= 0) {
      setErrorMsg("Lingkar perut wajib diisi.");
      return;
    }
    if (form.lila.trim() === "" || !Number.isFinite(lilaNum) || lilaNum <= 0) {
      setErrorMsg("LiLA wajib diisi.");
      return;
    }
    if (
      form.sistol.trim() === "" ||
      form.diastol.trim() === "" ||
      !Number.isFinite(sistolNum) ||
      !Number.isFinite(diastolNum) ||
      sistolNum <= 0 ||
      diastolNum <= 0
    ) {
      setErrorMsg("Tekanan darah (sistol & diastol) wajib diisi.");
      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      const nextDetail = compactDetailPayload({
        pengukuran: {
          bb: form.bb === "" ? "" : Number(form.bb),
          tb: form.tb === "" ? "" : Number(form.tb),
          lingkar_perut:
            form.lingkar_perut === "" ? "" : Number(form.lingkar_perut),
          lila: form.lila === "" ? "" : Number(form.lila),
          sistol: form.sistol === "" ? "" : Number(form.sistol),
          diastol: form.diastol === "" ? "" : Number(form.diastol),
          imt: imt.value,
          kategori_imt: imt.kategori !== "-" ? imt.kategori : "",
          label_td: td.label !== "-" ? td.label : "",
        },
      });

      const actorName = auth.nama || auth.username;
      const payload: Record<string, unknown> = {
        meja: 2,
        ...(editMode
          ? {
              koreksi: true,
              ...(item.id_kunjungan ? { id_kunjungan: item.id_kunjungan } : {}),
              dikoreksi_oleh: actorName,
              diubah_oleh: actorName,
              status: "selesai",
            }
          : {}),
        id_sasaran: item.id_sasaran,
        tanggal: effectiveTanggal,
        posyandu,
        jenis_kunjungan: jenisKunjungan,
        bb: form.bb === "" ? "" : Number(form.bb),
        tb: form.tb === "" ? "" : Number(form.tb),
        lingkar_perut: form.lingkar_perut === "" ? "" : Number(form.lingkar_perut),
        lila: form.lila === "" ? "" : Number(form.lila),
        sistol: form.sistol === "" ? "" : Number(form.sistol),
        diastol: form.diastol === "" ? "" : Number(form.diastol),
        detail: nextDetail,
        detail_json: JSON.stringify(nextDetail),
      };

      const res = await simpanKunjunganApi(auth, payload);
      if (!editMode) {
        clearDraft(draftKey);
      }

      let serverRow: KunjunganPosyandu | null = null;
      let readbackFailed = false;
      try {
        serverRow = await fetchSavedKunjunganApi(auth, {
          posyandu,
          tanggal: effectiveTanggal,
          id_sasaran: String(item.id_sasaran),
          id_kunjungan: String(res?.id_kunjungan || item.id_kunjungan || ""),
        });
      } catch {
        readbackFailed = true;
      }

      const sourceForDetail = serverRow ?? res;
      const serverDetail = getKunjunganDetail(sourceForDetail);
      const serverDetailJson =
        typeof sourceForDetail?.detail_json === "string"
          ? sourceForDetail.detail_json
          : JSON.stringify(serverDetail);
      const diag = compareDetailSections(nextDetail, serverDetail);
      setSaveDiag({
        sentKeys: diag.sentKeys,
        serverKeys: diag.serverKeys,
        missingKeys: diag.missingKeys,
        readbackFailed,
      });

      const updated: KunjunganPosyandu = {
        ...item,
        ...res,
        ...(serverRow || {}),
        ...(editMode
          ? {
              ...(item.id_kunjungan ? { id_kunjungan: item.id_kunjungan } : {}),
              status: "selesai",
              dikoreksi_oleh: String(serverRow?.dikoreksi_oleh || res?.dikoreksi_oleh || actorName),
              diubah_oleh: String(serverRow?.diubah_oleh || res?.diubah_oleh || actorName),
              diubah_pada: String(serverRow?.diubah_pada || res?.diubah_pada || new Date().toISOString()),
            }
          : {}),
        id_sasaran: item.id_sasaran,
        tanggal: effectiveTanggal,
        posyandu,
        jenis_kunjungan: jenisKunjungan,
        riwayat_sasaran: riwayat,
        bb: (serverRow?.bb ?? payload.bb) as number | string,
        tb: (serverRow?.tb ?? payload.tb) as number | string,
        lingkar_perut: (serverRow?.lingkar_perut ?? payload.lingkar_perut) as number | string,
        lila: (serverRow?.lila ?? payload.lila) as number | string,
        sistol: (serverRow?.sistol ?? payload.sistol) as number | string,
        diastol: (serverRow?.diastol ?? payload.diastol) as number | string,
        detail: serverDetail,
        detail_json: serverDetailJson,
      };

      onSaved(updated);
      const sentStr = diag.sentKeys.join(", ") || "kosong";
      const srvStr = diag.serverKeys.join(", ") || "kosong";
      if (diag.hasMismatch) {
        onToast(
          "error",
          `Tersimpan, tetapi bagian detail_json hilang di server: ${diag.missingKeys.join(", ")}. Terkirim: ${sentStr} · Server: ${srvStr}.`
        );
      } else {
        onToast(
          "success",
          editMode
            ? `Koreksi data ${item.nama || "sasaran"} tersimpan (Status tetap Selesai). detail_json server: ${srvStr}.`
            : `Pengukuran ${item.nama || "sasaran"} tersimpan. Lanjut ke Meja 4. (detail_json server: ${srvStr})`
        );
      }
    } catch (err) {
      if (isStatusConflictError(err)) {
        clearDraft(draftKey);
        const lockedLabel = extractLockedStatusLabel(err);
        setHasConflict(true);
        setConflictNotice(lockedLabel);
        setErrorMsg(null);
        if (!conflictNotifiedRef.current) {
          conflictNotifiedRef.current = true;
          onToast(
            "error",
            `${lockedLabel}. Form diubah menjadi hanya-baca dan draft dihentikan.`
          );
        }
        onConflict?.();
      } else {
        const msg =
          err instanceof Error ? err.message : "Gagal menyimpan pengukuran Meja 2.";
        setErrorMsg(msg);
        onToast("error", msg);
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <>
    <form onSubmit={handleSubmit} noValidate className="box-border w-full max-w-full space-y-[14px] sm:space-y-3">
      {/* Header sasaran */}
      <div className="rounded-2xl border border-[#E5DDD0] bg-white p-[14px] sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="mb-2.5 inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-[#D8D0C2] bg-[#FAF7F2] px-3.5 text-[15px] font-semibold text-[#3D5550] hover:bg-[#F0EAE0] disabled:opacity-60 sm:mb-2 sm:h-11 sm:min-h-0 sm:px-3 sm:text-xs"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{editMode ? "Kembali ke Selesai" : "Kembali ke Antrian"}</span>
          </button>
          <button
            type="button"
            onClick={openRiwayatModal}
            className="mb-2.5 inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-[#CBE5DF] bg-[#F2FBF8] px-3.5 text-[15px] font-bold text-[#0D6B5F] transition-colors hover:bg-[#E6F5F1] sm:mb-2 sm:h-11 sm:min-h-0 sm:px-3 sm:text-xs"
          >
            <History className="h-4 w-4 shrink-0" />
            <span>Riwayat Pemeriksaan</span>
          </button>
        </div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="text-[17px] font-bold leading-snug text-[#12332D] break-words sm:text-lg">
                {item.nama || item.id_sasaran}
              </h2>
              <JenisBadge jenis={jenisKunjungan} />
              <KelompokBadge kelompok={item.kelompok} />
            </div>
            <p className="mt-0.5 text-[13px] text-[#546B66] sm:text-xs">
              Meja 2 · Pengukuran Fisik &amp; Tekanan Darah ·{" "}
              {isLockedReadOnly
                ? "Hanya-baca"
                : editMode
                  ? "Mode Koreksi Data"
                  : "Draft tersimpan otomatis"}
            </p>
          </div>
        </div>
        <p className="mt-2.5 rounded-xl border border-[#E6EFEA] bg-[#F5FBF9] px-3 py-2 text-[13px] leading-snug text-[#3D5550] sm:mt-2 sm:text-[11px]">
          Meja 2 hanya menandai nilai tinggi dengan warna merah. Keputusan rujuk dilakukan di Meja 4.
          Laboratorium (GDS, Kolesterol, Asam Urat) diisi di Meja 4.
        </p>
      </div>

      {activeLockedMessage ? (
        <LockedQueueNotice
          message={activeLockedMessage}
          onKoreksiData={onKoreksiData}
          onCloseToQueue={onCancel}
        />
      ) : otherUserProcessingLabel ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[#F3D892] bg-[#FEF9EC] px-3.5 py-2.5 text-[13px] font-medium text-[#9A6200] sm:text-sm"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B7791F]" />
          <span className="break-words">
            Perhatian: {otherUserProcessingLabel}. Pastikan tidak mengisi pasien yang sama secara bersamaan.
          </span>
        </div>
      ) : null}

      {errorMsg && !isLockedReadOnly ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3.5 py-2.5 text-[13px] font-medium text-[#9E1C2B] sm:text-sm"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C62839]" />
          <span className="break-words">{errorMsg}</span>
        </div>
      ) : null}

      <fieldset
        disabled={isLockedReadOnly}
        className="min-w-0 space-y-[14px] border-0 p-0 disabled:opacity-75 sm:space-y-3"
      >

      {/* Form Pengukuran */}
      <div className="rounded-2xl border border-[#E5DDD0] bg-white p-[14px] sm:p-4">
        <div className="grid grid-cols-2 gap-[10px] sm:gap-3">
          <div className="min-w-0">
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              Berat Badan (kg)
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={form.bb}
              onChange={(e) => setForm({ ...form, bb: e.target.value })}
              placeholder="Contoh: 58.5"
              className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-[14px] py-[12px] font-mono text-[16px] font-bold text-[#12332D] focus:border-[#0F766E] focus:bg-white focus:outline-none sm:h-12 sm:px-3 sm:py-0 sm:text-base"
            />
          </div>

          <div className="min-w-0">
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              Tinggi Badan (cm)
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={form.tb}
              onChange={(e) => {
                tbTouchedRef.current = true;
                setForm({ ...form, tb: e.target.value });
              }}
              placeholder="Contoh: 160"
              className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-[#FCFBF8] px-[14px] py-[12px] font-mono text-[16px] font-bold text-[#12332D] focus:border-[#0F766E] focus:bg-white focus:outline-none sm:h-12 sm:px-3 sm:py-0 sm:text-base"
            />
            {inheritedTbInfo ? (
              <p className="mt-1 text-[13px] leading-snug text-[#546B66] sm:text-[11px]">
                {inheritedTbInfo.tanggal
                  ? `TB dari kunjungan ${formatTanggalID(inheritedTbInfo.tanggal)}, ubah bila diukur ulang`
                  : `TB dari kunjungan terakhir (${inheritedTbInfo.tb} cm), ubah bila diukur ulang`}
              </p>
            ) : null}
          </div>
        </div>

        {/* Live IMT Preview */}
        <div
          className={`mt-[14px] flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 sm:mt-3 ${
            imt.isTinggi
              ? "border-[#F5C2C7] bg-[#FFF5F5] text-[#9E1C2B]"
              : imt.isKurus
                ? "border-[#F3D892] bg-[#FEF6E0] text-[#9A6200]"
                : "border-[#CBE5DF] bg-[#F2FBF8] text-[#0D6B5F]"
          }`}
        >
          <span className="text-[14px] font-semibold sm:text-xs">IMT (otomatis)</span>
          <span className="font-mono text-[15px] font-bold sm:text-sm">
            {imt.value !== null ? `${imt.value} · ${imt.kategori}` : "-"}
          </span>
        </div>

        <div className="mt-[14px] grid grid-cols-2 gap-[10px] sm:mt-3 sm:gap-3">
          <div className="min-w-0">
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              Lingkar Perut (cm)
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={form.lingkar_perut}
              onChange={(e) =>
                setForm({ ...form, lingkar_perut: e.target.value })
              }
              placeholder="cm"
              className={`box-border h-[52px] w-full max-w-full rounded-xl border px-[14px] py-[12px] font-mono text-[16px] font-bold focus:outline-none sm:h-12 sm:px-3 sm:py-0 sm:text-base ${
                lpRisk
                  ? "border-[#C62839] bg-[#FFF5F5] text-[#9E1C2B]"
                  : "border-[#D8D0C2] bg-[#FCFBF8] text-[#12332D] focus:border-[#0F766E] focus:bg-white"
              }`}
            />
            {lpRisk ? (
              <p className="mt-1 text-[13px] font-bold text-[#B4233D] sm:text-[10px]">
                Lingkar perut berisiko
              </p>
            ) : null}
          </div>

          <div className="min-w-0">
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              LiLA (cm)
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={form.lila}
              onChange={(e) => setForm({ ...form, lila: e.target.value })}
              placeholder="cm"
              className={`box-border h-[52px] w-full max-w-full rounded-xl border px-[14px] py-[12px] font-mono text-[16px] font-bold focus:outline-none sm:h-12 sm:px-3 sm:py-0 sm:text-base ${
                form.lila !== "" && Number(form.lila) > 0 && Number(form.lila) < 21
                  ? "border-[#C62839] bg-[#FFF5F5] text-[#9E1C2B]"
                  : "border-[#D8D0C2] bg-[#FCFBF8] text-[#12332D] focus:border-[#0F766E] focus:bg-white"
              }`}
            />
            {form.lila !== "" && Number(form.lila) > 0 && Number(form.lila) < 21 ? (
              <p className="mt-1 text-[13px] font-bold text-[#B4233D] sm:text-[10px]">
                LiLA &lt; 21 cm
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-[14px] grid grid-cols-2 gap-[10px] sm:mt-3 sm:gap-3">
          <div className="min-w-0">
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              TD Sistol (mmHg)
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={form.sistol}
              onChange={(e) => setForm({ ...form, sistol: e.target.value })}
              placeholder="Contoh: 120"
              className={`box-border h-[52px] w-full max-w-full rounded-xl border px-[14px] py-[12px] font-mono text-[16px] font-bold focus:outline-none sm:h-12 sm:px-3 sm:py-0 sm:text-base ${
                td.isTinggi
                  ? "border-[#C62839] bg-[#FFF5F5] text-[#9E1C2B]"
                  : "border-[#D8D0C2] bg-[#FCFBF8] text-[#12332D] focus:border-[#0F766E] focus:bg-white"
              }`}
            />
          </div>

          <div className="min-w-0">
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              TD Diastol (mmHg)
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={form.diastol}
              onChange={(e) => setForm({ ...form, diastol: e.target.value })}
              placeholder="Contoh: 80"
              className={`box-border h-[52px] w-full max-w-full rounded-xl border px-[14px] py-[12px] font-mono text-[16px] font-bold focus:outline-none sm:h-12 sm:px-3 sm:py-0 sm:text-base ${
                td.isTinggi
                  ? "border-[#C62839] bg-[#FFF5F5] text-[#9E1C2B]"
                  : "border-[#D8D0C2] bg-[#FCFBF8] text-[#12332D] focus:border-[#0F766E] focus:bg-white"
              }`}
            />
          </div>
        </div>

        {/* Live TD Preview */}
        <div
          className={`mt-[14px] flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 sm:mt-3 ${
            td.isTinggi
              ? "border-[#F5C2C7] bg-[#FFF5F5] text-[#9E1C2B]"
              : "border-[#CBE5DF] bg-[#F2FBF8] text-[#0D6B5F]"
          }`}
        >
          <span className="text-[14px] font-semibold sm:text-xs">Status Tekanan Darah</span>
          <span className="text-[15px] font-bold sm:text-sm">
            {form.sistol && form.diastol
              ? `${form.sistol}/${form.diastol} · ${td.label}`
              : "-"}
          </span>
        </div>
      </div>

      </fieldset>

      {isLockedReadOnly ? (
        <LockedQueueActions
          onKoreksiData={onKoreksiData}
          onCloseToQueue={onCancel}
        />
      ) : (
        <div className="space-y-1.5">
          <button
            type="submit"
            disabled={saving}
            className="flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-[16px] font-bold text-white transition-colors hover:bg-[#0B5D56] disabled:opacity-60 sm:h-12 sm:text-sm"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                <span>
                  {editMode
                    ? "Simpan Koreksi"
                    : "Simpan Pengukuran & Lanjut Meja 4"}
                </span>
              </>
            )}
          </button>
          <DetailJsonBadge
            pendingKeys={saveDiag?.sentKeys ?? pendingDetailKeys}
            serverVerifiedKeys={saveDiag?.serverKeys}
            missingKeys={saveDiag?.missingKeys}
            readbackFailed={saveDiag?.readbackFailed}
          />
        </div>
      )}
    </form>

    <RiwayatPemeriksaanModal
      open={showRiwayatModal}
      onClose={() => setShowRiwayatModal(false)}
      item={item}
      sasaranMaster={sasaranMaster}
      tanggal={tanggal}
      riwayat={riwayat}
      loading={loadingRiwayat}
      errorMsg={riwayatError}
    />
    </>
  );
}
