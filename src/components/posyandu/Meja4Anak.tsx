import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Loader2,
  Save,
} from "lucide-react";
import {
  fetchSavedKunjunganApi,
  listImunisasiAnakApi,
  listKunjunganApi,
  simpanImunisasiAnakApi,
  simpanKunjunganApi,
} from "../../posyanduApi";
import type {
  ImunisasiAnakRecord,
  KunjunganPosyandu,
  PosyanduAuthSession,
  SasaranPosyandu,
  YaTidak,
} from "../../posyanduTypes";
import {
  clearDraft,
  compactDetailPayload,
  compareDetailSections,
  extractLockedStatusLabel,
  extractRiwayatList,
  getDetailSectionKeys,
  getDraftKey,
  getKunjunganDetail,
  getKunjunganTanggal,
  isStatusConflictError,
  loadDraft,
  saveDraft,
  tentukanJenisKunjungan,
  toYaTidak,
} from "../../utils/posyandu";
import {
  bandingkanBeratSebelumnya,
  evaluasiGiziAnak,
  formatUmurLabel,
  getDefaultPosisiUkur,
  getKlasterFromDates,
  getVitaminARekomendasi,
  giziToneClasses,
  hitungUmurBulan,
  type KpspHasil,
} from "../../utils/whoAnak";
import { ImunisasiAnakTable } from "./ImunisasiAnakTable";
import { Meja4RiwayatPanels } from "./Meja4RiwayatPanels";
import {
  AccordionSection,
  DetailJsonBadge,
  JenisBadge,
  KelompokBadge,
  LockedQueueActions,
  LockedQueueNotice,
  YaTidakToggle,
} from "./PosyanduFormControls";

interface Meja4AnakProps {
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

const DIAGNOSIS_ANAK_QUICK = [
  "Normal",
  "Gizi Kurang",
  "Gizi Buruk",
  "Stunting",
  "ISPA",
  "Diare",
  "Anemia",
  "Suspek TB",
] as const;

const KPSP_OPTIONS: readonly KpspHasil[] = [
  "Sesuai",
  "Meragukan",
  "Menyimpang",
  "Tidak Diperiksa",
] as const;

interface Meja4AnakForm {
  asi_eksklusif: YaTidak;
  mpasi: YaTidak;
  vitamin_a: YaTidak;
  obat_cacing: YaTidak;
  kpsp: KpspHasil;
  tbc_anak: YaTidak;
  keluhan: string;
  diagnosis_meja4: string;
  rujuk_manual: YaTidak;
  tujuan_rujuk: "Pustu" | "Puskesmas" | "";
  alasan_rujuk_manual: string;
}

function appendQuickDiagnosis(current: string, token: string): string {
  const parts = current
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.some((p) => p.toLowerCase() === token.toLowerCase())) {
    return parts.join(", ");
  }
  return [...parts, token].join(", ");
}

