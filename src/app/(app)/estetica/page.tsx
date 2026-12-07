"use client";

import { ArrowLeftRight, Check, CircleDollarSign, ImagePlus, Layers3, Plus, ScanLine, Sparkles, Upload } from "lucide-react";
import Image from "next/image";
import { useRef, useState, type FormEvent, type PointerEvent } from "react";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { MetricCard, OperationDialog, OperationFeedback } from "@/components/ui/OperationsUi";
import { aestheticStages, aestheticTypes, type AestheticCase, type AestheticPhoto, type AestheticStage, type AestheticType } from "@/lib/aesthetic-cases";
import { sumMoney } from "@/lib/calculations/finance";
import { money } from "@/lib/demo-format";
import { prepareLocalImage } from "@/lib/prepare-local-image";
import { cn } from "@/lib/utils";
import { useClinicRole } from "@/store/clinic-profile";
import { useOdontoBrain } from "@/store/odontobrain-context";

const stages = Object.keys(aestheticStages) as AestheticStage[];
const stageColors: Record<AestheticStage, string> = {
  planning: "bg-slate-100 text-slate-700",
  mockup: "bg-amber-50 text-amber-800",
  progress: "bg-teal-50 text-teal-800",
  finished: "bg-emerald-50 text-emerald-800",
};
type CaseFilter = "active" | "finished" | "all";

