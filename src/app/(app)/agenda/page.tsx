"use client";

import { DataImporterModal } from "@/components/ui/DataImporterModal";
import { CustomSelect, SelectOption } from "@/components/ui/CustomSelect";
import { CalendarField } from "@/components/ui/CalendarField";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { AppointmentStatusSelect, statusColors } from "@/components/dashboard/AppointmentStatusSelect";
import { NewAppointment } from "@/components/dashboard/NewAppointment";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { OperationFeedback } from "@/components/ui/OperationsUi";
import { clinicDate, formatDate, shiftDate, startOfWeek } from "@/lib/demo-format";
import { canEditAgenda } from "@/lib/clinic-access";
import { useClinicSession } from "@/store/clinic-profile";
import { cn } from "@/lib/utils";
import { appointmentStatuses, type AppointmentStatus } from "@/store/demo-data";
import { useOdontoBrain } from "@/store/odontobrain-context";

export default function AgendaPage() {
  const { data, updateAppointmentStatus } = useOdontoBrain();
  const editable = canEditAgenda(useClinicSession());
  const today = clinicDate();
  const [date, setDate] = useState(today);
  const [weekView, setWeekView] = useState(true);
  const [dentist, setDentist] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (!data) return <DemoLoading title="Agenda" />;

  const monday = startOfWeek(date);
  const sunday = shiftDate(monday, 6);
  const appointments = data.appointments
    .filter((item) => (weekView ? item.date >= monday && item.date <= sunday : item.date === date) && (!dentist || item.dentistId === dentist))
    .sort((a, b) => a.time.localeCompare(b.time));
  const hourOf = (time: string) => Number(time.slice(0, 2));
  const first = Math.min(8, ...appointments.map(({ time }) => hourOf(time)));
  const last = Math.max(17, ...appointments.map(({ time }) => hourOf(time)));
  const maxChair = Math.max(data.clinic.chairs, ...appointments.map(({ chair }) => chair));
  const columns = weekView
    ? Array.from({ length: 7 }, (_, index) => ({ day: shiftDate(monday, index), chair: null }))
    : Array.from({ length: maxChair }, (_, index) => ({ day: date, chair: index + 1 }));
  const legend = (Object.entries(appointmentStatuses) as [AppointmentStatus, string][]).filter(([status]) => status !== "canceled" || appointments.some((item) => item.status === "canceled"));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1>Agenda</h1>
        <div className="flex flex-wrap gap-2"><DataImporterModal kind="agenda" />{editable && <NewAppointment data={data} today={today} initialDate={date >= today ? date : today} initialDentist={dentist} onCreated={setDate} />}</div>
      </div>
      <section className="surface-card min-w-0 overflow-hidden rounded-xl" aria-label="Calendário de consultas">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-card-border px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="button-secondary px-2" aria-label={weekView ? "Semana anterior" : "Dia anterior"} onClick={() => setDate(shiftDate(date, weekView ? -7 : -1))}><ChevronLeft size={17} strokeWidth={1.75} /></button>
            <button type="button" className="button-secondary px-2" aria-label={weekView ? "Próxima semana" : "Próximo dia"} onClick={() => setDate(shiftDate(date, weekView ? 7 : 1))}><ChevronRight size={17} strokeWidth={1.75} /></button>
            <button type="button" className="button-secondary" onClick={() => setDate(today)}>Hoje</button>
            <div className="w-44"><CalendarField required aria-label="Data da agenda" value={date} onValueChange={(value) => value && setDate(value)} className="min-h-10" /></div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CustomSelect aria-label="Filtrar por dentista" className=" min-h-10 w-auto" value={dentist} onValueChange={(value) => setDentist(value)}>
              <SelectOption value="">Todos os dentistas</SelectOption>
              {data.dentists.map((item) => <SelectOption key={item.id} value={item.id}>{item.name}</SelectOption>)}
            </CustomSelect>
            <div aria-label="Visualização da agenda" className="inline-flex rounded-lg border border-card-border bg-slate-50 p-0.5">
              <button type="button" aria-pressed={weekView} className="schedule-toggle" onClick={() => setWeekView(true)}>Semanal</button>
              <button type="button" aria-pressed={!weekView} className="schedule-toggle" onClick={() => setWeekView(false)}>Diária</button>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-3 py-2" aria-label="Legenda de status">
          {legend.map(([status, label]) => <span key={status} className={cn("rounded-full px-2.5 py-1 text-xs font-medium", statusColors[status])}>{label}</span>)}
        </div>
        <OperationFeedback error={error} />
        <div className="overflow-x-auto">
          <table className={cn("w-full table-fixed border-collapse text-left", weekView ? "min-w-[60rem]" : "min-w-[32rem]")} aria-label={weekView ? "Grade semanal" : "Grade diária"}>
            <thead>
              <tr className="border-y border-card-border bg-slate-50">
                <th scope="col" className="w-17 px-2 py-2.5 text-xs font-semibold text-slate-600">Hora</th>
                {columns.map(({ day, chair }) => (
                  <th scope="col" key={chair ?? day} className={cn("border-l border-card-border px-2 py-2 text-xs font-semibold text-slate-700", day === today && "bg-teal-50 text-teal-900")}>
                    {chair ? `Cadeira ${chair}` : (
                      <button type="button" className="flex flex-wrap items-center gap-1.5 rounded px-0.5 hover:underline" onClick={() => { setDate(day); setWeekView(false); }}>
                        <time dateTime={day} className="capitalize tabular-nums">{formatDate(day, { weekday: "short", day: "2-digit", month: "2-digit" })}</time>
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: last - first + 1 }, (_, index) => first + index).map((hour) => (
                <tr key={hour} className="border-b border-card-border last:border-0">
                  <th scope="row" className="bg-slate-50/60 px-2 py-1.5 align-top text-xs font-medium text-slate-600 tabular-nums">{String(hour).padStart(2, "0")}:00</th>
                  {columns.map(({ day, chair }) => (
                    <td key={chair ?? day} className="space-y-1 border-l border-card-border p-1 align-top">
                      {appointments.filter((item) => item.date === day && (!chair || item.chair === chair) && hourOf(item.time) === hour).map((item) => {
                        const patient = data.patients.find(({ id }) => id === item.patientId)?.name ?? data.agendaPatientNames?.[item.patientId] ?? "Paciente";
                        const professional = data.dentists.find(({ id }) => id === item.dentistId)?.name;
                        const procedure = data.procedures.find(({ id }) => id === item.procedureId)?.name ?? item.procedureName;
                        return (
                          <div key={item.id} className={cn("rounded-lg border border-card-border px-2 py-1.5", statusColors[item.status])}>
                            <p className="text-xs font-semibold"><time className="tabular-nums">{item.time}</time> · {patient}</p>
                            <p className="mt-0.5 text-[11px] leading-tight">{procedure} · {professional}</p>
                            {editable && <AppointmentStatusSelect appointment={item} patient={patient} onChange={async (status) => setError(await updateAppointmentStatus(item.id, status))} />}
                          </div>
                        );
                      })}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!appointments.length && <p className="border-t border-card-border p-4 text-sm text-slate-600">Nenhuma consulta no período para este filtro.</p>}
      </section>
    </div>
  );
}
