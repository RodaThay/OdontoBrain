"use client";

import { CalendarField } from "@/components/ui/CalendarField";
import { FileText, Printer } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { OperationFeedback } from "@/components/ui/OperationsUi";
import { SignatureSection } from "@/components/ui/SignatureSection";
import { documentTemplates, type DocumentKind } from "@/lib/document-templates";
import { clinicDate, formatShortDate } from "@/lib/demo-format";
import { blankSignatures, type DocumentDraft } from "@/lib/signatures";
import { useOdontoBrain } from "@/store/odontobrain-context";

export default function DocumentsPage() {
  const { data, saveDocumentDraft } = useOdontoBrain();
  const [kind, setKind] = useState<DocumentKind>("anamnese");
  const [patientId, setPatientId] = useState("");
  const [dentistId, setDentistId] = useState("");
  const [drafts, setDrafts] = useState<Record<string, DocumentDraft>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  if (!data) return <DemoLoading title="Documentos" />;

  const template = documentTemplates[kind];
  const patient = data.patients.find(({ id }) => id === patientId) ?? data.patients[0];
  const dentists = data.dentists.filter(({ inactive }) => !inactive);
  const dentist = dentists.find(({ id }) => id === dentistId) ?? dentists[0];
  const draftKey = `${patient?.id ?? ""}:${dentist?.id ?? ""}:${kind}`;
  const draft = drafts[draftKey] ?? data.documentDrafts?.[draftKey] ?? { fields: {}, date: clinicDate(), signatures: blankSignatures() };
  const clinic = data.clinic;

  async function persist(next: DocumentDraft) {
    setDrafts((current) => ({ ...current, [draftKey]: next }));
    setSaveError(await saveDocumentDraft(draftKey, next));
  }

  return (
    <div className="print-report space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div><h1>Documentos</h1><p className="mt-1.5 text-sm text-slate-600">Preencha um modelo e confira a versão que será impressa.</p></div>
        <button type="button" className="button-primary" onClick={() => window.print()}><Printer size={17} strokeWidth={1.75} /> Imprimir documento</button>
      </div>
      <div className="print:hidden"><OperationFeedback error={saveError} /></div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,.95fr)_minmax(0,1.2fr)] print:block">
        <section className="surface-card grid gap-4 rounded-lg p-5 print:hidden" aria-label="Editar documento">
          <h2 className="flex items-center gap-2 font-semibold"><FileText size={18} strokeWidth={1.75} className="text-teal-800" /> Editar documento</h2>
          <label className="form-label">Modelo<select aria-label="Modelo" value={kind} onChange={(event) => setKind(event.target.value as DocumentKind)} className="field">{Object.entries(documentTemplates).map(([key, item]) => <option key={key} value={key}>{item.title}</option>)}</select></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="form-label">Paciente<select aria-label="Paciente" value={patient?.id ?? ""} onChange={(event) => setPatientId(event.target.value)} className="field">{data.patients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label className="form-label">Dentista<select aria-label="Dentista" value={dentist?.id ?? ""} onChange={(event) => setDentistId(event.target.value)} className="field">{dentists.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          </div>
          <label className="form-label">Data do documento<CalendarField required aria-label="Data do documento" value={draft.date} onValueChange={(date) => date && void persist({ ...draft, date })} /></label>
          <div className="grid gap-3 border-t border-card-border pt-4">
            {template.fields.map((label) => <label key={label} className="form-label">{label}
              <textarea aria-label={label} rows={2} maxLength={2200} className="field resize-y" value={draft.fields[label] ?? ""} onChange={(event) => {
                const value = event.currentTarget.value;
                setDrafts((current) => ({ ...current, [draftKey]: { ...draft, fields: { ...draft.fields, [label]: value } } }));
              }} onBlur={() => { if (drafts[draftKey]) void persist(draft); }} />
            </label>)}
          </div>
        </section>
        <article className="surface-card document-paper min-w-0 space-y-5 rounded-lg p-5 sm:p-7 print:rounded-none print:border-0 print:p-0" aria-label="Prévia do documento">
          <header className="flex items-start gap-3 border-b border-card-border pb-4">
            <Image src="/brand/logo-odontobrain.svg" alt="" width={39} height={39} className="hidden print:block" />
            <div><p className="text-base font-semibold">{clinic.name}</p><p className="mt-0.5 text-sm text-slate-600">{clinic.cro}</p><p className="mt-1 text-xs text-slate-600">{[clinic.address, clinic.phone].filter(Boolean).join(" · ")}</p></div>
          </header>
          <div>
            <h2 className="text-xl font-semibold">{template.title}</h2>
            <p className="mt-2 text-sm text-slate-700">Paciente <strong>{patient?.name}</strong> · <span className="tabular-nums">{formatShortDate(draft.date)}</span></p>
            <p className="mt-1 text-sm text-slate-600">{dentist?.name} · {dentist?.cro}</p>
          </div>
          <dl className="space-y-4">
            {template.fields.map((label) => <div key={label} className="break-inside-avoid">
              <dt className="mb-1 text-sm font-semibold">{label}</dt>
              <dd className="min-h-6 border-b border-card-border pb-1 text-sm break-words whitespace-pre-wrap text-slate-700">{draft.fields[label]}</dd>
            </div>)}
          </dl>
          <SignatureSection key={draftKey} value={draft.signatures} onChange={(signatures) => void persist({ ...draft, signatures })} />
        </article>
      </div>
    </div>
  );
}
