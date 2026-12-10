"use client";

import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { canAccessClinicRoute, clinicHome } from "@/lib/clinic-access";
import { useClinicRole } from "@/store/clinic-profile";
import { AppSidebar } from "./AppSidebar";
import { ClinicCommunications } from "./ClinicCommunications";

export function ClinicShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { profile, role } = useClinicRole();
  const allowed = !!role && canAccessClinicRoute(role, pathname);

  useEffect(() => {
    if (role === "assistant" && !allowed) router.replace(clinicHome(role));
  }, [allowed, role, router]);

  return (
    <div className="min-h-screen bg-app-background lg:flex">
      <AppSidebar />
      <main className="mx-auto w-full min-w-0 max-w-[1600px] flex-1 px-4 pt-6 pb-24 sm:px-7 lg:px-8 lg:pt-8 2xl:px-10 print:pb-0">
        {allowed ? children : role === "assistant" ? (
          <p aria-busy="true" className="text-sm text-slate-600">Abrindo Estoque…</p>
        ) : role ? (
          <div className="surface-card max-w-lg rounded-lg p-5 sm:p-6">
            <ShieldAlert size={25} strokeWidth={1.75} aria-hidden="true" className="mb-3 text-teal-800" />
            <h1>Acesso restrito</h1>
            <p className="mt-2 text-sm text-slate-600">Este módulo está disponível no modo Doutor(a).</p>
            <Link href="/dashboard" className="button-secondary mt-4">Voltar ao início</Link>
          </div>
        ) : <div aria-busy="true" className="text-sm text-slate-600">Carregando perfil…</div>}
      </main>
      {profile && allowed && <ClinicCommunications key={profile.doctorId ?? profile.role} profile={profile} />}
    </div>
  );
}
