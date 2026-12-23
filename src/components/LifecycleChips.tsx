const SIKLUS_HIDUP = [
  { label: "Ibu Hamil", color: "bg-[#FCE8EF] text-[#9A2F58] border-[#F4C6D7]" },
  { label: "Bayi & Balita", color: "bg-[#E6F5F1] text-[#0D6B5F] border-[#BBE2D8]" },
  { label: "Anak Sekolah", color: "bg-[#FEF6E4] text-[#8E5B00] border-[#F2DAA5]" },
  { label: "Remaja", color: "bg-[#FBECEF] text-[#943350] border-[#F0C8D4]" },
  { label: "Dewasa", color: "bg-[#E9F3F2] text-[#175B58] border-[#C1DFDC]" },
  { label: "Lansia", color: "bg-[#F3EFE6] text-[#5B4F3B] border-[#DFD6C3]" },
];

interface LifecycleChipsProps {
  compact?: boolean;
}

export function LifecycleChips({ compact = false }: LifecycleChipsProps) {
  return (
    <div
      aria-label="Siklus Hidup Posyandu ILP"
      className="flex flex-wrap items-center gap-2"
    >
      {SIKLUS_HIDUP.map((item) => (
        <span
          key={item.label}
          className={`inline-flex items-center whitespace-nowrap rounded-lg border font-medium ${item.color} ${
            compact ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-xs sm:text-sm"
          }`}
        >
          {item.label}
        </span>
      ))}
    </div>
  );
}
