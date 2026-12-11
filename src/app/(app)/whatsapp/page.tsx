"use client";

import { useEffect, useState, type FormEvent } from "react";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { OperationFeedback } from "@/components/ui/OperationsUi";
import { createClient } from "@/lib/supabase/client";
import { useClinicSession } from "@/store/clinic-profile";
import type { Row } from "@/types/database";

const toggles = {
  enable_6m_recall: "Retorno a cada seis meses",
  enable_holidays: "Mensagens de feriados",
  enable_birthday: "Mensagens de aniversário",
} as const;

export default function WhatsAppPage() {
  const { clinicId, memberRole } = useClinicSession();
  const [settings, setSettings] = useState<Row<"whatsapp_automations">>();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    void createClient().from("whatsapp_automations").select("*").eq("clinic_id", clinicId).abortSignal(abort.signal).single().then(({ data, error }) => {
      if (abort.signal.aborted) return;
      if (data) setSettings(data);
      else if (error) setError("Não foi possível carregar as automações.");
    });
    return () => abort.abort();
  }, [clinicId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending(true);
    const { error } = await createClient().from("whatsapp_automations").update({
      instance_name: String(fields.get("instance")), recall_template: String(fields.get("recall")), holiday_template: String(fields.get("holiday")),
      enable_6m_recall: fields.has("enable_6m_recall"), enable_holidays: fields.has("enable_holidays"), enable_birthday: fields.has("enable_birthday"),
    }).eq("clinic_id", clinicId).select("id").single();
    setPending(false);
    setError(error ? "Não foi possível salvar as automações." : null);
    setNotice(error ? "" : "Preferências salvas.");
  }

  if (!settings) return error ? <OperationFeedback error={error} /> : <DemoLoading title="Agente WhatsApp" />;
  return (
    <div className="space-y-4">
      <h1>Agente WhatsApp</h1>
      <form onSubmit={save} className="surface-card max-w-2xl space-y-4 rounded-lg p-5">
        <p className="text-sm text-slate-600">{settings.connection_status === "connected" ? "Instância conectada" : "Instância desconectada"}</p>
        <fieldset disabled={memberRole !== "owner"} className="space-y-3">
          <label className="form-label">Nome da instância<input name="instance" className="field" maxLength={100} defaultValue={settings.instance_name} /></label>
          {Object.entries(toggles).map(([key, label]) => <label key={key} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name={key} defaultChecked={settings[key as keyof typeof toggles]} className="accent-primary" />{label}
          </label>)}
          <label className="form-label">Mensagem de retorno<textarea name="recall" className="field" rows={3} maxLength={2000} defaultValue={settings.recall_template} /></label>
          <label className="form-label">Mensagem de feriado<textarea name="holiday" className="field" rows={3} maxLength={2000} defaultValue={settings.holiday_template} /></label>
        </fieldset>
        <OperationFeedback error={error} notice={notice} />
        {memberRole === "owner" && <button type="submit" className="button-primary" disabled={pending}>Salvar preferências</button>}
      </form>
    </div>
  );
}
