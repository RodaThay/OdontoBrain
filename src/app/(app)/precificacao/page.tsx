"use client";

import { ChevronDown, Download, Pencil, Plus, Timer } from "lucide-react";
import { useState } from "react";
import { CostEditor, ProcedureEditor } from "@/components/pricing/PricingEditors";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { NumberField } from "@/components/ui/NumberField";
import { OperationFeedback } from "@/components/ui/OperationsUi";
import { calculateClinicalHour } from "@/lib/calculations/clinical-hour";
import { calculatePricing, costCategories, dailyDentistValue, marginStatus, pricingSpecialties, rateLabels, type FixedCost, type PricingParameter, type PricingSettings } from "@/lib/calculations/pricing";
import { money } from "@/lib/demo-format";
import { cn } from "@/lib/utils";
import type { Clinic, Procedure } from "@/store/demo-data";
import { useOdontoBrain } from "@/store/odontobrain-context";
import { useClinicSession } from "@/store/clinic-profile";

const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const percent = (value: number | null) => value === null ? "—" : `${decimal.format(value)}%`;
const filters = ["Todas", ...pricingSpecialties] as const;
const badgeColors = {
  "Prejuízo": "bg-red-50 text-red-700",
  "Margem Baixa": "bg-amber-50 text-amber-800",
  "Saudável": "bg-emerald-50 text-emerald-800",
  "Sem preço": "bg-slate-100 text-slate-700",
};
const metrics = [
  ["fixed", "Custo fixo"], ["variable", "Custos variáveis"], ["tax", "Imposto"], ["dentist", "Dentista"],
] as const;
const capacityFields = [
  { key: "totalHours", label: "Total de Horas de Atendimento por Mês", min: 0.01, max: 37200 },
  { key: "idleRate", label: "Taxa de Ociosidade / Faltas (%)", min: 0, max: 99.99 },
  { key: "evaluationRate", label: "Fator Avaliação (%)", min: 0, max: 100 },
  { key: "discountRate", label: "Margem de Folga para Desconto Comercial (%)", min: 0, max: 99.99 },
] as const;

type Scenario = ReturnType<typeof calculatePricing>["current"];

