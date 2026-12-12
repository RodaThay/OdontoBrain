"use client";

import { DataImporterModal } from "@/components/ui/DataImporterModal";
import { CustomSelect, SelectOption } from "@/components/ui/CustomSelect";
import { CalendarField } from "@/components/ui/CalendarField";
import { Handshake, Plus } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { MetricCard, OperationDialog, OperationFeedback } from "@/components/ui/OperationsUi";
import { sumMoney } from "@/lib/calculations/finance";
import { clinicDate, formatShortDate, money } from "@/lib/demo-format";
import { useOdontoBrain } from "@/store/odontobrain-context";

type GuideAction = "new" | "denial" | "appeal" | "recovery";

export default function InsurancePage() {
  const { data, createGuide, updateGuide } = useOdontoBrain();
  const dialog = useRef<HTMLDialogElement>(null);
  const [filter, setFilter] = useState("");
  const [action, setAction] = useState<GuideAction>("new");
  const [selectedId, setSelectedId] = useState("");
  const [createDenied, setCreateDenied] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [formVersion, setFormVersion] = useState(0);
  const today = clinicDate();
  if (!data) return <DemoLoading title="Convênios & Glosas" />;

  const guides = data.financialEntries.filter((entry) => entry.payer);
  const denied = guides.filter((entry) => entry.status === "denied");
  const rows = guides.filter((entry) => !filter || (filter === "recovered" ? entry.recovered : entry.status === filter));
  const selected = guides.find((entry) => entry.id === selectedId);
  const title = { new: "Nova Guia", denial: "Registrar glosa", appeal: "Registrar recurso", recovery: "Registrar recuperação" }[action];

  function open(next: GuideAction, id = "") {
    setAction(next);
    setSelectedId(id);
    setError(null);
    setNotice("");
    setCreateDenied(false);
    setFormVersion((version) => version + 1);
    dialog.current?.showModal();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    const result = action === "new" ? await createGuide({
      patientId: String(form.get("patient")), dentistId: String(form.get("dentist")), guide: String(form.get("number")), payer: String(form.get("payer")),
      dueOn: String(form.get("due")), amount: Number(form.get("amount")), status: createDenied ? "denied" : "open", denialReason: String(form.get("reason") ?? ""),
    }) : await updateGuide(selectedId, action, String(form.get("date")), String(form.get("notes")));
    setPending(false);
    setError(result);
    if (!result) {
      setFilter(action === "recovery" ? "recovered" : action === "denial" || action === "appeal" || createDenied ? "denied" : "");
      setNotice(action === "recovery" ? "Recuperação registrada e conciliada no Fluxo de Caixa." : "Guia atualizada.");
      dialog.current?.close();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><h1>Convênios &amp; Glosas</h1><div className="flex flex-wrap gap-2"><DataImporterModal kind="insurance" /><button type="button" className="button-primary" onClick={() => open("new")}><Plus size={17} strokeWidth={1.75} /> Nova Guia</button></div></div>
      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Guias em aberto" icon={Handshake} value={guides.filter(({ status }) => status === "open").length} />
        <MetricCard label="Valor em glosa" icon={Handshake} tone="danger" value={money(sumMoney(denied.map(({ amount }) => amount)))} detail={`${denied.length} guia(s) glosada(s)`} />
        <MetricCard label="Valor recuperado" icon={Handshake} value={money(sumMoney(guides.filter(({ recovered }) => recovered).map(({ amount }) => amount)))} />
      </div>
      <OperationFeedback notice={notice} />
      <section className="surface-card overflow-hidden rounded-lg">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <h2 className="font-semibold">Guias e conciliação</h2>
          <CustomSelect aria-label="Status das guias" className=" w-auto" value={filter} onValueChange={(value) => setFilter(value)}>
            <SelectOption value="">Todos os status</SelectOption><SelectOption value="open">Em aberto</SelectOption><SelectOption value="denied">Glosa</SelectOption><SelectOption value="received">Recebida</SelectOption><SelectOption value="recovered">Recuperada</SelectOption>
          </CustomSelect>
        </div>
        {rows.length ? <div className="overflow-x-auto">
          <table className="data-table min-w-[51rem] border-t border-card-border">
            <thead><tr><th scope="col">Guia / Paciente</th><th scope="col">Operadora</th><th scope="col">Status</th><th scope="col">Motivo e conciliação</th><th scope="col" className="text-right">Valor</th><th scope="col">Ações</th></tr></thead>
            <tbody>{rows.map((entry) => <tr key={entry.id}>
              <td><span className="block font-semibold">{entry.guide ?? entry.id}</span><span className="text-xs text-slate-600">{data.patients.find(({ id }) => id === entry.patientId)?.name}</span></td>
              <td>{entry.payer}</td>
              <td><span className={entry.status === "denied" ? "rounded-full bg-red-50 px-2 py-1 text-xs font-semibold text-red-700" : "text-sm font-medium text-teal-800"}>{entry.recovered ? "Recuperada" : entry.status === "denied" ? "Glosa" : entry.status === "open" ? "Em aberto" : "Recebida"}</span></td>
              <td className="max-w-80 text-xs text-slate-600">
                <p>{entry.denialReason || "—"}</p>
                {entry.appeal && <p className="mt-1 break-words text-amber-800">Recurso em {formatShortDate(entry.appeal.on)} · {entry.appeal.notes}</p>}
                {entry.recovered && <p className="mt-1 break-words text-teal-800">Recuperação em {formatShortDate(entry.recovered.on)} · {entry.recovered.notes}</p>}
              </td>
              <td className="text-right font-semibold whitespace-nowrap tabular-nums">{money(entry.amount)}</td>
              <td><div className="flex flex-wrap gap-1.5">
                {entry.status === "open" && <button type="button" className="button-secondary min-h-8 px-2 py-1 text-xs" onClick={() => open("denial", entry.id)}>Registrar glosa</button>}
                {entry.status === "denied" && <>
                  <button type="button" className="button-secondary min-h-8 whitespace-nowrap px-2 py-1 text-xs" onClick={() => open("appeal", entry.id)}>{entry.appeal ? "Atualizar recurso" : "Registrar recurso"}</button>
                  <button type="button" className="button-secondary min-h-8 whitespace-nowrap px-2 py-1 text-xs" onClick={() => open("recovery", entry.id)}>Registrar recuperação</button>
                </>}
              </div></td>
            </tr>)}</tbody>
          </table>
        </div> : <p className="border-t border-card-border p-5 text-sm text-slate-600">Nenhuma guia neste filtro.</p>}
      </section>
      <OperationDialog ref={dialog} title={title} headingId="guide-title" onClose={() => dialog.current?.close()}>
        <form key={formVersion} onSubmit={submit} className="grid gap-4 p-5">
          {action === "new" ? <>
            <div className="grid grid-cols-2 gap-3">
              <label className="form-label">Número da guia<input name="number" required maxLength={42} className="field" /></label>
              <label className="form-label">Operadora<input name="payer" required maxLength={60} className="field" /></label>
            </div>
            <label className="form-label">Paciente<CustomSelect required name="patient" className="">{data.patients.map(({ id, name }) => <SelectOption key={id} value={id}>{name}</SelectOption>)}</CustomSelect></label>
            <label className="form-label">Dentista<CustomSelect required name="dentist" className="">{data.dentists.filter(({ inactive }) => !inactive).map(({ id, name }) => <SelectOption key={id} value={id}>{name}</SelectOption>)}</CustomSelect></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="form-label">Vencimento<CalendarField name="due" required defaultValue={today} className="field"  /></label>
              <label className="form-label">Valor (R$)<input name="amount" required type="number" min=".01" step=".01" className="field" /></label>
            </div>
            <label className="form-label">Status<CustomSelect className="" value={createDenied ? "denied" : "open"} onValueChange={(value) => setCreateDenied(value === "denied")}><SelectOption value="open">Em aberto</SelectOption><SelectOption value="denied">Glosa</SelectOption></CustomSelect></label>
            {createDenied && <label className="form-label">Motivo da glosa<textarea name="reason" required maxLength={300} className="field" /></label>}
          </> : <>
            <p className="text-sm text-slate-600">{selected?.guide} · <strong className="tabular-nums">{money(selected?.amount ?? 0)}</strong>{action === "recovery" ? " · Recuperação integral da guia" : ""}</p>
            <label className="form-label">Data do registro<CalendarField name="date" required min={selected?.billedOn} max={today} defaultValue={today} className="field"  /></label>
            <label className="form-label">{action === "denial" ? "Motivo da glosa" : "Detalhes / protocolo"}<textarea name="notes" required maxLength={300} rows={3} defaultValue={action === "appeal" ? selected?.appeal?.notes : ""} className="field" /></label>
          </>}
          <OperationFeedback error={error} />
          <div className="flex justify-end gap-2"><button type="button" className="button-secondary" onClick={() => dialog.current?.close()}>Cancelar</button><button type="submit" disabled={pending} className="button-primary disabled:opacity-50">Salvar registro</button></div>
        </form>
      </OperationDialog>
    </div>
  );
}
