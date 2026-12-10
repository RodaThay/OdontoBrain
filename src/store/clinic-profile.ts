"use client";

import { useSyncExternalStore } from "react";
import type { ClinicProfile, ClinicRole } from "@/lib/clinic-access";

const PROFILE_KEY = "odontobrain-demo-profile";
const subscribers = new Set<() => void>();
let active: ClinicProfile | undefined;

export function getClinicProfile(): ClinicProfile {
  if (active) return active;
  try {
    const saved = sessionStorage.getItem(PROFILE_KEY) ?? localStorage.getItem(PROFILE_KEY);
    if (saved === "assistant" || saved === "secretary") active = { role: saved };
    else if (saved?.startsWith("doctor:")) active = { role: "doctor", doctorId: saved.slice(7) };
    else active = { role: "doctor" };
  } catch {
    active = { role: "doctor" };
  }
  return active;
}

export function getClinicRole(): ClinicRole {
  return getClinicProfile().role;
}

function profileValue(profile: ClinicProfile) {
  return profile.role === "doctor" && profile.doctorId ? `doctor:${profile.doctorId}` : profile.role;
}

function subscribe(listener: () => void) {
  subscribers.add(listener);
  try {
    sessionStorage.setItem(PROFILE_KEY, profileValue(getClinicProfile()));
  } catch {
    // The selected role still works in memory.
  }
  return () => { subscribers.delete(listener); };
}

export function setClinicRole(role: ClinicRole, doctorId?: string) {
  active = { role, doctorId };
  try {
    // Keep existing tabs independent and remember a default for new ones.
    sessionStorage.setItem(PROFILE_KEY, profileValue(active));
    localStorage.setItem(PROFILE_KEY, profileValue(active));
  } catch {
    // Browsers with storage disabled still support switching in this tab.
  }
  subscribers.forEach((listener) => listener());
}

export function useClinicRole() {
  const profile = useSyncExternalStore(subscribe, getClinicProfile, () => null);
  const role = profile?.role;
  return { profile, role, isDoctor: role === "doctor", setClinicRole };
}
