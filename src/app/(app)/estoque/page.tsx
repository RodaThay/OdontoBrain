"use client";

import { Archive, CalendarClock, CircleAlert, Minus, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { CalendarField } from "@/components/ui/CalendarField";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { MetricCard, OperationDialog, OperationFeedback } from "@/components/ui/OperationsUi";
import { sumMoney } from "@/lib/calculations/finance";
import { clinicDate, formatShortDate, money, shiftDate } from "@/lib/demo-format";
import { useOdontoBrain } from "@/store/odontobrain-context";
import { useClinicRole } from "@/store/clinic-profile";

export default function InventoryPage() {
  const { data, moveInventory, createMaterial, deleteMaterial } = useOdontoBrain();
  const { isDoctor } = useClinicRole();
  const dialog = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState("");
  if (!data) return <DemoLoading title="Estoque" />;

  const today = clinicDate();
  const cutoff = shiftDate(today, 30);
  const inventory = data.inventory.map((item) => ({
    ...item,
    value: item.quantity * item.unitCost,
    below: item.quantity < item.minimum,
    expired: item.quantity > 0 && item.expiresOn < today,
    expiring: item.quantity > 0 && item.expiresOn >= today && item.expiresOn <= cutoff,
  }));

  async function move(id: string, name: string, delta: 1 | -1) {
    setPending(id);
    const result = await moveInventory(id, delta);
    setPending("");
    setError(result);
    setNotice(result ? "" : `${delta > 0 ? "Entrada" : "Saída"} de 1 unidade registrada para ${name}.`);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending("new");
    const result = await createMaterial({
      name: String(fields.get("name")),
      quantity: Number(fields.get("quantity")),
      minimum: Number(fields.get("minimum")),
      expiresOn: String(fields.get("expiresOn")),
      unitCost: Number(fields.get("unitCost")),
    });
    setPending("");
    setFormError(result);
    if (result) return;
    setError(null);
    setNotice("Material cadastrado.");
    dialog.current?.close();
  }

  async function remove(id: string, name: string) {
    if (!window.confirm(`Remover “${name}” do estoque?`)) return;
    setPending(id);
    const result = await deleteMaterial(id);
    setPending("");
    setError(result);
    setNotice(result ? "" : "Material removido.");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Estoque</h1>
        <button type="button" className="button-primary" onClick={() => {
          formRef.current?.reset();
          setFormError(null);
          dialog.current?.showModal();
        }}><Plus size={17} strokeWidth={1.75} /> Novo material</button>
      </div>
      <div className={`grid gap-3 sm:grid-cols-2 ${isDoctor ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
        {isDoctor && <MetricCard label="Valor em Estoque" icon={Archive} value={money(sumMoney(inventory.map(({ value }) => value)))} />}
        <MetricCard label="Abaixo do Mínimo" icon={TriangleAlert} value={inventory.filter(({ below }) => below).length} />
        <MetricCard label="Vencendo" icon={CalendarClock} value={inventory.filter(({ expiring }) => expiring).length} detail="Nos próximos 30 dias" />
        <MetricCard label="Vencidos" icon={CircleAlert} value={inventory.filter(({ expired }) => expired).length} tone="danger" />
      </div>
      <OperationFeedback error={error} notice={notice} />
      <section aria-label="Materiais em estoque" className="surface-card overflow-hidden rounded-lg">
        <div className="px-5 py-4"><h2 className="font-semibold">Materiais em estoque</h2><p className="mt-1 text-xs text-slate-600">Cada movimento rápido registra uma unidade.</p></div>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[51rem] border-t border-card-border">
            <thead><tr><th scope="col">Material</th><th scope="col">Quantidade</th><th scope="col">Mínimo</th><th scope="col">Validade</th>{isDoctor && <th scope="col" className="text-right">Valor unitário</th>}<th scope="col">Alertas</th><th scope="col">Movimentação</th></tr></thead>
            <tbody>
              {!inventory.length && <tr><td colSpan={isDoctor ? 7 : 6} className="text-slate-600">Nenhum material cadastrado.</td></tr>}
              {inventory.map((item) => <tr key={item.id}>
              <td className="font-medium">{item.name}</td><td className="font-semibold tabular-nums">{item.quantity}</td><td className="tabular-nums">{item.minimum}</td>
              <td className="whitespace-nowrap tabular-nums"><time dateTime={item.expiresOn}>{formatShortDate(item.expiresOn)}</time></td>
              {isDoctor && <td className="text-right whitespace-nowrap tabular-nums">{money(item.unitCost)}</td>}
              <td><div className="flex flex-wrap gap-1.5">
                {item.below && <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-medium whitespace-nowrap text-amber-800">Abaixo do mínimo</span>}
                {item.expired && <span className="rounded-full bg-red-50 px-2 py-1 text-xs font-medium text-red-700">Vencido</span>}
                {item.expiring && <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-medium whitespace-nowrap text-amber-800">Vence em até 30 dias</span>}
                {!item.below && !item.expired && !item.expiring && <span className="text-xs text-slate-600">Em dia</span>}
              </div></td>
              <td><div className="flex gap-1.5">
                <button type="button" disabled={!!pending} className="button-secondary min-h-8 px-2 py-1 text-xs disabled:opacity-50" onClick={() => void move(item.id, item.name, 1)}><Plus size={15} strokeWidth={1.75} /> Entrada</button>
                <button type="button" disabled={!!pending || item.quantity === 0} className="button-secondary min-h-8 px-2 py-1 text-xs disabled:opacity-50" onClick={() => void move(item.id, item.name, -1)}><Minus size={15} strokeWidth={1.75} /> Saída</button>
                <button type="button" disabled={!!pending} className="button-secondary min-h-8 px-2 py-1 text-xs text-red-700 hover:bg-red-50 disabled:opacity-50"
                  onClick={() => void remove(item.id, item.name)}><Trash2 size={14} strokeWidth={1.75} /> Remover</button>
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>
      <OperationDialog ref={dialog} title="Novo material" headingId="new-stock-material" onClose={() => dialog.current?.close()}>
        <form ref={formRef} onSubmit={submit} className="grid gap-4 p-5">
          <label className="form-label">Nome do material<input name="name" maxLength={105} required className="field" /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="form-label">Quantidade atual<input name="quantity" type="number" required min={0} step={1} defaultValue={0} className="field" /></label>
            <label className="form-label">Quantidade mínima<input name="minimum" type="number" required min={0} step={1} defaultValue={0} className="field" /></label>
            <label className="form-label">Validade<CalendarField name="expiresOn" aria-label="Validade" required /></label>
            {isDoctor && <label className="form-label">Valor unitário (R$)<input name="unitCost" type="number" required min={0} step=".01" defaultValue={0} className="field" /></label>}
          </div>
          <OperationFeedback error={formError} />
          <div className="flex justify-end gap-2"><button type="button" className="button-secondary" onClick={() => dialog.current?.close()}>Cancelar</button>
            <button type="submit" disabled={!!pending} className="button-primary disabled:opacity-50">Salvar material</button></div>
        </form>
      </OperationDialog>
    </div>
  );
}
