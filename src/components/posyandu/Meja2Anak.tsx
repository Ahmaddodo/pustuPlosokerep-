import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Loader2,
  Ruler,
  Save,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  fetchSavedKunjunganApi,
  listKunjunganApi,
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
  getDetailSectionKeys,
  getDraftKey,
  getKunjunganDetail,
  getKunjunganTanggal,
  isStatusConflictError,
  loadDraft,
  saveDraft,
  tentukanJenisKunjungan,
} from "../../utils/posyandu";
import {
  bandingkanBeratSebelumnya,
  evaluasiGiziAnak,
  formatUmurLabel,
  getDefaultPosisiUkur,
  getKlasterFromDates,
  giziToneClasses,
  hitungUmurBulan,
  type PosisiUkurAnak,
} from "../../utils/whoAnak";
import {
  DetailJsonBadge,
  JenisBadge,
  KelompokBadge,
  LockedQueueActions,
  LockedQueueNotice,
} from "./PosyanduFormControls";

interface Meja2AnakProps {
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

interface Meja2AnakForm {
  bb: string;
  tb: string;
  posisi_ukur: PosisiUkurAnak;
  lingkar_kepala: string;
  lila: string;
}

export function Meja2Anak({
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
}: Meja2AnakProps) {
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
  const defaultPosisi = useMemo(
    () => getDefaultPosisiUkur(umurBulan),
    [umurBulan]
  );
  const draftKey = getDraftKey(
    posyandu,
    effectiveTanggal,
    2,
    `${String(item.id_sasaran)}_anak`
  );

  const [riwayat, setRiwayat] = useState<KunjunganPosyandu[]>(() =>
    extractRiwayatList(item)
  );
  const [riwayatLoaded, setRiwayatLoaded] = useState(
    () => extractRiwayatList(item).length > 0
  );

  useEffect(() => {
    const initial = extractRiwayatList(item);
    if (initial.length > 0) {
      setRiwayat(initial);
      setRiwayatLoaded(true);
    }
    let cancelled = false;
    listKunjunganApi(auth, { id_sasaran: String(item.id_sasaran) })
      .then((rows) => {
        if (!cancelled) {
          setRiwayat(rows);
          setRiwayatLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) setRiwayatLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [auth, item]);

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

  const detailObj = getKunjunganDetail(item);
  const anakExisting = detailObj.anak || {};

  const [form, setForm] = useState<Meja2AnakForm>(() => {
    const saved = editMode ? null : loadDraft<Meja2AnakForm>(draftKey);
    if (saved) return saved;
    const rawPos = String(
      item.posisi_ukur || anakExisting.posisi_ukur || ""
    )
      .trim()
      .toUpperCase();
    return {
      bb: item.bb ? String(item.bb) : anakExisting.bb ? String(anakExisting.bb) : "",
      tb: item.tb ? String(item.tb) : anakExisting.tb ? String(anakExisting.tb) : "",
      posisi_ukur:
        rawPos === "PB" || rawPos === "TB" ? rawPos : defaultPosisi,
      lingkar_kepala: String(
        item.lingkar_kepala ?? anakExisting.lingkar_kepala ?? ""
      ),
      lila: item.lila
        ? String(item.lila)
        : anakExisting.lila
          ? String(anakExisting.lila)
          : "",
    };
  });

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

  useEffect(() => {
    if (editMode) return;
    if (isLockedReadOnly) {
      clearDraft(draftKey);
      return;
    }
    saveDraft(draftKey, form);
  }, [draftKey, editMode, isLockedReadOnly, form]);

  const prevVisit = useMemo(() => {
    const currentId = String(item.id_kunjungan || "").trim();
    const candidates = riwayat
      .filter((r) => {
        if (!r) return false;
        const rid = String(r.id_kunjungan || "").trim();
        if (currentId && rid && rid === currentId) return false;
        const d = getKunjunganTanggal(r);
        if (!d || d >= effectiveTanggal) return false;
        const bbVal = Number(r.bb);
        return Number.isFinite(bbVal) && bbVal > 0;
      })
      .sort((a, b) =>
        getKunjunganTanggal(b).localeCompare(getKunjunganTanggal(a))
      );
    return candidates[0] || null;
  }, [riwayat, item.id_kunjungan, effectiveTanggal]);

  const evaluasiGizi = useMemo(
    () =>
      evaluasiGiziAnak({
        bb: form.bb,
        pbTb: form.tb,
        umurBulan,
        jenisKelamin,
        posisiUkur: form.posisi_ukur,
      }),
    [form.bb, form.tb, umurBulan, jenisKelamin, form.posisi_ukur]
  );

  const perbandinganBB = useMemo(
    () =>
      bandingkanBeratSebelumnya(
        form.bb,
        prevVisit?.bb,
        prevVisit ? getKunjunganTanggal(prevVisit) : ""
      ),
    [form.bb, prevVisit]
  );

  const pendingDetailPreview = useMemo(() => {
    const bbVal = Number(form.bb);
    const tbVal = Number(form.tb);
    return compactDetailPayload({
      anak: {
        ...(form.bb !== "" && Number.isFinite(bbVal) && bbVal > 0
          ? { bb: Number(bbVal.toFixed(1)) }
          : {}),
        ...(form.tb !== "" && Number.isFinite(tbVal) && tbVal > 0
          ? { tb: Number(tbVal.toFixed(1)) }
          : {}),
        lila: form.lila.trim(),
        posisi_ukur: form.posisi_ukur,
        lingkar_kepala: form.lingkar_kepala.trim(),
        bb_u_z: evaluasiGizi.bbU.zScore,
        bb_u_kategori: evaluasiGizi.bbU.kategori,
        tb_u_z: evaluasiGizi.tbU.zScore,
        tb_u_kategori: evaluasiGizi.tbU.kategori,
        bb_tb_z: evaluasiGizi.bbTb.zScore,
        bb_tb_kategori: evaluasiGizi.bbTb.kategori,
        naik_berat: perbandinganBB.status || "",
        selisih_bb_gram: perbandinganBB.selisihGram,
      },
    });
  }, [form, evaluasiGizi, perbandinganBB]);

  const pendingDetailKeys = useMemo(
    () => getDetailSectionKeys(pendingDetailPreview),
    [pendingDetailPreview]
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (savingRef.current || isLockedReadOnly) return;
    setErrorMsg(null);

    const bbNum = Number(form.bb);
    const tbNum = Number(form.tb);
    if (!form.bb || !Number.isFinite(bbNum) || bbNum <= 0) {
      setErrorMsg("Berat badan (kg) wajib diisi dengan angka lebih dari 0.");
      return;
    }
    if (!form.tb || !Number.isFinite(tbNum) || tbNum <= 0) {
      setErrorMsg("Panjang/tinggi badan (cm) wajib diisi dengan angka lebih dari 0.");
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      const nextDetail = compactDetailPayload({
        anak: {
          bb: Number(bbNum.toFixed(1)),
          tb: Number(tbNum.toFixed(1)),
          lila: form.lila.trim(),
          posisi_ukur: form.posisi_ukur,
          lingkar_kepala: form.lingkar_kepala.trim(),
          bb_u_z: evaluasiGizi.bbU.zScore,
          bb_u_kategori: evaluasiGizi.bbU.kategori,
          tb_u_z: evaluasiGizi.tbU.zScore,
          tb_u_kategori: evaluasiGizi.tbU.kategori,
          bb_tb_z: evaluasiGizi.bbTb.zScore,
          bb_tb_kategori: evaluasiGizi.bbTb.kategori,
          naik_berat: (perbandinganBB.status || "") as
            | "Naik"
            | "Tetap"
            | "Turun"
            | "",
          selisih_bb_gram: perbandinganBB.selisihGram,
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
        kelompok: klaster,
        jenis_kunjungan: jenisKunjungan,
        bb: Number(bbNum.toFixed(1)),
        tb: Number(tbNum.toFixed(1)),
        posisi_ukur: form.posisi_ukur,
        lingkar_kepala: form.lingkar_kepala.trim(),
        lila: form.lila.trim(),
        bb_u_kategori: evaluasiGizi.bbU.kategori,
        tb_u_kategori: evaluasiGizi.tbU.kategori,
        bb_tb_kategori: evaluasiGizi.bbTb.kategori,
        naik_berat: perbandinganBB.status || "",
        selisih_bb_gram: perbandinganBB.selisihGram ?? "",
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
        bb: (serverRow?.bb ?? Number(bbNum.toFixed(1))) as number | string,
        tb: (serverRow?.tb ?? Number(tbNum.toFixed(1))) as number | string,
        posisi_ukur: String(serverRow?.posisi_ukur ?? form.posisi_ukur),
        lingkar_kepala: String(serverRow?.lingkar_kepala ?? form.lingkar_kepala.trim()),
        lila: String(serverRow?.lila ?? form.lila.trim()),
        bb_u_kategori: String(serverRow?.bb_u_kategori ?? evaluasiGizi.bbU.kategori),
        tb_u_kategori: String(serverRow?.tb_u_kategori ?? evaluasiGizi.tbU.kategori),
        bb_tb_kategori: String(serverRow?.bb_tb_kategori ?? evaluasiGizi.bbTb.kategori),
        naik_berat: String(serverRow?.naik_berat ?? (perbandinganBB.status || "")),
        selisih_bb_gram: (serverRow?.selisih_bb_gram ?? (perbandinganBB.selisihGram ?? "")) as number | string,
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
            : `${item.nama || "Sasaran"} lanjut ke Meja 4 (Layanan Anak). (detail_json server: ${srvStr})`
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
            : "Gagal menyimpan pengukuran anak.";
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
          Meja 2 · Penimbangan &amp; Pengukuran Anak ·{" "}
          {formatUmurLabel(birthDate, effectiveTanggal, item.umur)} ·{" "}
          {jenisKelamin === "L" ? "Laki-laki" : jenisKelamin === "P" ? "Perempuan" : "-"}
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

      {/* Input Antropometri Anak */}
      <div className="space-y-[14px] rounded-2xl border border-[#E5DDD0] bg-white p-[14px] sm:space-y-3 sm:p-4">
        <div className="flex items-center gap-2">
          <Ruler className="h-4 w-4 text-[#0F766E]" />
          <h3 className="text-[17px] font-bold text-[#12332D] sm:text-base">
            Pengukuran Antropometri
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2 sm:gap-3">
          <div>
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              Berat Badan (kg) *
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0.5"
              max="60"
              required
              value={form.bb}
              onChange={(e) => setForm({ ...form, bb: e.target.value })}
              placeholder="Contoh: 9.4"
              className="box-border h-[52px] w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] text-[16px] font-mono focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              Posisi Ukur Panjang/Tinggi Badan
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "PB", label: "Berbaring (PB)" },
                  { id: "TB", label: "Berdiri (TB)" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setForm({ ...form, posisi_ukur: opt.id })}
                  className={`min-h-[48px] rounded-xl border px-2 text-[14px] font-bold transition-colors sm:h-11 sm:min-h-0 sm:text-xs ${
                    form.posisi_ukur === opt.id
                      ? "border-[#0F766E] bg-[#0F766E] text-white"
                      : "border-[#D8D0C2] bg-white text-[#3D5550] hover:bg-[#F5FBF9]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-[#6B7E79]">
              Bawaan: &lt;24 bln Berbaring (PB), ≥24 bln Berdiri (TB).
            </p>
          </div>

          <div>
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              {form.posisi_ukur === "PB"
                ? "Panjang Badan / PB (cm) *"
                : "Tinggi Badan / TB (cm) *"}
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              min="30"
              max="140"
              required
              value={form.tb}
              onChange={(e) => setForm({ ...form, tb: e.target.value })}
              placeholder="Contoh: 76.5"
              className="box-border h-[52px] w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] text-[16px] font-mono focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              Lingkar Kepala (cm)
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              min="20"
              max="70"
              value={form.lingkar_kepala}
              onChange={(e) =>
                setForm({ ...form, lingkar_kepala: e.target.value })
              }
              placeholder="Contoh: 45.0"
              className="box-border h-[52px] w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] text-[16px] font-mono focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-[6px] block text-[15px] font-medium text-[#1E3B36] sm:mb-1 sm:text-xs sm:font-semibold">
              LiLA / Lingkar Lengan Atas (cm)
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              min="5"
              max="35"
              value={form.lila}
              onChange={(e) => setForm({ ...form, lila: e.target.value })}
              placeholder="Contoh: 14.5"
              className="box-border h-[52px] w-full rounded-xl border border-[#D8D0C2] bg-white px-[14px] text-[16px] font-mono focus:border-[#0F766E] focus:outline-none sm:h-11 sm:px-3 sm:text-sm"
            />
          </div>
        </div>
      </div>

      {/* Ringkasan Status Gizi WHO & Perbandingan Berat Badan */}
      <div className="space-y-3 rounded-2xl border border-[#CBE5DF] bg-[#F5FBF9] p-[14px] sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[16px] font-bold text-[#12332D] sm:text-sm">
            Status Gizi Otomatis (WHO / Permenkes 2/2020)
          </h3>
          {perbandinganBB.status ? (
            <span
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[12px] font-bold ${
                perbandinganBB.status === "Naik"
                  ? "border-[#BEE3DA] bg-[#E7F5F1] text-[#0D6B5F]"
                  : perbandinganBB.status === "Turun"
                    ? "border-[#F5C2C7] bg-[#FFF5F5] text-[#B4233D]"
                    : "border-[#F3D892] bg-[#FEF6E0] text-[#9A6200]"
              }`}
            >
              {perbandinganBB.status === "Naik" ? (
                <TrendingUp className="h-3.5 w-3.5" />
              ) : perbandinganBB.status === "Turun" ? (
                <TrendingDown className="h-3.5 w-3.5" />
              ) : null}
              <span>{perbandinganBB.label}</span>
            </span>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {(
            [
              { title: "BB / U", res: evaluasiGizi.bbU },
              { title: evaluasiGizi.labelTbU, res: evaluasiGizi.tbU },
              { title: evaluasiGizi.labelBbTb, res: evaluasiGizi.bbTb },
            ] as const
          ).map(({ title, res }) => (
            <div
              key={title}
              className={`rounded-xl border p-3 ${giziToneClasses(res.tone)}`}
            >
              <p className="text-[12px] font-semibold opacity-80">{title}</p>
              <p className="mt-0.5 text-[16px] font-extrabold leading-snug sm:text-sm">
                {res.kategori}
              </p>
              <p className="mt-0.5 font-mono text-[11px] opacity-80">
                {res.zScore !== null ? `Z-score: ${res.zScore.toFixed(2)}` : "Belum dihitung"}
              </p>
            </div>
          ))}
        </div>

        <p className="text-[12px] text-[#546B66] sm:text-[11px]">
          {prevVisit
            ? `Kunjungan sebelumnya: ${formatTanggalID(
                getKunjunganTanggal(prevVisit)
              )} (BB ${prevVisit.bb} kg)`
            : "Belum ada data berat badan dari kunjungan sebelumnya."}
        </p>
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
                {editMode ? (
                  <Save className="h-4 w-4" />
                ) : (
                  <ArrowRight className="h-4 w-4" />
                )}
                <span>
                  {editMode
                    ? "Simpan Koreksi"
                    : "Simpan & Lanjut ke Meja 4"}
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
