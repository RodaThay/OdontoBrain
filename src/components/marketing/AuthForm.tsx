"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, signup, type AuthFormState } from "@/server/actions/auth.actions";
import { planNames, type PlanTier } from "@/lib/plans";

type Props = { mode: "login"; error?: string } | { mode: "signup"; plan: PlanTier; invite?: string };
const initialState: AuthFormState = {};

export function AuthForm(props: Props) {
  const signupMode = props.mode === "signup";
  const [state, action, pending] = useActionState(signupMode ? signup : login, initialState);
  const pageError = props.mode === "login" ? props.error : undefined;
  const invitation = props.mode === "signup" ? props.invite : undefined;

  return (
    <section className="mk-shell min-h-[65vh] pt-32 pb-16 sm:pt-40" aria-labelledby="auth-title">
      <div className="mx-auto max-w-md rounded-2xl border border-card-border bg-white p-5 sm:p-7">
        <h1 id="auth-title" className="text-[#0D4359]">{signupMode ? invitation ? "Aceitar convite" : "Criar conta" : "Entrar no OdontoBrain"}</h1>
        {props.mode === "signup" && !invitation && <p className="mt-2 text-sm text-slate-600">Plano {planNames[props.plan]} · Acesso ao Protótipo 2</p>}
        {state.awaitingEmail ? (
          <div className="mt-5 space-y-3 border-t border-card-border pt-4 text-sm">
            <p role="status">Confira a caixa de entrada e use o link enviado para confirmar seu e-mail.</p>
            <Link href="/login" className="font-semibold text-[#0D4359] underline">Ir para o login</Link>
          </div>
        ) : (
          <form action={action} className="mt-5 grid gap-4">
            {props.mode === "signup" && <>
              <input type="hidden" name="plan" value={props.plan} />
              <input type="hidden" name="invite" value={invitation ?? ""} />
              <label className="form-label">Nome completo<input name="name" className="field" autoComplete="name" required maxLength={90} /></label>
              {!invitation && <>
                <label className="form-label">{props.plan === "estudante" ? "Nome do espaço acadêmico" : "Nome da clínica ou consultório"}<input name="clinic" className="field" autoComplete="organization" required maxLength={100} /></label>
                <label className="form-label">{props.plan === "estudante" ? "Número da matrícula" : "Número do CRO"}<input name="document" className="field" required maxLength={55} /></label>
              </>}
            </>}
            <label className="form-label">E-mail<input name="email" type="email" className="field" autoComplete="email" required maxLength={254} /></label>
            <label className="form-label">Senha<input name="password" type="password" className="field" autoComplete={signupMode ? "new-password" : "current-password"} required minLength={signupMode ? 8 : undefined} maxLength={72} /></label>
            {(state.error || pageError) && <p role="alert" className="text-sm text-red-700">{state.error || pageError}</p>}
            <button type="submit" className="mk-button mk-button-dark disabled:opacity-60" disabled={pending}>{pending ? "Aguarde…" : signupMode ? "Criar conta" : "Entrar"}</button>
            <Link href={signupMode ? "/login" : "/cadastro"} className="justify-self-center text-sm font-semibold text-[#0D4359] underline">{signupMode ? "Já tenho conta" : "Criar conta"}</Link>
          </form>
        )}
      </div>
    </section>
  );
}
