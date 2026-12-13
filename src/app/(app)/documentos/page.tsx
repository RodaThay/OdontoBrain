"use client";

import { DataImporterModal } from "@/components/ui/DataImporterModal";
import { CustomSelect, SelectOption } from "@/components/ui/CustomSelect";
import { CalendarField } from "@/components/ui/CalendarField";
import { FileText, Printer } from "lucide-react";
import { useState } from "react";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { BrandEmblem } from "@/components/layout/BrandEmblem";
import { OperationFeedback } from "@/components/ui/OperationsUi";
import { SignatureSection } from "@/components/ui/SignatureSection";
import { documentTemplates, type DocumentKind } from "@/lib/document-templates";
import { clinicDate, formatShortDate } from "@/lib/demo-format";
import { blankSignatures, type DocumentDraft } from "@/lib/signatures";
import { clinicDocumentsBucket, documentUrlLifetime, isClinicObjectPath } from "@/lib/supabase/private-storage";
import { useClinicSession } from "@/store/clinic-profile";
import { createClient } from "@/lib/supabase/client";
import type { ImportedDocument } from "@/store/demo-data";
import { useOdontoBrain } from "@/store/odontobrain-context";

export default function DocumentsPage() {
  const { clinicId } = useClinicSession();
  const { data, saveDocumentDraft } = useOdontoBrain();
  const [selectedImport, setSelectedImport] = useState("");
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
  const imported = data.importedDocuments ?? [];
  const selected = imported.find(({ id }) => id === selectedImport);

  async function download(file: ImportedDocument) {
    if (!file.path || !isClinicObjectPath(file.path, clinicId)) {
      setSaveError("Arquivo inválido para esta clínica.");
      return;
    }
    const result = await createClient().storage.from(clinicDocumentsBucket).createSignedUrl(file.path, documentUrlLifetime, { download: file.name });
    if (result.error) { setSaveError("Não foi possível abrir o arquivo."); return; }
    window.location.assign(result.data.signedUrl);
  }

  async function persist(next: DocumentDraft) {
    setDrafts((current) => ({ ...current, [draftKey]: next }));
    setSaveError(await saveDocumentDraft(draftKey, next));
  }

  return (
    <div className="print-report space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div><h1>Documentos</h1><p className="mt-1.5 text-sm text-slate-600">Preencha um modelo e confira a versão que será impressa.</p></div>
        <div className="flex flex-wrap gap-2"><DataImporterModal kind="documents" /><button type="button" className="button-primary" onClick={() => window.print()}><Printer size={17} strokeWidth={1.75} /> Imprimir documento</button></div>
      </div>
      <div className="print:hidden"><OperationFeedback error={saveError} /></div>
      {imported.length > 0 && <section className="surface-card rounded-lg p-4 print:hidden">
        <h2 className="font-semibold">Arquivos e modelos da clínica</h2>
        <ul className="mt-2 divide-y divide-card-border">{imported.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <span className="break-all">{item.name}</span>
          <button type="button" className="button-secondary" aria-label={(item.path ? "Baixar " : "Visualizar ") + item.name}
            onClick={() => item.path ? void download(item) : setSelectedImport(item.id)}>{item.path ? "Baixar" : "Visualizar modelo"}</button>
        </li>)}</ul>
      </section>}
      {selected?.content && <article className="surface-card space-y-4 rounded-lg p-5">
        <header className="flex items-center justify-between gap-2"><h2 className="text-xl font-semibold">{selected.name}</h2>
          <button type="button" className="button-secondary print:hidden" onClick={() => setSelectedImport("")}>Voltar aos modelos padrão</button>
        </header>
        <p className="whitespace-pre-wrap break-words">{selected.content}</p>
      </article>}
      {!selected && <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,.95fr)_minmax(0,1.2fr)] print:block">
        <section className="surface-card grid gap-4 rounded-lg p-5 print:hidden" aria-label="Editar documento">
          <h2 className="flex items-center gap-2 font-semibold"><FileText size={18} strokeWidth={1.75} className="text-teal-800" /> Editar documento</h2>
          <label className="form-label">Modelo<CustomSelect aria-label="Modelo" value={kind} onValueChange={(value) => setKind(value as DocumentKind)} className="">{Object.entries(documentTemplates).map(([key, item]) => <SelectOption key={key} value={key}>{item.title}</SelectOption>)}</CustomSelect></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="form-label">Paciente<CustomSelect aria-label="Paciente" value={patient?.id ?? ""} onValueChange={(value) => setPatientId(value)} className="">{data.patients.map((item) => <SelectOption key={item.id} value={item.id}>{item.name}</SelectOption>)}</CustomSelect></label>
            <label className="form-label">Dentista<CustomSelect aria-label="Dentista" value={dentist?.id ?? ""} onValueChange={(value) => setDentistId(value)} className="">{dentists.map((item) => <SelectOption key={item.id} value={item.id}>{item.name}</SelectOption>)}</CustomSelect></label>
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
            <BrandEmblem size={39} className="hidden print:inline-flex" />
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
      </div>}
    </div>
  );
}
