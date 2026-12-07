"use client";

import { Copy, UserPlus } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { OperationDialog, OperationFeedback } from "@/components/ui/OperationsUi";
import { invitePath } from "@/lib/clinic-access";
import { useOdontoBrain } from "@/store/odontobrain-context";

export function AssistantSignup({ token, onSuccess }: { token: string; onSuccess: () => void }) {
  const { acceptAssistantInvite } = useOdontoBrain();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    const form = new FormData(event.currentTarget);
    setPending(true);
    const result = await acceptAssistantInvite(token, String(form.get("name")), String(form.get("email")));
    setPending(false);
    setError(result);
    if (!result) onSuccess();
  }
  return (
    <form className="grid gap-3" onSubmit={submit}>
      <label className="form-label">Nome completo<input name="name" required maxLength={90} className="field" /></label>
      <label className="form-label">E-mail de acesso<input name="email" required type="email" maxLength={130} className="field" /></label>
      <OperationFeedback error={error} />
      <button type="submit" disabled={pending} className="button-primary justify-self-start disabled:opacity-50">Cadastrar assistente</button>
    </form>
  );
}

export function AssistantInviteDialog() {
  const { data, generateAssistantInvite } = useOdontoBrain();
  const dialog = useRef<HTMLDialogElement>(null);
  const linkField = useRef<HTMLInputElement>(null);
  const [origin, setOrigin] = useState("");
  const [showSignup, setShowSignup] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const invite = data?.assistantInvite;
  const link = origin && invite && !invite.used ? `${origin}${invitePath}?token=${invite.token}` : "";

  async function generate() {
    setShowSignup(false);
    setNotice("");
    setPending(true);
    setError(await generateAssistantInvite());
    setPending(false);
  }

  function open() {
    setOrigin(window.location.origin);
    setError(null);
    setNotice("");
    setShowSignup(false);
    dialog.current?.showModal();
    if (!invite || invite.used) void generate();
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setNotice("Link copiado.");
      setError(null);
    } catch {
      linkField.current?.select();
      setError("O link está selecionado para copiar.");
    }
  }

  return (
    <>
      <button type="button" className="button-secondary" onClick={open}><UserPlus size={17} strokeWidth={1.75} /> Convidar Assistente</button>
      {data && createPortal(<OperationDialog ref={dialog} title="Convidar Assistente" headingId="invite-assistant-title" onClose={() => dialog.current?.close()}>
        <div className="grid gap-4 p-5">
          <p className="text-sm text-slate-600">Este link é de uso único e funciona nas abas deste navegador.</p>
          {link ? (
            <>
              <div className="flex flex-wrap items-end gap-2">
                <label className="form-label min-w-0 flex-1">Link de acesso<input ref={linkField} className="field" readOnly value={link} /></label>
                <button type="button" className="button-secondary" onClick={() => void copyLink()}><Copy size={16} strokeWidth={1.75} /> Copiar link</button>
              </div>
              {showSignup ? <AssistantSignup token={invite?.token ?? ""} onSuccess={() => { setShowSignup(false); setNotice("Assistente cadastrada na equipe."); }} /> :
                <button type="button" className="button-secondary justify-self-start" onClick={() => setShowSignup(true)}>Simular cadastro imediato</button>}
            </>
          ) : <button type="button" disabled={pending} className="button-secondary justify-self-start disabled:opacity-50" onClick={() => void generate()}>{pending ? "Gerando convite…" : "Gerar novo convite"}</button>}
          <OperationFeedback error={error} notice={notice} />
        </div>
      </OperationDialog>, document.body)}
    </>
  );
}
