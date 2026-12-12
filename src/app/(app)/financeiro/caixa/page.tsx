"use client";

import { DataImporterModal } from "@/components/ui/DataImporterModal";
import { CustomSelect, SelectOption, SelectGroup } from "@/components/ui/CustomSelect";
import { CalendarField } from "@/components/ui/CalendarField";
import { ArrowDownLeft, ArrowUpRight, Plus, Trash2, Wallet } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { MoneyBars, MonthPicker } from "@/components/ui/FinanceUi";
import { MetricCard, OperationDialog, OperationFeedback } from "@/components/ui/OperationsUi";
import { cashCategories, cashRows, sumMoney } from "@/lib/calculations/finance";
import { clinicDate, formatShortDate, money } from "@/lib/demo-format";
import type { CashCategory } from "@/store/demo-data";
import { useClinicRole } from "@/store/clinic-profile";
import { useOdontoBrain } from "@/store/odontobrain-context";

export default function CashPage() {
  const { data, addCashEntry, removeCashEntry, excludeReceiptMovement } = useOdontoBrain();
  const { isDoctor } = useClinicRole();
  const today = clinicDate();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  if (!data) return <DemoLoading title="Fluxo de Caixa" />;

  const rows = cashRows(data, month);
  const pendingEntries = data.cashEntries.filter(({ status, date }) => status === "open" && date.startsWith(month)).map((entry) => ({ ...entry, receiptId: null }));
  const movements = [...rows, ...pendingEntries].sort((a, b) => b.date.localeCompare(a.date));
  const isIncome = (category: CashCategory | "receipt") => category === "receipt" || category === "otherIncome";
  const income = sumMoney(rows.filter(({ category }) => isIncome(category)).map(({ amount }) => amount));
  const expense = sumMoney(rows.filter(({ category }) => !isIncome(category)).map(({ amount }) => amount));
  const result = sumMoney([income, -expense]);
  const fixed = sumMoney(data.clinic.fixedCosts.map(({ amount }) => amount));
  const coverage = fixed > 0 ? Math.round(income / fixed * 100) : 0;
  const distribution = Object.entries(cashCategories).filter(([category]) => !isIncome(category as CashCategory)).map(([category, label]) => ({
    label, amount: sumMoney(rows.filter((row) => row.category === category).map(({ amount }) => amount)),
  })).filter(({ amount }) => amount > 0).sort((a, b) => b.amount - a.amount);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const date = String(form.get("date"));
    setPending(true);
    const result = await addCashEntry({ date, description: String(form.get("description")), amount: Number(form.get("amount")), category: String(form.get("category")) as CashCategory });
    setPending(false);
    setFormError(result);
    if (!result) {
      setMonth(date.slice(0, 7));
      setNotice("Lançamento registrado.");
      dialog.current?.close();
    }
  }

  async function remove(row: (typeof rows)[number]) {
    const explanation = row.category === "receipt" ? " As taxas de cartão e o laboratório vinculados também sairão do caixa." : "";
    if (!window.confirm(`Excluir “${row.description}” do Fluxo de Caixa?${explanation}`)) return;
    setPending(true);
    const outcome = row.receiptId && (row.category === "receipt" || row.category === "card" || row.category === "lab")
      ? await excludeReceiptMovement(row.receiptId, row.category)
      : await removeCashEntry(row.id);
    setPending(false);
    setError(outcome);
    setNotice(outcome ? "" : "Lançamento removido do Fluxo de Caixa.");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1>Fluxo de Caixa</h1>
        <div className="flex flex-wrap items-end gap-3">
          <MonthPicker month={month} onChange={setMonth} />
          <DataImporterModal kind="cash" />
          <button type="button" className="button-primary" onClick={() => { formRef.current?.reset(); setFormError(null); setError(null); setNotice(""); dialog.current?.showModal(); }}><Plus size={17} strokeWidth={1.75} /> Novo Lançamento</button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Resultado líquido do mês" value={money(result)} icon={Wallet} tone={result < 0 ? "danger" : undefined} />
        <MetricCard label="Entradas" value={money(income)} icon={ArrowDownLeft} />
        <MetricCard label="Saídas" value={money(expense)} icon={ArrowUpRight} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="surface-card rounded-lg p-5">
          <h2 className="font-semibold">Cobertura das contas fixas</h2>
          <p className="mt-5 text-3xl font-semibold text-teal-900 tabular-nums">{fixed > 0 ? `${coverage}%` : "—"}</p>
          <progress className="goal-progress mt-3 block w-full" aria-label="Cobertura das contas fixas" max={100} value={Math.min(coverage, 100)} />
          <p className="mt-3 text-sm text-slate-600 tabular-nums">{money(income)} em entradas para {money(fixed)} de custos fixos planejados.</p>
        </section>
        <MoneyBars title="Distribuição de despesas" items={distribution} />
      </div>
      <OperationFeedback error={error} notice={notice} />
      <section className="surface-card overflow-hidden rounded-lg">
        <h2 className="border-b border-card-border px-5 py-4 font-semibold">Entradas e saídas</h2>
        {movements.length ? <div className="overflow-x-auto"><table className="data-table min-w-[38rem]">
          <thead><tr><th scope="col">Data</th><th scope="col">Descrição</th><th scope="col">Categoria</th><th scope="col">Tipo</th><th scope="col" className="text-right">Valor</th><th scope="col" aria-label="Ações" /></tr></thead>
          <tbody>{movements.map((row) => <tr key={row.id}>
            <td className="whitespace-nowrap tabular-nums">{formatShortDate(row.date)}</td><td className="font-medium">{row.description}{"status" in row && row.status === "open" && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800">Em aberto</span>}</td><td>{row.category === "receipt" ? "Recebíveis" : ("categoryLabel" in row && row.categoryLabel) || cashCategories[row.category]}</td>
            <td className={isIncome(row.category) ? "text-teal-800" : "text-slate-600"}>{isIncome(row.category) ? "Entrada" : "Saída"}</td>
            <td className="text-right font-semibold whitespace-nowrap tabular-nums">{isIncome(row.category) ? "+" : "−"} {money(row.amount)}</td>
            <td className="w-12 text-right">{isDoctor && <button type="button" aria-label={`Excluir ${row.description}`} disabled={pending} onClick={() => void remove(row)}
              className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-[#DC2626] disabled:opacity-50"><Trash2 size={16} strokeWidth={1.75} /></button>}</td>
          </tr>)}</tbody>
        </table></div> : <p className="p-5 text-sm text-slate-600">Nenhum lançamento nesta competência.</p>}
      </section>
      <OperationDialog ref={dialog} title="Novo Lançamento" headingId="cash-entry-title" onClose={() => dialog.current?.close()}>
        <form ref={formRef} onSubmit={submit} className="grid gap-4 p-5">
          <label className="form-label">Descrição<input required maxLength={120} name="description" className="field" /></label>
          <label className="form-label">Categoria<CustomSelect name="category" aria-label="Categoria" className="">
            <SelectGroup label="Entrada"><SelectOption value="otherIncome">Outras entradas</SelectOption></SelectGroup>
            <SelectGroup label="Saída">{Object.entries(cashCategories).filter(([key]) => key !== "otherIncome").map(([key, label]) => <SelectOption key={key} value={key}>{label}</SelectOption>)}</SelectGroup>
          </CustomSelect></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="form-label">Data<CalendarField required name="date" max={today} defaultValue={today} className="field"  /></label>
            <label className="form-label">Valor (R$)<input required name="amount" type="number" min="0.01" step="0.01" className="field" /></label>
          </div>
          <OperationFeedback error={formError} />
          <div className="flex justify-end gap-2"><button type="button" className="button-secondary" onClick={() => dialog.current?.close()}>Cancelar</button><button type="submit" disabled={pending} className="button-primary disabled:opacity-50">Salvar lançamento</button></div>
        </form>
      </OperationDialog>
    </div>
  );
}
