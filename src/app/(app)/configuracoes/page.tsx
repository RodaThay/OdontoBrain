"use client";

import { Copy, Pencil, Save, Trash2, UserPlus } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { OperationDialog, OperationFeedback } from "@/components/ui/OperationsUi";
import { memberLimits, planNames } from "@/lib/plans";
import { useClinicSession } from "@/store/clinic-profile";
import { useOdontoBrain } from "@/store/odontobrain-context";
import type { Dentist } from "@/store/demo-data";
import type { StaffMember } from "@/store/clinic-collaboration";

type Member = { staff: true; entry: StaffMember } | { staff: false; entry: Dentist };

export default function SettingsPage() {
  const { data, saveClinicSettings, editMember, generateInvite } = useOdontoBrain();
  const { plan, userId, verification } = useClinicSession();
  const editor = useRef<HTMLDialogElement>(null);
  const invitation = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<Member>();
  const [link, setLink] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  if (!data) return <DemoLoading title="Configurações" />;
  const { clinic } = data;
  const staff = data.assistants ?? [];
  const team: Member[] = [
    ...data.dentists.filter(({ inactive }) => !inactive).map((entry) => ({ staff: false as const, entry })),
    ...staff.map((entry) => ({ staff: true as const, entry })),
  ];

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending(true);
    const result = await saveClinicSettings({
      name: String(fields.get("name")).trim(), cro: clinic.cro,
      address: String(fields.get("address")).trim(), phone: String(fields.get("phone")).trim(),
      chairs: Number(fields.get("chairs")), hoursPerMonth: Number(fields.get("hours")), monthlyGoal: Number(fields.get("goal")),
    });
    setPending(false);
    setError(result);
    setNotice(result ? "" : "Configurações salvas.");
  }

  async function saveMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const fields = new FormData(event.currentTarget);
    setPending(true);
    const result = await editMember(selected.entry.id, {
      name: String(fields.get("name")).trim(), specialty: String(fields.get("specialty") ?? "").trim(),
      room: String(fields.get("room") ?? "").trim(), commission: Number(fields.get("commission") ?? 0),
    });
    setPending(false);
    setModalError(result);
    if (!result) { setNotice("Membro atualizado."); editor.current?.close(); }
  }

  async function invite(role: "assistant" | "dentist") {
    setPending(true);
    setLink("");
    setModalError(null);
    invitation.current?.showModal();
    const result = await generateInvite(role);
    setPending(false);
    if (result.error) setModalError(result.error);
    else setLink(new URL(`/cadastro?convite=${result.token}`, window.location.origin).href);
  }

  return (
    <div className="space-y-5">
      <div><h1>Configurações</h1><p className="mt-1 text-sm text-slate-600">Plano {planNames[plan]} · {verification === "verified" ? "Cadastro verificado" : "Verificação pendente"}</p></div>
      <OperationFeedback error={error} notice={notice} />
      <form onSubmit={save} className="surface-card space-y-4 rounded-lg p-5">
        <h2 className="font-semibold">Dados da clínica</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="form-label">Nome<input name="name" className="field" defaultValue={clinic.name} required maxLength={100} /></label>
          <label className="form-label">CRO<input className="field" value={clinic.cro} readOnly /></label>
          <label className="form-label">Endereço<input name="address" className="field" defaultValue={clinic.address} /></label>
          <label className="form-label">Telefone<input name="phone" type="tel" className="field" defaultValue={clinic.phone} /></label>
          <label className="form-label">Cadeiras<input name="chairs" type="number" className="field" min={1} max={50} defaultValue={clinic.chairs} required /></label>
          <label className="form-label">Horas por mês<input name="hours" type="number" className="field" min={1} max={744} step=".01" defaultValue={clinic.hoursPerMonth} required /></label>
          <label className="form-label">Meta mensal<input name="goal" type="number" className="field" min={0} step=".01" defaultValue={clinic.monthlyGoal} required /></label>
        </div>
        <button type="submit" className="button-primary" disabled={pending}><Save size={17} strokeWidth={1.75} /> Salvar configurações</button>
      </form>
      <section className="surface-card rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-semibold">Equipe e acessos</h2><p className="text-xs text-slate-600">{plan === "pro" ? `${staff.length} de 2 auxiliares ativos` : "Convites para dentistas e auxiliares"}</p></div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="button-secondary disabled:opacity-50" disabled={pending || staff.length >= memberLimits[plan]} onClick={() => void invite("assistant")}><UserPlus size={17} strokeWidth={1.75} /> Convidar auxiliar</button>
            {plan === "scale" && <button type="button" className="button-secondary" disabled={pending} onClick={() => void invite("dentist")}><UserPlus size={17} strokeWidth={1.75} /> Convidar dentista</button>}
          </div>
        </div>
        <ul className="mt-4 divide-y divide-card-border border-t border-card-border">
          {team.map((member) => (
            <li key={member.entry.id} className="flex items-center justify-between gap-2 py-3">
              <div><p className="font-medium">{member.entry.name}</p><p className="text-xs text-slate-600">{member.staff ? "Auxiliar" : member.entry.id === userId ? "Titular" : "Dentista"}</p></div>
              <div className="flex gap-1">
                <button type="button" className="button-secondary" aria-label={`Editar ${member.entry.name}`} onClick={() => { setSelected(member); setModalError(null); editor.current?.showModal(); }}><Pencil size={16} strokeWidth={1.75} /></button>
                {member.entry.id !== userId && <button type="button" className="button-secondary" aria-label={`Remover ${member.entry.name}`} disabled={pending} onClick={async () => {
                  if (!window.confirm(`Remover o acesso de ${member.entry.name}?`)) return;
                  setPending(true);
                  const result = await editMember(member.entry.id);
                  setPending(false);
                  setError(result);
                  setNotice(result ? "" : "Acesso removido.");
                }}><Trash2 size={16} strokeWidth={1.75} /></button>}
              </div>
            </li>
          ))}
        </ul>
      </section>
      <OperationDialog ref={editor} title="Editar membro" headingId="edit-clinic-member" onClose={() => editor.current?.close()}>
        {selected && <form key={selected.entry.id} onSubmit={saveMember} className="grid gap-3 p-5">
          <label className="form-label">Nome<input name="name" defaultValue={selected.entry.name} className="field" maxLength={90} required /></label>
          {!selected.staff && <>
            <label className="form-label">Especialidade<input name="specialty" defaultValue={selected.entry.specialty} className="field" /></label>
            <label className="form-label">Consultório<input name="room" defaultValue={selected.entry.room} className="field" /></label>
            <label className="form-label">Comissão (%)<input name="commission" type="number" min={0} max={100} step=".01" defaultValue={selected.entry.commission} className="field" required /></label>
          </>}
          <OperationFeedback error={modalError} />
          <button type="submit" className="button-primary justify-self-end" disabled={pending}>Salvar membro</button>
        </form>}
      </OperationDialog>
      <OperationDialog ref={invitation} title="Convite para a clínica" headingId="invite-clinic-member" onClose={() => invitation.current?.close()}>
        <div className="grid gap-3 p-5">
          {pending && <p role="status">Gerando convite…</p>}
          <OperationFeedback error={modalError} />
          {link && <>
            <p className="text-sm text-slate-600">O convite é de uso único e expira em 48 horas.</p>
            <label className="form-label">Link do convite<input className="field" readOnly value={link} onFocus={(event) => event.currentTarget.select()} /></label>
            <button type="button" className="button-secondary justify-self-start" onClick={() => void navigator.clipboard.writeText(link).catch(() => setModalError("Selecione o link para copiá-lo."))}><Copy size={16} strokeWidth={1.75} /> Copiar link</button>
          </>}
        </div>
      </OperationDialog>
    </div>
  );
}
