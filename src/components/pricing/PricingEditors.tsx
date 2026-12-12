"use client";

import { CustomSelect, SelectOption } from "@/components/ui/CustomSelect";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { OperationDialog, OperationFeedback } from "@/components/ui/OperationsUi";
import { costCategories, pricingSpecialties, rateLabels, type CostCategory, type FixedCost, type PricingRates, type PricingSettings, type PricingSpecialty } from "@/lib/calculations/pricing";
import type { Procedure } from "@/store/demo-data";

const amounts = [
  { key: "material", label: "Custo de material (R$)" },
  { key: "laboratory", label: "Laboratório (R$)" },
  { key: "currentPrice", label: "Preço atual (R$)" },
  { key: "desiredPrice", label: "Preço desejado (R$)" },
] as const;

export function CostEditor({ cost, onClose, onSave, onRemove }: {
  cost?: FixedCost;
  onRemove: () => Promise<string | null>;
  onClose: () => void;
  onSave: (value: Omit<FixedCost, "id">) => Promise<string | null>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setSaving(true);
    const result = await onSave({ name: String(fields.get("name")), amount: Number(fields.get("amount")), category: fields.get("category") as CostCategory });
    setSaving(false);
    setError(result);
    if (!result) dialog.current?.close();
  }

  return (
    <OperationDialog ref={dialog} title={cost ? "Editar custo fixo" : "Adicionar custo fixo"} headingId="fixed-cost-editor" onClose={() => dialog.current?.close()} onDismiss={onClose}>
      <form className="grid gap-4 p-5" onSubmit={submit}>
        <label className="form-label">Nome<input name="name" className="field" maxLength={100} required defaultValue={cost?.name} /></label>
        <label className="form-label">Categoria<CustomSelect name="category" className="" defaultValue={cost?.category ?? "team"}>
          {Object.entries(costCategories).map(([id, name]) => <SelectOption key={id} value={id}>{name}</SelectOption>)}
        </CustomSelect></label>
        <label className="form-label">Valor mensal (R$)<input name="amount" type="number" className="field" min={0} max={999999} step=".01" required defaultValue={cost?.amount ?? 0} /></label>
        <OperationFeedback error={error} />
        <div className="flex flex-wrap justify-between gap-2">
          {cost && <button type="button" disabled={saving} className="button-secondary text-red-700" onClick={async () => {
            if (!window.confirm("Excluir este custo fixo?")) return;
            setSaving(true);
            const result = await onRemove();
            setSaving(false);
            setError(result);
            if (!result) dialog.current?.close();
          }}>Excluir custo</button>}
          <button type="submit" disabled={saving} className="button-primary ml-auto disabled:opacity-50">Salvar custo</button>
        </div>
      </form>
    </OperationDialog>
  );
}

