"use client";

import { Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { OperationDialog, OperationFeedback } from "@/components/ui/OperationsUi";
import { useOdontoBrain } from "@/store/odontobrain-context";
import type { ClinicRole } from "@/lib/clinic-access";
import { AssistantInviteDialog } from "@/components/layout/AssistantInviteDialog";

export default function SettingsPage() {
  const { data, saveClinicSettings, resetDemoData, addTeamMember, removeTeamMember } = useOdontoBrain();
  const confirmation = useRef<HTMLDialogElement>(null);
  const memberDialog = useRef<HTMLDialogElement>(null);
  const memberForm = useRef<HTMLFormElement>(null);
  const [memberRole, setMemberRole] = useState<ClinicRole>("doctor");
  const [memberError, setMemberError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (!data) return <DemoLoading title="Configurações" />;

  const { clinic } = data;
  const dentists = data.dentists.filter(({ inactive }) => !inactive);

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const member = { name: String(fields.get("name")), email: String(fields.get("email")) };
    setPending(true);
    const result = await addTeamMember(memberRole === "doctor"
      ? { ...member, role: "doctor", cro: String(fields.get("cro")), commission: Number(fields.get("commission")) }
      : { ...member, role: "assistant" });
    setPending(false);
    setMemberError(result);
    if (!result) {
      memberDialog.current?.close();
      setError(null);
      setNotice("Membro adicionado à equipe.");
    }
  }

  async function removeMember(id: string, name: string) {
    if (!window.confirm(`Remover ${name} da equipe?`)) return;
    setPending(true);
    const result = await removeTeamMember(id);
    setPending(false);
    setError(result);
    setNotice(result ? "" : "Membro removido da equipe.");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending(true);
    const result = await saveClinicSettings({
      name: String(fields.get("name")).trim(),
      cro: String(fields.get("cro")).trim(),
      address: String(fields.get("address")).trim(),
      phone: String(fields.get("phone")).trim(),
      chairs: Number(fields.get("chairs")),
      hoursPerMonth: Number(fields.get("hours")),
      monthlyGoal: Number(fields.get("goal")),
    }, dentists.map((dentist) => ({
      ...dentist,
      name: String(fields.get(`name-${dentist.id}`)).trim(),
      cro: String(fields.get(`cro-${dentist.id}`)).trim(),
      email: String(fields.get(`email-${dentist.id}`)).trim(),
      commission: Number(fields.get(`commission-${dentist.id}`)),
    })));
    setPending(false);
    setError(result);
    setNotice(result ? "" : "Configurações salvas.");
  }

  return (
    <div className="space-y-5">
      <h1>Configurações</h1>
      <form key={version} onSubmit={save} className="space-y-5">
        <section className="surface-card rounded-lg p-5">
          <h2 className="mb-4 font-semibold">Dados da clínica</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="form-label">Nome da clínica<input name="name" required maxLength={100} defaultValue={clinic.name} className="field" /></label>
            <label className="form-label">CRO da clínica<input name="cro" required maxLength={55} defaultValue={clinic.cro} className="field" /></label>
            <label className="form-label">Endereço<input name="address" maxLength={160} defaultValue={clinic.address} className="field" /></label>
            <label className="form-label">Telefone<input type="tel" name="phone" maxLength={30} defaultValue={clinic.phone} className="field" /></label>
          </div>
          <div className="mt-4 grid gap-4 border-t border-card-border pt-4 sm:grid-cols-3">
            <label className="form-label">Cadeiras<input type="number" name="chairs" required min={1} max={50} defaultValue={clinic.chairs} className="field" /></label>
            <label className="form-label">Horas/mês por cadeira<input type="number" name="hours" required min=".01" max={744} step=".01" defaultValue={clinic.hoursPerMonth || ""} className="field" /></label>
            <label className="form-label">Meta mensal (R$)<input type="number" name="goal" required min=".01" step=".01" defaultValue={clinic.monthlyGoal} className="field" /></label>
          </div>
        </section>
        <section className="surface-card rounded-lg p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">Equipe e acessos</h2>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="button-secondary" onClick={() => {
                memberForm.current?.reset();
                setMemberRole("doctor");
                setMemberError(null);
                memberDialog.current?.showModal();
              }}><Plus size={17} strokeWidth={1.75} /> Adicionar novo membro</button>
              <AssistantInviteDialog />
            </div>
          </div>
          <div className="space-y-4">
            {dentists.map((dentist) => <fieldset key={dentist.id} className="grid gap-3 rounded-lg border border-card-border p-3 sm:grid-cols-2 xl:grid-cols-[1.35fr_1.35fr_1fr_.65fr_auto]">
              <legend className="px-1.5 text-xs font-semibold text-slate-600">{dentist.name} · Doutor(a)</legend>
              <label className="form-label">Nome<input name={`name-${dentist.id}`} aria-label={`Nome de ${dentist.name}`} required maxLength={90} defaultValue={dentist.name} className="field" /></label>
              <label className="form-label">E-mail de acesso<input name={`email-${dentist.id}`} aria-label={`E-mail de ${dentist.name}`} type="email" required maxLength={130} defaultValue={dentist.email} className="field" /></label>
              <label className="form-label">CRO<input name={`cro-${dentist.id}`} aria-label={`CRO de ${dentist.name}`} required maxLength={55} defaultValue={dentist.cro} className="field" /></label>
              <label className="form-label">Comissão (%)<input name={`commission-${dentist.id}`} aria-label={`Comissão de ${dentist.name}`} type="number" required min={0} max={100} step=".01" defaultValue={dentist.commission} className="field" /></label>
              <button type="button" disabled={pending} aria-label={`Remover ${dentist.name}`} className="self-end justify-self-start rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-700" onClick={() => void removeMember(dentist.id, dentist.name)}><Trash2 size={17} strokeWidth={1.75} /></button>
            </fieldset>)}
            {data.assistants?.map((member) => (
              <div key={member.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-card-border p-3">
                <div>
                  <p className="text-sm font-semibold">{member.name} <span className="ml-1 text-xs font-medium text-slate-600">· Assistente / Recepção</span></p>
                  <p className="mt-0.5 text-xs break-all text-slate-600">{member.email}</p>
                </div>
                <button type="button" disabled={pending} aria-label={`Remover ${member.name}`} className="rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-700" onClick={() => void removeMember(member.id, member.name)}><Trash2 size={17} strokeWidth={1.75} /></button>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-600">O percentual atualizado é aplicado nas próximas baixas.</p>
        </section>
        <OperationFeedback error={error} notice={notice} />
        <button type="submit" className="button-primary disabled:opacity-50" disabled={pending}><Save size={17} strokeWidth={1.75} /> Salvar configurações</button>
      </form>
      <OperationDialog ref={memberDialog} title="Adicionar novo membro" headingId="new-member-title" onClose={() => memberDialog.current?.close()}>
        <form ref={memberForm} className="grid gap-4 p-5" onSubmit={addMember}>
          <label className="form-label">Nome completo<input name="name" required maxLength={90} className="field" /></label>
          <label className="form-label">Cargo<select aria-label="Cargo" className="field" value={memberRole} onChange={(event) => setMemberRole(event.target.value as ClinicRole)}>
            <option value="doctor">Doutor(a)</option><option value="assistant">Assistente / Recepção</option>
          </select></label>
          <label className="form-label">E-mail de acesso<input name="email" required type="email" maxLength={130} className="field" /></label>
          {memberRole === "doctor" && <div className="grid grid-cols-2 gap-3">
            <label className="form-label">CRO<input name="cro" required maxLength={55} className="field" /></label>
            <label className="form-label">Comissão (%)<input name="commission" type="number" required min={0} max={100} step=".01" defaultValue={0} className="field" /></label>
          </div>}
          <OperationFeedback error={memberError} />
          <div className="flex justify-end gap-2">
            <button type="button" className="button-secondary" onClick={() => memberDialog.current?.close()}>Cancelar</button>
            <button type="submit" disabled={pending} className="button-primary disabled:opacity-50">Salvar membro</button>
          </div>
        </form>
      </OperationDialog>
      <section className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-lg p-5">
        <div><h2 className="font-semibold">Dados da demonstração</h2><p className="mt-1 text-xs text-slate-600">Recarregue os dados iniciais antes de uma nova apresentação.</p></div>
        <button type="button" className="button-secondary" onClick={() => confirmation.current?.showModal()}><RotateCcw size={17} strokeWidth={1.75} /> Restaurar Dados de Demonstração</button>
      </section>
      <OperationDialog ref={confirmation} title="Restaurar Dados de Demonstração?" headingId="reset-title" onClose={() => confirmation.current?.close()}>
        <div className="p-5">
          <p className="text-sm text-slate-600">As alterações salvas neste navegador serão substituídas pelos dados iniciais.</p>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className="button-secondary" onClick={() => confirmation.current?.close()}>Cancelar</button>
            <button type="button" className="button-primary disabled:opacity-50" disabled={pending} onClick={async () => {
              setPending(true);
              const result = await resetDemoData();
              setPending(false);
              confirmation.current?.close();
              setError(result);
              if (!result) {
                setVersion((current) => current + 1);
                setNotice("Dados de demonstração restaurados.");
              }
            }}>Restaurar dados</button>
          </div>
        </div>
      </OperationDialog>
    </div>
  );
}
