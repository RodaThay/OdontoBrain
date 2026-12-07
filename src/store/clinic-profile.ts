"use client";

import { useSyncExternalStore } from "react";
import type { ClinicRole } from "@/lib/clinic-access";

const PROFILE_KEY = "odontobrain-demo-profile";
const subscribers = new Set<() => void>();
let active: ClinicRole | undefined;

export function getClinicRole(): ClinicRole {
  if (active) return active;
  try {
    const saved = sessionStorage.getItem(PROFILE_KEY) ?? localStorage.getItem(PROFILE_KEY);
    active = saved === "assistant" ? "assistant" : "doctor";
  } catch {
    active = "doctor";
  }
  return active;
}

function subscribe(listener: () => void) {
  subscribers.add(listener);
  try {
    sessionStorage.setItem(PROFILE_KEY, getClinicRole());
  } catch {
    // The selected role still works in memory.
  }
  return () => { subscribers.delete(listener); };
}

export function setClinicRole(role: ClinicRole) {
  active = role;
  try {
    // Keep existing tabs independent and remember a default for new ones.
    sessionStorage.setItem(PROFILE_KEY, role);
    localStorage.setItem(PROFILE_KEY, role);
  } catch {
    // Browsers with storage disabled still support switching in this tab.
  }
  subscribers.forEach((listener) => listener());
}

export function useClinicRole() {
  const role = useSyncExternalStore(subscribe, getClinicRole, () => null);
  return { role, isDoctor: role === "doctor", setClinicRole };
}
