import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  HeartPulse,
  History,
  Loader2,
} from "lucide-react";
import type { KunjunganPosyandu, SasaranPosyandu } from "../../posyanduTypes";
import { formatTanggalID, normalizeDateInput } from "../../utils/format";
import {
  getKunjunganTanggal,
  isItemRujuk,
  isLingkarPerutBerisiko,
  isYaValue,
  previewAsamUrat,
  previewGDS,
  previewIMT,
  previewKolesterol,
  previewTD,
} from "../../utils/posyandu";
import { isKlasterAnak } from "../../utils/whoAnak";
import { JenisBadge, KelompokBadge } from "./PosyanduFormControls";

interface Meja4RiwayatPanelsProps {
  item: KunjunganPosyandu;
  sasaranMaster?: SasaranPosyandu | null;
  tanggal: string;
  riwayat: KunjunganPosyandu[];
  loading: boolean;
  errorMsg?: string | null;
}

type PenyakitParsed =
  | { status: "empty" }
  | { status: "none" }
  | { status: "items"; items: string[] };

const PENYAKIT_KEY_LABELS: Record<string, string> = {
  hipertensi: "Hipertensi",
  dm: "Diabetes Melitus",
  diabetes: "Diabetes Melitus",
  diabetes_melitus: "Diabetes Melitus",
  stroke: "Stroke",
  jantung: "Jantung",
  asma: "Asma",
  kanker: "Kanker",
  kolesterol_tinggi: "Kolesterol Tinggi",
  kolesterol: "Kolesterol Tinggi",
  tbc: "TBC",
  tb: "TBC",
  ginjal: "Penyakit Ginjal",
  asam_urat: "Asam Urat",
};

function isNoneText(val: string): boolean {
  const s = val.trim().toLowerCase();
  return (
    s === "tidak ada" ||
    s === "tidak ada riwayat" ||
    s === "tidak ada riwayat penyakit" ||
    s === "tidak pernah" ||
    s === "tidak" ||
    s === "nihil" ||
    s === "none" ||
    s === "t.a" ||
    s === "ta"
  );
}

function normalizePenyakitLabel(raw: string): string {
  const trimmed = raw.trim();
  const key = trimmed.toLowerCase().replace(/\s+/g, "_");
  return PENYAKIT_KEY_LABELS[key] || trimmed;
}

function parsePenyakitValue(val: unknown): PenyakitParsed {
  if (val === null || val === undefined) return { status: "empty" };

  if (Array.isArray(val)) {
    const rawItems = val.map((v) => String(v ?? "").trim()).filter(Boolean);
    if (rawItems.length === 0) return { status: "empty" };
    if (rawItems.every((x) => isNoneText(x) || x === "-")) {
      return rawItems.some((x) => isNoneText(x))
        ? { status: "none" }
        : { status: "empty" };
    }
    const items = Array.from(
      new Set(
        rawItems
          .filter((x) => x !== "-" && !isNoneText(x))
          .map(normalizePenyakitLabel)
      )
    );
    return items.length > 0 ? { status: "items", items } : { status: "none" };
  }

  if (typeof val === "object") {
    const entries = Object.entries(val as Record<string, unknown>);
    if (entries.length === 0) return { status: "empty" };
    const active = entries
      .filter(([, v]) => isYaValue(v))
      .map(([k]) => normalizePenyakitLabel(k));
    if (active.length > 0) {
      return { status: "items", items: Array.from(new Set(active)) };
    }
    return { status: "none" };
  }

  const s = String(val).trim();
  if (!s || s === "-" || s.toLowerCase() === "null" || s.toLowerCase() === "undefined") {
    return { status: "empty" };
  }
  if (s.startsWith("[")) {
    try {
      const parsed = JSON.parse(s);
      if (Array.isArray(parsed)) return parsePenyakitValue(parsed);
    } catch {
      // Lanjutkan split koma
    }
  }
  if (s.startsWith("{")) {
    try {
      const parsed = JSON.parse(s);
      if (parsed && typeof parsed === "object") return parsePenyakitValue(parsed);
    } catch {
      // Lanjutkan split koma
    }
  }
  if (isNoneText(s)) return { status: "none" };

  const parts = s
    .split(/[,;/]+/)
    .map((p) => p.trim())
    .filter((p) => p && p !== "-");
  if (parts.length === 0) return { status: "empty" };
  if (parts.every((p) => isNoneText(p))) return { status: "none" };
  const items = Array.from(
    new Set(parts.filter((p) => !isNoneText(p)).map(normalizePenyakitLabel))
  );
  return items.length > 0 ? { status: "items", items } : { status: "none" };
}

