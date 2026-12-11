"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { parsePlan } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

export type AuthFormState = { error?: string; awaitingEmail?: boolean };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function login(_state: AuthFormState, form: FormData): Promise<AuthFormState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Informe o e-mail e a senha." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: error.code === "email_not_confirmed"
    ? "Confirme seu e-mail antes de entrar."
    : error.code === "invalid_credentials" ? "E-mail ou senha inválidos." : "Não foi possível entrar agora. Tente novamente." };
  redirect("/dashboard");
}

export async function signup(_state: AuthFormState, form: FormData): Promise<AuthFormState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const name = String(form.get("name") ?? "").trim();
  const clinic = String(form.get("clinic") ?? "").trim();
  const document = String(form.get("document") ?? "").trim();
  const invite = String(form.get("invite") ?? "");

  if (invite && !uuid.test(invite)) return { error: "O link de convite é inválido." };
  if (!name || name.length > 90 || !email || email.length > 254 || password.length < 8 || password.length > 72 ||
    (!invite && (!clinic || clinic.length > 100 || !document || document.length > 55))) {
    return { error: "Revise os campos e use uma senha de pelo menos 8 caracteres." };
  }

  const origin = (await headers()).get("origin");
  const supabase = await createClient();
  const { data: ready, error: readinessError } = await supabase.rpc("odontobrain_schema_ready");
  if (readinessError || !ready) return { error: "O cadastro estará disponível após a configuração do banco da clínica." };
  const { data, error } = await supabase.auth.signUp({
    email, password,
    options: {
      emailRedirectTo: origin ? new URL("/auth/confirm", origin).href : undefined,
      data: {
        odontobrain_signup: true, full_name: name, clinic_name: clinic,
        document_number: document, plan_tier: parsePlan(form.get("plan")), invite_token: invite,
      },
    },
  });
  if (error) return { error: error.code === "over_email_send_rate_limit"
    ? "Limite de e-mails atingido. Aguarde alguns minutos."
    : invite ? "Não foi possível aceitar o convite. Confira se ele ainda está válido."
      : "Não foi possível concluir o cadastro. Confira os dados ou acesse sua conta." };
  if (data.session) redirect("/dashboard");
  return { awaitingEmail: true };
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
