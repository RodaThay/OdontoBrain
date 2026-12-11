"use client";

import { createContext, useContext } from "react";
import type { ClinicSession } from "@/lib/clinic-session";
import type { ClinicProfile } from "@/lib/clinic-access";

export const ClinicSessionContext = createContext<ClinicSession | null>(null);

export function clinicProfileFor(session: ClinicSession): ClinicProfile {
  return session.memberRole === "assistant" ? { role: "assistant" } : { role: "doctor", doctorId: session.userId };
}

export function useClinicSession() {
  const session = useContext(ClinicSessionContext);
  if (!session) throw new Error("Sessão da clínica ausente.");
  return session;
}

export function useClinicRole() {
  const session = useClinicSession();
  const profile = clinicProfileFor(session);
  return { profile, role: profile.role, isDoctor: profile.role === "doctor" };
}