function exportTable(procedures: Procedure[], settings: PricingSettings, costPerMinute: number) {
  const csvNumber = (value: number | null) => value === null ? "" : value.toFixed(2).replace(".", ",");
  const csvText = (value: string) => `"${(/^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value).replaceAll('"', '""')}"`;
  const header = ["Especialidade", "Procedimento", "Duração (min)", ...["Atual", "Desejado", "Tabela"].flatMap((scenario) =>
    ["Preço (R$)", ...metrics.map(([, label]) => `${label} (R$)`), "Lucro (R$)", "Margem (%)"].map((label) => `${scenario} · ${label}`)),
  "Desconto máximo (R$)", "Situação atual"];
  const rows = procedures.map((procedure) => {
    const { current, desired, table, discount } = calculatePricing(procedure, costPerMinute, settings);
    const values = [current, desired, table].flatMap((scenario) =>
      [scenario.price, ...metrics.map(([key]) => scenario[key]), scenario.profit, scenario.margin].map(csvNumber));
    return [csvText(procedure.specialty), csvText(procedure.name), procedure.duration, ...values, csvNumber(discount), csvText(marginStatus(current))];
  });
  const csv = [header.map(csvText), ...rows].map((row) => row.join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "odontobrain-precificacao.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Profit({ scenario }: { scenario: Scenario }) {
  return <p className={cn("text-xs font-medium tabular-nums", scenario.profit < 0 ? "text-red-700" : "text-slate-700")}>Lucro {money(scenario.profit)} · {percent(scenario.margin)}</p>;
}

function ScenarioCosts({ scenario }: { scenario: Scenario }) {
  return (
    <details>
      <summary className="cursor-pointer text-xs text-teal-800">Detalhar custos</summary>
      <dl className="mt-1 grid gap-0.5 text-xs text-slate-600">
        {metrics.map(([key, label]) => <div key={key} className="flex justify-between gap-2"><dt>{label}</dt><dd>{money(scenario[key])}</dd></div>)}
      </dl>
    </details>
  );
}

function CostPanel({ clinic, academic, onEdit, onParameter }: { clinic: Clinic; academic: boolean; onEdit: (cost?: FixedCost) => void; onParameter: (key: PricingParameter, value: number) => void }) {
  const { pricing, fixedCosts } = clinic;
  const { usefulHours } = calculateClinicalHour(0, pricing.totalHours, pricing.idleRate, pricing.evaluationRate);
  return (
    <details className="surface-card group rounded-lg">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-4 font-semibold sm:px-5">
        1. Custo Hora Clínica <ChevronDown size={18} strokeWidth={1.75} className="text-teal-800 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-4 border-t border-card-border p-4 sm:p-5">
        <div className="grid gap-5 xl:grid-cols-2">
          <fieldset className="min-w-0">
            <legend className="mb-3 text-sm font-semibold">{academic ? "Capacidade" : "Capacidade e desconto"}</legend>
            <div className="grid gap-3 min-[440px]:grid-cols-2">
              {capacityFields.filter(({ key }) => !academic || key !== "discountRate").map(({ key, label, min, max }) => <label key={key} className="form-label">{label}<NumberField label={label} value={pricing[key]} min={min} max={max} onChange={(value) => onParameter(key, value)} /></label>)}
            </div>
            <p className="mt-3 text-xs text-slate-600 tabular-nums">Horas Úteis = Horas Totais × (1 − ociosidade) = <strong>{decimal.format(usefulHours)} h</strong></p>
          </fieldset>
          {!academic && <fieldset className="min-w-0">
            <legend className="mb-3 text-sm font-semibold">Percentuais globais</legend>
            <div className="grid gap-3 min-[440px]:grid-cols-2">
              {(Object.keys(rateLabels) as (keyof typeof rateLabels)[]).map((key) => <label key={key} className="form-label">{rateLabels[key]}
                <NumberField label={rateLabels[key]} value={pricing.rates[key]} max={100} onChange={(value) => onParameter(key, value)} />
              </label>)}
            </div>
          </fieldset>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-card-border pt-4">
          <h2 className="text-sm font-semibold">Custos fixos mensais</h2>
          <button type="button" className="button-secondary" onClick={() => onEdit()}><Plus size={17} strokeWidth={1.75} /> Adicionar custo fixo</button>
        </div>
        <div className="grid gap-3 xl:grid-cols-2">
          {(Object.keys(costCategories) as FixedCost["category"][]).map((category) => {
            const costs = fixedCosts.filter((cost) => cost.category === category);
            return <section key={category} className="rounded-lg border border-card-border">
              <div className="flex flex-wrap justify-between gap-2 border-b border-card-border bg-slate-50 px-3 py-2 text-sm font-semibold">
                <h3>{costCategories[category]}</h3><span className="tabular-nums">{money(costs.reduce((total, cost) => total + cost.amount, 0))}</span>
              </div>
              {costs.length === 0 && <p className="px-3 py-2 text-sm text-slate-600">Nenhum custo nesta categoria.</p>}
              <ul className="divide-y divide-card-border">
                {costs.map((cost) => <li key={cost.id} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
                  <span>{cost.name}</span>
                  <button type="button" aria-label={`Editar ${cost.name}`} onClick={() => onEdit(cost)} className="inline-flex shrink-0 items-center gap-2 rounded-md px-2 py-1 tabular-nums hover:bg-teal-50">
                    {money(cost.amount)} <Pencil size={14} strokeWidth={1.75} aria-hidden="true" className="text-teal-800" />
                  </button>
                </li>)}
              </ul>
            </section>;
          })}
        </div>
      </div>
    </details>
  );
}

function DailyCalculator({ procedures, onApply }: { procedures: Procedure[]; onApply: (id: string, value: { kind: "daily"; value: number; hours: number; minutes: number }) => Promise<string | null> }) {
  const [hours, setHours] = useState(8);
  const [value, setValue] = useState(900);
  const [minutes, setMinutes] = useState(60);
  const [procedureId, setProcedureId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const procedure = procedures.find(({ id }) => id === procedureId);

  async function apply() {
    if (!procedure) return;
    setSaving(true);
    const result = await onApply(procedure.id, { kind: "daily", value, hours, minutes });
    setSaving(false);
    setError(result);
    setNotice(result ? "" : `Repasse por diária aplicado a ${procedure.name}.`);
  }

  return (
    <details className="surface-card group rounded-lg">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-4 font-semibold sm:px-5">
        <span className="flex items-center gap-2"><Timer size={18} strokeWidth={1.75} className="text-teal-800" aria-hidden="true" /> 2. Calculadora de Valor por Diária</span>
        <ChevronDown size={18} strokeWidth={1.75} className="shrink-0 text-teal-800 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-4 border-t border-card-border p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-3">
          <label className="form-label">Período da Diária (horas)<NumberField label="Período da Diária (horas)" min={0.01} max={24} value={hours} onChange={setHours} /></label>
          <label className="form-label">Valor da Diária (R$)<NumberField label="Valor da Diária (R$)" value={value} onChange={setValue} /></label>
          <label className="form-label">Minutos do Procedimento<NumberField label="Minutos do Procedimento" integer min={1} max={480} value={minutes} onChange={setMinutes} /></label>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-sm font-semibold tabular-nums">Valor Pago ao Dentista <output className="ml-2 text-teal-800">{money(dailyDentistValue(value, hours, minutes))}</output></p>
            <p className="mt-1 text-xs text-slate-600">(Valor da diária ÷ Horas da diária ÷ 60) × Minutos</p></div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="form-label min-w-0">Aplicar ao procedimento<select className="field max-w-full sm:max-w-64" value={procedure?.id ?? ""} onChange={(event) => {
              const selected = procedures.find(({ id }) => id === event.target.value);
              setProcedureId(event.target.value);
              if (selected) setMinutes(selected.duration);
              setNotice("");
            }}>
              <option value="">Selecione um procedimento</option>
              {procedures.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select></label>
            <button type="button" className="button-primary disabled:opacity-50" disabled={!procedure || saving} onClick={() => void apply()}>Aplicar diária</button>
          </div>
        </div>
        <OperationFeedback error={error} notice={notice} />
      </div>
    </details>
  );
}

export default function PricingPage() {
  const { data, setPricingParameter, savePricingCost, savePricingProcedure, updatePricingProcedure, deleteProcedure } = useOdontoBrain();
  const academic = useClinicSession().plan === "estudante";
  const [filter, setFilter] = useState<(typeof filters)[number]>("Todas");
  const [costEditor, setCostEditor] = useState<FixedCost | "new" | null>(null);
  const [procedureEditor, setProcedureEditor] = useState<Procedure | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!data) return <DemoLoading title="Precificação & Hora" />;
  const { clinic, procedures } = data;
  const { pricing } = clinic;
  const fixedTotal = clinic.fixedCosts.reduce((sum, cost) => sum + cost.amount, 0);
  const { baseHour, realHour, costPerMinute } = calculateClinicalHour(fixedTotal, pricing.totalHours, pricing.idleRate, pricing.evaluationRate);
  const visible = procedures.filter(({ specialty }) => filter === "Todas" || specialty === filter);
  const indicators = [
    ["Total Custos Fixos", fixedTotal, "Soma dos custos fixos mensais"],
    ["Custo Hora Base", baseHour, "Custos fixos ÷ Horas úteis"],
    ["Custo Hora Real (+ Fator Avaliação)", realHour, "Custo hora base × (1 + Fator avaliação)"],
    ["Custo por Minuto", costPerMinute, "Custo hora real ÷ 60"],
  ] as const;

  return (
    <div className="min-w-0 space-y-5">
      <h1>{academic ? "Simulador de Hora Clínica" : "Precificação & Hora"}</h1>
      <section aria-label="Indicadores de custo clínico" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {indicators.map(([label, value, formula]) => <div key={label} className="surface-card flex flex-col rounded-lg p-4">
          <h2 className="text-sm font-medium text-slate-600">{label}</h2>
          <p className="mt-auto pt-2 text-2xl font-semibold tracking-tight tabular-nums">{money(value)}</p>
          <p className="mt-1 text-xs text-slate-600">{formula}</p>
        </div>)}
      </section>
      <OperationFeedback error={error} />
      <CostPanel clinic={clinic} academic={academic} onEdit={(cost) => setCostEditor(cost ?? "new")} onParameter={async (key, value) => setError(await setPricingParameter(key, value))} />
      {!academic && <><DailyCalculator procedures={procedures} onApply={(id, dentistPay) => updatePricingProcedure(id, { dentistPay })} />
      <section className="surface-card min-w-0 rounded-lg" aria-labelledby="pricing-table-heading">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
          <h2 id="pricing-table-heading" className="text-base font-semibold">3. Precificação por Especialidade</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="button-secondary disabled:opacity-50" disabled={!procedures.length} onClick={() => exportTable(procedures, pricing, costPerMinute)}><Download size={17} strokeWidth={1.75} /> Exportar Tabela (CSV/Excel)</button>
            <button type="button" className="button-primary" onClick={() => setProcedureEditor("new")}><Plus size={17} strokeWidth={1.75} /> Novo Procedimento</button>
          </div>
        </div>
        <div role="group" aria-label="Especialidades" className="flex flex-wrap gap-1.5 border-y border-card-border px-4 py-3 sm:px-5">
          {filters.map((specialty) => <button key={specialty} type="button" aria-pressed={filter === specialty} onClick={() => setFilter(specialty)}
            className={cn("rounded-full border px-2.5 py-1 text-xs font-medium", filter === specialty ? "border-teal-300 bg-teal-50 text-teal-950" : "border-card-border text-slate-600 hover:bg-slate-50")}>{specialty}</button>)}
        </div>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[67rem] tabular-nums">
            <thead><tr>
              <th scope="col">Procedimento</th>
              <th scope="col">Custos no preço atual</th>
              <th scope="col">Situação Atual</th>
              <th scope="col">Situação Desejada</th>
              <th scope="col">Preço de Tabela (Sistema)</th>
              <th scope="col" aria-label="Ações" />
            </tr></thead>
            <tbody>
              {visible.length === 0 && <tr><td colSpan={6} className="text-slate-600">Nenhum procedimento nesta especialidade.</td></tr>}
              {visible.map((procedure) => {
                const values = calculatePricing(procedure, costPerMinute, pricing);
                const badge = marginStatus(values.current);
                return <tr key={procedure.id} className="align-top">
                  <th scope="row" className="w-[19%]"><span className="block text-sm font-semibold">{procedure.name}</span><span className="mt-1 block text-xs font-normal text-slate-600">{procedure.specialty} · {procedure.duration} min</span></th>
                  <td className="w-[20%]"><dl className="grid gap-1 text-xs text-slate-700">
                    {metrics.map(([key, label]) => <div key={key} className="flex justify-between gap-2"><dt>{label}</dt><dd className="whitespace-nowrap">{money(values.current[key])}</dd></div>)}
                  </dl></td>
                  <td className="space-y-1.5 whitespace-nowrap"><p className="font-semibold">{money(values.current.price)}</p><Profit scenario={values.current} />
                    <span className={cn("inline-block rounded-full px-2 py-0.5 text-xs font-medium", badgeColors[badge])}>{badge}</span>
                  </td>
                  <td className="space-y-1.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 text-xs text-slate-600"><span>R$</span><NumberField label={`Preço desejado de ${procedure.name}`} value={procedure.desiredPrice} className="w-24 text-right"
                      onChange={async (desiredPrice) => setError(await updatePricingProcedure(procedure.id, { desiredPrice }))} /></div>
                    <Profit scenario={values.desired} /><ScenarioCosts scenario={values.desired} />
                  </td>
                  <td className="space-y-1.5 whitespace-nowrap">
                    <p className="font-semibold text-teal-800">{money(values.table.price)}</p>
                    <p className="text-xs font-medium text-teal-800">Desconto de até {money(values.discount)} ({percent(pricing.discountRate)})</p>
                    <Profit scenario={values.table} /><ScenarioCosts scenario={values.table} />
                  </td>
                  <td><button type="button" aria-label={`Editar ${procedure.name}`} className="rounded-lg p-2 text-teal-800 hover:bg-teal-50" onClick={() => setProcedureEditor(procedure)}><Pencil size={17} strokeWidth={1.75} aria-hidden="true" /></button></td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
      </section></>}
      {costEditor && <CostEditor cost={costEditor === "new" ? undefined : costEditor} onClose={() => setCostEditor(null)}
        onSave={(cost) => savePricingCost(cost, costEditor === "new" ? undefined : costEditor.id)} />}
      {!academic && procedureEditor && <ProcedureEditor procedure={procedureEditor === "new" ? undefined : procedureEditor} defaultSpecialty={filter === "Todas" ? undefined : filter}
        settings={pricing} onClose={() => setProcedureEditor(null)}
        onSave={(procedure) => savePricingProcedure(procedure, procedureEditor === "new" ? undefined : procedureEditor.id)}
        onRemove={() => procedureEditor === "new" ? Promise.resolve(null) : deleteProcedure(procedureEditor.id)} />}
    </div>
  );
}