function CaseCard({ item, patient, showValue }: { item: AestheticCase; patient: string; showValue: boolean }) {
  const { updateAestheticStage, updateAestheticPhoto } = useOdontoBrain();
  const [position, setPosition] = useState(50);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { before, after } = item.photos;
  const canCompare = !!before && !!after;
  const current = stages.indexOf(item.stage);

  function slide(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    setPosition(Math.round(Math.min(100, Math.max(0, 100 * (event.clientX - bounds.left) / bounds.width))));
  }

  async function upload(side: AestheticPhoto, file: File) {
    setError(null);
    setPending(true);
    try {
      const photo = await prepareLocalImage(file, "photo");
      setError(await updateAestheticPhoto(item.id, side, photo));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Não foi possível abrir a foto.");
    } finally {
      setPending(false);
    }
  }

  async function update(stage: AestheticStage) {
    setPending(true);
    setError(await updateAestheticStage(item.id, stage));
    setPending(false);
  }

  return (
    <article aria-label={`${patient}: ${aestheticTypes[item.type]}`} className="surface-card min-w-0 overflow-hidden rounded-lg">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{patient}</h2>
          <p className="mt-0.5 text-sm text-slate-600">{aestheticTypes[item.type]}</p>
        </div>
        <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", stageColors[item.stage])}>{aestheticStages[item.stage]}</span>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 border-y border-card-border bg-slate-50/80 px-4 py-3 text-xs sm:px-5">
        <div><dt className="text-slate-600">Dentes envolvidos</dt><dd className="mt-0.5 font-medium tabular-nums">{item.teeth || "—"}</dd></div>
        <div><dt className="text-slate-600">Cor Escala Vita</dt><dd className="mt-0.5 font-medium tabular-nums">{item.shade || "—"}</dd></div>
        <div className="min-w-0"><dt className="text-slate-600">Material / Marca</dt><dd className="mt-0.5 font-medium break-words">{item.material || "—"}</dd></div>
        {showValue && <div><dt className="text-slate-600">Valor</dt><dd className="mt-0.5 font-semibold text-teal-900 tabular-nums">{item.value === null ? "—" : money(item.value)}</dd></div>}
      </dl>

      <figure className="px-4 pt-4 sm:px-5">
        <figcaption className="mb-2.5 flex items-center gap-2 text-sm font-semibold">
          <ArrowLeftRight size={16} strokeWidth={1.75} className="text-teal-800" aria-hidden="true" /> Antes &amp; Depois
        </figcaption>
        <div className={cn("relative isolate aspect-[2/1] min-h-35 overflow-hidden rounded-lg border border-card-border bg-sidebar", canCompare && "touch-none cursor-ew-resize")}
          onPointerDown={(event) => {
            if (!canCompare || !event.isPrimary || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            slide(event);
          }}
          onPointerMove={(event) => {
            if (canCompare && event.currentTarget.hasPointerCapture(event.pointerId)) slide(event);
          }}>
          {!before && !after ? (
            <div className="absolute inset-0 grid place-content-center justify-items-center gap-2 p-4 text-center text-xs text-slate-300">
              <ImagePlus size={22} strokeWidth={1.75} className="text-teal-300" aria-hidden="true" />
              Adicione as fotos para comparar.
            </div>
          ) : (
            <>
              {before && <Image src={before} alt={`Foto inicial de ${patient}`} fill unoptimized className="pointer-events-none object-contain" />}
              {after && <div className="absolute inset-0 bg-sidebar" style={before ? { clipPath: `inset(0 0 0 ${position}%)` } : undefined}>
                <Image src={after} alt={`Foto final ou mockup de ${patient}`} fill unoptimized className="pointer-events-none object-contain" />
              </div>}
            </>
          )}
          {before && <span className="pointer-events-none absolute top-2 left-2 rounded-md bg-sidebar/90 px-2 py-1 text-xs font-semibold text-white">Antes</span>}
          {after && <span className="pointer-events-none absolute top-2 right-2 rounded-md bg-sidebar/90 px-2 py-1 text-xs font-semibold text-white">Depois</span>}
          {canCompare && (
            <div className="pointer-events-none absolute inset-y-0" style={{ left: `${position}%` }} aria-hidden="true">
              <div className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-sm" />
              <span className="absolute top-1/2 grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-card-border bg-white text-sidebar shadow-sm">
                <ArrowLeftRight size={15} strokeWidth={1.75} />
              </span>
            </div>
          )}
        </div>
        {canCompare && <input type="range" min={0} max={100} value={position}
          aria-label={`Comparar antes e depois de ${patient}`} aria-valuetext={`${position}% da foto inicial visível`}
          className="mt-2 block w-full accent-primary" onChange={(event) => setPosition(Number(event.target.value))} />}
        <div className="mt-2.5 flex flex-wrap gap-2">
          {(["before", "after"] as const).map((side) => (
            <label key={side} className={cn("button-secondary relative cursor-pointer text-xs focus-within:outline-2 focus-within:outline-primary", pending && "pointer-events-none opacity-50")}>
              <Upload size={14} strokeWidth={1.75} aria-hidden="true" />
              {side === "before" ? "Foto inicial" : "Foto final / mockup"}
              <input type="file" disabled={pending} accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" className="sr-only"
                aria-label={side === "before" ? "Foto inicial" : "Foto final / mockup"}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file) void upload(side, file);
                }} />
            </label>
          ))}
        </div>
      </figure>
      <div className="space-y-2 p-4 sm:px-5">
        <p className="text-xs font-semibold text-slate-700">Etapas do caso</p>
        <div role="group" aria-label="Etapas do caso" className="grid grid-cols-2 gap-1.5 2xl:grid-cols-4">
          {stages.map((stage, index) => (
            <button type="button" key={stage} aria-pressed={stage === item.stage} disabled={pending}
              className={cn("flex min-h-8 items-center justify-start gap-1 rounded-md border border-card-border px-2 py-1 text-left text-[11px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50",
                index < current && "border-teal-100 text-teal-800",
                index === current && "border-primary bg-teal-50 font-semibold text-teal-900")}
              onClick={() => { if (stage !== item.stage) void update(stage); }}>
              {index < current ? <Check size={13} strokeWidth={1.75} className="shrink-0" aria-hidden="true" /> : <span className="tabular-nums">{index + 1}.</span>}
              {aestheticStages[stage]}
            </button>
          ))}
        </div>
        <OperationFeedback error={error} />
      </div>
    </article>
  );
}

