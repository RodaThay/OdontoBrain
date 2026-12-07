import { CalendarField } from "@/components/ui/CalendarField";
import { money } from "@/lib/demo-format";
import { cn } from "@/lib/utils";

export function MonthPicker({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  return (
    <label className="form-label print:hidden">
      Competência
      <CalendarField mode="month" required aria-label="Competência" value={month} onValueChange={(value) => value && onChange(value)} className="min-w-40" />
    </label>
  );
}

export function MoneyBars({ title, items }: { title: string; items: { label: string; amount: number; tone?: string }[] }) {
  const highest = Math.max(1, ...items.map(({ amount }) => amount));
  return (
    <figure aria-label={title} className="surface-card rounded-lg p-4 sm:p-5">
      <figcaption className="mb-4 font-semibold">{title}</figcaption>
      {items.length ? <ul className="space-y-3">
        {items.map(({ label, amount, tone }) => (
          <li key={label} className="space-y-1.5">
            <div className="flex justify-between gap-3 text-sm"><span className="text-slate-700">{label}</span><strong className="whitespace-nowrap text-slate-900 tabular-nums">{money(amount)}</strong></div>
            <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={cn("h-full rounded-full bg-primary", tone)} style={{ width: `${amount / highest * 100}%` }} /></div>
          </li>
        ))}
      </ul> : <p className="text-sm text-slate-600">Nenhum lançamento no período.</p>}
    </figure>
  );
}
