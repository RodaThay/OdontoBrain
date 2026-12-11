"use client";

import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { OperationDialog } from "@/components/ui/OperationsUi";
import { featureNames, hasFeature, planNames, requiredPlan, type PlanFeature } from "@/lib/plans";
import { useClinicSession } from "@/store/clinic-profile";

export function PlanGate({ feature, onUpgrade, children }: { feature: PlanFeature; onUpgrade?: () => void; children: ReactNode }) {
  const { plan } = useClinicSession();
  if (hasFeature(plan, feature)) return children;
  return onUpgrade ? (
    <div className="surface-card max-w-lg rounded-lg p-5">
      <LockKeyhole size={23} strokeWidth={1.75} className="mb-3 text-teal-800" aria-hidden="true" />
      <h1>{featureNames[feature]}</h1>
      <p className="mt-2 text-sm text-slate-600">Disponível a partir do plano {planNames[requiredPlan(feature)]}.</p>
      <button type="button" className="button-secondary mt-4" onClick={onUpgrade}>Ver opções de upgrade</button>
    </div>
  ) : null;
}

export function UpgradeDialog({ feature, onDismiss }: { feature: PlanFeature; onDismiss: () => void }) {
  const { plan } = useClinicSession();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return (
    <OperationDialog ref={ref} headingId="upgrade-title" title="Recurso de outro plano" onClose={() => ref.current?.close()} onDismiss={onDismiss}>
      <div className="space-y-4 p-5">
        <p className="text-sm text-slate-600">Seu plano é <strong>{planNames[plan]}</strong>. <strong>{featureNames[feature]}</strong> está disponível a partir do plano <strong>{planNames[requiredPlan(feature)]}</strong>.</p>
        <div className="flex justify-end gap-2">
          <button type="button" className="button-secondary" onClick={() => ref.current?.close()}>Voltar</button>
          <Link href="/#planos" className="button-primary">Comparar planos</Link>
        </div>
      </div>
    </OperationDialog>
  );
}
