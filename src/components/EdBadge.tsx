import type { EdLevel } from "../types";
import { formatEdSisaHari, getEdStyle } from "../utils/format";

interface EdBadgeProps {
  level: EdLevel;
  sisaHari?: number | string | null;
  compact?: boolean;
}

export function EdBadge({ level, sisaHari, compact = false }: EdBadgeProps) {
  const style = getEdStyle(level);
  const hariText = formatEdSisaHari(sisaHari, level);

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span
        className={`inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${style.badgeClass}`}
      >
        {style.label}
      </span>
      {hariText ? (
        <span
          className={`whitespace-nowrap font-mono tabular-nums ${
            compact ? "text-xs" : "text-xs"
          } ${
            level === "sudah_ed"
              ? "font-semibold text-[#7A1020]"
              : level === "hampir_ed"
                ? "font-semibold text-[#B4233D]"
                : level === "hati_hati"
                  ? "font-medium text-[#9A6200]"
                  : "text-[#4A635E]"
          }`}
        >
          {hariText}
        </span>
      ) : null}
    </div>
  );
}
