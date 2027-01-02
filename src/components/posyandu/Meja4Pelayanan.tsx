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
  AksData,
  KunjunganPosyandu,
  NormalGangguan,
  PosyanduAuthSession,
  PumaData,
  SasaranPosyandu,
  SkilasData,
  TbcData,
  YaTidak,
} from "../../posyanduTypes";
import {
  AKS_ITEMS,
  clearDraft,
  compactDetailPayload,
  compareDetailSections,
  extractLockedStatusLabel,
  extractRiwayatList,
  FAKTOR_RISIKO_OPTIONS,
  getDetailSectionKeys,
  getDraftKey,
  getKunjunganDetail,
  getKunjunganTanggal,
  isExplicitRujukValue,
  isItemRujuk,
  isStatusConflictError,
  isYaValue,
  loadDraft,
  parseStringList,
  previewAsamUrat,
  previewGDS,
  previewKolesterol,
  previewSkorAKS,
  previewSkorPUMA,
  previewSkorSKILAS,
  previewSkorTBC,
  saveDraft,
  SKILAS_ITEMS,
  tentukanJenisKunjungan,
  toYaTidak,
} from "../../utils/posyandu";
import { Meja3Ringkasan } from "./Meja3Ringkasan";
import { Meja4RiwayatPanels } from "./Meja4RiwayatPanels";
import {
  AccordionSection,
  DetailJsonBadge,
  JenisBadge,
  KelompokBadge,
  LockedQueueActions,
  LockedQueueNotice,
  NormalGangguanToggle,
  YaTidakToggle,
} from "./PosyanduFormControls";
import { RiwayatPemeriksaanModal } from "./RiwayatPemeriksaanModal";

