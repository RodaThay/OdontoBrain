"use client";

import { ArrowUpRight, Armchair, CalendarCheck, CalendarDays, ChartNoAxesCombined, ClipboardList, Users, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AppointmentStatusSelect } from "@/components/dashboard/AppointmentStatusSelect";
import { NewAppointment } from "@/components/dashboard/NewAppointment";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { clinicDate, formatDate, money, shiftDate } from "@/lib/demo-format";
import { quoteTotal } from "@/lib/quotes";
import { appointmentStatuses, type AppointmentStatus, DemoData } from "@/store/demo-data";
import { useOdontoBrain } from "@/store/odontobrain-context";
import { useClinicRole, useClinicSession } from "@/store/clinic-profile";
import { canEditAgenda } from "@/lib/clinic-access";
import { hasFeature } from "@/lib/plans";

function Metric({ title, value, icon: Icon, children }: { title: string; value: ReactNode; icon: LucideIcon; children: ReactNode }) {
  return (
    <div className="surface-card flex min-h-32 flex-col rounded-lg px-4 py-3.5 2xl:px-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-slate-600">{title}</h2>
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-700">
          <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
        </span>
      </div>
      <p className="mt-1 text-[clamp(1.35rem,2vw,1.85rem)] leading-tight font-semibold tracking-tight tabular-nums">{value}</p>
      <div className="mt-2 text-xs leading-5 text-slate-600 tabular-nums">{children}</div>
    </div>
  );
}

