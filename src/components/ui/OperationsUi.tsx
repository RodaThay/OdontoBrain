import { X, type LucideIcon } from "lucide-react";
import type { ReactNode, Ref, SyntheticEvent } from "react";
import { cn } from "@/lib/utils";

export function MetricCard({ label, value, icon: Icon, detail, tone }: { label: string; value: ReactNode; icon: LucideIcon; detail?: ReactNode; tone?: "danger" }) {
  return (
    <div className="surface-card rounded-lg p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-slate-600">{label}</h2>
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-800", tone === "danger" && "bg-red-50 text-red-700")}>
          <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
        </span>
      </div>
      <p className={cn("mt-1 text-2xl font-semibold tracking-tight tabular-nums", tone === "danger" && "text-red-700")}>{value}</p>
      {detail && <p className="mt-1 text-xs text-slate-600 tabular-nums">{detail}</p>}
    </div>
  );
}

export function OperationDialog({ ref, title, headingId, onClose, onDismiss, children, className, onCancel }: { ref: Ref<HTMLDialogElement>; title: string; headingId: string; onClose: () => void; onDismiss?: () => void; children: ReactNode; className?: string; onCancel?: (event: SyntheticEvent<HTMLDialogElement>) => void }) {
  return (
    <dialog ref={ref} onClose={onDismiss} onCancel={onCancel} aria-labelledby={headingId} className={cn("demo-dialog print:hidden", className)}>
      <div className="flex items-center justify-between gap-3 border-b border-card-border px-5 py-4">
        <h2 id={headingId} className="text-lg font-semibold">{title}</h2>
        <button type="button" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Fechar" onClick={onClose}><X size={19} strokeWidth={1.75} aria-hidden="true" /></button>
      </div>
      {children}
    </dialog>
  );
}

export function OperationFeedback({ error, notice }: { error?: string | null; notice?: string | null }) {
  if (error) return <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">{error}</p>;
  if (notice) return <p role="status" className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm text-teal-900">{notice}</p>;
  return null;
}
