"use client";

import { CalendarField } from "@/components/ui/CalendarField";
import { CalendarClock, CircleAlert, WalletCards } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { MoneyBars } from "@/components/ui/FinanceUi";
import { MetricCard, OperationDialog, OperationFeedback } from "@/components/ui/OperationsUi";
import { receiptDate, sumMoney } from "@/lib/calculations/finance";
import { clinicDate, formatShortDate, money } from "@/lib/demo-format";
import { useOdontoBrain } from "@/store/odontobrain-context";

export default function ReceivablesPage() {
  const { data, settleReceivable } = useOdontoBrain();
  const [filter, setFilter] = useState("open");
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const today = clinicDate();
  if (!data) return <DemoLoading title="Recebíveis" />;

  const entries = data.financialEntries.filter((entry) => entry.status !== "denied");
  const open = entries.filter((entry) => entry.status === "open");
  const overdue = open.filter((entry) => entry.dueOn < today);
  const dueToday = open.filter((entry) => entry.dueOn === today);
  const sum = (items: typeof entries) => sumMoney(items.map(({ amount }) => amount));
  const currentMonth = today.slice(0, 7);
  const chart = [
    { label: "Atrasado", amount: sum(overdue), tone: "bg-red-600" },
    { label: "Este Mês", amount: sum(open.filter(({ dueOn }) => dueOn >= today && dueOn.startsWith(currentMonth))) },
    { label: "Próximos meses", amount: sum(open.filter(({ dueOn }) => dueOn.slice(0, 7) > currentMonth)), tone: "bg-sky-700" },
  ];
  const rows = entries.filter((entry) => filter === "all" || filter === entry.status).sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  const selected = entries.find(({ id }) => id === selectedId);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    const result = await settleReceivable(selected.id, {
      date: String(form.get("date")),
      cardFee: Number(form.get("cardFee")),
      laboratoryCost: Number(form.get("lab")),
      dentistId: String(form.get("dentist")),
    });
    setPending(false);
    setError(result);
    if (!result) {
      dialog.current?.close();
      setNotice("Baixa registrada. A entrada já está no Fluxo de Caixa.");
    }
  }

  return (
    <div className="space-y-5">
      <h1>Recebíveis</h1>
      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Total a Receber" value={money(sum(open))} icon={WalletCards} detail={`${open.length} lançamentos em aberto`} />
        <MetricCard label="Parcelas Vencidas" value={money(sum(overdue))} icon={CircleAlert} detail={`${overdue.length} em atraso`} tone="danger" />
        <MetricCard label="Vence Hoje" value={money(sum(dueToday))} icon={CalendarClock} detail={`${dueToday.length} com vencimento hoje`} />
      </div>
      <MoneyBars title="Previsão de entradas" items={chart} />
      <OperationFeedback notice={notice} />
      <section aria-label="Lista de cobrança" className="surface-card overflow-hidden rounded-lg">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <h2 className="font-semibold">Lista de cobrança</h2>
          <select className="field w-auto" aria-label="Status da cobrança" value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="open">Em aberto</option><option value="received">Recebidos</option><option value="all">Todos</option>
          </select>
        </div>
        {rows.length ? <div className="overflow-x-auto">
          <table className="data-table min-w-[45rem] border-t border-card-border">
            <thead><tr><th scope="col">Paciente</th><th scope="col">Lançamento</th><th scope="col">Vencimento</th><th scope="col">Status</th><th scope="col" className="text-right">Valor</th><th scope="col">Ações</th></tr></thead>
            <tbody>{rows.map((entry) => {
              const late = entry.status === "open" && entry.dueOn < today;
              return <tr key={entry.id}>
                <td className="font-medium">{data.patients.find(({ id }) => id === entry.patientId)?.name}</td>
                <td>{entry.quoteId ? <Link className="font-medium text-teal-800 hover:underline" href={`/orcamentos/${entry.quoteId}`}>{entry.description}</Link> : entry.description}</td>
                <td className="whitespace-nowrap tabular-nums">{formatShortDate(entry.dueOn)}</td>
                <td className={late ? "font-medium text-red-700" : "text-slate-600"}>{late ? "Vencido" : entry.status === "received" ? "Recebido" : "Em aberto"}</td>
                <td className="text-right font-semibold whitespace-nowrap tabular-nums">{money(entry.amount)}</td>
                <td>{entry.status === "open" ? <button type="button" className="button-secondary min-h-8 whitespace-nowrap px-2.5 py-1 text-xs" onClick={() => {
                  setSelectedId(entry.id);
                  setError(null);
                  setNotice("");
                  dialog.current?.showModal();
                }}>Dar Baixa</button> : <time className="text-xs whitespace-nowrap text-slate-600 tabular-nums" dateTime={receiptDate(entry)}>{formatShortDate(receiptDate(entry))}</time>}</td>
              </tr>;
            })}</tbody>
          </table>
        </div> : <p className="border-t border-card-border p-4 text-sm text-slate-600">Nenhum lançamento neste filtro.</p>}
      </section>
      <OperationDialog ref={dialog} title="Dar Baixa" headingId="settle-title" onClose={() => dialog.current?.close()}>
        {selected && <form key={selected.id} className="grid gap-4 p-5" onSubmit={submit}>
          <p className="text-sm text-slate-600">{selected.description} · <strong className="text-slate-900 tabular-nums">{money(selected.amount)}</strong></p>
          <label className="form-label">Data do recebimento<CalendarField required name="date" min={selected.billedOn} max={today} defaultValue={today} className="field"  /></label>
          <label className="form-label">Dentista responsável<select name="dentist" aria-label="Dentista responsável" defaultValue={selected.dentistId ?? ""} className="field"><option value="">Sem atribuição</option>{data.dentists.filter(({ id, inactive }) => !inactive || id === selected.dentistId).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="form-label">Taxa de cartão (R$)<input name="cardFee" type="number" min="0" step="0.01" defaultValue={selected.cardFee ?? 0} className="field" /></label>
            <label className="form-label">Laboratório (R$)<input name="lab" type="number" min="0" step="0.01" defaultValue={selected.laboratoryCost ?? 0} className="field" /></label>
          </div>
          <OperationFeedback error={error} />
          <div className="flex justify-end gap-2"><button type="button" className="button-secondary" onClick={() => dialog.current?.close()}>Cancelar</button><button type="submit" disabled={pending} className="button-primary disabled:opacity-50">Confirmar baixa</button></div>
        </form>}
      </OperationDialog>
    </div>
  );
}
