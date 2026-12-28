import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { NormalGangguan, YaTidak } from "../../posyanduTypes";

interface AccordionSectionProps {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}

export function AccordionSection({
  title,
  subtitle,
  badge,
  defaultOpen = false,
  children,
}: AccordionSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="box-border w-full max-w-full overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-expanded={open}
        className="flex min-h-12 w-full items-center justify-between gap-2 px-3.5 py-3 text-left transition-colors hover:bg-[#FAF7F2] sm:px-4"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-[#12332D] sm:text-base">
              {title}
            </h3>
            {badge}
          </div>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-[#546B66]">{subtitle}</p>
          ) : null}
        </div>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F5F1E8] text-[#3D5550]">
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>
      {open ? (
        <div className="border-t border-[#EFEAE0] p-3.5 sm:p-4">{children}</div>
      ) : null}
    </section>
  );
}

interface YaTidakToggleProps {
  label: string;
  value: YaTidak;
  onChange: (val: YaTidak) => void;
  warnWhenYa?: boolean;
}

export function YaTidakToggle({
  label,
  value,
  onChange,
  warnWhenYa = false,
}: YaTidakToggleProps) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-[#ECE4D8] bg-[#FCFBF8] p-2.5 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-xs font-medium leading-snug text-[#162E2A] sm:text-sm">
        {label}
      </span>
      <div className="grid shrink-0 grid-cols-2 gap-1.5 sm:w-36">
        <button
          type="button"
          onClick={() => onChange("Ya")}
          className={`h-11 rounded-xl border text-xs font-bold transition-colors ${
            value === "Ya"
              ? warnWhenYa
                ? "border-[#C62839] bg-[#C62839] text-white"
                : "border-[#0F766E] bg-[#0F766E] text-white"
              : "border-[#D8D0C2] bg-white text-[#3D5550] hover:bg-[#F5F1E8]"
          }`}
        >
          Ya
        </button>
        <button
          type="button"
          onClick={() => onChange("Tidak")}
          className={`h-11 rounded-xl border text-xs font-bold transition-colors ${
            value === "Tidak"
              ? "border-[#3D5550] bg-[#3D5550] text-white"
              : "border-[#D8D0C2] bg-white text-[#3D5550] hover:bg-[#F5F1E8]"
          }`}
        >
          Tidak
        </button>
      </div>
    </div>
  );
}

interface NormalGangguanToggleProps {
  label: string;
  value: NormalGangguan;
  onChange: (val: NormalGangguan) => void;
}

export function NormalGangguanToggle({
  label,
  value,
  onChange,
}: NormalGangguanToggleProps) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-[#ECE4D8] bg-[#FCFBF8] p-2.5 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-xs font-medium leading-snug text-[#162E2A] sm:text-sm">
        {label}
      </span>
      <div className="grid shrink-0 grid-cols-2 gap-1.5 sm:w-44">
        <button
          type="button"
          onClick={() => onChange("Normal")}
          className={`h-11 rounded-xl border text-xs font-bold transition-colors ${
            value === "Normal"
              ? "border-[#0F766E] bg-[#0F766E] text-white"
              : "border-[#D8D0C2] bg-white text-[#3D5550] hover:bg-[#F5F1E8]"
          }`}
        >
          Normal
        </button>
        <button
          type="button"
          onClick={() => onChange("Gangguan")}
          className={`h-11 rounded-xl border text-xs font-bold transition-colors ${
            value === "Gangguan"
              ? "border-[#C62839] bg-[#C62839] text-white"
              : "border-[#D8D0C2] bg-white text-[#3D5550] hover:bg-[#F5F1E8]"
          }`}
        >
          Gangguan
        </button>
      </div>
    </div>
  );
}

export function JenisBadge({ jenis }: { jenis?: string }) {
  const isLama = String(jenis || "").trim().toLowerCase() === "lama";
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${
        isLama
          ? "border-[#BEE3DA] bg-[#E7F5F1] text-[#0D6B5F]"
          : "border-[#F2C9D8] bg-[#FCE8EF] text-[#9A2F58]"
      }`}
    >
      {isLama ? "Lama" : "Baru"}
    </span>
  );
}

export function KelompokBadge({ kelompok }: { kelompok?: string }) {
  const isLansia = String(kelompok || "").toLowerCase() === "lansia";
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
        isLansia
          ? "border-[#F3D892] bg-[#FEF6E0] text-[#9A6200]"
          : "border-[#D8D0C2] bg-[#F5F1E8] text-[#3D5550]"
      }`}
    >
      {isLansia ? "Lansia" : "Dewasa"}
    </span>
  );
}