function getPreviousVisitsForPanel(
  item: KunjunganPosyandu,
  sasaranMaster: SasaranPosyandu | null | undefined,
  riwayat: KunjunganPosyandu[],
  tanggal: string,
  limit = 5
): KunjunganPosyandu[] {
  const refDate = normalizeDateInput(tanggal || getKunjunganTanggal(item));
  const currentId = String(item.id_kunjungan || "").trim();
  const currentSasaranId = String(
    item.id_sasaran || sasaranMaster?.id_sasaran || ""
  ).trim();
  const currentNik = String(item.nik || sasaranMaster?.nik || "")
    .replace(/\D/g, "")
    .trim();

  const seenIds = new Set<string>();
  const filtered: KunjunganPosyandu[] = [];

  for (const r of riwayat) {
    if (!r) continue;
    const rowId = String(r.id_kunjungan || "").trim();
    if (currentId && rowId && rowId === currentId) continue;

    const rowSasaranId = String(r.id_sasaran || "").trim();
    const rowNik = String(r.nik || "")
      .replace(/\D/g, "")
      .trim();

    if (currentSasaranId && rowSasaranId && rowSasaranId !== currentSasaranId) {
      const nikMatches = currentNik.length >= 10 && rowNik === currentNik;
      if (!nikMatches) continue;
    }

    const rowDate = getKunjunganTanggal(r);
    if (refDate) {
      if (!rowDate || !/^\d{4}-\d{2}-\d{2}$/.test(rowDate)) continue;
      // Kunjungan hari ini & masa depan tidak ikut ditampilkan
      if (rowDate >= refDate) continue;
    }

    const dedupeKey = rowId || `${rowDate}|${rowSasaranId}|${String(r.kelompok || "")}`;
    if (seenIds.has(dedupeKey)) continue;
    seenIds.add(dedupeKey);

    filtered.push(r);
  }

  filtered.sort((a, b) => {
    const da = getKunjunganTanggal(a);
    const db = getKunjunganTanggal(b);
    if (da !== db) return db.localeCompare(da);
    const ia = String(a.id_kunjungan || "");
    const ib = String(b.id_kunjungan || "");
    return ib.localeCompare(ia);
  });

  return limit > 0 ? filtered.slice(0, limit) : filtered;
}

function readPenyakitFromRecord(
  obj: Record<string, unknown> | null | undefined,
  keys: string[]
): PenyakitParsed {
  if (!obj) return { status: "empty" };
  for (const k of keys) {
    const parsed = parsePenyakitValue(obj[k]);
    if (parsed.status !== "empty") return parsed;
  }
  return { status: "empty" };
}

function resolveProfilField(
  sasaranMaster: SasaranPosyandu | null | undefined,
  item: KunjunganPosyandu,
  sortedPrevious: KunjunganPosyandu[],
  keys: string[]
): { data: PenyakitParsed; sourceLabel: string | null } {
  const fromMaster = readPenyakitFromRecord(
    sasaranMaster as Record<string, unknown> | null | undefined,
    keys
  );
  if (fromMaster.status !== "empty") {
    return { data: fromMaster, sourceLabel: "data sasaran" };
  }

  const fromCurrent = readPenyakitFromRecord(
    item as Record<string, unknown>,
    keys
  );
  if (fromCurrent.status !== "empty") {
    return { data: fromCurrent, sourceLabel: "data kunjungan" };
  }

  for (const prev of sortedPrevious) {
    const fromPrev = readPenyakitFromRecord(
      prev as Record<string, unknown>,
      keys
    );
    if (fromPrev.status !== "empty") {
      const tgl = getKunjunganTanggal(prev);
      return {
        data: fromPrev,
        sourceLabel: tgl ? `kunjungan ${formatTanggalID(tgl)}` : "kunjungan sebelumnya",
      };
    }
  }

  return { data: { status: "empty" }, sourceLabel: null };
}

function isFilledMetric(val: unknown): boolean {
  if (val === null || val === undefined) return false;
  const s = String(val).trim();
  if (!s || s === "-" || s.toLowerCase() === "null" || s.toLowerCase() === "undefined") {
    return false;
  }
  const n = Number(s);
  if (Number.isFinite(n) && n <= 0) return false;
  return true;
}

interface MetricBadgeItem {
  label: string;
  value: string;
  isAbnormal: boolean;
}

