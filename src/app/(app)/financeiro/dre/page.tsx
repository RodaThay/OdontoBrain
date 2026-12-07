"use client";

import { Download, Printer } from "lucide-react";
import { useState } from "react";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { MonthPicker } from "@/components/ui/FinanceUi";
import { calculateDre } from "@/lib/calculations/dre";
import { clinicDate, formatDate, money } from "@/lib/demo-format";
import { cn } from "@/lib/utils";
import { useOdontoBrain } from "@/store/odontobrain-context";

const percentFormat = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });

export default function DrePage() {
  const { data } = useOdontoBrain();
  const [month, setMonth] = useState(() => clinicDate().slice(0, 7));
  if (!data) return <DemoLoading title="Relatórios & DRE" />;

  const rows = calculateDre(data, month);
  const monthLabel = formatDate(`${month}-01`, { month: "long", year: "numeric" });

  function exportCsv() {
    const format = (value: number) => value.toFixed(2).replace(".", ",");
    const csv = ["Conta;Valor (R$);% da receita bruta", ...rows.map((row) => `"${row.label}";${format(row.amount)};${row.percent === null ? "" : format(row.percent)}`)].join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `odontobrain-dre-${month}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return (
    <article className="print-report space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1>Relatórios &amp; DRE</h1><p className="mt-1.5 text-sm text-slate-600">{data.clinic.name} · {monthLabel}</p></div>
        <div className="flex flex-wrap items-end gap-2 print:hidden">
          <MonthPicker month={month} onChange={setMonth} />
          <button type="button" className="button-secondary" onClick={exportCsv}><Download size={17} strokeWidth={1.75} /> Exportar CSV</button>
          <button type="button" className="button-secondary" onClick={() => window.print()}><Printer size={17} strokeWidth={1.75} /> Imprimir PDF</button>
        </div>
      </div>
      <section className="surface-card overflow-hidden rounded-lg">
        <div className="border-b border-card-border px-5 py-4">
          <h2 className="font-semibold">DRE Gerencial</h2>
          <p className="mt-1 text-sm text-slate-600">Receitas pela data de emissão. A coluna vertical usa a receita bruta como base.</p>
        </div>
        <div className="overflow-x-auto print:overflow-visible">
          <table className="data-table min-w-[25rem] print:min-w-0">
            <thead><tr><th scope="col">Conta</th><th scope="col" className="text-right">Valor (R$)</th><th scope="col" className="text-right">% da receita bruta</th></tr></thead>
            <tbody>{rows.map((row, index) => <tr key={row.label} className={cn(row.subtotal && "font-semibold", index === rows.length - 1 && "bg-teal-50 text-teal-950")}>
              <td>{row.label}</td><td className="text-right whitespace-nowrap tabular-nums">{money(row.amount)}</td><td className="text-right whitespace-nowrap tabular-nums">{row.percent === null ? "—" : percentFormat.format(row.percent / 100)}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <p className="border-t border-card-border px-5 py-3 text-xs text-slate-600">Insumos variáveis incluem laboratório, comissões e outras despesas variáveis lançadas. Despesas fixas consideram os lançamentos da competência.</p>
      </section>
    </article>
  );
}
