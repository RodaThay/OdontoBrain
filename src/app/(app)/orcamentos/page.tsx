"use client";

import { DataImporterModal } from "@/components/ui/DataImporterModal";
import { CustomSelect, SelectOption } from "@/components/ui/CustomSelect";
import { canUseFeature } from "@/lib/clinic-access";
import { CalendarField } from "@/components/ui/CalendarField";
import { ArrowUpRight, CalendarClock, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { clinicDate, formatDate, money, shiftDate } from "@/lib/demo-format";
import { quoteTotal } from "@/lib/quotes";
import { quoteStatuses, type QuoteStatus } from "@/store/demo-data";
import { useOdontoBrain } from "@/store/odontobrain-context";
import { useClinicRole, useClinicSession } from "@/store/clinic-profile";

const stages: QuoteStatus[] = ["presentation", "negotiation", "approved", "lost"];
const stageDot: Record<QuoteStatus, string> = {
  presentation: "bg-sky-500",
  negotiation: "bg-amber-500",
  approved: "bg-primary",
  lost: "bg-slate-400",
};

export default function QuotesPage() {
  const { isDoctor } = useClinicRole();
  const session = useClinicSession();
  const academic = session.plan === "estudante";
  const canCreate = canUseFeature(session, "studio");
  const { data, createQuote } = useOdontoBrain();
  const router = useRouter();
  const requestedPatient = useSearchParams().get("paciente");
  const patientId = data?.patients.find(({ id }) => id === requestedPatient)?.id;
  const openedPatient = useRef<string | undefined>(undefined);
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const today = clinicDate();
  useEffect(() => {
    if (!patientId || openedPatient.current === patientId || !dialog.current) return;
    openedPatient.current = patientId;
    if (!dialog.current.open) dialog.current.showModal();
  }, [patientId]);
  if (!data) return <DemoLoading title="Orçamentos & Raio-X" />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setCreating(true);
    const result = await createQuote({
      patientId: String(fields.get("patient")),
      dentistId: String(fields.get("dentist")),
      followUp: String(fields.get("followUp")),
    });
    setCreating(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    dialog.current?.close();
    if (result.quote) router.push(`/orcamentos/${result.quote.id}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1>Orçamentos &amp; Raio-X</h1>
          <p className="mt-1.5 text-sm text-slate-600">Planos de tratamento e acompanhamento comercial.</p>
        </div>
        <div className="flex flex-wrap gap-2"><DataImporterModal kind="quotes" /><DataImporterModal kind="quotes" images label="Importar radiografias" />{canCreate && <button type="button" className="button-primary disabled:opacity-50" disabled={!data.dentists.some(({ inactive }) => !inactive)} onClick={() => { setError(""); dialog.current?.showModal(); }}>
          <Plus size={18} strokeWidth={1.75} aria-hidden="true" /> Novo Orçamento
        </button>}</div>
      </div>

      {patientId && <Link href="/orcamentos" className="button-secondary">Ver todos os orçamentos</Link>}
      <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stages.map((stage) => {
          const quotes = data.quotes.filter((quote) => quote.status === stage && (!patientId || quote.patientId === patientId));
          return (
            <section key={stage} aria-labelledby={`stage-${stage}`} className="rounded-lg border border-card-border bg-slate-100/50 p-3">
              <div className="mb-3 flex items-center justify-between gap-2 px-1">
                <h2 id={`stage-${stage}`} className="flex items-center gap-2 text-sm font-semibold">
                  <span className={`size-2 shrink-0 rounded-full ${stageDot[stage]}`} aria-hidden="true" />
                  {quoteStatuses[stage]}
                </h2>
                <span className="rounded-full border border-card-border bg-white px-2 py-0.5 text-xs text-slate-600 tabular-nums">{quotes.length}</span>
              </div>
              {quotes.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-xs text-slate-600">Nenhum orçamento neste estágio.</p>
              ) : (
                <ul className="space-y-2">
                  {quotes.map((quote) => {
                    const overdue = quote.followUp && quote.followUp < today && (stage === "presentation" || stage === "negotiation");
                    return (
                      <li key={quote.id}>
                        <Link href={`/orcamentos/${quote.id}`} className="surface-card block rounded-lg p-3.5 transition-colors hover:border-primary">
                          <span className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600">
                            {quote.id}
                            <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden="true" className="text-teal-700" />
                          </span>
                          <span className="mt-2 block text-sm font-semibold">{data.patients.find(({ id }) => id === quote.patientId)?.name}</span>
                          <span className="mt-0.5 block text-xs text-slate-600">{data.dentists.find(({ id }) => id === quote.dentistId)?.name}</span>
                          {isDoctor && !academic && <span className="mt-3 block text-base font-semibold tracking-tight tabular-nums">{money(quoteTotal(quote))}</span>}
                          <span className={`mt-2 flex items-center gap-1.5 border-t border-card-border pt-2 text-xs tabular-nums ${overdue ? "font-medium text-red-700" : "text-slate-600"}`}>
                            <CalendarClock size={15} strokeWidth={1.75} aria-hidden="true" />
                            {quote.followUp ? (
                              <>Follow-up <time dateTime={quote.followUp}>{formatDate(quote.followUp, { day: "2-digit", month: "2-digit", year: "numeric" })}</time></>
                            ) : "Sem follow-up"}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {canCreate && <dialog ref={dialog} className="demo-dialog" aria-labelledby="new-quote-title">
        <div className="flex items-center justify-between border-b border-card-border px-5 py-4">
          <h2 id="new-quote-title" className="text-lg font-semibold">Novo Orçamento</h2>
          <button type="button" className="rounded-lg p-1.5 hover:bg-slate-100" aria-label="Fechar" onClick={() => dialog.current?.close()}>
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <form onSubmit={submit} className="grid gap-4 p-5">
          <label className="form-label">
            Paciente
            <CustomSelect key={patientId ?? "patient"} name="patient" aria-label="Paciente" className="" required defaultValue={patientId ?? ""}>
              <SelectOption value="" disabled>Selecione o paciente</SelectOption>
              {data.patients.map((patient) => <SelectOption key={patient.id} value={patient.id}>{patient.name}</SelectOption>)}
            </CustomSelect>
          </label>
          <label className="form-label">
            Dentista responsável
            <CustomSelect name="dentist" className="" required defaultValue="">
              <SelectOption value="" disabled>Selecione o dentista</SelectOption>
              {data.dentists.filter(({ inactive }) => !inactive).map((dentist) => <SelectOption key={dentist.id} value={dentist.id}>{dentist.name}</SelectOption>)}
            </CustomSelect>
          </label>
          <label className="form-label">
            Data de follow-up
            <CalendarField name="followUp" defaultValue={shiftDate(today, 1)} className="field"  />
          </label>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="button-secondary" onClick={() => dialog.current?.close()}>Cancelar</button>
            <button type="submit" className="button-primary disabled:opacity-50" disabled={creating}>Criar orçamento</button>
          </div>
        </form>
      </dialog>}
    </div>
  );
}
