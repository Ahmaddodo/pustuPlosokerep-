import { CheckCircle2, AlertCircle, X } from "lucide-react";

export interface ToastMessage {
  id: number;
  type: "success" | "error";
  text: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onClose: () => void;
}

export function Toast({ toast, onClose }: ToastProps) {
  if (!toast) return null;

  const isSuccess = toast.type === "success";

  return (
    <div
      role={isSuccess ? "status" : "alert"}
      className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-md sm:left-auto sm:right-6 sm:bottom-6 sm:w-full print:hidden"
    >
      <div
        className={`flex items-start gap-3 rounded-xl border px-4 py-3.5 shadow-lg transition-transform duration-150 ${
          isSuccess
            ? "border-[#BEE3DA] bg-[#F2FBF8] text-[#0B5A50]"
            : "border-[#F5C2C7] bg-[#FFF5F5] text-[#9E1C2B]"
        }`}
      >
        {isSuccess ? (
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0D7A6E]" />
        ) : (
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#C62839]" />
        )}
        <p className="flex-1 text-sm font-medium leading-snug">{toast.text}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup pemberitahuan"
          className="shrink-0 rounded-lg p-1 opacity-70 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
