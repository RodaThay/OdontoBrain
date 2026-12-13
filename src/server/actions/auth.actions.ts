"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { validOrigin } from "@/lib/security/api";
import { plainText } from "@/lib/security/plain-text";

export type AuthFormState = { error?: string; awaitingEmail?: boolean };
const email = z.string().trim().max(254).pipe(z.email());
const loginSchema = z.object({ email, password: z.string().min(1).max(72) }).strict();
const requiredText = (max: number) => z.string().max(max).transform((value) => plainText(value).trim());
const signupSchema = z.object({
  email, password: z.string().min(8).max(72),
  name: requiredText(90).pipe(z.string().min(1)),
  clinic: requiredText(100).optional(), document: requiredText(55).optional(),
  invite: z.union([z.uuid(), z.literal("")]).optional(),
  // This is a plan request for a newly created clinic, never the caller’s plan or role.
  plan: z.enum(["estudante","basico","pro","scale"]).default("pro"),
}).strict().refine((entry) => entry.invite || (entry.clinic && entry.document));
const logoutSchema = z.object({}).strict();

function formFields(form: FormData) {
  if (!(form instanceof FormData)) return null;
  const entries = new Map<string, FormDataEntryValue>();
  for (const [name, value] of form) {
    if (name.startsWith("$ACTION_")) continue;
    if (entries.has(name)) return null;
    entries.set(name, value);
  }
  return Object.fromEntries(entries);
}

async function actionOrigin() {
  const request = await headers();
  const origin = request.get("origin");
  const host = request.get("host");
  if (!origin || !host) return null;
  try {
    const parsed = new URL(origin);
    if (!["https:", "http:"].includes(parsed.protocol)) return null;
    return validOrigin(origin, parsed.protocol + "//" + host) ? parsed.origin : null;
  } catch { return null; }
}

export async function login(_state: AuthFormState, form: FormData): Promise<AuthFormState> {
  if (!await actionOrigin()) return { error: "Origem da requisição inválida." };
  const fields = loginSchema.safeParse(formFields(form));
  if (!fields.success) return { error: "Informe um e-mail e uma senha válidos." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(fields.data);
  if (error) return { error: error.code === "email_not_confirmed"
    ? "Confirme seu e-mail antes de entrar."
    : error.code === "invalid_credentials" ? "E-mail ou senha inválidos." : "Não foi possível entrar agora. Tente novamente." };
  redirect("/dashboard");
}

export async function signup(_state: AuthFormState, form: FormData): Promise<AuthFormState> {
  const origin = await actionOrigin();
  if (!origin) return { error: "Origem da requisição inválida." };
  const fields = signupSchema.safeParse(formFields(form));
  if (!fields.success) return { error: "Revise os campos, o convite e a senha de pelo menos 8 caracteres." };
  const { email, password, name, clinic, document, invite, plan } = fields.data;

  const supabase = await createClient();
  const { data: ready, error: readinessError } = await supabase.rpc("odontobrain_schema_ready");
  if (readinessError || !ready) return { error: "O cadastro estará disponível após a configuração do banco da clínica." };
  const { data, error } = await supabase.auth.signUp({
    email, password,
    options: {
      emailRedirectTo: new URL("/auth/confirm", origin).href,
      data: {
        odontobrain_signup: true, full_name: name, clinic_name: clinic ?? "",
        document_number: document ?? "", plan_tier: plan, invite_token: invite ?? "",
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

export async function logout(form: FormData) {
  if (!await actionOrigin() || !logoutSchema.safeParse(formFields(form)).success) return;
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
