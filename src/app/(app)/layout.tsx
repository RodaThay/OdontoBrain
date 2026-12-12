import { ClinicShell } from "@/components/layout/ClinicShell";
import { OdontoBrainProvider } from "@/store/odontobrain-context";
import type { ReactNode } from "react";
import { requireClinicSession } from "@/lib/supabase/clinic-session";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireClinicSession();
  return (
    <OdontoBrainProvider key={`${session.userId}:${session.clinicId}:${session.plan}:${session.memberRole}:${JSON.stringify(session.permissions)}`} session={session}>
      <ClinicShell>{children}</ClinicShell>
    </OdontoBrainProvider>
  );
}
