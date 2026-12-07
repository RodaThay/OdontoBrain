"use client";

import { CalendarClock, FlaskConical, PackageCheck, Plus } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { CalendarField } from "@/components/ui/CalendarField";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { MetricCard, OperationDialog, OperationFeedback } from "@/components/ui/OperationsUi";
import { clinicDate, formatShortDate } from "@/lib/demo-format";
import { labStatusLabels, type LabStatus } from "@/store/demo-data";
import { useOdontoBrain } from "@/store/odontobrain-context";

export default function LabPage() {
  const { data, updateLabStatus, createLabJob } = useOdontoBrain();
  const dialog = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState("");
  if (!data) return <DemoLoading title="Laboratório" />;
  const today = clinicDate();

  const jobs = data.labJobs.map((job) => ({ ...job, late: job.status === "late" || (job.status !== "delivered" && job.dueOn < today) }));
  const visible = jobs.filter((job) => !filter || (filter === "late" ? job.late : job.status === filter))
    .sort((a, b) => Number(b.late) - Number(a.late) || a.dueOn.localeCompare(b.dueOn));

  async function update(id: string, status: LabStatus) {
    setPending(id);
    const result = await updateLabStatus(id, status);
    setPending("");
    setError(result);
    setNotice(result ? "" : `Status atualizado para ${labStatusLabels[status]}.`);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending("new");
    const result = await createLabJob({
      description: String(fields.get("description")),
      patientId: String(fields.get("patient")),
      laboratory: String(fields.get("laboratory")),
      dueOn: String(fields.get("dueOn")),
      status: String(fields.get("status")) as LabStatus,
    });
    setPending("");
    setFormError(result);
    if (result) return;
    setFilter("");
    setError(null);
    setNotice("Trabalho cadastrado.");
    dialog.current?.close();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Laboratório</h1>
        <button type="button" className="button-primary" onClick={() => {
          formRef.current?.reset();
          setFormError(null);
          dialog.current?.showModal();
        }}><Plus size={17} strokeWidth={1.75} /> Novo trabalho</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Em andamento" icon={FlaskConical} value={jobs.filter(({ status }) => status === "inProgress").length} />
        <MetricCard label="Atrasados" icon={CalendarClock} value={jobs.filter(({ late }) => late).length} tone="danger" />
        <MetricCard label="Recebidos" icon={PackageCheck} value={jobs.filter(({ status }) => status === "received").length} />
      </div>
      <OperationFeedback error={error} notice={notice} />
      <section className="surface-card overflow-hidden rounded-lg">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <h2 className="font-semibold">Trabalhos de laboratório</h2>
          <select aria-label="Status dos trabalhos" className="field w-auto" value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="">Todos os status</option><option value="inProgress">Em andamento</option><option value="late">Atrasados</option><option value="received">Recebidos</option><option value="delivered">Entregues</option>
          </select>
        </div>
        {visible.length ? <div className="overflow-x-auto">
          <table className="data-table min-w-[45rem] border-t border-card-border">
            <thead><tr><th scope="col">Peça / Paciente</th><th scope="col">Laboratório</th><th scope="col">Prazo de entrega</th><th scope="col">Status</th><th scope="col">Ações</th></tr></thead>
            <tbody>{visible.map((job) => <tr key={job.id} className={job.late ? "bg-red-50/55" : undefined}>
              <td><p className="font-medium">{job.description}</p><p className="text-xs text-slate-600">{data.patients.find(({ id }) => id === job.patientId)?.name}</p></td>
              <td>{job.laboratory}</td><td className="whitespace-nowrap tabular-nums"><time className={job.late ? "font-semibold text-red-700" : ""} dateTime={job.dueOn}>{formatShortDate(job.dueOn)}</time></td>
              <td className="whitespace-nowrap">
                <select aria-label={`Status de ${job.description}`} value={job.status} disabled={!!pending}
                  className="field w-auto text-xs" onChange={(event) => void update(job.id, event.target.value as LabStatus)}>
                  {Object.entries(labStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                {job.late && <span className="ml-2 rounded-full border border-red-200 bg-red-100 px-2 py-1 text-xs font-semibold text-[#DC2626]">Atrasado</span>}
              </td>
              <td>{job.status !== "delivered" && <button type="button" className="button-secondary min-h-8 whitespace-nowrap px-2.5 py-1 text-xs disabled:opacity-50" disabled={!!pending}
                onClick={() => void update(job.id, job.status === "received" ? "delivered" : "received")}>{job.status === "received" ? "Registrar entrega" : "Registrar recebimento"}</button>}</td>
            </tr>)}</tbody>
          </table>
        </div> : <p className="border-t border-card-border p-5 text-sm text-slate-600">Nenhum trabalho neste filtro.</p>}
      </section>
      <OperationDialog ref={dialog} title="Novo trabalho" headingId="new-lab-job" onClose={() => dialog.current?.close()}>
        <form ref={formRef} onSubmit={submit} className="grid gap-4 p-5">
          <label className="form-label">Peça / Descrição<input name="description" maxLength={140} required className="field" /></label>
          <label className="form-label">Paciente<select name="patient" aria-label="Paciente" required className="field">
            {data.patients.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <label className="form-label">Nome do Laboratório<input name="laboratory" maxLength={100} required className="field" /></label>
          <label className="form-label">Prazo de entrega<CalendarField name="dueOn" aria-label="Prazo de entrega" required defaultValue={today} /></label>
          <label className="form-label">Status<select name="status" aria-label="Status" className="field">
            {Object.entries(labStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <OperationFeedback error={formError} />
          <div className="flex justify-end gap-2"><button type="button" className="button-secondary" onClick={() => dialog.current?.close()}>Cancelar</button>
            <button type="submit" disabled={!!pending} className="button-primary disabled:opacity-50">Salvar trabalho</button></div>
        </form>
      </OperationDialog>
    </div>
  );
}
