import "server-only";

import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { evolutionName } from "./evolution";
import type { Database } from "@/types/database";

const allowedInstances = z.record(z.uuid(), evolutionName).refine((mapping) => {
  const names = Object.values(mapping);
  return new Set(names.map((name) => name.toLowerCase())).size === names.length;
});

export function evolutionScope() {
  const { SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_SUPABASE_URL, EVOLUTION_CLINIC_INSTANCES } = process.env;
  if (!SUPABASE_SERVICE_ROLE_KEY || !NEXT_PUBLIC_SUPABASE_URL) return null;
  try {
    const mapping = allowedInstances.parse(JSON.parse(EVOLUTION_CLINIC_INSTANCES ?? "{}"));
    return {
      mapping,
      supabase: createClient<Database>(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
    };
  } catch { return null; }
}

function prefix(tenant: string) {
  return "odontobrain_" + tenant.replaceAll("-", "").toLowerCase();
}

export function canUseInstance(mapping: Record<string, string>, tenant: string, name: string) {
  if (!evolutionName.safeParse(name).success) return false;
  if (Object.entries(mapping).some(([id, instance]) => id !== tenant && instance.toLowerCase() === name.toLowerCase())) return false;
  if (mapping[tenant] === name) return true;
  const base = prefix(tenant);
  return name === base || name.startsWith(base + "_");
}

export function instanceForConnect(mapping: Record<string, string>, tenant: string, saved: string, requested?: string) {
  if (!requested) {
    if (saved && canUseInstance(mapping, tenant, saved)) return saved;
    return mapping[tenant] ?? prefix(tenant);
  }
  if (canUseInstance(mapping, tenant, requested)) return requested;
  return prefix(tenant) + "_" + requested.toLowerCase().slice(0, 50);
}

export async function workerScope(tenant?: string) {
  const scope = evolutionScope();
  if (!scope) return null;
  const { data, error } = await scope.supabase.rpc("whatsapp_worker_instances", { requested_clinic: tenant ?? null });
  if (error) return null;
  const clinics = (data ?? []).filter(({ clinic_id, instance_name }) => canUseInstance(scope.mapping, clinic_id, instance_name))
    .map(({ clinic_id, instance_name }): [string, string] => [clinic_id, instance_name]);
  return { supabase: scope.supabase, clinics };
}
