"use client";

import { DataImporterModal } from "@/components/ui/DataImporterModal";
import { CustomSelect, SelectOption } from "@/components/ui/CustomSelect";
import { Archive, CalendarClock, CircleAlert, Minus, Pencil, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { CalendarField } from "@/components/ui/CalendarField";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { MetricCard, OperationDialog, OperationFeedback } from "@/components/ui/OperationsUi";
import { sumMoney } from "@/lib/calculations/finance";
import { clinicDate, formatShortDate, money, shiftDate } from "@/lib/demo-format";
import { useClinicRole } from "@/store/clinic-profile";
import { movementLabels, type InventoryItem, type InventoryMovement, type StockMovementInput } from "@/store/inventory";
import { useOdontoBrain } from "@/store/odontobrain-context";

type Editor =
  | { type: "item"; item?: InventoryItem }
  | { type: "movement"; item: InventoryItem; kind: StockMovementInput["kind"] }
  | { type: "date"; movement: InventoryMovement };

export default function InventoryPage() {
  const { data, moveInventory, saveMaterial, deleteMaterial, editInventoryMovementDate } = useOdontoBrain();
  const { isDoctor } = useClinicRole();
  const dialog = useRef<HTMLDialogElement>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  useLayoutEffect(() => {
    if (editor && !dialog.current?.open) dialog.current?.showModal();
  }, [editor]);

  if (!data) return <DemoLoading title="Estoque" />;

  const today = clinicDate();
  const cutoff = shiftDate(today, 30);
  const movements = data.inventoryMovements ?? [];
  const discardedItems = new Set(movements.filter(({ kind }) => kind === "discard").map(({ itemId }) => itemId));
  const inventory = data.inventory.map((item) => ({
    ...item,
    value: item.quantity * item.unitCost,
    below: item.status !== "discarded" && item.quantity < item.minimum,
    expired: item.quantity > 0 && !!item.expiresOn && item.expiresOn < today,
    expiring: item.quantity > 0 && item.expiresOn >= today && item.expiresOn <= cutoff,
    discarded: item.status === "discarded" || discardedItems.has(item.id),
  }));

  function openEditor(next: Editor) {
    setFormError(null);
    setEditor(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const fields = new FormData(event.currentTarget);
    const value = (key: string) => String(fields.get(key) ?? "");
    setPending(true);
    let result: string | null;
    let message: string;
    if (editor.type === "item") {
      result = await saveMaterial({
        name: value("name"),
        minimum: Number(value("minimum")),
        expiresOn: value("expiresOn"),
        registeredOn: value("registeredOn"),
        unitCost: isDoctor ? Number(value("unitCost")) : undefined,
      }, editor.item?.id, Number(value("quantity")));
      message = editor.item ? "Material atualizado." : "Material cadastrado.";
    } else if (editor.type === "movement") {
      const kind = value("kind") as StockMovementInput["kind"];
      result = await moveInventory(editor.item.id, { kind, date: value("date"), quantity: Number(value("quantity")) });
      message = kind === "discard" ? "Descarte registrado." : "Movimentação registrada.";
    } else {
      result = await editInventoryMovementDate(editor.movement.id, value("date"));
      message = "Data da movimentação atualizada.";
    }
    setPending(false);
    setFormError(result);
    if (result) return;
    setError(null);
    setNotice(message);
    dialog.current?.close();
  }

  async function remove(id: string, name: string) {
    if (!window.confirm(`Remover “${name}” do estoque?`)) return;
    setPending(true);
    const result = await deleteMaterial(id);
    setPending(false);
    setError(result);
    setNotice(result ? "" : "Material removido.");
  }

  const title = editor?.type === "item" ? (editor.item ? "Editar material" : "Novo material")
    : editor?.type === "date" ? "Editar data da movimentação"
    : editor?.kind === "discard" ? "Marcar como descartado" : "Registrar movimentação";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Estoque</h1>
        <div className="flex flex-wrap gap-2"><DataImporterModal kind="stock" /><button type="button" className="button-primary" onClick={() => openEditor({ type: "item" })}><Plus size={17} strokeWidth={1.75} /> Novo material</button></div>
      </div>
      <div className={`grid gap-3 sm:grid-cols-2 ${isDoctor ? "xl:grid-cols-5" : "xl:grid-cols-4"}`}>
        {isDoctor && <MetricCard label="Valor em Estoque" icon={Archive} value={money(sumMoney(inventory.map(({ value }) => value)))} />}
        <MetricCard label="Abaixo do Mínimo" icon={TriangleAlert} value={inventory.filter(({ below }) => below).length} />
        <MetricCard label="Vencendo" icon={CalendarClock} value={inventory.filter(({ expiring }) => expiring).length} detail="Nos próximos 30 dias" />
        <MetricCard label="Vencidos" icon={CircleAlert} value={inventory.filter(({ expired }) => expired).length} tone="danger" />
        <MetricCard label="Itens Descartados" icon={Trash2} value={inventory.filter(({ discarded }) => discarded).length} />
      </div>
      <OperationFeedback error={error} notice={notice} />
      <section aria-label="Materiais em estoque" className="surface-card overflow-hidden rounded-lg">
        <h2 className="px-5 py-4 font-semibold">Materiais em estoque</h2>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[61rem] border-t border-card-border">
            <thead><tr><th scope="col">Material</th><th scope="col">Quantidade</th><th scope="col">Mínimo</th><th scope="col">Validade</th><th scope="col">Lançamento</th>{isDoctor && <th scope="col" className="text-right">Valor unitário</th>}<th scope="col">Status</th><th scope="col">Ações</th></tr></thead>
            <tbody>
              {!inventory.length && <tr><td colSpan={isDoctor ? 8 : 7} className="text-slate-600">Nenhum material cadastrado.</td></tr>}
              {inventory.map((item) => <tr key={item.id}>
                <td className="font-medium">{item.name}{(item.category || item.supplier) && <span className="block text-xs font-normal text-slate-600">{[item.category, item.supplier].filter(Boolean).join(" · ")}</span>}</td><td className="font-semibold tabular-nums">{item.quantity}{item.unit ? " " + item.unit : ""}</td><td className="tabular-nums">{item.minimum}</td>
                <td className="whitespace-nowrap tabular-nums"><time dateTime={item.expiresOn}>{item.expiresOn ? formatShortDate(item.expiresOn) : "—"}</time></td>
                <td className="whitespace-nowrap tabular-nums">{item.registeredOn ? <time dateTime={item.registeredOn}>{formatShortDate(item.registeredOn)}</time> : "—"}</td>
                {isDoctor && <td className="text-right whitespace-nowrap tabular-nums">{money(item.unitCost)}</td>}
                <td><div className="flex flex-wrap gap-1.5">
                  {item.status === "discarded" ? <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">Descartado</span> : <>
                    {item.status === "partiallyDiscarded" && <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium whitespace-nowrap text-slate-700">Descartado parcialmente</span>}
                    {item.below && <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-medium whitespace-nowrap text-amber-800">Abaixo do mínimo</span>}
                    {item.expired && <span className="rounded-full bg-red-50 px-2 py-1 text-xs font-medium text-red-700">Vencido</span>}
                    {item.expiring && <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-medium whitespace-nowrap text-amber-800">Vence em até 30 dias</span>}
                    {item.status !== "partiallyDiscarded" && !item.below && !item.expired && !item.expiring && <span className="text-xs text-slate-600">Em dia</span>}
                  </>}
                </div></td>
                <td><div className="flex flex-wrap gap-1.5">
                  <button type="button" disabled={pending} aria-label={`Editar ${item.name}`} className="button-secondary min-h-8 px-2 py-1 text-xs" onClick={() => openEditor({ type: "item", item })}><Pencil size={15} strokeWidth={1.75} /> Editar</button>
                  <button type="button" disabled={pending} className="button-secondary min-h-8 px-2 py-1 text-xs" onClick={() => openEditor({ type: "movement", item, kind: "entry" })}><Plus size={15} strokeWidth={1.75} /> Entrada</button>
                  <button type="button" disabled={pending || item.quantity === 0} className="button-secondary min-h-8 px-2 py-1 text-xs disabled:opacity-50" onClick={() => openEditor({ type: "movement", item, kind: "exit" })}><Minus size={15} strokeWidth={1.75} /> Saída</button>
                  <button type="button" disabled={pending || item.quantity === 0} className="button-secondary min-h-8 px-2 py-1 text-xs disabled:opacity-50" onClick={() => openEditor({ type: "movement", item, kind: "discard" })}><Trash2 size={15} strokeWidth={1.75} /> Marcar como descartado</button>
                  <button type="button" disabled={pending} aria-label={`Remover ${item.name}`} className="button-secondary min-h-8 px-2 py-1 text-xs text-red-700 hover:bg-red-50" onClick={() => void remove(item.id, item.name)}>Remover</button>
                </div></td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </section>
      <section aria-label="Movimentações do estoque" className="surface-card overflow-hidden rounded-lg">
        <h2 className="px-5 py-4 font-semibold">Movimentações do estoque</h2>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[31rem] border-t border-card-border">
            <thead><tr><th scope="col">Material</th><th scope="col">Tipo</th><th scope="col">Quantidade</th><th scope="col">Data</th><th scope="col">Ações</th></tr></thead>
            <tbody>
              {!movements.length && <tr><td colSpan={5} className="text-slate-600">Nenhuma movimentação registrada.</td></tr>}
              {movements.slice().reverse().map((movement) => <tr key={movement.id}>
                <td>{inventory.find(({ id }) => id === movement.itemId)?.name ?? movement.itemName}</td><td>{movementLabels[movement.kind]}</td><td className="tabular-nums">{movement.quantity}</td>
                <td className="tabular-nums"><time dateTime={movement.date}>{formatShortDate(movement.date)}</time></td>
                <td><button type="button" disabled={pending} className="button-secondary min-h-8 px-2 py-1 text-xs" onClick={() => openEditor({ type: "date", movement })}><Pencil size={15} strokeWidth={1.75} /> Editar data</button></td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </section>
      <OperationDialog ref={dialog} title={title} headingId="stock-editor" onClose={() => dialog.current?.close()} onDismiss={() => setEditor(null)}>
        {editor && <form className="grid gap-4 p-5" onSubmit={submit}>
          {editor.type === "item" ? <>
            <label className="form-label">Nome do material<input name="name" className="field" required maxLength={100} defaultValue={editor.item?.name} /></label>
            <div className="grid gap-4 sm:grid-cols-2">
              {!editor.item && <label className="form-label">Quantidade inicial<input name="quantity" type="number" className="field" min={0} required defaultValue={0} /></label>}
              <label className="form-label">Estoque mínimo<input name="minimum" type="number" className="field" min={0} required defaultValue={editor.item?.minimum ?? 0} /></label>
              {isDoctor && <label className="form-label">Valor unitário (R$)<input name="unitCost" className="field" type="number" min={0} step=".01" required defaultValue={editor.item?.unitCost ?? 0} /></label>}
              <label className="form-label">Validade<CalendarField name="expiresOn" aria-label="Validade" defaultValue={editor.item?.expiresOn} /></label>
              <label className="form-label">Data de lançamento<CalendarField name="registeredOn" aria-label="Data de lançamento" required defaultValue={editor.item?.registeredOn ?? today} /></label>
            </div>
          </> : <>
            <p className="text-sm font-medium">{editor.type === "date" ? editor.movement.itemName : editor.item.name}</p>
            {editor.type === "movement" && <>
              <label className="form-label">Tipo de movimentação<CustomSelect name="kind" className="" defaultValue={editor.kind}>
                {editor.kind === "entry" ? <SelectOption value="entry">Entrada</SelectOption> : <>
                  <SelectOption value="exit">Saída</SelectOption><SelectOption value="discard">Descarte / Vencido</SelectOption>
                </>}
              </CustomSelect></label>
              <label className="form-label">Quantidade<input name="quantity" className="field" type="number" min={1} max={editor.kind === "entry" ? undefined : editor.item.quantity} required defaultValue={editor.kind === "discard" ? editor.item.quantity : 1} /></label>
            </>}
            <label className="form-label">Data da movimentação<CalendarField name="date" aria-label="Data da movimentação" required defaultValue={editor.type === "date" ? editor.movement.date : today} /></label>
          </>}
          <OperationFeedback error={formError} />
          <div className="flex justify-end gap-2">
            <button type="button" className="button-secondary" onClick={() => dialog.current?.close()}>Cancelar</button>
            <button type="submit" className="button-primary disabled:opacity-50" disabled={pending}>Salvar</button>
          </div>
        </form>}
      </OperationDialog>
    </div>
  );
}
