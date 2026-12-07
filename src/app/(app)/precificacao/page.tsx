"use client";

import { Calculator, Clock3, Plus, Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { NumberField } from "@/components/ui/NumberField";
import { OperationDialog, OperationFeedback } from "@/components/ui/OperationsUi";
import { calculateClinicalHour } from "@/lib/calculations/clinical-hour";
import { calculateProcedurePrice } from "@/lib/calculations/pricing";
import { money } from "@/lib/demo-format";
import type { Procedure } from "@/store/demo-data";
import { useOdontoBrain } from "@/store/odontobrain-context";

const pricingColumns = [
  { key: "duration", label: "Duração", unit: "min" },
  { key: "material", label: "Material", unit: "R$" },
  { key: "laboratory", label: "Laboratório", unit: "R$" },
  { key: "taxes", label: "Impostos", unit: "%" },
  { key: "cardFee", label: "Taxa cartão", unit: "%" },
  { key: "commission", label: "Comissão", unit: "%" },
  { key: "margin", label: "Margem", unit: "%" },
] as const satisfies { key: keyof Procedure; label: string; unit: string }[];

const currencyOrDash = (value: number | null) => value === null ? "—" : money(value);

export default function PricingPage() {
  const { data, updateClinic, updateProcedure, createProcedure, deleteProcedure } = useOdontoBrain();
  const dialog = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  if (!data) return <DemoLoading title="Precificação & Hora" />;

  const { clinic, procedures } = data;
  const fixedTotal = clinic.fixedCosts.reduce((total, cost) => total + cost.amount, 0);
  const { capacity, costPerHour, costPerMinute } = calculateClinicalHour(fixedTotal, clinic.hoursPerMonth, clinic.chairs);
  const hasInvalidPrices = procedures.some((procedure) => procedure.taxes + procedure.cardFee + procedure.commission + procedure.margin >= 100);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    const result = await createProcedure({
      name: String(fields.get("name")),
      duration: Number(fields.get("duration")),
      material: Number(fields.get("material")),
      laboratory: Number(fields.get("laboratory")),
      taxes: Number(fields.get("taxes")),
      cardFee: Number(fields.get("cardFee")),
      commission: Number(fields.get("commission")),
      margin: Number(fields.get("margin")),
    });
    setBusy(false);
    setFormError(result);
    if (!result) dialog.current?.close();
  }

  async function remove(procedure: Procedure) {
    if (!window.confirm(`Excluir “${procedure.name}” da precificação?`)) return;
    setBusy(true);
    setError(await deleteProcedure(procedure.id));
    setBusy(false);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1>Precificação &amp; Hora</h1>
        <p className="mt-1.5 text-sm text-slate-600">Calcule o custo de atendimento e simule preços por procedimento.</p>
      </div>

      <div className="grid items-stretch gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <section className="surface-card rounded-lg p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Clock3 size={19} strokeWidth={1.75} aria-hidden="true" className="text-teal-700" /> Hora Clínica
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <label className="form-label">
              Horas por mês, por cadeira
              <NumberField label="Horas por mês, por cadeira" value={clinic.hoursPerMonth} max={744} onChange={(hoursPerMonth) => updateClinic({ hoursPerMonth })} />
            </label>
            <label className="form-label">
              Cadeiras
              <NumberField label="Cadeiras" value={clinic.chairs} integer min={1} max={50} onChange={(chairs) => updateClinic({ chairs })} />
            </label>
          </div>
          <h3 className="mt-4 border-t border-card-border pt-3 text-sm font-semibold">Custos fixos mensais</h3>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {clinic.fixedCosts.map((cost) => (
              <label key={cost.id} className="form-label text-xs">
                {cost.name}
                <span className="relative">
                  <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-xs text-slate-500">R$</span>
                  <NumberField
                    label={cost.name}
                    value={cost.amount}
                    className="pl-8"
                    onChange={(amount) => updateClinic({
                      fixedCosts: clinic.fixedCosts.map((item) => item.id === cost.id ? { ...item, amount } : item),
                    })}
                  />
                </span>
              </label>
            ))}
          </div>
        </section>

        <section aria-live="polite" className="surface-card flex flex-col rounded-lg p-4 sm:p-5">
          <h2 className="text-base font-semibold">Custo de atendimento</h2>
          <dl className="mt-4 grow space-y-4 tabular-nums">
            <div className="flex flex-wrap justify-between gap-1.5 rounded-lg border border-teal-100 bg-teal-50 px-3 py-2.5">
              <dt className="text-sm font-medium text-teal-900">Custo por hora</dt>
              <dd className="text-xl leading-tight font-semibold tracking-tight text-teal-900">{currencyOrDash(costPerHour)}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-1.5 px-3">
              <dt className="text-sm text-slate-600">Custo por minuto</dt>
              <dd className="text-sm font-semibold">{currencyOrDash(costPerMinute)}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-1.5 border-t border-card-border px-3 pt-3">
              <dt className="text-sm text-slate-600">Custo fixo mensal</dt>
              <dd className="text-sm font-semibold">{money(fixedTotal)}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-1.5 px-3">
              <dt className="text-sm text-slate-600">Capacidade mensal</dt>
              <dd className="text-sm font-semibold">{new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(capacity)} h</dd>
            </div>
          </dl>
          <p className="mt-5 text-xs leading-relaxed text-slate-600">
            {costPerHour === null ? "Informe as horas mensais para calcular o custo clínico." : "O custo fixo é dividido pelo total de horas disponíveis nas cadeiras."}
          </p>
        </section>
      </div>

      <section className="surface-card min-w-0 overflow-hidden rounded-lg" aria-labelledby="pricing-heading">
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5 sm:px-5">
          <div>
            <h2 id="pricing-heading" className="flex items-center gap-2 text-base font-semibold">
              <Calculator size={19} strokeWidth={1.75} aria-hidden="true" className="text-teal-700" /> Markup Reverso
            </h2>
            <p className="mt-1 text-xs text-slate-600">Impostos, cartão, comissão e margem incidem sobre o preço de venda.</p>
          </div>
          <button type="button" className="button-secondary" onClick={() => {
            formRef.current?.reset();
            setFormError(null);
            dialog.current?.showModal();
          }}><Plus size={17} strokeWidth={1.75} /> Adicionar procedimento</button>
        </div>
        <OperationFeedback error={error} />
        {hasInvalidPrices && (
          <p role="status" className="border-t border-red-100 bg-red-50 px-4 py-2.5 text-sm text-red-700 sm:px-5">
            Reduza as taxas ou a margem nas linhas destacadas. A soma precisa ficar abaixo de 100% para sugerir um preço.
          </p>
        )}
        <div className="relative overflow-x-auto">
          <table className="pricing-table data-table min-w-[61rem] border-t border-card-border">
            <thead>
              <tr>
                <th scope="col">Procedimento</th>
                {pricingColumns.map(({ key, label, unit }) => (
                  <th key={key} scope="col"><span className="block whitespace-nowrap">{label}</span><span className="font-normal">{unit}</span></th>
                ))}
                <th scope="col" className="text-right">Preço Mínimo de Empate</th>
                <th scope="col" className="text-right">Preço Sugerido</th>
                <th scope="col" className="text-right">Lucro Líquido</th>
                <th scope="col" aria-label="Ações" />
              </tr>
            </thead>
            <tbody>
              {!procedures.length && <tr><td colSpan={12} className="text-slate-600">Nenhum procedimento cadastrado.</td></tr>}
              {procedures.map((procedure) => {
                const { minimum, suggested, profit } = calculateProcedurePrice(procedure, costPerMinute);
                const invalidRates = procedure.taxes + procedure.cardFee + procedure.commission + procedure.margin >= 100;

                return (
                  <tr key={procedure.id} className={invalidRates ? "bg-red-50/70" : undefined}>
                    <th scope="row" className="text-sm font-medium text-slate-900">{procedure.name}</th>
                    {pricingColumns.map(({ key, label, unit }) => (
                      <td key={key}>
                        <NumberField
                          label={`${label} (${unit}) · ${procedure.name}`}
                          value={procedure[key]}
                          integer={key === "duration"}
                          min={key === "duration" ? 1 : 0}
                          max={unit === "%" ? 100 : key === "duration" ? 480 : 999999}
                          onChange={(value) => updateProcedure(procedure.id, { [key]: value })}
                          className="w-full min-w-12 px-1.5 text-right text-xs"
                        />
                      </td>
                    ))}
                    <td className="text-right text-xs whitespace-nowrap tabular-nums">{currencyOrDash(minimum)}</td>
                    <td className="text-right text-xs font-semibold whitespace-nowrap text-teal-800 tabular-nums">{currencyOrDash(suggested)}</td>
                    <td className="text-right text-xs font-medium whitespace-nowrap tabular-nums">{currencyOrDash(profit)}</td>
                    <td><button type="button" aria-label={`Remover ${procedure.name}`} disabled={busy} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                      onClick={() => void remove(procedure)}><Trash2 size={17} strokeWidth={1.75} /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <OperationDialog ref={dialog} title="Adicionar procedimento" headingId="add-pricing-procedure" onClose={() => dialog.current?.close()}>
        <form ref={formRef} className="grid gap-4 p-5" onSubmit={submit}>
          <label className="form-label">Nome do procedimento<input name="name" required maxLength={100} className="field" /></label>
          <div className="grid grid-cols-2 gap-3">
            {pricingColumns.map(({ key, label, unit }) => (
              <label key={key} className="form-label">{label} ({unit})
                <input type="number" name={key} required min={key === "duration" ? 1 : 0}
                  max={unit === "%" ? 100 : key === "duration" ? 480 : 999999}
                  step={key === "duration" ? 1 : 0.01} defaultValue={key === "duration" ? 30 : 0} className="field" />
              </label>
            ))}
          </div>
          <OperationFeedback error={formError} />
          <div className="flex justify-end gap-2">
            <button type="button" className="button-secondary" onClick={() => dialog.current?.close()}>Cancelar</button>
            <button type="submit" disabled={busy} className="button-primary disabled:opacity-50">Salvar procedimento</button>
          </div>
        </form>
      </OperationDialog>
    </div>
  );
}
