"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { OperationFeedback } from "@/components/ui/OperationsUi";
import { cn } from "@/lib/utils";
import { useOdontoBrain } from "@/store/odontobrain-context";
import type { ToothCondition } from "@/store/demo-data";

const arches = [
  ["18","17","16","15","14","13","12","11","21","22","23","24","25","26","27","28"],
  ["48","47","46","45","44","43","42","41","31","32","33","34","35","36","37","38"],
];
const conditions: Record<ToothCondition, { name: string; color: string }> = {
  healthy: { name: "Íntegro", color: "bg-white text-slate-700" },
  caries: { name: "Cárie", color: "bg-red-50 text-red-800" },
  restoration: { name: "Restauração", color: "bg-blue-50 text-blue-800" },
  missing: { name: "Ausente", color: "bg-slate-100 text-slate-500" },
  implant: { name: "Implante", color: "bg-teal-50 text-teal-800" },
};

export default function OdontogramPage() {
  const params = useSearchParams();
  const { data, setToothCondition } = useOdontoBrain();
  const [chosen, setChosen] = useState("");
  const [tooth, setTooth] = useState("16");
  const [error, setError] = useState<string | null>(null);
  if (!data) return <DemoLoading title="Odontograma" />;
  const patient = data.patients.find(({ id }) => id === (chosen || params.get("paciente"))) ?? data.patients[0];

  return (
    <div className="space-y-4">
      <h1>Odontograma</h1>
      {!patient ? <p className="surface-card rounded-lg p-4 text-sm">Cadastre um paciente para registrar seu odontograma.</p> : (
        <section className="surface-card space-y-4 rounded-lg p-4 sm:p-5">
          <label className="form-label max-w-sm">Paciente<select className="field" value={patient.id} onChange={(event) => { setChosen(event.target.value); setError(null); }}>
            {data.patients.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          {arches.map((arch, i) => (
            <fieldset key={arch[0]} className="min-w-0"><legend className="mb-2 text-sm font-medium">{i === 0 ? "Arcada superior" : "Arcada inferior"}</legend>
              <div className="grid grid-cols-8 gap-1 lg:grid-cols-16">
                {arch.map((fdi) => {
                  const condition = conditions[patient.odontogram?.[fdi] ?? "healthy"];
                  return <button key={fdi} type="button" aria-pressed={tooth === fdi} aria-label={`Dente ${fdi}, ${condition.name}`}
                    className={cn("min-h-9 rounded-md border border-card-border text-xs tabular-nums hover:border-primary", condition.color, tooth === fdi && "ring-2 ring-primary")}
                    onClick={() => { setTooth(fdi); setError(null); }}>{fdi}</button>;
                })}
              </div>
            </fieldset>
          ))}
          <label className="form-label max-w-sm">Condição do dente {tooth}
            <select className="field" value={patient.odontogram?.[tooth] ?? "healthy"} onChange={async (event) => {
              setError(await setToothCondition(patient.id, tooth, event.target.value as ToothCondition));
            }}>
              {Object.entries(conditions).map(([key, { name }]) => <option key={key} value={key}>{name}</option>)}
            </select>
          </label>
          <OperationFeedback error={error} />
        </section>
      )}
    </div>
  );
}
