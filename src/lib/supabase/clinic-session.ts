import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./server";
import type { ClinicSession } from "@/lib/clinic-session";

export const requireClinicSession = cache(async (): Promise<ClinicSession> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");

  const { data: profile, error } = await supabase.from("profiles").select("id,clinic_id,full_name,role,permissions")
    .eq("id", data.user.id).eq("active", true).maybeSingle();
  if (error?.code === "PGRST205" || error?.code === "42703") redirect("/login?erro=estrutura");
  if (error) throw new Error("Não foi possível verificar o perfil da clínica.");
  if (!profile) redirect("/login?erro=perfil");

  const { data: clinic, error: clinicError } = await supabase.from("clinics").select("id,name,plan_tier,verification_status")
    .eq("id", profile.clinic_id).single();
  if (clinicError) throw new Error("Não foi possível carregar a clínica.");

  return {
    userId: profile.id, fullName: profile.full_name, memberRole: profile.role, permissions: profile.permissions as ClinicSession["permissions"],
    clinicId: clinic.id, clinicName: clinic.name, plan: clinic.plan_tier, verification: clinic.verification_status,
  };
});
