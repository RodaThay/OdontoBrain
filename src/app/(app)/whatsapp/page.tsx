"use client";

import { BookOpen, Clock3, Copy, CalendarDays, CheckCheck, MessageCircle, Plus, Sparkles, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { WhatsAppConnection } from "@/components/whatsapp/WhatsAppConnection";
import { CustomSelect, SelectOption } from "@/components/ui/CustomSelect";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { OperationFeedback } from "@/components/ui/OperationsUi";
import { clinicDate, shiftDate } from "@/lib/demo-format";
import { plainText } from "@/lib/security/plain-text";
import { createClient } from "@/lib/supabase/client";
import { campaignLabels, cooldownDefault, generateVariations, maxVariations, messageTags, observances, personalize, samplePatient, type SpecialDate, type Variations } from "@/lib/whatsapp";
import { useClinicSession } from "@/store/clinic-profile";
import type { Row } from "@/types/database";

type Campaign = keyof typeof campaignLabels;
type QueueItem = Pick<Row<"whatsapp_queue">, "id" | "patient_name" | "category" | "scheduled_for" | "status" | "error_message">;
type PreviewItem = Pick<QueueItem, "patient_name" | "category" | "scheduled_for">;
const queueLabels = { pending: "Aguardando", processing: "Enviando", sent: "Enviado", failed: "Erro" };
const rules = {
  enable_6m_recall: "Pacientes com última limpeza há pelo menos 180 dias",
  enable_birthday: "Aniversariantes do dia",
  enable_holidays: "Feriados e datas especiais",
} as const;
const timeFormat = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const scheduleFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

export default function WhatsAppPage() {
  const { clinicId } = useClinicSession();
  const [settings, setSettings] = useState<Row<"whatsapp_automations">>();
  const [error, setError] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    void createClient().from("whatsapp_automations").select("*").eq("clinic_id", clinicId).abortSignal(abort.signal).single().then(({ data, error }) => {
      if (abort.signal.aborted) return;
      if (data) setSettings(data);
      else if (error) setError("Não foi possível carregar as automações.");
    });
    return () => abort.abort();
  }, [clinicId]);

  if (!settings) return error ? <OperationFeedback error={error} /> : <DemoLoading title="Agente WhatsApp" />;
  return <Agent key={clinicId} settings={settings} />;
}

function initialVariations(settings: Row<"whatsapp_automations">): Variations {
  const saved = settings.message_variations as Variations;
  return { recall: [settings.recall_template], birthday: [settings.birthday_template], holiday: [settings.holiday_template], ...saved };
}

