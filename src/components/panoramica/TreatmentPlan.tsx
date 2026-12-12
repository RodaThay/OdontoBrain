import { CustomSelect, SelectOption, SelectGroup } from "@/components/ui/CustomSelect";
import { Check, Plus, X } from "lucide-react";
import { NumberField } from "@/components/ui/NumberField";
import { pricingSpecialties, tablePrice } from "@/lib/calculations/pricing";
import { money } from "@/lib/demo-format";
import { specialties } from "@/lib/quotes";
import { cn } from "@/lib/utils";
import type { Procedure, TreatmentItem } from "@/store/demo-data";

type Props = {
  items: TreatmentItem[];
  locked: boolean;
  onChange?: (items: TreatmentItem[]) => void;
  showValues?: boolean;
  catalog?: Procedure[];
  discountRate?: number;
};

export function TreatmentPlan({ items, locked, onChange, showValues = true, catalog = [], discountRate = 0 }: Props) {
  const groups = locked ? [] : pricingSpecialties.map((specialty) => ({
    specialty, procedures: catalog.filter((procedure) => procedure.specialty === specialty),
  })).filter(({ procedures }) => procedures.length);

  function update(id: string, patch: Partial<TreatmentItem>) {
    onChange?.(items.map((item) => item.id === id ? { ...item, ...patch } : item));
  }

  function addItem() {
    const phase = Math.min(99, Math.max(0, ...items.map((item) => item.phase)) + 1);
    const id = crypto.getRandomValues(new Uint32Array(2)).join("-");
    onChange?.([...items, { id, phase, specialty: "Periodontia", procedure: "", region: "", amount: 0, notes: "", done: false }]);
  }

  return (
    <section className="surface-card quote-treatment min-w-0 rounded-lg" aria-labelledby="treatment-plan-heading">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-4 sm:px-5">
        <div>
          <h2 id="treatment-plan-heading" className="text-base font-semibold">Plano de Tratamento</h2>
          {onChange && <p className="mt-1 text-xs text-slate-600 print:hidden">
            {locked ? "Os valores aprovados estão vinculados às parcelas em Recebíveis." : "Escolha um procedimento para copiar o preço de tabela ou preencha a linha manualmente."}
          </p>}
        </div>
        {!locked && (
          <button type="button" className="button-secondary print:hidden" onClick={addItem}>
            <Plus size={17} strokeWidth={1.75} aria-hidden="true" /> Adicionar procedimento
          </button>
        )}
      </div>

      <div className="relative overflow-x-auto print:overflow-visible">
        <table className="data-table min-w-[52rem] border-t border-card-border print:min-w-0">
          <thead>
            <tr>
              <th scope="col" className="w-16">Fase</th>
              <th scope="col" className="w-36">Especialidade</th>
              <th scope="col">Procedimento</th>
              <th scope="col" className="w-36">Região / Dentes</th>
              {showValues && <th scope="col" className="w-28 text-right">Valor (R$)</th>}
              <th scope="col">Anotações</th>
              <th scope="col">Situação</th>
              {!locked && <th scope="col" aria-label="Ações" className="w-12 print:hidden" />}
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && <tr><td colSpan={showValues ? 7 : 6} className="text-sm text-slate-600">Nenhum procedimento cadastrado.</td>{!locked && <td className="print:hidden" />}</tr>}
            {items.map((item, index) => {
              const row = index + 1;
              return (
                <tr key={item.id} className="align-top">
                  <td className="tabular-nums">
                    <span className={locked ? undefined : "hidden print:inline"}>{item.phase}</span>
                    {!locked && <NumberField label={`Fase, linha ${row}`} value={item.phase} integer min={1} max={99} className="w-12 px-1.5 print:hidden" onChange={(phase) => update(item.id, { phase })} />}
                  </td>
                  <td>
                    <span className={locked ? undefined : "hidden print:inline"}>{item.specialty}</span>
                    {!locked && <CustomSelect aria-label={`Especialidade, linha ${row}`} className=" min-w-30 print:hidden" value={item.specialty} onValueChange={(value) => update(item.id, { specialty: value as TreatmentItem["specialty"] })}>
                      {specialties.map((specialty) => <SelectOption key={specialty} value={specialty}>{specialty}</SelectOption>)}
                    </CustomSelect>}
                  </td>
                  <td>
                    <span className={locked ? undefined : "hidden print:inline"}>{item.procedure || "—"}</span>
                    {!locked && <div className="space-y-1.5 print:hidden">
                      <input type="text" aria-label={`Procedimento, linha ${row}`} autoComplete="off" value={item.procedure}
                        maxLength={160} placeholder="Digite o procedimento" className="field min-w-36" onChange={(event) => update(item.id, { procedure: event.target.value })} />
                      {groups.length > 0 && <CustomSelect aria-label={`Escolher do catálogo, linha ${row}`} className=" min-w-36 max-w-56" value="" onValueChange={(value) => {
                        const selected = catalog.find(({ id }) => id === value);
                        if (selected) update(item.id, { procedure: selected.name, specialty: selected.specialty, amount: tablePrice(selected.desiredPrice, discountRate) });
                      }}>
                        <SelectOption value="">Escolher do catálogo</SelectOption>
                        {groups.map(({ specialty, procedures }) => <SelectGroup key={specialty} label={specialty}>
                          {procedures.map((procedure) => <SelectOption key={procedure.id} value={procedure.id}>{procedure.name} · {money(tablePrice(procedure.desiredPrice, discountRate))}</SelectOption>)}
                        </SelectGroup>)}
                      </CustomSelect>}
                    </div>}
                  </td>
                  <td>
                    <span className={locked ? undefined : "hidden print:inline"}>{item.region || "—"}</span>
                    {!locked && <input type="text" aria-label={`Região / Dentes, linha ${row}`} value={item.region} maxLength={100} placeholder="35, 36 ou Boca inteira"
                      className="field min-w-28 print:hidden" onChange={(event) => update(item.id, { region: event.target.value })} />}
                  </td>
                  {showValues && <td className="text-right whitespace-nowrap tabular-nums">
                    <span className={locked ? undefined : "hidden print:inline"}>{money(item.amount)}</span>
                    {!locked && <NumberField label={`Valor, linha ${row}`} value={item.amount} className="min-w-20 text-right print:hidden" onChange={(amount) => update(item.id, { amount })} />}
                  </td>}
                  <td>
                    <span className={locked ? "whitespace-pre-wrap" : "hidden whitespace-pre-wrap print:inline"}>{item.notes || "—"}</span>
                    {!locked && <textarea aria-label={`Anotações, linha ${row}`} value={item.notes} maxLength={1200} rows={1}
                      className="field min-w-32 resize-y print:hidden" onChange={(event) => update(item.id, { notes: event.target.value })} />}
                  </td>
                  <td>
                    {onChange && <button type="button" aria-pressed={!!item.done} aria-label={`Situação, linha ${row}: ${item.done ? "Feito" : "Não feito"}`}
                      onClick={() => update(item.id, { done: !item.done })}
                      className={cn("inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold whitespace-nowrap print:hidden", item.done ? "bg-primary text-slate-950" : "bg-slate-100 text-slate-700 hover:bg-slate-200")}>
                      {item.done && <Check size={13} strokeWidth={1.9} aria-hidden="true" />}{item.done ? "Feito" : "Não feito"}
                    </button>}
                    <span className={onChange ? "hidden print:inline" : undefined}>{item.done ? "Feito" : "Não feito"}</span>
                  </td>
                  {!locked && <td className="print:hidden"><button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700" aria-label={`Remover procedimento, linha ${row}`}
                    onClick={() => onChange?.(items.filter(({ id }) => id !== item.id))}><X size={17} strokeWidth={1.75} aria-hidden="true" /></button></td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