function buildRowMetrics(
  r: KunjunganPosyandu,
  fallbackJK: string | undefined
): MetricBadgeItem[] {
  const metrics: MetricBadgeItem[] = [];
  const jk = String(r.jenis_kelamin || fallbackJK || "");
  const kelompok = String(r.kelompok || r.kluster || "").trim().toLowerCase();

  const isAnak = isKlasterAnak(kelompok);
  const posisi = String(r.posisi_ukur || "").trim().toUpperCase();
  const detailObj =
    r.detail && typeof r.detail === "object"
      ? (r.detail as { anak?: Record<string, unknown> })
      : null;
  const anakDetail = detailObj?.anak || null;

  if (isFilledMetric(r.bb)) {
    metrics.push({ label: "BB", value: `${r.bb} kg`, isAbnormal: false });
  }
  if (isFilledMetric(r.tb)) {
    metrics.push({
      label: isAnak && posisi === "PB" ? "PB" : "TB",
      value: `${r.tb} cm`,
      isAbnormal: false,
    });
  }

  if (isAnak) {
    const lkVal = r.lingkar_kepala ?? anakDetail?.lingkar_kepala;
    if (isFilledMetric(lkVal)) {
      metrics.push({ label: "LK", value: `${lkVal} cm`, isAbnormal: false });
    }
    const bbu = String(r.bb_u_kategori ?? anakDetail?.bb_u_kategori ?? "").trim();
    if (bbu && bbu !== "-") {
      metrics.push({
        label: "BB/U",
        value: bbu,
        isAbnormal: /kurang|lebih/i.test(bbu),
      });
    }
    const tbu = String(r.tb_u_kategori ?? anakDetail?.tb_u_kategori ?? "").trim();
    if (tbu && tbu !== "-") {
      metrics.push({
        label: posisi === "PB" ? "PB/U" : "TB/U",
        value: tbu,
        isAbnormal: /pendek|tinggi/i.test(tbu),
      });
    }
    const bbtb = String(r.bb_tb_kategori ?? anakDetail?.bb_tb_kategori ?? "").trim();
    if (bbtb && bbtb !== "-") {
      metrics.push({
        label: posisi === "PB" ? "BB/PB" : "BB/TB",
        value: bbtb,
        isAbnormal: /buruk|kurang|lebih|obes/i.test(bbtb),
      });
    }
    const kpsp = String(r.kpsp ?? anakDetail?.kpsp ?? "").trim();
    if (kpsp && kpsp !== "-" && kpsp !== "Tidak Diperiksa") {
      metrics.push({
        label: "KPSP",
        value: kpsp,
        isAbnormal: /meragukan|menyimpang/i.test(kpsp),
      });
    }
    const vitA = String(r.vitamin_a ?? anakDetail?.vitamin_a ?? "").trim();
    if (vitA.toLowerCase() === "ya") {
      const vitJenis = String(r.vitamin_a_jenis ?? anakDetail?.vitamin_a_jenis ?? "").trim();
      metrics.push({
        label: "Vit A",
        value: vitJenis ? `Ya (${vitJenis})` : "Ya",
        isAbnormal: false,
      });
    }
  }

  const imtCalc = isAnak ? { value: null, kategori: "", isTinggi: false } : previewIMT(r.bb, r.tb);
  const rawImt = isAnak
    ? ""
    : isFilledMetric(r.imt)
      ? String(r.imt)
      : imtCalc.value !== null
        ? String(imtCalc.value)
        : "";
  if (rawImt) {
    const kat = String(r.kategori_imt || (imtCalc.value !== null ? imtCalc.kategori : "")).trim();
    const katLower = kat.toLowerCase();
    const isImtAbnormal =
      imtCalc.isTinggi ||
      katLower.includes("obes") ||
      katLower.includes("gemuk") ||
      katLower.includes("lebih") ||
      Number(rawImt) >= 23;
    metrics.push({
      label: "IMT",
      value: kat && kat !== "-" ? `${rawImt} (${kat})` : rawImt,
      isAbnormal: isImtAbnormal,
    });
  }

  if (isFilledMetric(r.sistol) || isFilledMetric(r.diastol)) {
    const td = previewTD(r.sistol, r.diastol);
    const sNum = Number(r.sistol);
    const dNum = Number(r.diastol);
    const isTdAbnormal =
      td.isTinggi ||
      (Number.isFinite(sNum) && sNum >= 140) ||
      (Number.isFinite(dNum) && dNum >= 90);
    metrics.push({
      label: "TD",
      value: `${r.sistol || "-"}/${r.diastol || "-"}`,
      isAbnormal: isTdAbnormal,
    });
  }

  if (isFilledMetric(r.gds)) {
    const gds = previewGDS(r.gds);
    metrics.push({
      label: "GDS",
      value: `${r.gds} mg/dL`,
      isAbnormal: gds.isTinggi || Number(r.gds) >= 200,
    });
  }

  if (isFilledMetric(r.lingkar_perut)) {
    const isLpAbnormal = jk ? isLingkarPerutBerisiko(r.lingkar_perut, jk) : false;
    metrics.push({
      label: "LP",
      value: `${r.lingkar_perut} cm`,
      isAbnormal: isLpAbnormal,
    });
  }

  if (isFilledMetric(r.lila)) {
    const lilaVal = Number(r.lila);
    const isLilaLow =
      Number.isFinite(lilaVal) &&
      ((kelompok === "lansia" && lilaVal < 21) ||
        (kelompok !== "lansia" && lilaVal > 0 && lilaVal < 23.5));
    metrics.push({
      label: "LiLA",
      value: `${r.lila} cm`,
      isAbnormal: isLilaLow,
    });
  }

  if (isFilledMetric(r.kolesterol)) {
    const kol = previewKolesterol(r.kolesterol);
    metrics.push({
      label: "Kolesterol",
      value: `${r.kolesterol} mg/dL`,
      isAbnormal: kol.isTinggi,
    });
  }

  if (isFilledMetric(r.asam_urat)) {
    const au = previewAsamUrat(r.asam_urat, jk);
    metrics.push({
      label: "Asam Urat",
      value: `${r.asam_urat} mg/dL`,
      isAbnormal: au.isTinggi,
    });
  }

  return metrics;
}

