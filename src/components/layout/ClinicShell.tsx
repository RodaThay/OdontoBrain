"use client";

import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { canAccessClinicRoute, canUseFeature } from "@/lib/clinic-access";
import { useClinicRole, useClinicSession } from "@/store/clinic-profile";
import { useOdontoBrain } from "@/store/odontobrain-context";
import { hasFeature, routeFeature, type PlanFeature } from "@/lib/plans";
import { AppSidebar } from "./AppSidebar";
import { ClinicCommunications } from "./ClinicCommunications";
import { PlanGate, UpgradeDialog } from "./PlanGate";

export function ClinicShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { profile } = useClinicRole();
  const session = useClinicSession();
  const { plan } = session;
  const { error, refresh } = useOdontoBrain();
  const [upgrade, setUpgrade] = useState<{ feature: PlanFeature; path: string }>();
  const [dismissed, setDismissed] = useState("");
  const feature = routeFeature(pathname);
  const allowed = canAccessClinicRoute(session, pathname);
  const planBlocked = !!feature && !hasFeature(plan, feature);
  const requested = upgrade?.path === pathname ? upgrade.feature : allowed && feature && planBlocked && dismissed !== pathname ? feature : undefined;
  const showUpgrade = (feature: PlanFeature) => setUpgrade({ feature, path: pathname });

  const start = session.memberRole === "assistant" && pathname === "/dashboard"
    ? ([["/estoque", "stock"], ["/agenda", "agenda"], ["/laboratorio", "laboratory"]] as const).find(([, module]) => canUseFeature(session, module))?.[0]
    : undefined;
  useEffect(() => { if (start) router.replace(start); }, [router, start]);

  return (
    <div className="clinic-shell min-h-screen bg-white lg:flex">
      <AppSidebar onUpgrade={showUpgrade} />
      <main className="mx-auto w-full min-w-0 max-w-[1600px] flex-1 px-4 pt-6 pb-24 sm:px-7 lg:px-8 lg:pt-8 2xl:px-10 print:pb-0">
        {allowed ? feature && planBlocked ? <PlanGate feature={feature} onUpgrade={() => showUpgrade(feature)}>{children}</PlanGate>
          : error ? <div className="surface-card rounded-lg p-5"><p role="alert">{error}</p><button type="button" className="button-secondary mt-3" onClick={refresh}>Tentar novamente</button></div>
          : children : start ? <p aria-busy="true" className="text-sm text-slate-600">Abrindo painel…</p> : (
          <div className="surface-card max-w-lg rounded-lg p-5 sm:p-6">
            <ShieldAlert size={25} strokeWidth={1.75} aria-hidden="true" className="mb-3 text-teal-800" />
            <h1>Acesso restrito</h1>
            <p className="mt-2 text-sm text-slate-600">Seu perfil não tem acesso a este módulo.</p>
            {canUseFeature(session, "agenda") && <Link href="/agenda" className="button-secondary mt-4">Abrir Agenda</Link>}
          </div>
        )}
      </main>
      {canUseFeature(session, "communication") && <ClinicCommunications key={profile.userId} profile={profile} />}
      {requested && <UpgradeDialog key={requested} feature={requested} onDismiss={() => { setUpgrade(undefined); setDismissed(pathname); }} />}
    </div>
  );
}
