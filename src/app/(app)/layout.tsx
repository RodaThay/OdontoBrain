import { ClinicShell } from "@/components/layout/ClinicShell";
import { OdontoBrainProvider } from "@/store/odontobrain-context";
import type { ReactNode } from "react";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <OdontoBrainProvider>
      <ClinicShell>{children}</ClinicShell>
    </OdontoBrainProvider>
  );
}