function KlusterTag({ value }: { value: string }) {
  const cleaned = value.trim();
  if (!cleaned) return null;
  if (
    cleaned === "Dewasa" ||
    cleaned === "Lansia" ||
    isKlasterAnak(cleaned)
  ) {
    return <KelompokBadge kelompok={cleaned} />;
  }
  return (
    <span className="inline-flex items-center rounded-md border border-[#D8D0C2] bg-[#FAF7F2] px-1.5 py-0.5 text-[12px] font-bold text-[#3D5550] sm:text-[10px]">
      {cleaned}
    </span>
  );
}

function PenyakitRow({
  prefix,
  data,
  badgeClass,
}: {
  prefix: string;
  data: PenyakitParsed;
  badgeClass: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[14px] font-semibold text-[#1E3B36] sm:text-xs">
        {prefix}:
      </span>
      {data.status === "items" ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {data.items.map((label) => (
            <span
              key={label}
              className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[13px] font-bold sm:text-[11px] ${badgeClass}`}
            >
              {label}
            </span>
          ))}
        </div>
      ) : data.status === "none" ? (
        <span className="text-[14px] font-medium text-[#0D6B5F] sm:text-xs">
          Tidak ada riwayat penyakit
        </span>
      ) : (
        <span className="text-[14px] italic text-[#6B7E79] sm:text-xs">
          Belum ada data riwayat penyakit
        </span>
      )}
    </div>
  );
}

export function Meja4RiwayatPanels({
  item,
  sasaranMaster,
  tanggal,
  riwayat,
  loading,
  errorMsg,
}: Meja4RiwayatPanelsProps) {
  // Di HP: Profil Penyakit terbuka bawaan, Riwayat tertutup bawaan.
  // Di laptop (lg:): keduanya selalu terbuka via kelas `lg:block`.
  const [profilOpenMobile, setProfilOpenMobile] = useState(true);
  const [riwayatOpenMobile, setRiwayatOpenMobile] = useState(false);

  const allPreviousSorted = useMemo(
    () => getPreviousVisitsForPanel(item, sasaranMaster, riwayat, tanggal, 0),
    [item, sasaranMaster, riwayat, tanggal]
  );

  const latestFive = useMemo(
    () => allPreviousSorted.slice(0, 5),
    [allPreviousSorted]
  );

  const profilDiri = useMemo(
    () =>
      resolveProfilField(sasaranMaster, item, allPreviousSorted, [
        "riwayat_diri",
        "riwayat_penyakit_diri",
      ]),
    [sasaranMaster, item, allPreviousSorted]
  );

  const profilKeluarga = useMemo(
    () =>
      resolveProfilField(sasaranMaster, item, allPreviousSorted, [
        "riwayat_keluarga",
        "riwayat_penyakit_keluarga",
      ]),
    [sasaranMaster, item, allPreviousSorted]
  );

  const diagnosisTerakhir = useMemo(() => {
    for (const prev of allPreviousSorted) {
      const diag = String(prev.diagnosis_meja4 ?? "").trim();
      if (diag && diag !== "-" && diag.toLowerCase() !== "null" && diag.toLowerCase() !== "undefined") {
        const tgl = getKunjunganTanggal(prev);
        return { text: diag, tanggal: tgl };
      }
    }
    return null;
  }, [allPreviousSorted]);

  const fallbackJK = sasaranMaster?.jenis_kelamin || item.jenis_kelamin;

  return (
    <div className="box-border w-full max-w-full space-y-[14px] sm:space-y-3">
      {/* PANEL 1: PROFIL PENYAKIT (read-only) */}
      <section
        aria-label="Profil Penyakit"
        className="overflow-hidden rounded-2xl border border-[#CBE5DF] bg-[#F5FBF9]"
      >
        <button
          type="button"
          onClick={() => setProfilOpenMobile((v) => !v)}
          aria-expanded={profilOpenMobile}
          className="flex min-h-[52px] w-full items-center justify-between gap-2 px-[14px] py-3 text-left lg:pointer-events-none lg:min-h-0 lg:px-4 lg:py-3"
        >
          <div className="flex min-w-0 items-center gap-2">
            <HeartPulse className="h-4 w-4 shrink-0 text-[#0D6B5F]" />
            <h3 className="text-[16px] font-bold text-[#12332D] sm:text-sm">
              Profil Penyakit
            </h3>
          </div>
          <span className="shrink-0 text-[#0D6B5F] lg:hidden">
            {profilOpenMobile ? (
              <ChevronUp className="h-5 w-5" />
            ) : (
              <ChevronDown className="h-5 w-5" />
            )}
          </span>
        </button>

        <div
          className={`border-t border-[#D8EAE5] px-[14px] py-3 lg:block lg:px-4 ${
            profilOpenMobile ? "block" : "hidden"
          }`}
        >
          <div className="space-y-2.5 sm:space-y-2">
            <PenyakitRow
              prefix="Penyakit diri"
              data={profilDiri.data}
              badgeClass="border-[#F5C2C7] bg-[#FFF5F5] text-[#9E1C2B]"
            />
            <PenyakitRow
              prefix="Penyakit keluarga"
              data={profilKeluarga.data}
              badgeClass="border-[#F3D892] bg-[#FEF9EC] text-[#9A6200]"
            />
            <div className="flex flex-wrap items-baseline gap-1.5 border-t border-[#D8EAE5] pt-2">
              <span className="text-[14px] font-semibold text-[#1E3B36] sm:text-xs">
                Diagnosis terakhir:
              </span>
              {diagnosisTerakhir ? (
                <span className="text-[14px] font-bold text-[#12332D] break-words sm:text-xs">
                  {diagnosisTerakhir.text}
                  {diagnosisTerakhir.tanggal ? (
                    <span className="ml-1.5 font-medium text-[#546B66]">
                      ({formatTanggalID(diagnosisTerakhir.tanggal)})
                    </span>
                  ) : null}
                </span>
              ) : (
                <span className="text-[14px] italic text-[#6B7E79] sm:text-xs">
                  Belum ada diagnosis sebelumnya.
                </span>
              )}
            </div>
          </div>
          {(profilDiri.sourceLabel || profilKeluarga.sourceLabel) ? (
            <p className="mt-2 text-[12px] text-[#546B66] sm:text-[11px]">
              Sumber:{" "}
              {profilDiri.sourceLabel === profilKeluarga.sourceLabel &&
              profilDiri.sourceLabel
                ? profilDiri.sourceLabel
                : [
                    profilDiri.sourceLabel ? `Diri (${profilDiri.sourceLabel})` : "",
                    profilKeluarga.sourceLabel
                      ? `Keluarga (${profilKeluarga.sourceLabel})`
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
            </p>
          ) : null}
        </div>
      </section>

      {/* PANEL 2: RIWAYAT PEMERIKSAAN SEBELUMNYA (read-only) */}
      <section
        aria-label="Riwayat Pemeriksaan Sebelumnya"
        className="overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white"
      >
        <button
          type="button"
          onClick={() => setRiwayatOpenMobile((v) => !v)}
          aria-expanded={riwayatOpenMobile}
          className="flex min-h-[52px] w-full items-center justify-between gap-2 px-[14px] py-3 text-left lg:pointer-events-none lg:min-h-0 lg:px-4 lg:py-3"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <History className="h-4 w-4 shrink-0 text-[#0D6B5F]" />
            <h3 className="text-[16px] font-bold text-[#12332D] sm:text-sm">
              Riwayat Pemeriksaan Sebelumnya
            </h3>
            {latestFive.length > 0 ? (
              <span className="text-[13px] font-semibold text-[#546B66] sm:text-xs">
                ({latestFive.length} terakhir)
              </span>
            ) : null}
          </div>
          <span className="shrink-0 text-[#546B66] lg:hidden">
            {riwayatOpenMobile ? (
              <ChevronUp className="h-5 w-5" />
            ) : (
              <ChevronDown className="h-5 w-5" />
            )}
          </span>
        </button>

        <div
          className={`border-t border-[#EFEAE0] px-[14px] py-3 lg:block lg:px-4 ${
            riwayatOpenMobile ? "block" : "hidden"
          }`}
        >
          {errorMsg ? (
            <p
              role="alert"
              className="mb-2.5 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3 py-2 text-[13px] font-medium text-[#9E1C2B] sm:text-xs"
            >
              {errorMsg}
            </p>
          ) : null}

          {loading && latestFive.length === 0 ? (
            <div className="flex items-center gap-2 py-2 text-[14px] text-[#546B66] sm:text-xs">
              <Loader2 className="h-4 w-4 animate-spin text-[#0F766E]" />
              <span>Memuat riwayat pemeriksaan sebelumnya...</span>
            </div>
          ) : latestFive.length === 0 ? (
            <p className="text-[14px] font-medium text-[#546B66] sm:text-xs">
              Belum ada riwayat pemeriksaan sebelumnya. Ini kunjungan pertama.
            </p>
          ) : (
            <div className="divide-y divide-[#EFEAE0]">
              {loading ? (
                <div className="flex items-center gap-1.5 pb-2 text-[12px] text-[#546B66]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F766E]" />
                  <span>Memperbarui riwayat terbaru...</span>
                </div>
              ) : null}

              {latestFive.map((r, idx) => {
                const tgl = getKunjunganTanggal(r);
                const kluster = String(
                  r.kelompok || r.kluster || sasaranMaster?.kelompok || ""
                ).trim();
                const metrics = buildRowMetrics(r, fallbackJK);
                const rujuk = isItemRujuk(r);

                return (
                  <div
                    key={r.id_kunjungan || `${tgl}-${idx}`}
                    className="py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[14px] font-bold text-[#12332D] sm:text-xs">
                        {formatTanggalID(tgl)}
                      </span>
                      {kluster ? <KlusterTag value={kluster} /> : null}
                      {r.jenis_kunjungan ? (
                        <JenisBadge jenis={r.jenis_kunjungan} />
                      ) : null}
                      {rujuk ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#FDECEE] px-1.5 py-0.5 text-[12px] font-bold text-[#B4233D] sm:text-[10px]">
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          <span>Dirujuk</span>
                        </span>
                      ) : null}
                    </div>

                    {metrics.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {metrics.map((m) => (
                          <span
                            key={m.label}
                            className={`inline-flex items-baseline gap-1 rounded-lg border px-2 py-0.5 text-[13px] sm:text-[11px] ${
                              m.isAbnormal
                                ? "border-[#F5C2C7] bg-[#FFF5F5] text-[#B4233D]"
                                : "border-[#E5DDD0] bg-[#FCFBF8] text-[#1E3B36]"
                            }`}
                          >
                            <span className="font-medium opacity-80">{m.label}:</span>
                            <strong
                              className={`font-mono font-bold ${
                                m.isAbnormal ? "text-[#B4233D]" : "text-[#12332D]"
                              }`}
                            >
                              {m.value}
                            </strong>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-[13px] italic text-[#6B7E79] sm:text-[11px]">
                        Tidak ada angka pemeriksaan tercatat pada kunjungan ini.
                      </p>
                    )}

                    {(() => {
                      const diag = String(r.diagnosis_meja4 ?? "").trim();
                      if (!diag || diag === "-" || diag.toLowerCase() === "null" || diag.toLowerCase() === "undefined") {
                        return null;
                      }
                      return (
                        <p className="mt-1.5 text-[13px] text-[#1E3B36] break-words sm:text-xs">
                          <span className="font-semibold text-[#546B66]">Diagnosis:</span>{" "}
                          <strong className="font-bold text-[#12332D]">{diag}</strong>
                        </p>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
