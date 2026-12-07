"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AssistantSignup } from "@/components/layout/AssistantInviteDialog";
import { setClinicRole } from "@/store/clinic-profile";
import { useOdontoBrain } from "@/store/odontobrain-context";

export function InvitePage({ token }: { token: string }) {
  const { data } = useOdontoBrain();
  const router = useRouter();
  const valid = !!token && data?.assistantInvite?.token === token && !data.assistantInvite.used;
  return (
    <section className="surface-card max-w-lg rounded-lg p-5 sm:p-6">
      <h1>Convite para a recepção</h1>
      <p className="mt-2 text-sm text-slate-600">{data?.clinic.name}</p>
      <div className="mt-5">
        {valid ? <AssistantSignup token={token} onSuccess={() => { setClinicRole("assistant"); router.replace("/dashboard"); }} /> : (
          <>
            <p className="text-sm text-slate-600">Este convite está indisponível neste navegador.</p>
            <Link className="button-secondary mt-4" href="/dashboard">Voltar ao início</Link>
          </>
        )}
      </div>
    </section>
  );
}
