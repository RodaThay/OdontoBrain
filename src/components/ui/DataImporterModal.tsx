"use client";

import { Download, Upload } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { csvTemplate, importDefinitions, isFinanceImport, parseImport, type ImportKind, type ImportRow } from "@/lib/data-import";
import { canEditAgenda, canUseFeature } from "@/lib/clinic-access";
import { useClinicRole, useClinicSession } from "@/store/clinic-profile";
import { plainText } from "@/lib/security/plain-text";
import { useOdontoBrain } from "@/store/odontobrain-context";
import { prepareImport } from "@/store/import-data";
import { compressRadiograph } from "@/components/panoramica/compress-radiograph";
import { CustomSelect, SelectOption } from "./CustomSelect";
import { OperationDialog, OperationFeedback } from "./OperationsUi";

const pageSize = 10;
type FileItem = { file: File; quoteId: string };
const sheets = ".csv,.xlsx,.xls,.json";
const pictures = ".jpg,.jpeg,.png,.webp";
const documents = ".pdf,.doc,.docx,.txt,.md,.odt,.rtf";

export function DataImporterModal({ kind, label = "Importar", images = false }: { kind: ImportKind; label?: string; images?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const session = useClinicSession();
  const { isDoctor } = useClinicRole();
  const { data, importRows, importRadiographs, importDocumentFiles } = useOdontoBrain();
  const definition = importDefinitions[kind];
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [page, setPage] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  if (!data || !canUseFeature(session, definition.feature) || (kind === "agenda" && !canEditAgenda(session)) ||
    (kind === "receivables" && !isDoctor) || (images && !isDoctor)) return null;

  const fields = definition.fields;
  const batch = rows.length ? prepareImport(kind, rows, data, isDoctor, session.plan === "estudante") : null;
  const documentsMode = kind === "documents";
  const accept = images ? pictures : sheets + (documentsMode ? "," + documents : "") + (isFinanceImport(kind) ? ",.ofx" : "");
  const sameTargets = new Set(files.map(({ quoteId }) => quoteId)).size !== files.length;
  const ready = files.length ? !images || (!sameTargets && files.every(({ quoteId }) => quoteId)) : !!batch && !batch.errors.length;

  function reset() {
    setRows([]);
    setFiles([]);
    setPage(0);
    setError("");
    setNotice("");
    if (input.current) input.current.value = "";
  }

  async function load(selected: File[]) {
    if (!selected.length || pending) return;
    reset();
    setPending(true);
    try {
      const allowed = (images ? pictures : documents).split(",");
      const isAsset = (file: File) => allowed.some((extension) => file.name.toLowerCase().endsWith(extension));
      if (images || (documentsMode && selected.every(isAsset))) {
        if (selected.length > 20 || selected.some((file) => !isAsset(file) || !file.size || file.size > 8 * 1024 * 1024)) {
          throw new Error("Selecione até 20 arquivos compatíveis, com até 8 MB cada.");
        }
        setFiles(selected.map((file) => ({ file, quoteId: "" })));
      } else {
        if (selected.length !== 1) throw new Error("Selecione uma planilha, extrato ou arquivo JSON por lote.");
        setRows(await parseImport(selected[0], kind));
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível abrir o arquivo.");
    } finally { setPending(false); }
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    void load(Array.from(event.dataTransfer.files));
  }

  function downloadTemplate() {
    const url = URL.createObjectURL(new Blob([csvTemplate(kind)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "odontobrain-modelo-" + kind + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function confirm() {
    if (!ready || pending) return;
    setError("");
    setPending(true);
    try {
      const count = files.length || rows.length;
      let failure: string | null;
      if (images) {
        const loaded = [];
        for (const item of files) loaded.push({ id: item.quoteId, dataUrl: await compressRadiograph(item.file) });
        failure = await importRadiographs(loaded);
      } else if (files.length) failure = await importDocumentFiles(files.map(({ file }) => file));
      else failure = await importRows(kind, rows);
      if (failure) throw new Error(failure);
      reset();
      setNotice(count === 1 ? "Importação concluída. 1 registro processado." : "Importação concluída. " + count + " registros processados.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível salvar a importação.");
    } finally { setPending(false); }
  }

  const rowErrors = new Map(batch?.errors.map((item) => [item.row, item.message]));
  const pageCount = Math.ceil(rows.length / pageSize);
  return (
    <>
      <button type="button" className="button-secondary print:hidden" onClick={() => { reset(); dialog.current?.showModal(); }}>
        <Upload size={17} strokeWidth={1.75} aria-hidden="true" /> {label}
      </button>
      <OperationDialog ref={dialog} title={images ? "Importar radiografias" : "Importar · " + definition.title}
        className="import-dialog" headingId={"import-" + kind + (images ? "-images" : "")} onCancel={(event) => { if (pending) event.preventDefault(); }} onClose={() => { if (!pending) dialog.current?.close(); }}>
        <div className="grid gap-4 p-4 sm:p-5">
          <div className={dragging ? "rounded-xl border border-dashed border-[#2589A8] bg-sky-50 p-4" : "rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4"}
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={drop}>
            <p className="text-sm font-medium">{images ? "Arraste as imagens e vincule cada uma a um orçamento." : "Arraste um arquivo para conferir a importação."}</p>
            <p className="mt-1 break-words text-xs text-slate-600">{accept.replaceAll(",", ", ").toUpperCase()} · até 8 MB por arquivo</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={pending} className="button-secondary" onClick={() => input.current?.click()}>Selecionar {images || documentsMode ? "arquivos" : "arquivo"}</button>
              {!images && <button type="button" className="button-secondary" onClick={downloadTemplate}><Download size={16} strokeWidth={1.75} /> Baixar modelo CSV</button>}
            </div>
            <input ref={input} type="file" accept={accept} multiple={images || documentsMode} hidden onChange={(event) => void load(Array.from(event.target.files ?? []))} />
          </div>
          {images && !data.quotes.some((quote) => !quote.panoramic.source) && <p className="text-sm text-slate-600">Crie um orçamento sem radiografia para vincular cada imagem.</p>}
          {files.length > 0 && <ul className="divide-y divide-card-border rounded-lg border border-card-border">
            {files.map(({ file, quoteId }, index) => <li key={index} className="grid gap-2 p-3 text-sm">
              <span className="break-all">{file.name}</span>
              {images && <CustomSelect aria-label={"Orçamento para " + file.name} value={quoteId} placeholder="Selecione um orçamento"
                onValueChange={(value) => setFiles((items) => items.map((item, position) => position === index ? { ...item, quoteId: value } : item))}>
                {data.quotes.filter((quote) => !quote.panoramic.source || quoteId === quote.id).map((quote) => <SelectOption key={quote.id} value={quote.id}
                  disabled={files.some((item, position) => position !== index && item.quoteId === quote.id)}>
                  {quote.id} · {data.patients.find(({ id }) => id === quote.patientId)?.name ?? "Paciente"}
                </SelectOption>)}
              </CustomSelect>}
            </li>)}
          </ul>}
          {rows.length > 0 && <>
            <p className="text-sm text-slate-600">{rows.length} linhas. Revise os campos antes de confirmar.</p>
            {batch && batch.errors.length > 0 && <p role="alert" className="text-sm text-red-700">{batch.errors.length} linhas precisam de correção. Primeira ocorrência na linha {batch.errors[0].row}.</p>}
            <div className="overflow-x-auto rounded-lg border border-card-border">
              <table className="data-table tabular-nums">
                <thead><tr><th>Linha</th>{fields.map(([key]) => <th key={key}>{key.replaceAll("_", " ")}</th>)}<th>Validação</th></tr></thead>
                <tbody>{rows.slice(page * pageSize, (page + 1) * pageSize).map((row, offset) => {
                  const index = page * pageSize + offset;
                  return <tr key={index}><td>{index + 1}</td>
                    {fields.map(([key]) => <td key={key}><input aria-label={key + " linha " + (index + 1)} className="field min-w-28" disabled={pending} value={String(row[key] ?? "")}
                      onChange={(event) => { const value = plainText(event.target.value); setRows((current) => current.map((item, position) => position === index ? { ...item, [key]: value } : item)); }} /></td>)}
                    <td className="min-w-40 text-xs text-slate-700">{rowErrors.get(index + 1) ?? "Válida"}</td>
                  </tr>;
                })}</tbody>
              </table>
            </div>
            {pageCount > 1 && <div className="flex items-center justify-between gap-2">
              <button type="button" className="button-secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</button>
              <span className="text-sm tabular-nums">{page + 1} / {pageCount}</span>
              <button type="button" className="button-secondary" disabled={page + 1 === pageCount} onClick={() => setPage(page + 1)}>Próxima</button>
            </div>}
          </>}
          <OperationFeedback error={error} notice={notice} />
          <button type="button" className="button-primary justify-self-end disabled:opacity-50" disabled={!ready || pending} onClick={() => void confirm()}>
            {pending ? "Processando…" : "Confirmar importação"}
          </button>
        </div>
      </OperationDialog>
    </>
  );
}