export function ProcedureEditor({ procedure, defaultSpecialty, settings, onClose, onSave, onRemove }: {
  procedure?: Procedure;
  defaultSpecialty?: PricingSpecialty;
  settings: PricingSettings;
  onClose: () => void;
  onSave: (value: Omit<Procedure, "id">) => Promise<string | null>;
  onRemove: () => Promise<string | null>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<Procedure["dentistPay"]["kind"]>(procedure?.dentistPay.kind ?? "fixed");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const number = (key: string) => Number(fields.get(key));
    const rateOverrides: Partial<PricingRates> = {};
    for (const key of Object.keys(rateLabels) as (keyof PricingRates)[]) {
      if (fields.get(key) !== "") rateOverrides[key] = number(key);
    }
    const value = number("dentistPay");
    setSaving(true);
    const result = await onSave({
      name: String(fields.get("name")), specialty: fields.get("specialty") as PricingSpecialty,
      duration: number("duration"), material: number("material"), laboratory: number("laboratory"),
      currentPrice: number("currentPrice"), desiredPrice: number("desiredPrice"), rateOverrides,
      dentistPay: kind === "daily" ? { kind, value, hours: number("dailyHours") } : { kind, value },
    });
    setSaving(false);
    setError(result);
    if (!result) dialog.current?.close();
  }

  async function remove() {
    if (!window.confirm(`Excluir “${procedure?.name}” da precificação?`)) return;
    setSaving(true);
    const result = await onRemove();
    setSaving(false);
    setError(result);
    if (!result) dialog.current?.close();
  }

  const daily = procedure?.dentistPay.kind === "daily" ? procedure.dentistPay : undefined;
  return (
    <OperationDialog ref={dialog} title={procedure ? "Editar procedimento" : "Novo procedimento"} headingId="pricing-procedure-editor" onClose={() => dialog.current?.close()} onDismiss={onClose}>
      <form className="grid gap-4 p-5" onSubmit={submit}>
        <label className="form-label">Nome do procedimento<input name="name" className="field" maxLength={160} defaultValue={procedure?.name} required /></label>
        <div className="grid gap-3 sm:grid-cols-[1.5fr_1fr]">
          <label className="form-label">Especialidade<CustomSelect name="specialty" className="" defaultValue={procedure?.specialty ?? defaultSpecialty ?? pricingSpecialties[0]}>
            {pricingSpecialties.map((item) => <SelectOption key={item}>{item}</SelectOption>)}
          </CustomSelect></label>
          <label className="form-label">Duração (min)<input name="duration" type="number" className="field" min={1} max={480} required defaultValue={procedure?.duration ?? 60} /></label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {amounts.map(({ key, label }) => <label key={key} className="form-label">{label}<input name={key} type="number" className="field" min={0} max={999999} step=".01" required defaultValue={procedure?.[key] ?? 0} /></label>)}
        </div>
        <fieldset className="min-w-0 space-y-3 rounded-lg border border-card-border p-3">
          <legend className="px-1 text-sm font-medium">Repasse ao dentista</legend>
          <label className="form-label">Forma de repasse<CustomSelect className="" value={kind} onValueChange={(value) => setKind(value as Procedure["dentistPay"]["kind"])}>
            <SelectOption value="fixed">Valor fixo</SelectOption><SelectOption value="percentage">Percentual do preço</SelectOption><SelectOption value="daily">Diária</SelectOption>
          </CustomSelect></label>
          <label className="form-label">{kind === "daily" ? "Valor da diária (R$)" : kind === "percentage" ? "Repasse (%)" : "Valor fixo (R$)"}
            <input key={kind} name="dentistPay" className="field" type="number" min={0} max={kind === "percentage" ? 100 : 999999} step=".01" defaultValue={procedure?.dentistPay.kind === kind ? procedure.dentistPay.value : kind === "daily" ? 900 : 0} required />
          </label>
          {kind === "daily" && <div className="grid grid-cols-2 gap-3">
            <label className="form-label">Horas da diária<input name="dailyHours" className="field" type="number" min=".01" max={24} step=".01" defaultValue={daily?.hours ?? 8} required /></label>
          </div>}
        </fieldset>
        <fieldset className="grid min-w-0 grid-cols-2 gap-3 rounded-lg border border-card-border p-3">
          <legend className="px-1 text-sm font-medium">Percentuais do procedimento</legend>
          <p className="col-span-2 text-xs text-slate-600">Campos vazios usam os percentuais globais. A comissão dos custos variáveis e o repasse ao dentista são somados.</p>
          {(Object.keys(rateLabels) as (keyof PricingRates)[]).map((key) => <label key={key} className="form-label">{rateLabels[key]}
            <input name={key} type="number" min={0} max={100} step=".01" placeholder={String(settings.rates[key])} className="field" defaultValue={procedure?.rateOverrides[key]} />
          </label>)}
        </fieldset>
        <OperationFeedback error={error} />
        <div className="flex flex-wrap justify-between gap-2">
          {procedure && <button type="button" disabled={saving} className="button-secondary text-red-700 disabled:opacity-50" onClick={() => void remove()}>Excluir procedimento</button>}
          <button type="submit" disabled={saving} className="button-primary ml-auto disabled:opacity-50">Salvar procedimento</button>
        </div>
      </form>
    </OperationDialog>
  );
}