function Panel({ title, icon: Icon, count, children }: { title: string; icon: LucideIcon; count: number; children: ReactNode }) {
  return (
    <section className="surface-card min-w-0 overflow-hidden rounded-lg">
      <div className="flex min-h-13 items-center justify-between gap-3 border-b border-card-border px-4 sm:px-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold sm:text-[15px]">
          <Icon size={17} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-teal-700" />
          {title}
        </h2>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 tabular-nums">{count}</span>
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="px-5 py-5 text-sm text-slate-600">{children}</p>;
}

export default function DashboardPage() {
  const { data } = useOdontoBrain();
  return data ? <Dashboard data={data} /> : <DemoLoading title="Início" />;
}

function Dashboard({ data }: { data: DemoData }) {
  const { updateAppointmentStatus } = useOdontoBrain();
  const { isDoctor: clinical } = useClinicRole();
  const session = useClinicSession();
  const { plan } = session;
  const editable = canEditAgenda(session);
  const isDoctor = clinical && hasFeature(plan, "receivables");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const today = clinicDate();
  const tomorrow = shiftDate(today, 1);
  const { appointments, clinic, dentists, financialEntries, patients, procedures, quotes } = data;
  const people = new Map([...Object.entries(data.agendaPatientNames ?? {}), ...patients.map((patient) => [patient.id, patient.name] as const)]);
  const professionals = new Map(dentists.map((dentist) => [dentist.id, dentist.name]));
  const treatments = new Map(procedures.map((procedure) => [procedure.id, procedure.name]));
  const byTime = (a: { time: string }, b: { time: string }) => a.time.localeCompare(b.time);
  const agenda = appointments.filter((item) => item.date === today).sort(byTime);
  const activeAgenda = agenda.filter((item) => item.status !== "canceled" && item.status !== "noShow");
  const finishedCount = activeAgenda.filter((item) => item.status === "completed").length;
  const confirmations = appointments.filter((item) => item.date === tomorrow && (item.status === "scheduled" || item.status === "confirmed")).sort(byTime);
  const waiting = activeAgenda.filter((item) => item.status === "waiting");
  const bookedMinutes = activeAgenda.reduce((sum, item) => sum + item.duration, 0);
  const dailyCapacity = (clinic.hoursPerMonth / 20) * clinic.chairs * 60;
  const occupancy = dailyCapacity > 0 ? Math.round(bookedMinutes / dailyCapacity * 100) : null;
  const open = financialEntries.filter((entry) => entry.status === "open").sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  const openAmount = open.reduce((sum, entry) => sum + entry.amount, 0);
  const overdue = open.filter((entry) => entry.dueOn < today).reduce((sum, entry) => sum + entry.amount, 0);
  const revenue = financialEntries
    .filter((entry) => entry.billedOn.startsWith(today.slice(0, 7)) && entry.status !== "denied")
    .reduce((sum, entry) => sum + entry.amount, 0);
  const goalProgress = Math.round(revenue / clinic.monthlyGoal * 100);
  const negotiating = quotes.filter((quote) => quote.status === "negotiation");

  async function changeStatus(id: string, status: AppointmentStatus) {
    setError(await updateAppointmentStatus(id, status));
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1>Olá, equipe Prime</h1>
          <p className="mt-1.5 text-sm text-slate-600 first-letter:uppercase">
            <time dateTime={today}>{formatDate(today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</time>
          </p>
        </div>
        {editable && <NewAppointment data={data} today={today} onCreated={(date) => setNotice(`Consulta agendada para ${formatDate(date, { day: "2-digit", month: "2-digit" })}.`)} />}
      </div>

      {notice && (
        <div role="status" className="flex items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm text-teal-900">
          {notice}
          <button type="button" className="rounded-sm text-xs font-semibold underline underline-offset-2" onClick={() => setNotice(null)}>Fechar</button>
        </div>
      )}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</p>}

      <section aria-label="Indicadores da clínica" className={`grid gap-3 sm:grid-cols-2 ${isDoctor ? "xl:grid-cols-4" : ""}`}>
        <Metric title="Consultas Hoje" value={activeAgenda.length} icon={CalendarDays}>
          {finishedCount} {finishedCount === 1 ? "finalizada" : "finalizadas"}
        </Metric>
        <Metric title="Ocupação de Cadeira" value={occupancy === null ? "—" : `${occupancy}%`} icon={Armchair}>
          <span title="Capacidade diária estimada com 20 dias úteis por mês">{bookedMinutes} de {Math.round(dailyCapacity)} min de capacidade diária</span>
        </Metric>
        {isDoctor && <><Metric title="A Receber" value={money(openAmount)} icon={Wallet}>
          <span className="font-medium text-[#DC2626]">{money(overdue)} vencidos</span>
        </Metric>
        <Metric title="Faturamento do Mês" value={money(revenue)} icon={ChartNoAxesCombined}>
        <progress aria-label="Progresso da meta mensal" className="goal-progress mb-1.5 block w-full" value={Number.isFinite(goalProgress) ? Math.min(goalProgress, 100) : 0} max={100} />          <span className="flex flex-wrap justify-between gap-x-2">Meta {money(clinic.monthlyGoal)} <strong className="text-teal-800">{goalProgress}%</strong></span>
        </Metric></>}
      </section>

      {waiting.length > 0 && (
        <div className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-sm text-amber-950" role="status">
          <Users size={17} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-amber-700" />
          <p><strong className="font-semibold">{waiting.length === 1 ? "1 paciente aguardando na recepção" : `${waiting.length} pacientes aguardando na recepção`}</strong><span className="hidden text-amber-900 sm:inline"> · {waiting.map((item) => people.get(item.patientId)).join(" e ")}</span></p>
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <Panel title="Agenda de Hoje" icon={CalendarDays} count={activeAgenda.length}>
            {agenda.length === 0 ? <Empty>Nenhuma consulta agendada para hoje.</Empty> : (
              <div className="overflow-x-auto">
                <table className="data-table min-w-[30rem]">
                  <thead><tr><th scope="col">Horário</th><th scope="col">Paciente</th><th scope="col">Profissional</th><th scope="col">Status</th></tr></thead>
                  <tbody>
                    {agenda.map((item) => (
                      <tr key={item.id}>
                        <td className="font-semibold whitespace-nowrap"><time className="tabular-nums">{item.time}</time></td>
                        <td><span className="block font-medium">{people.get(item.patientId)}</span><span className="text-xs text-slate-600">{treatments.get(item.procedureId) ?? item.procedureName}</span></td>
                        <td className="text-xs text-slate-600">{professionals.get(item.dentistId)}</td>
                        <td>{editable ? <AppointmentStatusSelect appointment={item} patient={people.get(item.patientId) ?? "paciente"} onChange={(status) => changeStatus(item.id, status)} /> : appointmentStatuses[item.status]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <div className="grid min-w-0 gap-5">
          <Panel title="Confirmações de Amanhã" icon={CalendarCheck} count={confirmations.filter((item) => item.status === "scheduled").length}>
            {confirmations.length === 0 ? <Empty>Nenhuma consulta para confirmar amanhã.</Empty> : (
              <ul className="divide-y divide-card-border">
                {confirmations.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
                    <div className="flex min-w-0 items-center gap-3">
                      <time className="rounded bg-slate-100 px-2 py-1 text-xs font-semibold tabular-nums">{item.time}</time>
                      <div>
                        <p className="text-sm font-medium">{people.get(item.patientId)}</p>
                        <p className="text-xs text-slate-600">{treatments.get(item.procedureId) ?? item.procedureName}</p>
                      </div>
                    </div>
                    {item.status === "confirmed" ? <span className="text-xs font-semibold text-teal-800">Confirmada</span> : editable && ( <button type="button" aria-label={`Confirmar consulta de ${people.get(item.patientId)}`} className="rounded-md border border-card-border px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-50" onClick={() => changeStatus(item.id, "confirmed")}>Confirmar</button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Orçamentos em Negociação" icon={ClipboardList} count={negotiating.length}>
            {negotiating.length === 0 ? <Empty>Nenhum orçamento em negociação.</Empty> : (
              <ul className="divide-y divide-card-border">
                {negotiating.map((quote) => (
                  <li key={quote.id}>
                    <Link href={`/orcamentos/${quote.id}`} className="flex items-center justify-between gap-3 px-4 py-4 hover:bg-slate-50 sm:px-5">
                      <div>
                        <p className="text-sm font-medium">{people.get(quote.patientId)}</p>
                        <p className="mt-0.5 text-xs text-slate-600">{quote.id} · Abrir estúdio</p>
                      </div>
                      <span className="flex items-center gap-2 text-sm font-semibold whitespace-nowrap tabular-nums">
                        {isDoctor && money(quoteTotal(quote))}
                        <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden="true" className="text-teal-700" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {isDoctor && <Panel title="A Cobrar (Em Aberto)" icon={Wallet} count={open.length}>
            {open.length === 0 ? <Empty>Nenhuma cobrança em aberto.</Empty> : (
              <ul className="divide-y divide-card-border">
                {open.map((entry) => (
                  <li key={entry.id} className="flex justify-between gap-3 px-4 py-2.5 text-sm sm:px-5">
                    <div className="min-w-0">
                      <span className="block font-medium">{people.get(entry.patientId)}</span>
                      <span className="block text-xs text-slate-600">{entry.description}</span>
                    </div>
                    <div className="shrink-0 text-right whitespace-nowrap tabular-nums">
                      <span className="block font-semibold">{money(entry.amount)}</span>
                      <span className={entry.dueOn < today ? "text-xs font-medium text-[#DC2626]" : "text-xs text-slate-600"}>
                        {entry.dueOn < today ? "Vencido em " : "Vence em "}
                        <time dateTime={entry.dueOn}>{formatDate(entry.dueOn, { day: "2-digit", month: "2-digit" })}</time>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>}
        </div>
      </div>
    </div>
  );
}
