"use client";

import { DataImporterModal } from "@/components/ui/DataImporterModal";
import { ArrowRight, CalendarDays, Phone, Plus, ScanLine, Search, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { statusColors } from "@/components/dashboard/AppointmentStatusSelect";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { CalendarField } from "@/components/ui/CalendarField";
import { OperationDialog, OperationFeedback } from "@/components/ui/OperationsUi";
import { canUseFeature } from "@/lib/clinic-access";
import { sumMoney } from "@/lib/calculations/finance";
import { clinicDate, formatShortDate, money } from "@/lib/demo-format";
import { quoteTotal } from "@/lib/quotes";
import { cn } from "@/lib/utils";
import { appointmentStatuses, quoteStatuses } from "@/store/demo-data";
import { useOdontoBrain } from "@/store/odontobrain-context";
import { useClinicRole, useClinicSession } from "@/store/clinic-profile";
import { PlanGate } from "@/components/layout/PlanGate";

const fold = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export default function PatientsPage() {
  const { data, savePatient } = useOdontoBrain();
  const { isDoctor } = useClinicRole();
  const session = useClinicSession();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [editing, setEditing] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const createDialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!data) return <DemoLoading title="Pacientes" />;

  const today = clinicDate();
  const text = fold(search.trim());
  const numeric = search.replace(/\D/g, "");
  const patients = data.patients.filter((patient) => fold(`${patient.name} ${patient.code}`).includes(text) || (!!numeric && /^[+\d()\s.-]+$/.test(search) && patient.phone.replace(/\D/g, "").includes(numeric)));
  const selected = data.patients.find(({ id }) => id === selectedId);
  const quotes = data.quotes.filter((quote) => quote.patientId === selectedId);
  const receivables = data.financialEntries.filter((entry) => entry.patientId === selectedId && entry.status === "open");
  const overdue = receivables.filter((entry) => entry.dueOn < today);
  const images = quotes.filter((quote) => quote.panoramic.source);

  function openEditor(edit: boolean) {
    setEditing(edit);
    setError(null);
    createDialog.current?.showModal();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setPending(true);
    const result = await savePatient({
      name: String(fields.get("name")), phone: String(fields.get("phone")),
      birthDate: String(fields.get("birthDate") ?? "") || undefined,
      lastCleaningDate: String(fields.get("lastCleaningDate") ?? "") || undefined,
      whatsappOptIn: fields.has("whatsapp"), notes: String(fields.get("notes") ?? ""),
    }, editing ? selectedId : undefined);
    setPending(false);
    setError(result);
    if (!result) { form.reset(); if (!editing) setSearch(""); createDialog.current?.close(); }
  }

  const draft = editing ? selected : undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Pacientes</h1>
        <div className="flex flex-wrap gap-2"><DataImporterModal kind="patients" /><button type="button" className="button-primary" onClick={() => openEditor(false)}><Plus size={17} strokeWidth={1.75} /> Novo paciente</button></div>
      </div>
      <label className="relative block max-w-md">
        <Search size={18} strokeWidth={1.75} aria-hidden="true" className="pointer-events-none absolute top-2.5 left-3 text-slate-500" />
        <input type="search" aria-label="Buscar por nome, telefone ou código" placeholder="Buscar por nome, telefone ou código" className="field min-h-10 pl-10" value={search} onChange={(event) => setSearch(event.target.value)} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
        {patients.map((patient) => {
          const next = data.appointments.filter((item) => item.patientId === patient.id && item.date >= today && ["scheduled", "confirmed", "waiting", "inProgress"].includes(item.status))
            .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))[0];
          return (
            <button type="button" key={patient.id} className="surface-card rounded-lg p-4 text-left transition-colors hover:border-primary sm:p-5" onClick={() => {
              setSelectedId(patient.id);
              drawer.current?.showModal();
            }}>
              <span className="flex items-start justify-between gap-2">
                <span><span className="block font-semibold">{patient.name}</span><span className="block text-xs text-slate-600 tabular-nums">{patient.code}</span></span>
                <ArrowRight size={17} strokeWidth={1.75} aria-hidden="true" className="text-teal-800" />
              </span>
              <span className="mt-3 flex items-center gap-2 text-sm text-slate-600 tabular-nums"><Phone size={15} strokeWidth={1.75} aria-hidden="true" />{patient.phone || "Sem telefone"}</span>
              <span className="mt-3 flex flex-wrap items-center gap-2 border-t border-card-border pt-3 text-xs text-slate-600 tabular-nums">
                <CalendarDays size={15} strokeWidth={1.75} aria-hidden="true" />
                {next ? <><span>{formatShortDate(next.date)} · {next.time}</span><span className={cn("rounded-full px-2 py-1 font-medium", statusColors[next.status])}>{appointmentStatuses[next.status]}</span></> : "Sem próxima consulta"}
              </span>
            </button>
          );
        })}
      </div>
      {patients.length === 0 && <p className="surface-card rounded-lg p-5 text-sm text-slate-600">Nenhum paciente encontrado.</p>}
      <dialog ref={drawer} aria-labelledby="patient-sheet-title" className="patient-drawer">
        {selected && (
          <>
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-card-border bg-white p-5">
              <div><h2 id="patient-sheet-title" className="text-xl font-semibold">{selected.name}</h2><p className="mt-1 text-sm text-slate-600 tabular-nums">{selected.code} · {selected.phone}</p></div>
              <button type="button" aria-label="Fechar ficha" className="rounded-lg p-2 hover:bg-slate-100" onClick={() => drawer.current?.close()}><X size={19} strokeWidth={1.75} /></button>
            </div>
            <div className="space-y-5 p-5">
              <div className="flex flex-wrap gap-2">
                <button type="button" className="button-secondary" onClick={() => openEditor(true)}>Editar dados</button>
                {canUseFeature(session, "studio") && <Link href={`/orcamentos?paciente=${encodeURIComponent(selected.id)}`} className="button-secondary">Novo orçamento / Raio-X</Link>}
              </div>
              <dl className="grid gap-2 rounded-lg border border-card-border p-4 text-sm">
                <div><dt className="font-medium">Nascimento</dt><dd>{selected.birthDate ? formatShortDate(selected.birthDate) : "Não informado"}</dd></div>
                <div><dt className="font-medium">Última limpeza</dt><dd>{selected.lastCleaningDate ? formatShortDate(selected.lastCleaningDate) : "Não informada"}</dd></div>
                <div><dt className="font-medium">Contato por WhatsApp</dt><dd>{selected.whatsappOptIn ? "Autorizado" : "Não autorizado"}</dd></div>
                {selected.notes && <div><dt className="font-medium">Anotações clínicas</dt><dd className="whitespace-pre-wrap break-words">{selected.notes}</dd></div>}
              </dl>
              {isDoctor && <PlanGate feature="receivables"><section className="surface-card rounded-lg p-4">
                <h3 className="font-semibold">Saldo financeiro</h3>
                <div className="mt-3 grid grid-cols-2 gap-2 text-sm tabular-nums">
                  <p>Em aberto <strong className="block text-lg">{money(sumMoney(receivables.map(({ amount }) => amount)))}</strong></p>
                  <p>Vencido <strong className="block text-lg text-red-700">{money(sumMoney(overdue.map(({ amount }) => amount)))}</strong></p>
                </div>
              </section></PlanGate>}
              <section className="surface-card overflow-hidden rounded-lg">
                <h3 className="border-b border-card-border p-4 font-semibold">Orçamentos</h3>
                {quotes.length ? <ul className="divide-y divide-card-border">{quotes.map((quote) => (
                  <li key={quote.id}><Link href={`/orcamentos/${quote.id}`} className="flex items-center justify-between gap-2 px-4 py-3 text-sm hover:bg-slate-50"><span>{quote.id} · {quoteStatuses[quote.status]}</span>{isDoctor && <PlanGate feature="commercial"><strong className="tabular-nums">{money(quoteTotal(quote))}</strong></PlanGate>}</Link></li>
                ))}</ul> : <p className="p-4 text-sm text-slate-600">Nenhum orçamento registrado.</p>}
              </section>
              <section className="surface-card overflow-hidden rounded-lg">
                <h3 className="border-b border-card-border p-4 font-semibold">Radiografias</h3>
                {images.length ? <ul className="divide-y divide-card-border">{images.map((quote) => {
                  const source = quote.panoramic.source;
                  return <li key={quote.id}><Link href={`/orcamentos/${quote.id}`} className="block space-y-2 px-4 py-3 text-sm font-medium text-teal-800 hover:bg-slate-50">
                    {source?.kind === "image"
                      ? <Image src={source.dataUrl} alt={`Radiografia do orçamento ${quote.id}`} width={360} height={144} unoptimized className="h-28 w-full rounded-lg bg-sidebar object-contain" />
                      : <ScanLine size={23} strokeWidth={1.75} aria-hidden="true" />}
                    <span>{source?.kind === "model" ? "Panorâmica ilustrativa" : "Radiografia panorâmica"} · {quote.id}</span>
                  </Link></li>;
                })}</ul> : <p className="p-4 text-sm text-slate-600">Nenhuma radiografia vinculada a um orçamento.</p>}
              </section>
            </div>
          </>
        )}
      </dialog>
      <OperationDialog ref={createDialog} title={editing ? "Editar dados do paciente" : "Novo paciente"} headingId="new-patient-title" onClose={() => createDialog.current?.close()}>
        <form key={draft?.id ?? "new"} onSubmit={submit} className="grid gap-3 p-5">
          <label className="form-label">Nome completo<input name="name" className="field" maxLength={100} defaultValue={draft?.name} required /></label>
          <label className="form-label">Telefone<input name="phone" className="field" type="tel" maxLength={32} defaultValue={draft?.phone} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="form-label">Data de nascimento<CalendarField aria-label="Data de nascimento" name="birthDate" defaultValue={draft?.birthDate} max={today} /></label>
            <label className="form-label">Última limpeza<CalendarField aria-label="Última limpeza" name="lastCleaningDate" defaultValue={draft?.lastCleaningDate} max={today} /></label>
          </div>
          <label className="form-label">Observações clínicas<textarea aria-label="Observações clínicas" name="notes" className="field" maxLength={2400} defaultValue={draft?.notes} /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="whatsapp" defaultChecked={draft?.whatsappOptIn ?? true} className="accent-primary" /> Autoriza contato por WhatsApp</label>
          <OperationFeedback error={error} />
          <button type="submit" className="button-primary justify-self-end" disabled={pending}>{editing ? "Salvar dados" : "Cadastrar paciente"}</button>
        </form>
      </OperationDialog>
    </div>
  );
}
