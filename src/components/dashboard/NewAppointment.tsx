"use client";

import { CustomSelect, SelectOption } from "@/components/ui/CustomSelect";
import { CalendarField } from "@/components/ui/CalendarField";
import { Plus, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useOdontoBrain } from "@/store/odontobrain-context";
import type { DemoData } from "@/store/demo-data";

type Props = { data: DemoData; today: string; initialDate?: string; initialDentist?: string; onCreated: (date: string) => void };

export function NewAppointment({ data, today, initialDate = today, initialDentist, onCreated }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [procedureId, setProcedureId] = useState(data.procedures[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const { addAppointment } = useOdontoBrain();
  const dentists = data.dentists.filter((dentist) => !dentist.inactive);
  const defaultDentist = dentists.find(({ id }) => id === initialDentist)?.id ?? dentists[0]?.id ?? "";
  const procedure = data.procedures.find((item) => item.id === procedureId);

  function open() {
    form.current?.reset();
    const dentist = form.current?.elements.namedItem("dentist");
    if (dentist instanceof HTMLSelectElement) dentist.value = defaultDentist;
    setProcedureId(data.procedures[0]?.id ?? "");
    setError(null);
    dialog.current?.showModal();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const date = String(fields.get("date"));
    setPending(true);
    const error = await addAppointment({
      patientId: String(fields.get("patient")),
      dentistId: String(fields.get("dentist")),
      procedureId,
      date,
      time: String(fields.get("time")),
      duration: Number(fields.get("duration")),
      chair: Number(fields.get("chair")),
    });
    setPending(false);

    if (error) {
      setError(error);
      return;
    }
    dialog.current?.close();
    onCreated(date);
  }

  return (
    <>
      <button type="button" className="button-primary self-start disabled:opacity-60" onClick={open} disabled={!data.procedures.length || !dentists.length}
        title={!data.procedures.length || !dentists.length ? "O agendamento requer um procedimento e um dentista ativo." : undefined}>
        <Plus size={18} strokeWidth={1.75} aria-hidden="true" /> Nova Consulta
      </button>
      <dialog ref={dialog} aria-labelledby="appointment-title" className="demo-dialog">
        <div className="flex items-center justify-between gap-4 border-b border-card-border px-5 py-4 sm:px-6">
          <h2 id="appointment-title" className="text-lg font-semibold">Nova Consulta</h2>
          <button type="button" aria-label="Fechar" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" onClick={() => dialog.current?.close()}>
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <form ref={form} onSubmit={submit} className="grid grid-cols-2 gap-4 p-5 sm:p-6">
          <label className="form-label col-span-2">
            Paciente
            <CustomSelect name="patient" className="" required>
              {data.patients.map((patient) => <SelectOption key={patient.id} value={patient.id}>{patient.name}</SelectOption>)}
            </CustomSelect>
          </label>
          <label className="form-label col-span-2 sm:col-span-1">
            Profissional
            <CustomSelect name="dentist" defaultValue={defaultDentist} className="" required>
              {dentists.map((dentist) => <SelectOption key={dentist.id} value={dentist.id}>{dentist.name}</SelectOption>)}
            </CustomSelect>
          </label>
          <label className="form-label col-span-2 sm:col-span-1">
            Procedimento
            <CustomSelect name="procedure" className="" value={procedureId} onValueChange={(value) => setProcedureId(value)} required>
              {data.procedures.map((item) => <SelectOption key={item.id} value={item.id}>{item.name}</SelectOption>)}
            </CustomSelect>
          </label>
          <label className="form-label col-span-2 sm:col-span-1">
            Data
            <CalendarField name="date" min={today} defaultValue={initialDate} className="field" required  />
          </label>
          <label className="form-label">
            Horário
            <input name="time" type="time" defaultValue="13:00" className="field" required />
          </label>
          <label className="form-label">
            Duração (min)
            <input key={procedureId} name="duration" type="number" min={1} max={480} defaultValue={procedure?.duration || 30} className="field" required />
          </label>
          <label className="form-label">
            Cadeira
            <CustomSelect name="chair" className="" required>
              {Array.from({ length: data.clinic.chairs }, (_, index) => (
                <SelectOption key={index + 1} value={index + 1}>Cadeira {index + 1}</SelectOption>
              ))}
            </CustomSelect>
          </label>
          {error && <p role="alert" className="col-span-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <div className="col-span-2 flex flex-wrap justify-end gap-2 pt-2">
            <button type="button" className="button-secondary" onClick={() => dialog.current?.close()}>Cancelar</button>
            <button type="submit" disabled={pending} className="button-primary disabled:opacity-50">Agendar consulta</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