function Agent({ settings }: { settings: Row<"whatsapp_automations"> }) {
  const { clinicId, clinicName, memberRole } = useClinicSession();
  const [instance, setInstance] = useState(settings.instance_name);
  const [savedInstance, setSavedInstance] = useState(settings.instance_name);
  const [connection, setConnection] = useState(settings.connection_status);
  const [nextSend, setNextSend] = useState(settings.next_send_at);
  const [now, setNow] = useState(0);
  const [cooldown, setCooldown] = useState(String(settings.cooldown_minutes ?? cooldownDefault));
  const [minutesSaved, setMinutesSaved] = useState(settings.cooldown_minutes ?? cooldownDefault);
  const [enabled, setEnabled] = useState({ enable_6m_recall: settings.enable_6m_recall, enable_birthday: settings.enable_birthday, enable_holidays: settings.enable_holidays });
  const [variations, setVariations] = useState(() => initialVariations(settings));
  const [dates, setDates] = useState<SpecialDate[]>(settings.special_dates as SpecialDate[]);
  const [campaign, setCampaign] = useState<Campaign>("recall");
  const [holiday, setHoliday] = useState("");
  const [active, setActive] = useState(0);
  const [addingDate, setAddingDate] = useState(false);
  const [custom, setCustom] = useState({ title: "", day: "", month: "" });
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [preview, setPreview] = useState<PreviewItem[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [queueError, setQueueError] = useState("");
  const [processFeedback, setProcessFeedback] = useState({ error: "", notice: "" });
  const [processing, setProcessing] = useState(false);
  const [action, setAction] = useState<"save" | "simulate" | "enqueue" | null>(null);
  const [clipboardMessage, setClipboardMessage] = useState("");
  const editors = useRef<(HTMLTextAreaElement | null)[]>([]);
  const queueRequest = useRef(false);
  const key = campaign === "holiday" && holiday ? "holiday:" + holiday : campaign;
  const messages = variations[key] ?? (key.startsWith("holiday:") ? variations.holiday : [""]);
  const remaining = now && nextSend ? Math.max(0, Math.ceil((Date.parse(nextSend) - now) / 1000)) : 0;
  const clock = Math.floor(remaining / 60) + ":" + String(remaining % 60).padStart(2, "0");
  const selectedTemplate = messages[active] ?? messages[0] ?? "";
  const example = personalize(selectedTemplate, { ...samplePatient, clinica: clinicName });

  const refreshQueue = useCallback(async () => {
    const today = clinicDate();
    const db = createClient();
    const [result, state] = await Promise.all([
      db.from("whatsapp_queue").select("id,patient_name,category,scheduled_for,status,error_message").eq("clinic_id", clinicId)
        .gte("scheduled_for", today + "T00:00:00-03:00").lt("scheduled_for", shiftDate(today, 1) + "T00:00:00-03:00")
        .order("scheduled_for").limit(50),
      db.from("whatsapp_automations").select("connection_status,next_send_at").eq("clinic_id", clinicId).single(),
    ]);
    if (result.error) setQueueError("Não foi possível atualizar a fila.");
    else { setQueue(result.data); setQueueError(""); }
    if (state.data) {
      setConnection(state.data.connection_status);
      setNextSend(state.data.next_send_at);
    }
  }, [clinicId]);

  useEffect(() => {
    void refreshQueue();
    const interval = window.setInterval(() => void refreshQueue(), 20000);
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { window.clearInterval(interval); window.clearInterval(timer); };
  }, [refreshQueue]);

  const processQueue = useCallback(async (manual: boolean) => {
    if (queueRequest.current) return;
    queueRequest.current = true;
    if (manual) {
      setProcessing(true);
      setProcessFeedback({ error: "", notice: "" });
    }
    try {
      if (!manual) {
        const { data, error } = await createClient().from("whatsapp_queue").select("id")
          .eq("clinic_id", clinicId).eq("status", "pending").lte("scheduled_for", new Date().toISOString()).limit(1);
        if (error) throw new Error("Não foi possível verificar os envios pendentes.");
        if (!data.length) return;
      }

      const response = await fetch("/api/whatsapp/process-queue", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Não foi possível processar a fila.");
      await refreshQueue();
      if (manual) {
        const notice = result.sent || result.failed
          ? `Processamento concluído. Enviados: ${result.sent}. Falhas: ${result.failed}.`
          : "Nenhum envio liberado no momento.";
        setProcessFeedback({ notice, error: "" });
      } else {
        setProcessFeedback((current) => current.error ? { ...current, error: "" } : current);
      }
    } catch (error) {
      setProcessFeedback({ error: error instanceof Error ? error.message : "Não foi possível processar a fila.", notice: "" });
    } finally {
      queueRequest.current = false;
      if (manual) setProcessing(false);
    }
  }, [clinicId, refreshQueue]);

  const canProcess = connection === "connected" && !!savedInstance;
  useEffect(() => {
    if (!canProcess) return;
    const timer = window.setInterval(() => {
      if (!nextSend || Date.parse(nextSend) <= Date.now()) void processQueue(false);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [canProcess, nextSend, processQueue]);

  function changeMessages(next: string[]) {
    setVariations((current) => ({ ...current, [key]: next }));
  }

  async function insert(tag: string) {
    const field = editors.current[active];
    const current = messages[active] ?? "";
    const start = field?.selectionStart ?? current.length;
    const end = field?.selectionEnd ?? start;
    const next = current.slice(0, start) + tag + current.slice(end);
    if (next.length > 2000) {
      setClipboardMessage("O texto atingiu o limite de 2.000 caracteres.");
      return;
    }
    const updated = [...messages];
    updated[active] = next;
    changeMessages(updated);
    requestAnimationFrame(() => {
      editors.current[active]?.focus();
      editors.current[active]?.setSelectionRange(start + tag.length, start + tag.length);
    });
    try {
      await navigator.clipboard.writeText(tag);
      setClipboardMessage("Etiqueta inserida e copiada.");
    } catch { setClipboardMessage("Etiqueta inserida."); }
  }

  function addDate() {
    const day = Number(custom.day);
    const month = Number(custom.month);
    const check = new Date(Date.UTC(2024, month - 1, day));
    const date = String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
    if (!custom.title.trim() || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day || dates.some((entry) => entry.day === date)) {
      setError("Informe um título e um dia e mês válidos que ainda não foram cadastrados.");
      return;
    }
    const item = { id: crypto.randomUUID(), title: custom.title.trim(), day: date };
    setDates([...dates, item]);
    setHoliday(item.id);
    setActive(0);
    setCustom({ day: "", month: "", title: "" });
    setAddingDate(false);
    setError("");
  }

  const updateConnection = useCallback((result: { state: string; instance: string }, action: string) => {
    setSavedInstance(result.instance);
    setConnection(result.state === "open" ? "connected" : "disconnected");
    if (action === "connect") setInstance(result.instance);
    void refreshQueue();
  }, [refreshQueue]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const minutes = Number(cooldown);
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 120) {
      setError("Use de 5 a 120 minutos.");
      return;
    }
    setAction("save");
    setError("");
    setNotice("");
    const db = createClient();
    try {
      const cleaned = Object.fromEntries(Object.entries(variations).map(([name, values]) => [name, [...new Set(values.map((value) => plainText(value).trim()).filter(Boolean))]]));
      const result = await db.rpc("save_whatsapp_preferences", { preferences: {
        ...enabled, cooldown_minutes: minutes, message_variations: cleaned, special_dates: dates.map((date) => ({ ...date, title: plainText(date.title) })),
      } });
      if (result.error?.code === "42501") throw new Error("A instância mudou. Atualize a página antes de salvar.");
      if (result.error) throw new Error("Não foi possível salvar as preferências.");
      setMinutesSaved(minutes);
      setNotice("Preferências salvas.");
      setPreview(null);
      void refreshQueue();
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Não foi possível salvar as preferências."); }
    finally { setAction(null); }
  }

  async function enqueue(simulate: boolean) {
    if (!simulate && !window.confirm("Agendar mensagens reais para os pacientes elegíveis com WhatsApp autorizado?")) return;
    setError("");
    setNotice("");
    setAction(simulate ? "simulate" : "enqueue");
    try {
      const response = await fetch("/api/whatsapp/enqueue", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ simulate }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      const rows = result.rows as PreviewItem[];
      setPreview(simulate ? rows : null);
      if (!simulate) {
        setNotice(rows.length ? "Fila agendada. Os envios serão processados no horário da fila." : "Nenhum novo envio elegível para hoje.");
        await refreshQueue();
      }
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Não foi possível preparar a fila."); }
    finally { setAction(null); }
  }

  function categoryLabel(category: string) {
    if (!category.startsWith("holiday:")) return campaignLabels[category as Campaign] ?? category;
    const id = category.slice(8);
    return dates.find((date) => date.id === id)?.title ?? observances.find(([key]) => key === id)?.[1] ?? "Data especial";
  }

  return (
    <div className="space-y-5">
      <div><h1>Agente WhatsApp</h1><p className="mt-1 text-sm text-slate-600">Personalize retornos e mensagens para pacientes que autorizaram o contato.</p></div>
      <OperationFeedback error={error} notice={notice} />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="min-w-0 space-y-4 xl:col-span-7">
          <section className="surface-card space-y-4 rounded-xl p-4 sm:p-5 dark:bg-card">
            <h2 className="font-semibold">Configurações da Instância</h2>
            <label className="form-label">Nome da instância<input className="field" maxLength={100} value={instance} readOnly={memberRole !== "owner" || connection === "connected"} onChange={(event) => setInstance(event.target.value)} /></label>
            <WhatsAppConnection instance={savedInstance} connected={connection === "connected"} draftName={instance}
              template={selectedTemplate} onStatus={updateConnection} />
            <fieldset className="space-y-2 border-t border-card-border pt-3">
              <legend className="pr-2 text-sm font-semibold">Regras de envio</legend>
              {Object.entries(rules).map(([rule, label]) => {
                const id = rule as keyof typeof enabled;
                return <label key={rule} className="flex cursor-pointer items-start gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={enabled[id]} onChange={(event) => setEnabled({ ...enabled, [id]: event.target.checked })} className="mt-0.5 accent-primary" />{label}
                </label>;
              })}
            </fieldset>
          </section>

          <section className="surface-card space-y-4 rounded-xl p-4 sm:p-5 dark:bg-card">
            <h2 className="font-semibold">Variações de mensagens</h2>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Categorias de mensagens">
              {(Object.keys(campaignLabels) as Campaign[]).map((item) => <button key={item} type="button" aria-pressed={campaign === item}
                className={campaign === item ? "button-primary" : "button-secondary"} onClick={() => { setCampaign(item); setActive(0); }}>{campaignLabels[item]}</button>)}
            </div>
            {campaign === "holiday" && <div className="space-y-2">
              <div className="flex flex-wrap items-end gap-2">
                <label className="form-label min-w-40 flex-1">Data comemorativa
                  <CustomSelect aria-label="Data comemorativa" value={holiday} onValueChange={(value) => { setHoliday(value); setActive(0); }}>
                    <SelectOption value="">Mensagem padrão de feriados</SelectOption>
                    {observances.map(([id, title]) => <SelectOption key={id} value={id}>{title}</SelectOption>)}
                    {dates.map(({ id, title, day }) => <SelectOption key={id} value={id}>{title} · {day.split("-").reverse().join("/")}</SelectOption>)}
                  </CustomSelect>
                </label>
                <button type="button" className="button-secondary" disabled={dates.length >= 20} onClick={() => setAddingDate(!addingDate)}><CalendarDays size={16} strokeWidth={1.75} /> Adicionar data personalizada</button>
                {dates.some((item) => item.id === holiday) && <button type="button" className="button-secondary text-red-700" aria-label="Remover data personalizada"
                  onClick={() => { setDates(dates.filter((item) => item.id !== holiday)); setVariations(({ [key]: removed, ...rest }) => { void removed; return rest; }); setHoliday(""); setActive(0); }}><Trash2 size={16} strokeWidth={1.75} /></button>}
              </div>
              {addingDate && <div className="flex flex-wrap items-end gap-2 rounded-lg border border-card-border p-3">
                <label className="form-label grow">Título<input className="field" maxLength={80} value={custom.title} onChange={(event) => setCustom({ ...custom, title: event.target.value })} /></label>
                <label className="form-label w-20">Dia<input className="field" type="number" min={1} max={31} value={custom.day} onChange={(event) => setCustom({ ...custom, day: event.target.value })} /></label>
                <label className="form-label w-20">Mês<input className="field" type="number" min={1} max={12} value={custom.month} onChange={(event) => setCustom({ ...custom, month: event.target.value })} /></label>
                <button type="button" className="button-secondary" onClick={addDate}>Incluir data</button>
              </div>}
            </div>}
            <p className="text-sm text-slate-600">O sistema alterna entre as frases disponíveis a cada envio. O intervalo e a autorização do paciente valem para todas as mensagens.</p>
            {(messages.length ? messages : [""]).map((message, index) => <div key={key + "-" + index} className="flex items-end gap-2">
              <label className="form-label flex-1">Variação {index + 1}
                <textarea className="field resize-y" rows={3} maxLength={2000} ref={(element) => { editors.current[index] = element; }}
                  value={message} onFocus={() => setActive(index)} onChange={(event) => {
                    const updated = [...messages]; updated[index] = event.target.value; changeMessages(updated);
                  }} />
              </label>
              <button type="button" className="button-secondary text-red-700" aria-label={"Excluir variação " + (index + 1)} disabled={!messages.length}
                onClick={() => { changeMessages(messages.filter((_, position) => position !== index)); setActive(0); }}><Trash2 size={16} strokeWidth={1.75} /></button>
            </div>)}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="button-secondary" disabled={messages.length >= maxVariations} onClick={() => { changeMessages([...messages, ""]); setActive(messages.length); }}><Plus size={16} strokeWidth={1.75} /> Adicionar variação</button>
              <button type="button" className="button-secondary" disabled={messages.length > maxVariations - 3 || !messages[active]?.trim()}
                onClick={() => changeMessages([...new Set([...messages, ...generateVariations(messages[active])])])}>
                <Sparkles size={16} strokeWidth={1.75} /> Gerar +3 variações parecidas
              </button>
            </div>
          </section>

          <section className="surface-card space-y-3 rounded-xl p-4 sm:p-5 dark:bg-card">
            <h2 className="font-semibold">Proteção Anti-Spam & Intervalo de Envio</h2>
            <label className="form-label max-w-44">Intervalo em minutos<input className="field" type="number" min={5} max={120} required value={cooldown} onChange={(event) => setCooldown(event.target.value)} /></label>
            <p className="text-sm text-slate-600">O sistema aguarda pelo menos {Number(cooldown) >= 5 ? cooldown : cooldownDefault} minutos entre envios, com uma pequena variação de até 20 segundos no agendamento.</p>
          </section>
          <form onSubmit={save}>
            <button type="submit" className="button-primary" disabled={!!action}>{action === "save" ? "Salvando…" : "Salvar preferências"}</button>
          </form>
        </div>

        <aside className="min-w-0 space-y-4 xl:col-span-5">
          <section className="surface-card space-y-3 rounded-xl p-4 sm:p-5 dark:bg-card">
            <h2 className="flex items-start gap-2 font-semibold"><BookOpen size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-primary" /> Como personalizar suas mensagens automaticamente</h2>
            <p className="text-sm leading-relaxed text-slate-600">Você não precisa escrever o nome de cada paciente. Basta clicar em uma das etiquetas abaixo para inserir no texto. Na hora do envio, o sistema troca automaticamente pelos dados reais do paciente.</p>
            <ul className="space-y-2">
              {messageTags.map(([tag, label, sample]) => <li key={tag} className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <button type="button" className="button-secondary min-h-8 gap-1.5 px-2.5 py-1 font-mono text-xs" onClick={() => void insert("{{" + tag + "}}")}>
                  <Copy size={13} strokeWidth={1.75} aria-hidden="true" />{"{{" + tag + "}}"}
                </button>
                <span>{label}{sample && " · " + sample}</span>
              </li>)}
            </ul>
            {clipboardMessage && <p role="status" className="text-xs text-teal-800">{clipboardMessage}</p>}
          </section>

          <section className="surface-card overflow-hidden rounded-xl dark:bg-card" aria-label="Simulador de WhatsApp">
            <div className="flex items-center gap-2 border-b border-card-border bg-teal-50 px-4 py-3 dark:bg-[#142e32]">
              <MessageCircle size={18} strokeWidth={1.75} className="text-teal-800" />
              <div><h2 className="text-sm font-semibold">Maria Silva</h2><p className="text-xs text-slate-600">Prévia em tempo real · Variação {active + 1}</p></div>
            </div>
            <div className="min-h-28 bg-slate-50 p-4 dark:bg-[#0b1118]">
              {example ? <div className="ml-auto w-fit max-w-full rounded-xl rounded-tr-sm bg-teal-50 px-3 py-2 text-sm text-slate-800 dark:bg-[#142e32]">
                <p className="whitespace-pre-wrap break-words">{example}</p>
                <p className="mt-1 flex items-center justify-end gap-1 text-xs tabular-nums text-slate-600">09:30 <CheckCheck size={14} strokeWidth={1.75} className="text-teal-800" /></p>
              </div> : <p className="text-sm text-slate-600">Escreva uma mensagem para ver a prévia.</p>}
            </div>
          </section>

          <section className="surface-card space-y-3 rounded-xl p-4 sm:p-5 dark:bg-card">
            <h2 className="flex items-center gap-2 font-semibold"><Clock3 size={18} strokeWidth={1.75} className="text-primary" /> Fila de Disparos de Hoje</h2>
            <p className="text-xs text-slate-600">Intervalo salvo de {minutesSaved} min. A simulação usa as preferências salvas e não agenda mensagens.</p>
            {remaining > 0 && <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 tabular-nums">Próximo envio liberado em {clock}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="button-secondary" disabled={!!action} onClick={() => void enqueue(true)}>{action === "simulate" ? "Simulando…" : "Simular fila de hoje"}</button>
              <button type="button" className="button-primary" disabled={!!action || !savedInstance} onClick={() => void enqueue(false)}>{action === "enqueue" ? "Agendando…" : "Agendar envios"}</button>
              <button type="button" className="button-secondary" disabled={!!action || processing || !canProcess} onClick={() => void processQueue(true)}>{processing ? "Processando…" : "Processar fila agora"}</button>
            </div>
            <OperationFeedback error={queueError} />
            <OperationFeedback error={processFeedback.error} notice={processFeedback.notice} />
            {preview && <div className="rounded-lg border border-card-border bg-slate-50 px-3 py-2 dark:bg-[#16202c]">
              <p className="text-xs font-semibold">{preview.length ? "Simulação" : "Nenhum novo envio elegível para hoje."}</p>
              {preview.length > 0 && <ul className="mt-2 max-h-44 overflow-auto text-xs text-slate-700">
                {preview.map((row, index) => <li key={index} className="border-t border-card-border py-1.5 tabular-nums">
                  {scheduleFormat.format(new Date(row.scheduled_for))} · {row.patient_name} · {categoryLabel(row.category)}
                </li>)}
              </ul>}
            </div>}
            {queue.length ? <div className="max-h-64 overflow-auto rounded-lg border border-card-border">
              <table className="data-table">
                <thead><tr><th>Hora</th><th>Paciente</th><th>Status</th></tr></thead>
                <tbody>{queue.map((row) => <tr key={row.id}>
                  <td className="tabular-nums">{timeFormat.format(new Date(row.scheduled_for))}</td>
                  <td>{row.patient_name}<p className="text-xs text-slate-600">{categoryLabel(row.category)}</p></td>
                  <td className={row.status === "failed" ? "text-red-700" : "text-slate-700"}>{queueLabels[row.status]}
                    {row.error_message && <p className="text-xs">{row.error_message}</p>}</td>
                </tr>)}</tbody>
              </table>
            </div> : <p className="text-sm text-slate-600">Nenhum disparo agendado para hoje.</p>}
          </section>
        </aside>
      </div>
    </div>
  );
}
