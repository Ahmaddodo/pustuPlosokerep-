import { Loader2 } from "lucide-react";

interface SpinnerProps {
  label?: string;
  size?: "sm" | "md" | "lg";
}

export function Spinner({ label, size = "md" }: SpinnerProps) {
  const iconClass =
    size === "sm" ? "h-4 w-4" : size === "lg" ? "h-8 w-8" : "h-6 w-6";

  return (
    <div className="flex flex-col items-center justify-center gap-2.5 text-[#0D7A6E]">
      <Loader2 className={`${iconClass} animate-spin`} aria-hidden="true" />
      {label ? (
        <span className="text-sm font-medium text-[#4A635E]">{label}</span>
      ) : null}
    </div>
  );
}