export default function AestheticsPage() {
  const { data, createAestheticCase } = useOdontoBrain();
  const { isDoctor } = useClinicRole();
  const form = useRef<HTMLFormElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [filter, setFilter] = useState<CaseFilter>("active");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  if (!data) return <DemoLoading title="Estética & Implantes" />;

  const cases = data.aestheticCases ?? [];
  const aesthetic = cases.filter((item) => item.type !== "implant");
  const active = aesthetic.filter((item) => item.stage !== "finished");
  const implant = cases.filter((item) => item.type === "implant" && item.stage === "planning");
  const executing = aesthetic.filter((item) => (item.type === "lenses" || item.type === "veneers") && item.stage === "progress");
  const amounts = isDoctor ? aesthetic.flatMap((item) => item.value === null ? [] : [item.value]) : [];
  const shown = cases.filter((item) => filter === "all" || (filter === "finished" ? item.stage === "finished" : item.stage !== "finished")).toReversed();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const amount = fields.get("value");
    const stage = String(fields.get("status")) as AestheticStage;
    setPending(true);
    const result = await createAestheticCase({
      patientId: String(fields.get("patient")),
      type: String(fields.get("type")) as AestheticType,
      stage,
      teeth: String(fields.get("teeth")),
      shade: String(fields.get("shade")),
      material: String(fields.get("material")),
      value: isDoctor && typeof amount === "string" && amount !== "" ? Number(amount) : null,
    });
    setPending(false);
    setError(result);
    if (result) return;
    setFilter(stage === "finished" ? "finished" : "active");
    setNotice("Caso cadastrado.");
    dialog.current?.close();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1>Estética &amp; Implantes</h1>
          <p className="mt-1.5 text-sm text-slate-600">Acompanhe os planejamentos, as etapas e a evolução fotográfica.</p>
        </div>
        <button type="button" className="button-primary text-left" onClick={() => {
          form.current?.reset();
          setError(null);
          setNotice("");
          dialog.current?.showModal();
        }}><Plus size={17} strokeWidth={1.75} className="shrink-0" aria-hidden="true" /> Novo Caso Estético / Implante</button>
      </div>
      <div className={`grid gap-3 sm:grid-cols-2 ${isDoctor ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
        <MetricCard label="Casos Estéticos Ativos" icon={Sparkles} value={active.length} />
        <MetricCard label="Implantes Planejados" icon={ScanLine} value={implant.length} />
        <MetricCard label="Lentes & Facetas em Execução" icon={Layers3} value={executing.length} />
        {isDoctor && <MetricCard label="Ticket Médio Estético" icon={CircleDollarSign} value={amounts.length ? money(sumMoney(amounts) / amounts.length) : "—"} detail="Casos estéticos com valor registrado" />}
      </div>
      <OperationFeedback notice={notice} />
      <section aria-label="Casos estéticos e implantes" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">{filter === "finished" ? "Casos finalizados" : filter === "all" ? "Todos os casos" : "Casos ativos"}</h2>
          <select aria-label="Filtrar casos por situação" value={filter} className="field w-auto" onChange={(event) => setFilter(event.target.value as CaseFilter)}>
            <option value="active">Ativos</option><option value="finished">Finalizados</option><option value="all">Todos os casos</option>
          </select>
        </div>
        {shown.length ? <div className="grid items-start gap-4 xl:grid-cols-2">
          {shown.map((item) => <CaseCard key={item.id} item={item} patient={data.patients.find(({ id }) => id === item.patientId)?.name ?? "Paciente"} showValue={isDoctor} />)}
        </div> : <p className="surface-card rounded-lg p-5 text-sm text-slate-600">Nenhum caso neste filtro.</p>}
      </section>
      <OperationDialog ref={dialog} title="Novo Caso Estético / Implante" headingId="new-aesthetic-case" onClose={() => dialog.current?.close()}>
        <form ref={form} onSubmit={submit} className="grid gap-4 p-5">
          <label className="form-label">Paciente<select name="patient" aria-label="Paciente" required className="field" defaultValue="">
            <option value="" disabled>Selecione o paciente</option>
            {data.patients.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <label className="form-label">Tipo<select name="type" aria-label="Tipo" required className="field" defaultValue="">
            <option value="" disabled>Selecione o tipo</option>
            {Object.entries(aestheticTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="form-label">Dentes envolvidos<input name="teeth" className="field" maxLength={60} placeholder="11, 12, 21, 22" /></label>
            <label className="form-label">Cor Escala Vita<input name="shade" className="field" maxLength={24} placeholder="BL1, BL2, A1 ou A2" /></label>
          </div>
          <label className="form-label">Material / Marca do implante<input name="material" className="field" maxLength={100} /></label>
          <div className={`grid gap-3 ${isDoctor ? "grid-cols-2" : ""}`}>
            <label className="form-label">Status<select name="status" aria-label="Status" className="field" defaultValue="planning">
              {Object.entries(aestheticStages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            {isDoctor && <label className="form-label">Valor (R$)<input name="value" type="number" min="0" max="9999999" step=".01" className="field text-right" /></label>}
          </div>
          <OperationFeedback error={error} />
          <div className="flex justify-end gap-2">
            <button type="button" className="button-secondary" onClick={() => dialog.current?.close()}>Cancelar</button>
            <button type="submit" disabled={pending} className="button-primary disabled:opacity-50">Salvar caso</button>
          </div>
        </form>
      </OperationDialog>
    </div>
  );
}