interface Meja4PelayananProps {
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

interface Meja4FormState {
  // Laboratorium di Meja 4
  gds: string;
  kolesterol: string;
  asam_urat: string;
  // Baru: kontrasepsi, faktor risiko, indera, PUMA, TBC, SKILAS, AKS
  kontrasepsi: YaTidak;
  jenis_kontrasepsi: string;
  faktor_risiko_pilihan: string[];
  faktor_risiko_teks: string;
  mata_kanan: NormalGangguan;
  mata_kiri: NormalGangguan;
  telinga_kanan: NormalGangguan;
  telinga_kiri: NormalGangguan;
  puma: PumaData;
  tbc: TbcData;
  skilas: SkilasData;
  aks: AksData;
  // Diagnosis hasil pemeriksaan (wajib di Meja 4)
  diagnosis_meja4: string;
  // Konsultasi & rujuk manual (khususnya Lama, juga tersedia di Baru)
  keluhan: string;
  penilaian: string;
  hasil_konsultasi: string;
  rujuk_manual: YaTidak;
  alasan_rujuk_manual: string;
}

const DIAGNOSIS_QUICK_OPTIONS = [
  "Normal",
  "Hipertensi",
  "Diabetes Melitus",
  "Obesitas",
  "Kurus",
  "Anemia",
  "Suspek TB",
  "Hiperkolesterol",
  "Asam Urat Tinggi",
] as const;

const EMPTY_SKILAS: SkilasData = {
  orientasi_waktu_tempat: "",
  ulang_3_kata: "",
  tes_berdiri_kursi: "",
  bb_berkurang_3kg: "",
  hilang_nafsu_makan: "",
  lila_kurang_21: "",
  masalah_mata: "",
  tes_melihat: "",
  tes_bisik: "",
  perasaan_sedih: "",
  sedikit_minat: "",
};

const EMPTY_AKS: AksData = {
  bab: "",
  bak: "",
  membersihkan_diri: "",
  wc: "",
  makan: "",
  bergerak: "",
  berjalan: "",
  berpakaian: "",
  tangga: "",
  mandi: "",
};

export function Meja4Pelayanan({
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
}: Meja4PelayananProps) {
  const effectiveTanggal = editMode
    ? getKunjunganTanggal(item) || tanggal
    : tanggal;
  const umur = Number(item.umur);
  const umurValid = Number.isFinite(umur) ? umur : null;
  const isLansia =
    String(item.kelompok || "").toLowerCase() === "lansia" ||
    (umurValid !== null && umurValid >= 60);

  const [riwayat, setRiwayat] = useState<KunjunganPosyandu[]>(() =>
    extractRiwayatList(item)
  );
  const [riwayatLoaded, setRiwayatLoaded] = useState<boolean>(
    () => extractRiwayatList(item).length > 0
  );
  const [loadingRiwayat, setLoadingRiwayat] = useState(false);
  const [riwayatError, setRiwayatError] = useState<string | null>(null);
  const [showRiwayatModal, setShowRiwayatModal] = useState(false);
  const fullRiwayatFetchedRef = useRef(false);

  // Muat riwayat lengkap via action riwayat_sasaran (fallback list_kunjungan)
  useEffect(() => {
    let cancelled = false;
    setLoadingRiwayat(true);
    setRiwayatError(null);
    riwayatSasaranApi(auth, String(item.id_sasaran))
      .then((rows) => {
        if (!cancelled) {
          fullRiwayatFetchedRef.current = true;
          setRiwayat(rows);
          setRiwayatLoaded(true);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRiwayatLoaded(true);
          setRiwayatError(
            err instanceof Error ? err.message : "Gagal memuat riwayat pemeriksaan."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingRiwayat(false);
      });
    return () => {
      cancelled = true;
    };
  }, [auth, item]);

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
  const isLama = jenisKunjungan === "Lama";
  const showPuma = !isLama && umurValid !== null && umurValid >= 40 && isYaValue(item.merokok);

  const draftKey = getDraftKey(posyandu, effectiveTanggal, 4, String(item.id_sasaran));

  const [form, setForm] = useState<Meja4FormState>(() => {
    const saved = editMode ? null : loadDraft<Meja4FormState>(draftKey);
    if (saved) {
      const savedRujuk = isExplicitRujukValue(saved.rujuk_manual) ? "Ya" : "Tidak";
      return {
        ...saved,
        diagnosis_meja4: String(saved.diagnosis_meja4 ?? item.diagnosis_meja4 ?? ""),
        rujuk_manual: savedRujuk,
        alasan_rujuk_manual:
          savedRujuk === "Ya" ? String(saved.alasan_rujuk_manual || "") : "",
      };
    }
    const det = getKunjunganDetail(item);
    const detLab = det.lab || {};
    const detPtm = det.ptm || {};
    const detIndera = det.mata_telinga || {};
    const detKonsul = det.konsultasi || {};

    // Restore kontrasepsi + jenis (termasuk kompatibilitas format lama "Ya (Suntik)")
    const rawKontrStr = String(detPtm.kontrasepsi ?? item.kontrasepsi ?? "").trim();
    const kontrMatch = /^ya\s*\(([^)]+)\)$/i.exec(rawKontrStr);
    const restoredKontrasepsi: YaTidak = kontrMatch
      ? "Ya"
      : toYaTidak(rawKontrStr);
    const restoredJenisKontrasepsi = String(
      detPtm.jenis_kontrasepsi ||
        item.jenis_kontrasepsi ||
        (kontrMatch ? kontrMatch[1].trim() : "")
    );

    const hasSavedFaktorArray = Array.isArray(detPtm.faktor_risiko_pilihan);
    const restoredFaktorPilihan = hasSavedFaktorArray
      ? (detPtm.faktor_risiko_pilihan as string[])
      : parseStringList(detPtm.faktor_risiko ?? item.faktor_risiko).filter((f) =>
          (FAKTOR_RISIKO_OPTIONS as readonly string[]).includes(f)
        );
    const restoredFaktorTeks =
      typeof detPtm.faktor_risiko_teks === "string"
        ? detPtm.faktor_risiko_teks
        : typeof (detPtm.faktor_risiko ?? item.faktor_risiko) === "string"
          ? parseStringList(detPtm.faktor_risiko ?? item.faktor_risiko)
              .filter(
                (f) => !(FAKTOR_RISIKO_OPTIONS as readonly string[]).includes(f)
              )
              .join(", ")
          : "";

    const initialRujuk =
      isItemRujuk(item) || isExplicitRujukValue(detKonsul.rujuk_manual)
        ? "Ya"
        : "Tidak";
    return {
      gds:
        item.gds !== undefined && item.gds !== null && item.gds !== ""
          ? String(item.gds)
          : detLab.gds !== undefined && detLab.gds !== null && detLab.gds !== ""
            ? String(detLab.gds)
            : "",
      kolesterol:
        item.kolesterol !== undefined &&
        item.kolesterol !== null &&
        item.kolesterol !== ""
          ? String(item.kolesterol)
          : detLab.kolesterol !== undefined &&
              detLab.kolesterol !== null &&
              detLab.kolesterol !== ""
            ? String(detLab.kolesterol)
            : "",
      asam_urat:
        item.asam_urat !== undefined &&
        item.asam_urat !== null &&
        item.asam_urat !== ""
          ? String(item.asam_urat)
          : detLab.asam_urat !== undefined &&
              detLab.asam_urat !== null &&
              detLab.asam_urat !== ""
            ? String(detLab.asam_urat)
            : "",
      kontrasepsi: restoredKontrasepsi,
      jenis_kontrasepsi: restoredJenisKontrasepsi,
      faktor_risiko_pilihan: restoredFaktorPilihan,
      faktor_risiko_teks: restoredFaktorTeks,
      mata_kanan:
        (detIndera.mata_kanan as NormalGangguan) ||
        (item.mata_kanan as NormalGangguan) ||
        "",
      mata_kiri:
        (detIndera.mata_kiri as NormalGangguan) ||
        (item.mata_kiri as NormalGangguan) ||
        "",
      telinga_kanan:
        (detIndera.telinga_kanan as NormalGangguan) ||
        (item.telinga_kanan as NormalGangguan) ||
        "",
      telinga_kiri:
        (detIndera.telinga_kiri as NormalGangguan) ||
        (item.telinga_kiri as NormalGangguan) ||
        "",
      puma: {
        rokok: (det.puma?.rokok as PumaData["rokok"]) || "",
        napas_pendek: toYaTidak(det.puma?.napas_pendek),
        dahak: toYaTidak(det.puma?.dahak),
        batuk: toYaTidak(det.puma?.batuk),
        spirometri: toYaTidak(det.puma?.spirometri),
      },
      tbc: {
        batuk: toYaTidak(det.tbc?.batuk),
        demam: toYaTidak(det.tbc?.demam),
        bb_turun: toYaTidak(det.tbc?.bb_turun),
        kontak_erat: toYaTidak(det.tbc?.kontak_erat),
      },
      skilas: {
        ...EMPTY_SKILAS,
        ...(det.skilas as Partial<SkilasData>),
      },
      aks: {
        ...EMPTY_AKS,
        ...(det.aks as Partial<AksData>),
      },
      diagnosis_meja4: String(
        item.diagnosis_meja4 ?? detKonsul.diagnosis_meja4 ?? ""
      ),
      keluhan: String(item.keluhan || detKonsul.keluhan || ""),
      penilaian: String(item.penilaian || detKonsul.penilaian || ""),
      hasil_konsultasi: String(
        item.hasil_konsultasi || detKonsul.hasil_konsultasi || ""
      ),
      rujuk_manual: initialRujuk,
      alasan_rujuk_manual:
        initialRujuk === "Ya"
          ? String(
              item.alasan_rujuk_manual ||
                item.alasan_rujuk ||
                detKonsul.alasan_rujuk_manual ||
                ""
            )
          : "",
    };
  });

  const [saving, setSaving] = useState(false);
  const [hasConflict, setHasConflict] = useState(false);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [diagnosisError, setDiagnosisError] = useState<string | null>(null);
  const [konsultasiOpen, setKonsultasiOpen] = useState<boolean>(isLama);
  const [saveDiag, setSaveDiag] = useState<{
    sentKeys: string[];
    serverKeys: string[] | null;
    missingKeys: string[] | null;
    readbackFailed: boolean;
  } | null>(null);
  const savingRef = useRef(false);
  const conflictNotifiedRef = useRef(false);
  const diagnosisInputRef = useRef<HTMLInputElement>(null);
  const pendingFocusDiagnosisRef = useRef(false);

  const isLockedReadOnly =
    !editMode && (hasConflict || Boolean(lockedStatusMessage));
  const activeLockedMessage = isLockedReadOnly
    ? lockedStatusMessage ||
      conflictNotice ||
      "Status pasien sudah berubah atau sudah diproses meja lain"
    : null;

  useEffect(() => {
    if (isLama) setKonsultasiOpen(true);
  }, [isLama]);

  useEffect(() => {
    if (konsultasiOpen && pendingFocusDiagnosisRef.current) {
      pendingFocusDiagnosisRef.current = false;
      diagnosisInputRef.current?.focus();
      diagnosisInputRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [konsultasiOpen]);

  useEffect(() => {
    if (editMode) return;
    if (isLockedReadOnly) {
      clearDraft(draftKey);
      return;
    }
    saveDraft(draftKey, form);
  }, [draftKey, editMode, isLockedReadOnly, form]);

  const gdsPrev = useMemo(() => previewGDS(form.gds), [form.gds]);
  const kolPrev = useMemo(() => previewKolesterol(form.kolesterol), [form.kolesterol]);
  const auPrev = useMemo(
    () => previewAsamUrat(form.asam_urat, item.jenis_kelamin),
    [form.asam_urat, item.jenis_kelamin]
  );
  const pumaPrev = useMemo(
    () => previewSkorPUMA(form.puma, umurValid, item.jenis_kelamin),
    [form.puma, umurValid, item.jenis_kelamin]
  );
  const tbcPrev = useMemo(() => previewSkorTBC(form.tbc), [form.tbc]);
  const skilasPrev = useMemo(() => previewSkorSKILAS(form.skilas), [form.skilas]);
  const aksPrev = useMemo(() => previewSkorAKS(form.aks), [form.aks]);

  const buildMeja4Detail = () => {
    const existingDetail = getKunjunganDetail(item);
    const faktorGabung = [
      ...form.faktor_risiko_pilihan,
      ...(form.faktor_risiko_teks.trim() ? [form.faktor_risiko_teks.trim()] : []),
    ].join(", ");
    const isRujukManual = form.rujuk_manual === "Ya";
    const alasanFinal = isRujukManual ? form.alasan_rujuk_manual.trim() : "";

    const hasFaktor = (opt: string) => form.faktor_risiko_pilihan.includes(opt);
    const masterMerokok = toYaTidak(sasaranMaster?.merokok ?? item.merokok);
    const masterGula = toYaTidak(sasaranMaster?.tinggi_gula);
    const masterGaram = toYaTidak(sasaranMaster?.tinggi_garam);
    const masterLemak = toYaTidak(sasaranMaster?.tinggi_lemak);

    const merokokVal: YaTidak = !isLama
      ? hasFaktor("Merokok / Paparan Asap") || masterMerokok === "Ya"
        ? "Ya"
        : "Tidak"
      : masterMerokok;
    const aktivitasFisikKurangVal: YaTidak = !isLama
      ? hasFaktor("Kurang Aktivitas Fisik")
        ? "Ya"
        : "Tidak"
      : toYaTidak(
          item.aktivitas_fisik_kurang ??
            existingDetail.ptm?.aktivitas_fisik_kurang
        );
    const buahSayurKurangVal: YaTidak = !isLama
      ? hasFaktor("Kurang Sayur & Buah")
        ? "Ya"
        : "Tidak"
      : toYaTidak(
          item.buah_sayur_kurang ?? existingDetail.ptm?.buah_sayur_kurang
        );
    const konsumsiGulaTinggiVal: YaTidak = !isLama
      ? hasFaktor("Tinggi Gula") || masterGula === "Ya"
        ? "Ya"
        : "Tidak"
      : toYaTidak(
          item.konsumsi_gula_tinggi ??
            existingDetail.ptm?.konsumsi_gula_tinggi
        ) || masterGula;
    const konsumsiGaramTinggiVal: YaTidak = !isLama
      ? hasFaktor("Tinggi Garam") || masterGaram === "Ya"
        ? "Ya"
        : "Tidak"
      : toYaTidak(
          item.konsumsi_garam_tinggi ??
            existingDetail.ptm?.konsumsi_garam_tinggi
        ) || masterGaram;
    const konsumsiLemakTinggiVal: YaTidak = !isLama
      ? hasFaktor("Tinggi Lemak") || masterLemak === "Ya"
        ? "Ya"
        : "Tidak"
      : toYaTidak(
          item.konsumsi_lemak_tinggi ??
            existingDetail.ptm?.konsumsi_lemak_tinggi
        ) || masterLemak;

    const labPayload = {
      gds: form.gds === "" ? "" : Number(form.gds),
      kolesterol: form.kolesterol === "" ? "" : Number(form.kolesterol),
      asam_urat: form.asam_urat === "" ? "" : Number(form.asam_urat),
    };
    const konsultasiPayload = {
      keluhan: form.keluhan.trim(),
      penilaian: form.penilaian.trim(),
      hasil_konsultasi: form.hasil_konsultasi.trim(),
      diagnosis_meja4: form.diagnosis_meja4.trim(),
      rujuk_manual: (isRujukManual ? "Ya" : "Tidak") as YaTidak,
      alasan_rujuk_manual: alasanFinal,
    };

    const nextDetail = compactDetailPayload({
      lab: labPayload,
      konsultasi: konsultasiPayload,
      ...(!isLama
        ? {
            ptm: {
              kontrasepsi: form.kontrasepsi,
              jenis_kontrasepsi:
                form.kontrasepsi === "Ya" ? form.jenis_kontrasepsi.trim() : "",
              faktor_risiko_pilihan: form.faktor_risiko_pilihan,
              faktor_risiko_teks: form.faktor_risiko_teks.trim(),
              faktor_risiko: faktorGabung,
              merokok: merokokVal,
              aktivitas_fisik_kurang: aktivitasFisikKurangVal,
              buah_sayur_kurang: buahSayurKurangVal,
              konsumsi_gula_tinggi: konsumsiGulaTinggiVal,
              konsumsi_garam_tinggi: konsumsiGaramTinggiVal,
              konsumsi_lemak_tinggi: konsumsiLemakTinggiVal,
            },
            mata_telinga: {
              mata_kanan: form.mata_kanan,
              mata_kiri: form.mata_kiri,
              telinga_kanan: form.telinga_kanan,
              telinga_kiri: form.telinga_kiri,
            },
            puma: form.puma,
            tbc: form.tbc,
            ...(isLansia ? { skilas: form.skilas, aks: form.aks } : {}),
          }
        : {}),
    });

    return {
      nextDetail,
      faktorGabung,
      isRujukManual,
      alasanFinal,
      labPayload,
      merokokVal,
      aktivitasFisikKurangVal,
      buahSayurKurangVal,
      konsumsiGulaTinggiVal,
      konsumsiGaramTinggiVal,
      konsumsiLemakTinggiVal,
    };
  };

  const pendingDetailKeys = useMemo(
    () => getDetailSectionKeys(buildMeja4Detail().nextDetail),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form, isLama, isLansia, showPuma, item, sasaranMaster]
  );

  const toggleFaktor = (label: string) => {
    setForm((prev) => ({
      ...prev,
      faktor_risiko_pilihan: prev.faktor_risiko_pilihan.includes(label)
        ? prev.faktor_risiko_pilihan.filter((x) => x !== label)
        : [...prev.faktor_risiko_pilihan, label],
    }));
  };

  const selectedDiagnosisTokens = useMemo(
    () =>
      form.diagnosis_meja4
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    [form.diagnosis_meja4]
  );

  const handleToggleDiagnosisChip = (option: string) => {
    setDiagnosisError(null);
    setForm((prev) => {
      const tokens = prev.diagnosis_meja4
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const lowerOpt = option.toLowerCase();
      const existsIdx = tokens.findIndex((t) => t.toLowerCase() === lowerOpt);
      let nextTokens: string[];
      if (existsIdx >= 0) {
        nextTokens = tokens.filter((_, idx) => idx !== existsIdx);
      } else if (lowerOpt === "normal") {
        nextTokens = ["Normal"];
      } else {
        nextTokens = [
          ...tokens.filter((t) => t.toLowerCase() !== "normal"),
          option,
        ];
      }
      return { ...prev, diagnosis_meja4: nextTokens.join(", ") };
    });
  };

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (savingRef.current || isLockedReadOnly) return;
    setErrorMsg(null);
    setDiagnosisError(null);

    if (!form.diagnosis_meja4.trim()) {
      const msg = "Diagnosis hasil pemeriksaan wajib diisi.";
      setDiagnosisError(msg);
      setErrorMsg(msg);
      if (!konsultasiOpen) {
        pendingFocusDiagnosisRef.current = true;
        setKonsultasiOpen(true);
      } else {
        diagnosisInputRef.current?.focus();
        diagnosisInputRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }
      return;
    }

    if (form.rujuk_manual === "Ya" && !form.alasan_rujuk_manual.trim()) {
      setErrorMsg("Isi alasan rujuk manual terlebih dahulu.");
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      const {
        nextDetail,
        faktorGabung,
        isRujukManual,
        alasanFinal,
        labPayload,
        merokokVal,
        aktivitasFisikKurangVal,
        buahSayurKurangVal,
        konsumsiGulaTinggiVal,
        konsumsiGaramTinggiVal,
        konsumsiLemakTinggiVal,
      } = buildMeja4Detail();

      const actorName = auth.nama || auth.username;
      const payload: Record<string, unknown> = {
        meja: 4,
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
        // Laboratorium
        gds: labPayload.gds,
        kolesterol: labPayload.kolesterol,
        asam_urat: labPayload.asam_urat,
        // Diagnosis & konsultasi & rujuk manual (eksplisit)
        diagnosis_meja4: form.diagnosis_meja4.trim(),
        keluhan: form.keluhan.trim(),
        penilaian: form.penilaian.trim(),
        hasil_konsultasi: form.hasil_konsultasi.trim(),
        rujuk: isRujukManual,
        alasan_rujuk: alasanFinal,
        rujuk_manual: isRujukManual ? "Ya" : "Tidak",
        alasan_rujuk_manual: alasanFinal,
        // Kolom laporan faktor risiko Dewasa/Lansia
        merokok: merokokVal,
        aktivitas_fisik_kurang: aktivitasFisikKurangVal,
        buah_sayur_kurang: buahSayurKurangVal,
        konsumsi_gula_tinggi: konsumsiGulaTinggiVal,
        konsumsi_garam_tinggi: konsumsiGaramTinggiVal,
        konsumsi_lemak_tinggi: konsumsiLemakTinggiVal,
        // Simpan seluruh jawaban kuesioner Meja 4 yang terisi (tanpa objek kosong & tanpa menimpa pengukuran Meja 2)
        detail: nextDetail,
        detail_json: JSON.stringify(nextDetail),
      };

      if (!isLama) {
        payload.kontrasepsi =
          form.kontrasepsi === "Ya" && form.jenis_kontrasepsi.trim()
            ? `Ya (${form.jenis_kontrasepsi.trim()})`
            : form.kontrasepsi;
        payload.faktor_risiko = faktorGabung;
        payload.mata_kanan = form.mata_kanan;
        payload.mata_kiri = form.mata_kiri;
        payload.telinga_kanan = form.telinga_kanan;
        payload.telinga_kiri = form.telinga_kiri;
      }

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
        gds: (serverRow?.gds ?? labPayload.gds) as number | string,
        kolesterol: (serverRow?.kolesterol ?? labPayload.kolesterol) as number | string,
        asam_urat: (serverRow?.asam_urat ?? labPayload.asam_urat) as number | string,
        diagnosis_meja4: String(serverRow?.diagnosis_meja4 ?? payload.diagnosis_meja4),
        keluhan: String(serverRow?.keluhan ?? payload.keluhan),
        penilaian: String(serverRow?.penilaian ?? payload.penilaian),
        hasil_konsultasi: String(serverRow?.hasil_konsultasi ?? payload.hasil_konsultasi),
        rujuk: serverRow?.rujuk ?? isRujukManual,
        alasan_rujuk: String(serverRow?.alasan_rujuk ?? alasanFinal),
        rujuk_manual: (serverRow?.rujuk_manual ?? (isRujukManual ? "Ya" : "Tidak")) as YaTidak,
        alasan_rujuk_manual: String(serverRow?.alasan_rujuk_manual ?? alasanFinal),
        merokok: (serverRow?.merokok ?? merokokVal) as YaTidak,
        aktivitas_fisik_kurang: (serverRow?.aktivitas_fisik_kurang ?? aktivitasFisikKurangVal) as YaTidak,
        buah_sayur_kurang: (serverRow?.buah_sayur_kurang ?? buahSayurKurangVal) as YaTidak,
        konsumsi_gula_tinggi: (serverRow?.konsumsi_gula_tinggi ?? konsumsiGulaTinggiVal) as YaTidak,
        konsumsi_garam_tinggi: (serverRow?.konsumsi_garam_tinggi ?? konsumsiGaramTinggiVal) as YaTidak,
        konsumsi_lemak_tinggi: (serverRow?.konsumsi_lemak_tinggi ?? konsumsiLemakTinggiVal) as YaTidak,
        detail: serverDetail,
        detail_json: serverDetailJson,
        ...(!isLama
          ? {
              kontrasepsi: String(serverRow?.kontrasepsi ?? payload.kontrasepsi),
              faktor_risiko: String(serverRow?.faktor_risiko ?? payload.faktor_risiko),
              mata_kanan: (serverRow?.mata_kanan ?? payload.mata_kanan) as NormalGangguan,
              mata_kiri: (serverRow?.mata_kiri ?? payload.mata_kiri) as NormalGangguan,
              telinga_kanan: (serverRow?.telinga_kanan ?? payload.telinga_kanan) as NormalGangguan,
              telinga_kiri: (serverRow?.telinga_kiri ?? payload.telinga_kiri) as NormalGangguan,
            }
          : {}),
        riwayat_sasaran: serverRow?.riwayat_sasaran ?? res?.riwayat_sasaran ?? riwayat,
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
            : `Pelayanan Meja 4 ${item.nama || "sasaran"} tersimpan. Lanjut ke Meja 5. (detail_json server: ${srvStr})`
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
          err instanceof Error ? err.message : "Gagal menyimpan data Meja 4.";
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
    <form onSubmit={handleSubmit} className="box-border w-full max-w-full space-y-[14px] sm:space-y-3">
      {/* Header */}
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
        <div className="flex flex-wrap items-center gap-1.5">
          <h2 className="text-[17px] font-bold leading-snug text-[#12332D] sm:text-lg break-words">
            {item.nama || item.id_sasaran}
          </h2>
          <JenisBadge jenis={jenisKunjungan} />
          <KelompokBadge kelompok={item.kelompok} />
        </div>
        <p className="mt-1 text-[13px] text-[#546B66] sm:mt-0.5 sm:text-xs">
          Meja 4 ·{" "}
          {isLama
            ? "Kunjungan Lama (Penilaian aktif, lab opsional, konsultasi & keputusan rujuk — PUMA/TBC/SKILAS/AKS tidak diulang)"
            : "Kunjungan Baru (Skrining lengkap tahunan, lab & keputusan rujuk)"}
        </p>
      </div>

      {/* Panel baca-saja: Profil Penyakit & Riwayat Pemeriksaan Sebelumnya */}
      <Meja4RiwayatPanels
        item={item}
        sasaranMaster={sasaranMaster}
        tanggal={effectiveTanggal}
        riwayat={riwayat}
        loading={loadingRiwayat}
        errorMsg={riwayatError}
      />

      {/* Meja 3 otomatis: ringkasan + riwayat */}
      <Meja3Ringkasan
        item={item}
        riwayatOverride={riwayat}
        loadingRiwayat={loadingRiwayat}
      />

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

      {/* Laboratorium (selalu di Meja 4; opsional untuk kunjungan Lama) */}
      <AccordionSection
        title="Laboratorium"
        subtitle={
          isLama
            ? "Opsional bila ingin periksa hari ini"
            : "Gula darah sewaktu, kolesterol total, asam urat"
        }
        defaultOpen
      >
        <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-3 sm:gap-3">
          <div className="min-w-0">
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              Gula Darah Sewaktu (mg/dL)
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={form.gds}
              onChange={(e) => setForm({ ...form, gds: e.target.value })}
              placeholder="Contoh: 110"
              className={`box-border h-[52px] w-full max-w-full rounded-xl border px-[14px] py-[12px] font-mono text-[16px] font-bold focus:outline-none sm:h-12 sm:px-3 sm:py-0 sm:text-base ${
                gdsPrev.isTinggi
                  ? "border-[#C62839] bg-[#FFF5F5] text-[#9E1C2B]"
                  : "border-[#D8D0C2] bg-[#FCFBF8] text-[#12332D] focus:border-[#0F766E] focus:bg-white"
              }`}
            />
            {form.gds ? (
              <p
                className={`mt-1.5 text-[13px] font-bold sm:mt-1 sm:text-[11px] ${
                  gdsPrev.isTinggi ? "text-[#B4233D]" : "text-[#0D6B5F]"
                }`}
              >
                {gdsPrev.label}
              </p>
            ) : null}
          </div>

          <div className="min-w-0">
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              Kolesterol Total (mg/dL)
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={form.kolesterol}
              onChange={(e) => setForm({ ...form, kolesterol: e.target.value })}
              placeholder="Contoh: 185"
              className={`box-border h-[52px] w-full max-w-full rounded-xl border px-[14px] py-[12px] font-mono text-[16px] font-bold focus:outline-none sm:h-12 sm:px-3 sm:py-0 sm:text-base ${
                kolPrev.isTinggi
                  ? "border-[#C62839] bg-[#FFF5F5] text-[#9E1C2B]"
                  : "border-[#D8D0C2] bg-[#FCFBF8] text-[#12332D] focus:border-[#0F766E] focus:bg-white"
              }`}
            />
            {form.kolesterol ? (
              <p
                className={`mt-1.5 text-[13px] font-bold sm:mt-1 sm:text-[11px] ${
                  kolPrev.isTinggi ? "text-[#B4233D]" : "text-[#0D6B5F]"
                }`}
              >
                {kolPrev.label}
              </p>
            ) : null}
          </div>

          <div className="min-w-0">
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              Asam Urat (mg/dL)
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={form.asam_urat}
              onChange={(e) => setForm({ ...form, asam_urat: e.target.value })}
              placeholder="Contoh: 5.5"
              className={`box-border h-[52px] w-full max-w-full rounded-xl border px-[14px] py-[12px] font-mono text-[16px] font-bold focus:outline-none sm:h-12 sm:px-3 sm:py-0 sm:text-base ${
                auPrev.isTinggi
                  ? "border-[#C62839] bg-[#FFF5F5] text-[#9E1C2B]"
                  : "border-[#D8D0C2] bg-[#FCFBF8] text-[#12332D] focus:border-[#0F766E] focus:bg-white"
              }`}
            />
            {form.asam_urat ? (
              <p
                className={`mt-1.5 text-[13px] font-bold sm:mt-1 sm:text-[11px] ${
                  auPrev.isTinggi ? "text-[#B4233D]" : "text-[#0D6B5F]"
                }`}
              >
                {auPrev.label}
              </p>
            ) : null}
          </div>
        </div>
      </AccordionSection>

      {/* BAGIAN KHUSUS KUNJUNGAN BARU */}
      {!isLama ? (
        <>
          <AccordionSection title="Kontrasepsi & Faktor Risiko PTM">
            <div className="space-y-[14px] sm:space-y-3">
              <YaTidakToggle
                label="Sedang menggunakan kontrasepsi / KB?"
                value={form.kontrasepsi}
                onChange={(v) => setForm({ ...form, kontrasepsi: v })}
              />
              {form.kontrasepsi === "Ya" ? (
                <div>
                  <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
                    Jenis Kontrasepsi
                  </label>
                  <input
                    type="text"
                    value={form.jenis_kontrasepsi}
                    onChange={(e) =>
                      setForm({ ...form, jenis_kontrasepsi: e.target.value })
                    }
                    placeholder="Contoh: Suntik, Pil, IUD, Implan"
                    className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
                  />
                </div>
              ) : null}

              <div>
                <p className="mb-[6px] text-[15px] font-medium text-[#1E3B36] sm:mb-2 sm:text-xs sm:font-bold">
                  Wawancara Faktor Risiko PTM
                </p>
                <div className="grid grid-cols-1 gap-[10px] sm:grid-cols-2 sm:gap-1.5">
                  {FAKTOR_RISIKO_OPTIONS.map((opt) => {
                    const checked = form.faktor_risiko_pilihan.includes(opt);
                    return (
                      <label
                        key={opt}
                        className={`flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[15px] font-medium sm:min-h-11 sm:gap-2 sm:px-3 sm:py-2 sm:text-xs ${
                          checked
                            ? "border-[#0F766E] bg-[#E6F5F1] text-[#0A6258]"
                            : "border-[#D8D0C2] bg-white text-[#3D5550]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFaktor(opt)}
                          className="h-5 w-5 shrink-0 accent-[#0F766E] sm:h-4 sm:w-4"
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={form.faktor_risiko_teks}
                  onChange={(e) =>
                    setForm({ ...form, faktor_risiko_teks: e.target.value })
                  }
                  placeholder="Catatan faktor risiko lainnya (opsional)"
                  className="mt-[10px] box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:mt-2 sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
                />
              </div>
            </div>
          </AccordionSection>

          <AccordionSection title="Tes Indera (Mata & Telinga)">
            <div className="space-y-[10px] sm:space-y-2">
              <NormalGangguanToggle
                label="Tes hitung jari mata kanan"
                value={form.mata_kanan}
                onChange={(v) => setForm({ ...form, mata_kanan: v })}
              />
              <NormalGangguanToggle
                label="Tes hitung jari mata kiri"
                value={form.mata_kiri}
                onChange={(v) => setForm({ ...form, mata_kiri: v })}
              />
              <NormalGangguanToggle
                label="Tes berbisik telinga kanan"
                value={form.telinga_kanan}
                onChange={(v) => setForm({ ...form, telinga_kanan: v })}
              />
              <NormalGangguanToggle
                label="Tes berbisik telinga kiri"
                value={form.telinga_kiri}
                onChange={(v) => setForm({ ...form, telinga_kiri: v })}
              />
            </div>
          </AccordionSection>

          {showPuma ? (
            <AccordionSection
              title="Skrining PUMA (PPOK)"
              subtitle="Khusus umur ≥40 tahun & merokok"
              badge={
                <span
                  className={`rounded-md px-2 py-0.5 text-[13px] font-bold sm:text-[11px] ${
                    pumaPrev.rujuk
                      ? "bg-[#FDECEE] text-[#B4233D]"
                      : "bg-[#E7F5F1] text-[#0D6B5F]"
                  }`}
                >
                  Skor {pumaPrev.skor} {pumaPrev.rujuk ? "· Rujuk" : ""}
                </span>
              }
            >
              <div className="space-y-[10px] sm:space-y-2">
                <div className="rounded-xl border border-[#ECE4D8] bg-[#FCFBF8] p-3 sm:p-2.5">
                  <p className="mb-[6px] text-[15px] font-medium text-[#162E2A] sm:mb-2 sm:text-xs sm:font-semibold">
                    Bungkus rokok per tahun
                  </p>
                  <div className="grid grid-cols-3 gap-[8px] sm:gap-1.5">
                    {(
                      [
                        { v: "0", l: "Tidak / <20 (0)" },
                        { v: "1", l: "20–30 (1)" },
                        { v: "2", l: ">30 (2)" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.v}
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            puma: { ...form.puma, rokok: opt.v },
                          })
                        }
                        className={`min-h-[48px] rounded-xl border px-1.5 py-2 text-[13px] font-bold leading-tight sm:min-h-11 sm:px-2 sm:py-1.5 sm:text-[11px] ${
                          form.puma.rokok === opt.v
                            ? "border-[#0F766E] bg-[#0F766E] text-white"
                            : "border-[#D8D0C2] bg-white text-[#3D5550]"
                        }`}
                      >
                        {opt.l}
                      </button>
                    ))}
                  </div>
                </div>
                <YaTidakToggle
                  label="Sering merasa napas pendek?"
                  value={form.puma.napas_pendek}
                  onChange={(v) =>
                    setForm({
                      ...form,
                      puma: { ...form.puma, napas_pendek: v },
                    })
                  }
                  warnWhenYa
                />
                <YaTidakToggle
                  label="Ada dahak saat tidak flu?"
                  value={form.puma.dahak}
                  onChange={(v) =>
                    setForm({ ...form, puma: { ...form.puma, dahak: v } })
                  }
                  warnWhenYa
                />
                <YaTidakToggle
                  label="Sering batuk saat tidak flu?"
                  value={form.puma.batuk}
                  onChange={(v) =>
                    setForm({ ...form, puma: { ...form.puma, batuk: v } })
                  }
                  warnWhenYa
                />
                <YaTidakToggle
                  label="Pernah diminta tes spirometri?"
                  value={form.puma.spirometri}
                  onChange={(v) =>
                    setForm({
                      ...form,
                      puma: { ...form.puma, spirometri: v },
                    })
                  }
                  warnWhenYa
                />
                {pumaPrev.rujuk ? (
                  <p className="flex items-center gap-1.5 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3 py-2 text-[13px] font-bold text-[#9E1C2B] sm:text-xs">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>Skor PUMA &gt; 6: Tandai rujuk.</span>
                  </p>
                ) : null}
              </div>
            </AccordionSection>
          ) : null}

          <AccordionSection
            title="Skrining Gejala TBC"
            subtitle="≥2 jawaban Ya ditandai rujuk"
            badge={
              <span
                className={`rounded-md px-2 py-0.5 text-[13px] font-bold sm:text-[11px] ${
                  tbcPrev.rujuk
                    ? "bg-[#FDECEE] text-[#B4233D]"
                    : "bg-[#E7F5F1] text-[#0D6B5F]"
                }`}
              >
                {tbcPrev.skor}/4 Ya {tbcPrev.rujuk ? "· Rujuk" : ""}
              </span>
            }
          >
            <div className="space-y-[10px] sm:space-y-2">
              <YaTidakToggle
                label="Batuk terus menerus"
                value={form.tbc.batuk}
                onChange={(v) => setForm({ ...form, tbc: { ...form.tbc, batuk: v } })}
                warnWhenYa
              />
              <YaTidakToggle
                label="Demam ≥ 2 minggu"
                value={form.tbc.demam}
                onChange={(v) => setForm({ ...form, tbc: { ...form.tbc, demam: v } })}
                warnWhenYa
              />
              <YaTidakToggle
                label="BB tidak naik / turun dalam 2 bulan"
                value={form.tbc.bb_turun}
                onChange={(v) =>
                  setForm({ ...form, tbc: { ...form.tbc, bb_turun: v } })
                }
                warnWhenYa
              />
              <YaTidakToggle
                label="Kontak erat pasien TBC"
                value={form.tbc.kontak_erat}
                onChange={(v) =>
                  setForm({ ...form, tbc: { ...form.tbc, kontak_erat: v } })
                }
                warnWhenYa
              />
            </div>
          </AccordionSection>

          {isLansia ? (
            <>
              <AccordionSection
                title="SKILAS (Khusus Lansia)"
                subtitle="1 jawaban Ya ditandai rujuk"
                badge={
                  <span
                    className={`rounded-md px-2 py-0.5 text-[13px] font-bold sm:text-[11px] ${
                      skilasPrev.rujuk
                        ? "bg-[#FDECEE] text-[#B4233D]"
                        : "bg-[#E7F5F1] text-[#0D6B5F]"
                    }`}
                  >
                    {skilasPrev.skor} Ya {skilasPrev.rujuk ? "· Rujuk" : ""}
                  </span>
                }
              >
                <div className="space-y-[10px] sm:space-y-2">
                  {SKILAS_ITEMS.map((sk) => (
                    <YaTidakToggle
                      key={sk.key}
                      label={sk.label}
                      value={form.skilas[sk.key]}
                      onChange={(v) =>
                        setForm({
                          ...form,
                          skilas: { ...form.skilas, [sk.key]: v },
                        })
                      }
                      warnWhenYa
                    />
                  ))}
                </div>
              </AccordionSection>

              <AccordionSection
                title="AKS / Kemandirian Lansia"
                subtitle="10 aktivitas harian sesuai kartu bantu"
                badge={
                  aksPrev.filledCount > 0 ? (
                    <span
                      className={`rounded-md px-2 py-0.5 text-[13px] font-bold sm:text-[11px] ${
                        aksPrev.isTidakMandiri
                          ? "bg-[#FEF6E0] text-[#9A6200]"
                          : "bg-[#E7F5F1] text-[#0D6B5F]"
                      }`}
                    >
                      Skor {aksPrev.skor} · {aksPrev.tingkat}
                    </span>
                  ) : null
                }
              >
                <div className="space-y-[14px] sm:space-y-2.5">
                  {AKS_ITEMS.map((it) => (
                    <div
                      key={it.key}
                      className="rounded-xl border border-[#ECE4D8] bg-[#FCFBF8] p-3 sm:p-2.5"
                    >
                      <label className="mb-[6px] block text-[15px] font-medium text-[#162E2A] sm:mb-1.5 sm:text-xs sm:font-semibold">
                        {it.label}
                      </label>
                      <select
                        value={form.aks[it.key]}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            aks: { ...form.aks, [it.key]: e.target.value },
                          })
                        }
                        className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] font-medium text-[#12332D] focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
                      >
                        <option value="">Pilih skor...</option>
                        {it.options.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </AccordionSection>
            </>
          ) : null}
        </>
      ) : null}

      {/* Konsultasi Keluhan & Keputusan Rujuk (aktif di Lama & tersedia di Baru) */}
      <AccordionSection
        title="Konsultasi Keluhan & Keputusan Rujuk"
        subtitle="Rujukan ditetapkan hanya di Meja 4"
        open={konsultasiOpen}
        onOpenChange={setKonsultasiOpen}
      >
        <div className="space-y-[14px] sm:space-y-3">
          <div>
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              Keluhan Pasien
            </label>
            <textarea
              rows={2}
              value={form.keluhan}
              onChange={(e) => setForm({ ...form, keluhan: e.target.value })}
              placeholder="Contoh: Pusing, pegal, batuk, atau tidak ada keluhan"
              className="box-border min-h-[88px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:min-h-0 sm:px-3 sm:py-2 sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              Penilaian Petugas
            </label>
            <textarea
              rows={2}
              value={form.penilaian}
              onChange={(e) => setForm({ ...form, penilaian: e.target.value })}
              placeholder="Penilaian kondisi kesehatan hari ini"
              className="box-border min-h-[88px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:min-h-0 sm:px-3 sm:py-2 sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              Hasil Konsultasi / Tindak Lanjut
            </label>
            <textarea
              rows={2}
              value={form.hasil_konsultasi}
              onChange={(e) =>
                setForm({ ...form, hasil_konsultasi: e.target.value })
              }
              placeholder="Rencana terapi, anjuran kontrol, atau edukasi khusus"
              className="box-border min-h-[88px] w-full max-w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-[12px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:min-h-0 sm:px-3 sm:py-2 sm:text-sm"
            />
          </div>

          {/* Diagnosis Hasil Pemeriksaan (wajib diisi sebelum lanjut Meja 5) */}
          <div className="border-t border-[#EFEAE0] pt-[14px] sm:pt-3">
            <label
              htmlFor="diagnosis-meja4-input"
              className="mb-[6px] block text-[15px] font-bold text-[#12332D] sm:mb-1.5 sm:text-sm"
            >
              Diagnosis Hasil Pemeriksaan <span className="text-[#C62839]">*</span>
            </label>
            <input
              id="diagnosis-meja4-input"
              ref={diagnosisInputRef}
              type="text"
              value={form.diagnosis_meja4}
              onChange={(e) => {
                if (diagnosisError) setDiagnosisError(null);
                setForm({ ...form, diagnosis_meja4: e.target.value });
              }}
              placeholder="Contoh: Hipertensi, Obesitas (pisah koma bila lebih dari satu)"
              aria-invalid={Boolean(diagnosisError)}
              className={`box-border h-[52px] w-full max-w-full rounded-xl border px-[14px] py-[12px] text-[16px] font-medium focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm ${
                diagnosisError
                  ? "border-[#C62839] bg-[#FFF5F5] text-[#9E1C2B] focus:border-[#C62839]"
                  : "border-[#D8D0C2] bg-[#FCFBF8] text-[#12332D] focus:border-[#0F766E] focus:bg-white"
              }`}
            />
            {diagnosisError ? (
              <p role="alert" className="mt-1.5 text-[13px] font-semibold text-[#C62839] sm:text-xs">
                {diagnosisError}
              </p>
            ) : null}

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {DIAGNOSIS_QUICK_OPTIONS.map((option) => {
                const active = selectedDiagnosisTokens.some(
                  (t) => t.toLowerCase() === option.toLowerCase()
                );
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => handleToggleDiagnosisChip(option)}
                    className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-[13px] font-bold transition-colors sm:min-h-8 sm:px-2.5 sm:py-1 sm:text-xs ${
                      active
                        ? "border-[#0F766E] bg-[#0F766E] text-white"
                        : "border-[#CBE5DF] bg-[#F5FBF9] text-[#0D6B5F] hover:bg-[#E6F5F1]"
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[12px] text-[#546B66] sm:text-[11px]">
              Klik pilihan cepat untuk menambah/menggabungkan diagnosis, atau ketik langsung diagnosis lain dipisah koma.
            </p>
          </div>

          <YaTidakToggle
            label="Rujuk Manual ke Pustu / Puskesmas?"
            value={form.rujuk_manual}
            onChange={(v) =>
              setForm((prev) => ({
                ...prev,
                rujuk_manual: v,
                alasan_rujuk_manual: v === "Ya" ? prev.alasan_rujuk_manual : "",
              }))
            }
            warnWhenYa
          />

          {form.rujuk_manual === "Ya" ? (
            <div>
              <label className="mb-[6px] block text-[15px] font-medium text-[#9E1C2B] sm:mb-1 sm:text-xs sm:font-semibold">
                Alasan Rujuk Manual *
              </label>
              <input
                type="text"
                required
                value={form.alasan_rujuk_manual}
                onChange={(e) =>
                  setForm({ ...form, alasan_rujuk_manual: e.target.value })
                }
                placeholder="Tuliskan alasan rujukan..."
                className="box-border h-[52px] w-full max-w-full rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-[14px] py-[12px] text-[16px] text-[#9E1C2B] focus:border-[#C62839] focus:outline-none sm:h-11 sm:px-3 sm:py-0 sm:text-sm"
              />
            </div>
          ) : null}
        </div>
      </AccordionSection>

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
                    : "Simpan Meja 4 & Lanjut Meja 5"}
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