export function Meja4Anak({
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
}: Meja4AnakProps) {
  const effectiveTanggal = editMode
    ? getKunjunganTanggal(item) || tanggal
    : tanggal;
  const birthDate = String(
    sasaranMaster?.tanggal_lahir ||
      (typeof sasaranMaster?.tgl_lahir === "string"
        ? sasaranMaster.tgl_lahir
        : "") ||
      item.tanggal_lahir ||
      ""
  ).trim();
  const jenisKelamin = String(
    sasaranMaster?.jenis_kelamin || item.jenis_kelamin || ""
  ).trim();
  const umurBulan = useMemo(
    () => hitungUmurBulan(birthDate, effectiveTanggal),
    [birthDate, effectiveTanggal]
  );
  const klaster =
    getKlasterFromDates(birthDate, effectiveTanggal, item.kelompok) ||
    String(item.kelompok || "Balita");
  const vitARekomendasi = useMemo(
    () => getVitaminARekomendasi(umurBulan),
    [umurBulan]
  );

  const draftKey = getDraftKey(
    posyandu,
    effectiveTanggal,
    4,
    `${String(item.id_sasaran)}_anak`
  );

  const [riwayat, setRiwayat] = useState<KunjunganPosyandu[]>(() =>
    extractRiwayatList(item)
  );
  const [loadingRiwayat, setLoadingRiwayat] = useState(true);
  const [riwayatError, setRiwayatError] = useState<string | null>(null);

  const [imunisasiRecords, setImunisasiRecords] = useState<ImunisasiAnakRecord[]>([]);
  const [loadingImunisasi, setLoadingImunisasi] = useState(true);
  const [imunisasiError, setImunisasiError] = useState<string | null>(null);
  const [draftImunDates, setDraftImunDates] = useState<Record<string, string>>({});
  const [draftImunTempat, setDraftImunTempat] = useState<Record<string, string>>({});
  const [savingImunisasi, setSavingImunisasi] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoadingRiwayat(true);
    setRiwayatError(null);
    listKunjunganApi(auth, { id_sasaran: String(item.id_sasaran) })
      .then((rows) => {
        if (!cancelled) setRiwayat(rows);
      })
      .catch((err) => {
        if (!cancelled) {
          setRiwayatError(
            err instanceof Error
              ? err.message
              : "Gagal memuat riwayat kunjungan."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingRiwayat(false);
      });
    return () => {
      cancelled = true;
    };
  }, [auth, item.id_sasaran]);

  useEffect(() => {
    let cancelled = false;
    setLoadingImunisasi(true);
    setImunisasiError(null);
    listImunisasiAnakApi(auth, { id_sasaran: String(item.id_sasaran) })
      .then((rows) => {
        if (!cancelled) setImunisasiRecords(rows);
      })
      .catch((err) => {
        if (!cancelled) {
          setImunisasiError(
            err instanceof Error
              ? err.message
              : "Data imunisasi belum dapat dimuat dari server. Pastikan skrip backend terbaru sudah dipasang."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingImunisasi(false);
      });
    return () => {
      cancelled = true;
    };
  }, [auth, item.id_sasaran]);

  const jenisKunjungan: "Baru" | "Lama" = useMemo(() => {
    if (editMode) {
      return String(item.jenis_kunjungan || "").trim().toLowerCase() === "lama"
        ? "Lama"
        : "Baru";
    }
    if (!loadingRiwayat || riwayat.length > 0) {
      return tentukanJenisKunjungan(item, riwayat, effectiveTanggal);
    }
    return String(item.jenis_kunjungan || "").trim().toLowerCase() === "lama"
      ? "Lama"
      : "Baru";
  }, [editMode, item, riwayat, loadingRiwayat, effectiveTanggal]);

  const detailObj = getKunjunganDetail(item);
  const anakExisting = detailObj.anak || {};

  const posisiUkur = useMemo(() => {
    const raw = String(item.posisi_ukur ?? anakExisting.posisi_ukur ?? "")
      .trim()
      .toUpperCase();
    return raw === "PB" || raw === "TB" ? raw : getDefaultPosisiUkur(umurBulan);
  }, [item.posisi_ukur, anakExisting.posisi_ukur, umurBulan]);

  const evaluasiGizi = useMemo(
    () =>
      evaluasiGiziAnak({
        bb: item.bb,
        pbTb: item.tb,
        umurBulan,
        jenisKelamin,
        posisiUkur,
      }),
    [item.bb, item.tb, umurBulan, jenisKelamin, posisiUkur]
  );

  const prevVisit = useMemo(() => {
    const currentId = String(item.id_kunjungan || "").trim();
    return (
      riwayat
        .filter((r) => {
          if (!r) return false;
          const rid = String(r.id_kunjungan || "").trim();
          if (currentId && rid && rid === currentId) return false;
          const d = getKunjunganTanggal(r);
          if (!d || d >= effectiveTanggal) return false;
          return Number.isFinite(Number(r.bb)) && Number(r.bb) > 0;
        })
        .sort((a, b) =>
          getKunjunganTanggal(b).localeCompare(getKunjunganTanggal(a))
        )[0] || null
    );
  }, [riwayat, item.id_kunjungan, effectiveTanggal]);

  const perbandinganBB = useMemo(
    () =>
      bandingkanBeratSebelumnya(
        item.bb,
        prevVisit?.bb,
        prevVisit ? getKunjunganTanggal(prevVisit) : ""
      ),
    [item.bb, prevVisit]
  );

  const [form, setForm] = useState<Meja4AnakForm>(() => {
    const saved = editMode ? null : loadDraft<Meja4AnakForm>(draftKey);
    if (saved) return saved;
    const vitObj =
      detailObj.vitamin_a && typeof detailObj.vitamin_a === "object"
        ? detailObj.vitamin_a
        : null;
    const kpspObj =
      detailObj.kpsp && typeof detailObj.kpsp === "object"
        ? detailObj.kpsp
        : null;
    const konsulObj = detailObj.konsultasi || {};
    const rawTujuan = String(
      item.tujuan_rujuk || konsulObj.tujuan_rujuk || ""
    ).trim();
    const rawVit =
      vitObj?.diberikan ??
      (typeof detailObj.vitamin_a === "string" ? detailObj.vitamin_a : undefined) ??
      item.vitamin_a ??
      anakExisting.vitamin_a;
    const rawKpsp =
      kpspObj?.hasil ??
      (typeof detailObj.kpsp === "string" ? detailObj.kpsp : undefined) ??
      item.kpsp_hasil ??
      item.kpsp ??
      anakExisting.kpsp ??
      "";
    return {
      asi_eksklusif: toYaTidak(
        detailObj.asi_mpasi?.asi_eksklusif ??
          item.asi_eksklusif ??
          anakExisting.asi_eksklusif
      ),
      mpasi: toYaTidak(
        detailObj.asi_mpasi?.mpasi ?? item.mpasi ?? anakExisting.mpasi
      ),
      vitamin_a: toYaTidak(rawVit),
      obat_cacing: toYaTidak(
        detailObj.obat_cacing ?? item.obat_cacing ?? anakExisting.obat_cacing
      ),
      kpsp: (String(rawKpsp) as KpspHasil) || "",
      tbc_anak: toYaTidak(
        detailObj.skrining_lain?.tbc_anak ??
          item.tbc_anak ??
          anakExisting.tbc_anak
      ),
      keluhan: String(item.keluhan || konsulObj.keluhan || ""),
      diagnosis_meja4: String(
        item.diagnosis_meja4 ?? konsulObj.diagnosis_meja4 ?? ""
      ),
      rujuk_manual: toYaTidak(item.rujuk_manual ?? konsulObj.rujuk_manual),
      tujuan_rujuk:
        rawTujuan === "Pustu" || rawTujuan === "Puskesmas" ? rawTujuan : "",
      alasan_rujuk_manual: String(
        item.alasan_rujuk_manual || konsulObj.alasan_rujuk_manual || ""
      ),
    };
  });

  const [konsulOpen, setKonsulOpen] = useState(true);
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
  const diagnosisInputRef = useRef<HTMLInputElement | null>(null);
  const savingRef = useRef(false);
  const conflictNotifiedRef = useRef(false);

  const isLockedReadOnly =
    !editMode && (hasConflict || Boolean(lockedStatusMessage));
  const activeLockedMessage = isLockedReadOnly
    ? lockedStatusMessage ||
      conflictNotice ||
      "Status pasien sudah berubah atau sudah diproses meja lain"
    : null;

  useEffect(() => {
    if (editMode) return;
    if (isLockedReadOnly) {
      clearDraft(draftKey);
      return;
    }
    saveDraft(draftKey, form);
  }, [draftKey, editMode, isLockedReadOnly, form]);

  const dirtyAntigens = useMemo(() => {
    const keys = new Set([
      ...Object.keys(draftImunDates),
      ...Object.keys(draftImunTempat),
    ]);
    return Array.from(keys).filter((antigen) => {
      const hasDate = Object.prototype.hasOwnProperty.call(draftImunDates, antigen);
      if (hasDate) return true;
      return Boolean(draftImunTempat[antigen]);
    });
  }, [draftImunDates, draftImunTempat]);

  const saveImunisasiChanges = async () => {
    if (dirtyAntigens.length === 0) return true;
    const entries = dirtyAntigens
      .map((antigen) => {
        const existing = imunisasiRecords.find(
          (r) =>
            r.antigen.trim().toLowerCase() === antigen.trim().toLowerCase()
        );
        const dateVal = Object.prototype.hasOwnProperty.call(
          draftImunDates,
          antigen
        )
          ? draftImunDates[antigen]
          : existing?.tanggal || "";
        return {
          id_sasaran: String(item.id_sasaran),
          antigen,
          tanggal: dateVal,
          tempat:
            draftImunTempat[antigen] ??
            existing?.tempat ??
            `Posyandu ${posyandu}`,
        };
      })
      .filter((e) => e.tanggal !== undefined);

    setSavingImunisasi(true);
    try {
      await simpanImunisasiAnakApi(auth, {
        id_sasaran: String(item.id_sasaran),
        posyandu,
        entries: entries.map(({ antigen, tanggal, tempat }) => ({
          antigen,
          tanggal,
          tempat,
        })),
      });
      const refreshed = await listImunisasiAnakApi(auth, {
        id_sasaran: String(item.id_sasaran),
      }).catch(() => imunisasiRecords);
      setImunisasiRecords(refreshed);
      setDraftImunDates({});
      setDraftImunTempat({});
      return true;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Gagal menyimpan imunisasi anak.";
      setImunisasiError(msg);
      onToast("error", msg);
      return false;
    } finally {
      setSavingImunisasi(false);
    }
  };

  const buildMeja4AnakDetail = () => {
    const existingDetail = getKunjunganDetail(item);
    const vitJenis =
      form.vitamin_a === "Ya" ? vitARekomendasi.jenis || "" : "";
    const lingkarKepalaVal = String(
      item.lingkar_kepala ?? existingDetail.anak?.lingkar_kepala ?? ""
    );
    const naikBeratVal = (perbandinganBB.status || "") as
      | "Naik"
      | "Tetap"
      | "Turun"
      | "";
    const asiEksklusifVal = (umurBulan !== null && umurBulan < 6
      ? form.asi_eksklusif
      : "") as YaTidak;
    const mpasiVal = (umurBulan !== null && umurBulan >= 6
      ? form.mpasi
      : "") as YaTidak;

    const isRujuk =
      form.rujuk_manual === "Ya" ||
      form.tbc_anak === "Ya" ||
      form.kpsp === "Menyimpang";
    const alasanAuto: string[] = [];
    if (form.tbc_anak === "Ya") alasanAuto.push("Skrining gejala TBC positif");
    if (form.kpsp === "Menyimpang") alasanAuto.push("KPSP Menyimpang");
    if (form.rujuk_manual === "Ya" && form.alasan_rujuk_manual.trim()) {
      alasanAuto.push(form.alasan_rujuk_manual.trim());
    }
    const alasanFinal = alasanAuto.join("; ");
    const tujuanFinal = isRujuk ? form.tujuan_rujuk || "Puskesmas" : "";

    const nextDetail = compactDetailPayload({
      anak: {
        bb: item.bb ?? existingDetail.anak?.bb ?? "",
        tb: item.tb ?? existingDetail.anak?.tb ?? "",
        lila: item.lila ?? existingDetail.anak?.lila ?? "",
        posisi_ukur: posisiUkur,
        lingkar_kepala: lingkarKepalaVal,
        bb_u_z: evaluasiGizi.bbU.zScore,
        bb_u_kategori: evaluasiGizi.bbU.kategori,
        tb_u_z: evaluasiGizi.tbU.zScore,
        tb_u_kategori: evaluasiGizi.tbU.kategori,
        bb_tb_z: evaluasiGizi.bbTb.zScore,
        bb_tb_kategori: evaluasiGizi.bbTb.kategori,
        naik_berat: naikBeratVal,
        selisih_bb_gram: perbandinganBB.selisihGram,
        asi_eksklusif: asiEksklusifVal,
        mpasi: mpasiVal,
        vitamin_a: form.vitamin_a,
        vitamin_a_jenis: vitJenis as "Biru" | "Merah" | "",
        obat_cacing: form.obat_cacing,
        kpsp: form.kpsp,
        tbc_anak: form.tbc_anak,
      },
      asi_mpasi: {
        asi_eksklusif: asiEksklusifVal,
        mpasi: mpasiVal,
      },
      vitamin_a:
        form.vitamin_a !== ""
          ? {
              diberikan: form.vitamin_a,
              jenis: vitJenis as "Biru" | "Merah" | "",
            }
          : undefined,
      obat_cacing: form.obat_cacing,
      kpsp: form.kpsp ? { hasil: form.kpsp } : undefined,
      skrining_lain: form.tbc_anak ? { tbc_anak: form.tbc_anak } : undefined,
      konsultasi: {
        keluhan: form.keluhan.trim(),
        diagnosis_meja4: form.diagnosis_meja4.trim(),
        rujuk_manual: form.rujuk_manual,
        tujuan_rujuk: tujuanFinal as "Pustu" | "Puskesmas" | "",
        alasan_rujuk_manual: form.alasan_rujuk_manual.trim(),
      },
    });

    return {
      nextDetail,
      vitJenis,
      lingkarKepalaVal,
      naikBeratVal,
      asiEksklusifVal,
      mpasiVal,
      isRujuk,
      alasanFinal,
      tujuanFinal,
    };
  };

  const pendingDetailKeys = useMemo(
    () => getDetailSectionKeys(buildMeja4AnakDetail().nextDetail),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form, item, posisiUkur, umurBulan, evaluasiGizi, perbandinganBB, vitARekomendasi]
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (savingRef.current || isLockedReadOnly) return;
    setErrorMsg(null);

    if (!form.diagnosis_meja4.trim()) {
      setErrorMsg("Diagnosis hasil pemeriksaan wajib diisi.");
      setKonsulOpen(true);
      window.setTimeout(() => {
        diagnosisInputRef.current?.focus();
        diagnosisInputRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }, 60);
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      if (dirtyAntigens.length > 0) {
        await saveImunisasiChanges();
      }

      const {
        nextDetail,
        vitJenis,
        lingkarKepalaVal,
        naikBeratVal,
        asiEksklusifVal,
        mpasiVal,
        isRujuk,
        alasanFinal,
        tujuanFinal,
      } = buildMeja4AnakDetail();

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
        kelompok: klaster,
        jenis_kunjungan: jenisKunjungan,
        keluhan: form.keluhan.trim(),
        diagnosis_meja4: form.diagnosis_meja4.trim(),
        rujuk_manual: form.rujuk_manual,
        tujuan_rujuk: tujuanFinal,
        alasan_rujuk_manual: form.alasan_rujuk_manual.trim(),
        rujuk: isRujuk,
        alasan_rujuk: alasanFinal,
        // Kolom laporan Anak (semua dikirim eksplisit)
        lingkar_kepala: lingkarKepalaVal,
        posisi_ukur: posisiUkur,
        bb_u_kategori: evaluasiGizi.bbU.kategori,
        tb_u_kategori: evaluasiGizi.tbU.kategori,
        bb_tb_kategori: evaluasiGizi.bbTb.kategori,
        naik_berat: naikBeratVal,
        selisih_bb_gram: perbandinganBB.selisihGram ?? "",
        vitamin_a: form.vitamin_a,
        vitamin_a_jenis: vitJenis,
        obat_cacing: form.obat_cacing,
        kpsp: form.kpsp,
        kpsp_hasil: form.kpsp,
        asi_eksklusif: asiEksklusifVal,
        mpasi: mpasiVal,
        tbc_anak: form.tbc_anak,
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
        kelompok: klaster,
        jenis_kunjungan: jenisKunjungan,
        keluhan: String(serverRow?.keluhan ?? form.keluhan.trim()),
        diagnosis_meja4: String(serverRow?.diagnosis_meja4 ?? form.diagnosis_meja4.trim()),
        rujuk: serverRow?.rujuk ?? isRujuk,
        rujuk_manual: (serverRow?.rujuk_manual ?? form.rujuk_manual) as YaTidak,
        tujuan_rujuk: String(serverRow?.tujuan_rujuk ?? tujuanFinal),
        alasan_rujuk: String(serverRow?.alasan_rujuk ?? alasanFinal),
        alasan_rujuk_manual: String(serverRow?.alasan_rujuk_manual ?? form.alasan_rujuk_manual.trim()),
        lingkar_kepala: String(serverRow?.lingkar_kepala ?? lingkarKepalaVal),
        posisi_ukur: String(serverRow?.posisi_ukur ?? posisiUkur),
        bb_u_kategori: String(serverRow?.bb_u_kategori ?? evaluasiGizi.bbU.kategori),
        tb_u_kategori: String(serverRow?.tb_u_kategori ?? evaluasiGizi.tbU.kategori),
        bb_tb_kategori: String(serverRow?.bb_tb_kategori ?? evaluasiGizi.bbTb.kategori),
        naik_berat: String(serverRow?.naik_berat ?? naikBeratVal),
        asi_eksklusif: (serverRow?.asi_eksklusif ?? asiEksklusifVal) as YaTidak,
        mpasi: (serverRow?.mpasi ?? mpasiVal) as YaTidak,
        vitamin_a: (serverRow?.vitamin_a ?? form.vitamin_a) as YaTidak,
        vitamin_a_jenis: String(serverRow?.vitamin_a_jenis ?? vitJenis),
        obat_cacing: (serverRow?.obat_cacing ?? form.obat_cacing) as YaTidak,
        kpsp: String(serverRow?.kpsp ?? form.kpsp),
        kpsp_hasil: String(serverRow?.kpsp_hasil ?? form.kpsp),
        tbc_anak: (serverRow?.tbc_anak ?? form.tbc_anak) as YaTidak,
        detail: serverDetail,
        detail_json: serverDetailJson,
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
            : `${item.nama || "Sasaran"} lanjut ke Meja 5 (Edukasi). (detail_json server: ${srvStr})`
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
          err instanceof Error
            ? err.message
            : "Gagal menyimpan layanan anak Meja 4.";
        setErrorMsg(msg);
        onToast("error", msg);
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="box-border w-full max-w-full space-y-[14px] sm:space-y-3"
    >
      {/* Header */}
      <div className="rounded-2xl border border-[#E5DDD0] bg-white p-[14px] sm:p-4">
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="mb-2.5 inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-[#D8D0C2] bg-[#FAF7F2] px-3.5 text-[15px] font-semibold text-[#3D5550] hover:bg-[#F0EAE0] disabled:opacity-60 sm:mb-2 sm:h-11 sm:min-h-0 sm:px-3 sm:text-xs"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{editMode ? "Kembali ke Selesai" : "Kembali ke Antrian"}</span>
        </button>
        <div className="flex flex-wrap items-center gap-1.5">
          <h2 className="text-[17px] font-bold leading-snug text-[#12332D] sm:text-lg break-words">
            {item.nama || item.id_sasaran}
          </h2>
          <JenisBadge jenis={jenisKunjungan} />
          <KelompokBadge kelompok={klaster} />
        </div>
        <p className="mt-1 text-[13px] text-[#546B66] sm:mt-0.5 sm:text-xs">
          Meja 4 · Pemeriksaan, Gizi, Vitamin &amp; Imunisasi Anak ·{" "}
          {formatUmurLabel(birthDate, effectiveTanggal, item.umur)}
        </p>

        {/* Ringkasan antropometri & gizi WHO dari Meja 2 */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <div className="rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] p-2.5">
            <span className="text-[11px] text-[#546B66]">BB / {posisiUkur}</span>
            <p className="font-mono text-[14px] font-bold text-[#12332D]">
              {item.bb || "-"} kg / {item.tb || "-"} cm
            </p>
            {perbandinganBB.status ? (
              <p className="text-[11px] font-semibold text-[#0D6B5F]">
                {perbandinganBB.label}
              </p>
            ) : null}
          </div>
          <div className="rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] p-2.5">
            <span className="text-[11px] text-[#546B66]">LK / LiLA</span>
            <p className="font-mono text-[14px] font-bold text-[#12332D]">
              {item.lingkar_kepala || "-"} / {item.lila || "-"} cm
            </p>
          </div>
          {(
            [
              { title: "BB/U", res: evaluasiGizi.bbU },
              { title: evaluasiGizi.labelTbU, res: evaluasiGizi.tbU },
              { title: evaluasiGizi.labelBbTb, res: evaluasiGizi.bbTb },
            ] as const
          ).map(({ title, res }) => (
            <div
              key={title}
              className={`rounded-xl border p-2.5 ${giziToneClasses(res.tone)}`}
            >
              <span className="text-[11px] font-semibold opacity-80">
                {title}
              </span>
              <p className="text-[13px] font-extrabold leading-tight">
                {res.kategori}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Panel Profil Penyakit & 5 Riwayat Pemeriksaan Sebelumnya */}
      <Meja4RiwayatPanels
        item={item}
        sasaranMaster={sasaranMaster}
        tanggal={effectiveTanggal}
        riwayat={riwayat}
        loading={loadingRiwayat}
        errorMsg={riwayatError}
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
            Perhatian: {otherUserProcessingLabel}.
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

      {/* Gizi, Suplemen, KPSP & TBC */}
      <AccordionSection title="Pemberian Makan, Vitamin, KPSP & Skrining TBC" defaultOpen>
        <div className="space-y-2.5">
          {umurBulan !== null && umurBulan < 6 ? (
            <YaTidakToggle
              label="ASI Eksklusif (<6 bulan)?"
              value={form.asi_eksklusif}
              onChange={(v) => setForm({ ...form, asi_eksklusif: v })}
            />
          ) : (
            <YaTidakToggle
              label="Sudah mendapat MPASI (≥6 bulan)?"
              value={form.mpasi}
              onChange={(v) => setForm({ ...form, mpasi: v })}
            />
          )}

          <YaTidakToggle
            label={`Vitamin A hari ini? (${vitARekomendasi.label})`}
            value={form.vitamin_a}
            onChange={(v) => setForm({ ...form, vitamin_a: v })}
          />

          <YaTidakToggle
            label="Obat cacing diberikan hari ini?"
            value={form.obat_cacing}
            onChange={(v) => setForm({ ...form, obat_cacing: v })}
          />

          <div className="rounded-xl border border-[#ECE4D8] bg-[#FCFBF8] p-3">
            <p className="mb-2 text-[14px] font-semibold text-[#162E2A] sm:text-xs">
              Perkembangan (KPSP)
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {KPSP_OPTIONS.map((opt) => {
                const active = form.kpsp === opt;
                const isWarn = opt === "Meragukan" || opt === "Menyimpang";
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setForm({ ...form, kpsp: opt })}
                    className={`min-h-[44px] rounded-xl border px-2 text-[13px] font-bold transition-colors sm:min-h-10 sm:text-xs ${
                      active
                        ? isWarn
                          ? opt === "Menyimpang"
                            ? "border-[#C62839] bg-[#C62839] text-white"
                            : "border-[#B7791F] bg-[#B7791F] text-white"
                          : "border-[#0F766E] bg-[#0F766E] text-white"
                        : "border-[#D8D0C2] bg-white text-[#3D5550]"
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          <YaTidakToggle
            label="Ada gejala skrining TBC anak (batuk lama, demam, BB tidak naik, kontak erat)?"
            value={form.tbc_anak}
            onChange={(v) => setForm({ ...form, tbc_anak: v })}
            warnWhenYa
          />
        </div>
      </AccordionSection>

      {/* Tabel Imunisasi Rinci Per Antigen */}
      <ImunisasiAnakTable
        idSasaran={String(item.id_sasaran)}
        umurBulan={umurBulan}
        tanggalPelayanan={effectiveTanggal}
        posyanduLabel={`Posyandu ${posyandu}`}
        records={imunisasiRecords}
        draftDates={draftImunDates}
        draftTempat={draftImunTempat}
        loading={loadingImunisasi}
        saving={savingImunisasi}
        dirtyCount={dirtyAntigens.length}
        errorMsg={imunisasiError}
        onChangeDate={(antigen, date) =>
          setDraftImunDates((prev) => ({ ...prev, [antigen]: date }))
        }
        onChangeTempat={(antigen, tempat) =>
          setDraftImunTempat((prev) => ({ ...prev, [antigen]: tempat }))
        }
        onSaveStandalone={async () => {
          const ok = await saveImunisasiChanges();
          if (ok) onToast("success", "Riwayat imunisasi anak tersimpan.");
        }}
      />

      {/* Accordion Konsultasi Keluhan, Diagnosis & Keputusan Rujuk */}
      <AccordionSection
        title="Konsultasi Keluhan & Keputusan Rujuk"
        open={konsulOpen}
        onOpenChange={setKonsulOpen}
      >
        <div className="space-y-3.5">
          <div>
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              Konsultasi / Keluhan
            </label>
            <textarea
              rows={2}
              value={form.keluhan}
              onChange={(e) => setForm({ ...form, keluhan: e.target.value })}
              placeholder="Keluhan yang disampaikan orang tua (jika ada)"
              className="box-border min-h-[76px] w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] py-2.5 text-[16px] focus:border-[#0F766E] focus:outline-none sm:min-h-0 sm:px-3 sm:py-2 sm:text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="diagnosis-meja4-anak"
              className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold"
            >
              Diagnosis Hasil Pemeriksaan *
            </label>
            <input
              ref={diagnosisInputRef}
              id="diagnosis-meja4-anak"
              type="text"
              value={form.diagnosis_meja4}
              onChange={(e) =>
                setForm({ ...form, diagnosis_meja4: e.target.value })
              }
              placeholder="Contoh: Normal, ISPA, Gizi Kurang"
              className="box-border h-[52px] w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] text-[16px] focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:text-sm"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {DIAGNOSIS_ANAK_QUICK.map((diag) => (
                <button
                  key={diag}
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      diagnosis_meja4: appendQuickDiagnosis(
                        prev.diagnosis_meja4,
                        diag
                      ),
                    }))
                  }
                  className="min-h-[36px] rounded-lg border border-[#CBE5DF] bg-[#F2FBF8] px-2.5 text-[12px] font-semibold text-[#0D6B5F] transition-colors hover:bg-[#E1F4EF]"
                >
                  + {diag}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-[#6B7E79]">
              Ketuk pilihan cepat untuk menambahkan, atau ketik manual. Lebih dari satu diagnosis dipisah koma.
            </p>
          </div>

          <YaTidakToggle
            label="Rujuk manual ke Pustu / Puskesmas?"
            value={form.rujuk_manual}
            onChange={(v) => setForm({ ...form, rujuk_manual: v })}
            warnWhenYa
          />

          {form.rujuk_manual === "Ya" ||
          form.tbc_anak === "Ya" ||
          form.kpsp === "Menyimpang" ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-[6px] block text-[14px] font-medium text-[#1E3B36] sm:text-xs sm:font-semibold">
                  Tujuan Rujuk
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["Pustu", "Puskesmas"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setForm({ ...form, tujuan_rujuk: t })}
                      className={`min-h-[44px] rounded-xl border text-[13px] font-bold sm:min-h-10 sm:text-xs ${
                        form.tujuan_rujuk === t
                          ? "border-[#C62839] bg-[#C62839] text-white"
                          : "border-[#D8D0C2] bg-white text-[#3D5550]"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-[6px] block text-[14px] font-medium text-[#1E3B36] sm:text-xs sm:font-semibold">
                  Alasan Rujuk
                </label>
                <input
                  type="text"
                  value={form.alasan_rujuk_manual}
                  onChange={(e) =>
                    setForm({ ...form, alasan_rujuk_manual: e.target.value })
                  }
                  placeholder="Alasan rujukan"
                  className="box-border h-[48px] w-full rounded-xl border border-[#D8D0C2] bg-white px-3 text-[15px] focus:border-[#0F766E] focus:outline-none sm:h-10 sm:text-xs"
                />
              </div>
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
                {editMode ? (
                  <Save className="h-4 w-4" />
                ) : (
                  <ArrowRight className="h-4 w-4" />
                )}
                <span>
                  {editMode
                    ? "Simpan Koreksi"
                    : "Simpan & Lanjut ke Meja 5"}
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
  );
}
