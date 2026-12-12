"use client";

import { CustomSelect, SelectOption } from "@/components/ui/CustomSelect";
import { CalendarField } from "@/components/ui/CalendarField";
import { ArrowLeft, Check, Printer, Save, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { BrandEmblem } from "@/components/layout/BrandEmblem";
import { clinicDate, money } from "@/lib/demo-format";
import { quoteTotal, type PanoramicView } from "@/lib/quotes";
import { quoteStatuses, type DemoData, type Quote } from "@/store/demo-data";
import { useOdontoBrain, type QuoteDraft } from "@/store/odontobrain-context";
import { useClinicRole, useClinicSession } from "@/store/clinic-profile";
import { PanoramicCanvas } from "./PanoramicCanvas";
import { TreatmentPlan } from "./TreatmentPlan";

export function QuoteStudio({ id }: { id: string }) {
  const { data } = useOdontoBrain();
  const { isDoctor } = useClinicRole();
  if (!data) return <DemoLoading title="Estúdio de Panorâmica" />;

  const quote = data.quotes.find((item) => item.id === id);
  if (!quote) {
    return (
      <div className="space-y-4">
        <h1>Orçamento não encontrado</h1>
        <Link className="button-secondary" href="/orcamentos">Ver orçamentos</Link>
      </div>
    );
  }
  return isDoctor ? <QuoteEditor key={quote.id} quote={quote} data={data} /> : <QuoteViewer quote={quote} data={data} />;
}

function QuoteViewer({ quote, data }: { quote: Quote; data: DemoData }) {
  const patient = data.patients.find(({ id }) => id === quote.patientId);
  const dentist = data.dentists.find(({ id }) => id === quote.dentistId);
  return (
    <article className="quote-print space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1>Estúdio de Panorâmica</h1>
          <p className="mt-1 text-sm text-slate-600">{patient?.name} · {dentist?.name} · {quote.id} · {quoteStatuses[quote.status]}</p>
        </div>
        <Link href="/orcamentos" className="button-secondary print:hidden"><ArrowLeft size={17} strokeWidth={1.75} /> Orçamentos</Link>
      </div>
      <PanoramicCanvas value={quote.panoramic} />
      <TreatmentPlan items={quote.items} locked showValues={false} />
    </article>
  );
}

function QuoteEditor({ quote, data }: { quote: Quote; data: DemoData }) {
  const { saveQuote, approveQuote } = useOdontoBrain();
  const academic = useClinicSession().plan === "estudante";
  const [draft, setDraft] = useState<QuoteDraft>(quote);
  const viewport = useRef(quote.panoramic.viewport);
  const rememberViewport = useCallback((view: PanoramicView) => { viewport.current = view; }, []);
  const [feedback, setFeedback] = useState<{ message: string; error: boolean } | null>(null);
  const [approvalError, setApprovalError] = useState("");
  const [writing, setWriting] = useState(false);
  const approval = useRef<HTMLDialogElement>(null);
  const approved = quote.status === "approved";
  const visibleItems = approved ? quote.items.map((item) => ({
    ...item, done: draft.items.find(({ id }) => id === item.id)?.done ?? item.done,
  })) : draft.items;
  const total = quoteTotal({ items: visibleItems });
  const today = clinicDate();
  const patient = data.patients.find(({ id }) => id === quote.patientId);
  const dentist = data.dentists.find(({ id }) => id === quote.dentistId);
  const installmentCount = data.financialEntries.filter((entry) => entry.quoteId === quote.id).length;
  const dirty = draft.items !== quote.items || draft.panoramic !== quote.panoramic || draft.followUp !== quote.followUp || draft.status !== quote.status;

  function edit(patch: Partial<QuoteDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
    if (feedback) setFeedback(null);
  }

  async function save() {
    const items = [...draft.items].sort((a, b) => a.phase - b.phase);
    setWriting(true);
    const result = await saveQuote(quote.id, { ...draft, items, panoramic: { ...draft.panoramic, viewport: viewport.current } });
    setWriting(false);
    if (result.quote) {
      const saved = result.quote;
      setDraft((current) => current === draft ? saved : current);
      setFeedback({ message: "Planejamento salvo na clínica.", error: false });
    } else {
      setFeedback({ message: result.error, error: true });
    }
  }

  async function approve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const items = [...draft.items].sort((a, b) => a.phase - b.phase);
    setWriting(true);
    const result = await approveQuote(quote.id, { ...draft, items, panoramic: { ...draft.panoramic, viewport: viewport.current } },
      Number(fields.get("count")), String(fields.get("dueDate")));
    setWriting(false);
    if (!result.quote) {
      setApprovalError(result.error);
      return;
    }
    setDraft(result.quote);
    approval.current?.close();
    setFeedback({ message: "Orçamento aprovado. Confira as parcelas em Recebíveis.", error: false });
  }

  return (
    <article className="quote-print space-y-5">
      {academic && <span aria-hidden="true" className="pointer-events-none fixed top-1/2 left-1/2 z-20 hidden -translate-x-1/2 -translate-y-1/2 -rotate-20 whitespace-nowrap text-5xl font-semibold text-slate-500/25 print:block">USO ACADÊMICO</span>}
      <div className="hidden print:flex print:items-center print:gap-2 print:border-b print:border-card-border print:pb-3">
        <BrandEmblem />
        <p className="font-semibold">OdontoBrain <span className="font-normal text-slate-600">· {data.clinic.name}</span></p>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="print:hidden">Estúdio de Panorâmica</h1>
          <h1 className="hidden print:block print:text-xl">Plano de Tratamento</h1>
          <p className="mt-1.5 text-sm text-slate-600">{patient?.name} · {dentist?.name} · <span className="font-medium text-slate-800">{quote.id}</span></p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Link href="/orcamentos" className="button-secondary" onClick={(event) => {
            if (dirty && !window.confirm("Voltar à lista sem salvar as alterações deste planejamento?")) event.preventDefault();
          }}>
            <ArrowLeft size={17} strokeWidth={1.75} aria-hidden="true" /> Orçamentos
          </Link>
          <button type="button" className="button-secondary" onClick={() => window.print()}>
            <Printer size={17} strokeWidth={1.75} aria-hidden="true" /> {academic ? "Imprimir / PDF Acadêmico" : "Imprimir / PDF Comercial"}
          </button>
        </div>
      </div>

      {!academic && <div className="surface-card flex flex-wrap items-end gap-4 rounded-lg px-4 py-3 sm:px-5 print:hidden">
        {approved ? (
          <p className="rounded-md bg-teal-50 px-2.5 py-1.5 text-sm font-semibold text-teal-900">Aprovado</p>
        ) : (
          <label className="form-label min-w-40">
            Estágio
            <CustomSelect aria-label="Estágio" value={draft.status} onValueChange={(value) => edit({ status: value as Quote["status"] })}>
              <SelectOption value="presentation">{quoteStatuses.presentation}</SelectOption>
              <SelectOption value="negotiation">{quoteStatuses.negotiation}</SelectOption>
              <SelectOption value="lost">{quoteStatuses.lost}</SelectOption>
            </CustomSelect>
          </label>
        )}
        <label className="form-label">
          Data de follow-up
          <CalendarField aria-label="Data de follow-up" className="w-auto" value={draft.followUp} onValueChange={(followUp) => edit({ followUp })} />
        </label>
        {approved && (
          <Link className="self-center text-sm font-medium text-teal-800 hover:underline" href="/financeiro/recebiveis">
            {installmentCount ? `Ver ${installmentCount} ${installmentCount === 1 ? "parcela" : "parcelas"} em Recebíveis` : "Ver Recebíveis"}
          </Link>
        )}
      </div>}

      <PanoramicCanvas value={draft.panoramic} onChange={(panoramic) => edit({ panoramic })} onViewportChange={rememberViewport} />
      <TreatmentPlan items={visibleItems} locked={approved} showValues={!academic} catalog={academic ? [] : data.procedures} discountRate={data.clinic.pricing.discountRate} onChange={(items) => edit({ items })} />

      <footer className="surface-card quote-total flex flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-3.5 sm:px-5">
        {!academic && <p className="text-sm text-slate-600">
          Valor Total <strong className="ml-2 whitespace-nowrap text-lg text-slate-900 tabular-nums">{money(total)}</strong>
        </p>}
        <div className="flex flex-wrap gap-2 print:hidden">
          <button type="button" className="button-secondary disabled:opacity-50" disabled={writing} onClick={save}><Save size={17} strokeWidth={1.75} aria-hidden="true" /> Salvar Planejamento</button>
          {!academic && !approved && <button type="button" className="button-primary disabled:cursor-not-allowed disabled:opacity-50" disabled={writing || draft.status === "lost"} onClick={() => {
            setApprovalError("");
            approval.current?.showModal();
          }}><Check size={18} strokeWidth={1.75} aria-hidden="true" /> Aprovar Orçamento</button>}
        </div>
      </footer>
      {feedback && <p role={feedback.error ? "alert" : "status"} className={`rounded-lg border px-4 py-2.5 text-sm print:hidden ${feedback.error ? "border-red-200 bg-red-50 text-red-800" : "border-teal-200 bg-teal-50 text-teal-900"}`}>{feedback.message}</p>}

      {!academic && <dialog ref={approval} className="demo-dialog print:hidden" aria-labelledby="approval-title">
        <div className="flex items-center justify-between border-b border-card-border px-5 py-4">
          <h2 id="approval-title" className="text-lg font-semibold">Aprovar Orçamento</h2>
          <button type="button" aria-label="Fechar" className="rounded-lg p-1.5 hover:bg-slate-100" onClick={() => approval.current?.close()}><X size={19} strokeWidth={1.75} aria-hidden="true" /></button>
        </div>
        <form className="grid gap-4 p-5" onSubmit={approve}>
          <p className="text-sm text-slate-600">As parcelas mensais somarão <strong className="text-slate-900 tabular-nums">{money(total)}</strong> e serão lançadas em Recebíveis.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="form-label">Número de parcelas<input type="number" className="field" name="count" min={1} max={24} defaultValue={1} required /></label>
            <label className="form-label">Primeiro vencimento<CalendarField className="field" name="dueDate" min={today} defaultValue={today} required  /></label>
          </div>
          {approvalError && <p role="alert" className="text-sm text-red-700">{approvalError}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="button-secondary" onClick={() => approval.current?.close()}>Cancelar</button>
            <button type="submit" className="button-primary disabled:opacity-50" disabled={writing}>Aprovar e gerar parcelas</button>
          </div>
        </form>
      </dialog>}
    </article>
  );
}
