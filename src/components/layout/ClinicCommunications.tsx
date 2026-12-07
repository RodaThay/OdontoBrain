"use client";

import { Bell, MessageSquare, Send, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { roleNames, type ClinicRole } from "@/lib/clinic-access";
import { useOdontoBrain } from "@/store/odontobrain-context";

const quickReplies = ["Paciente na recepção", "Pode liberar o próximo", "Solicitar apoio na sala"];
const messageTime = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

function playChime(context: AudioContext) {
  if (context.state !== "running") return;
  const oscillator = context.createOscillator();
  const volume = context.createGain();
  const start = context.currentTime;
  oscillator.frequency.setValueAtTime(660, start);
  oscillator.frequency.setValueAtTime(880, start + 0.12);
  volume.gain.setValueAtTime(0.001, start);
  volume.gain.exponentialRampToValueAtTime(0.06, start + 0.035);
  volume.gain.exponentialRampToValueAtTime(0.001, start + 0.37);
  oscillator.connect(volume);
  volume.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + 0.39);
}

export function ClinicCommunications({ role }: { role: ClinicRole }) {
  const { data, sendClinicMessage, readClinicMessages, resolveAlert } = useOdontoBrain();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [alertError, setAlertError] = useState("");
  const [sound, setSound] = useState(false);
  const [sending, setSending] = useState(false);
  const panelEnd = useRef<HTMLDivElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const heard = useRef(new Set<string>());
  const messages = data?.clinicMessages;
  const unread = messages?.filter((message) => message.sender !== role && !message.read).length ?? 0;
  const alerts = role === "doctor" ? data?.receptionAlerts : undefined;

  useEffect(() => {
    if (open && unread) void readClinicMessages();
  }, [open, unread, readClinicMessages]);

  useEffect(() => {
    if (open) panelEnd.current?.scrollIntoView({ block: "nearest" });
  }, [open, messages]);

  useEffect(() => {
    const current = alerts?.filter((alert) => !alert.acknowledged) ?? [];
    if (sound && audio.current && current.some(({ id }) => !heard.current.has(id))) playChime(audio.current);
    heard.current = new Set(current.map(({ id }) => id));
  }, [alerts, sound]);

  useEffect(() => () => { void audio.current?.close().catch(() => undefined); }, []);

  async function toggleSound() {
    if (sound) {
      setSound(false);
      return;
    }
    try {
      audio.current ??= new AudioContext();
      await audio.current.resume();
      setSound(true);
      playChime(audio.current);
    } catch {
      setSound(false);
    }
  }

  async function send(value: string, clear = false) {
    if (sending || !value.trim()) return;
    setSending(true);
    const result = await sendClinicMessage(value);
    setSending(false);
    setError(result ?? "");
    if (!result && clear) setDraft("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(draft, true);
  }

  const pendingAlerts = alerts?.filter((alert) => !alert.acknowledged) ?? [];
  return (
    <>
      {pendingAlerts.length > 0 && (
        <section aria-label="Alertas da recepção" aria-live="polite" className="fixed top-4 right-3 z-40 grid max-h-[50dvh] w-[min(23rem,calc(100%-1.5rem))] gap-2 overflow-y-auto sm:right-5 print:hidden">
          {pendingAlerts.map((alert) => {
            const appointment = data?.appointments.find(({ id }) => id === alert.appointmentId);
            if (!appointment || appointment.status !== "waiting") return null;
            const patient = data?.patients.find(({ id }) => id === appointment.patientId);
            const procedure = data?.procedures.find(({ id }) => id === appointment.procedureId)?.name ?? appointment.procedureName;
            return (
              <div key={alert.id} className="surface-card rounded-lg border-l-4 border-l-primary p-4 shadow-md">
                <div className="flex items-start gap-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-800"><Bell size={16} strokeWidth={1.75} aria-hidden="true" /></span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-teal-800">Paciente na recepção</p>
                    <p className="mt-0.5 text-sm font-semibold">Paciente {patient?.name ?? ""} está na recepção aguardando atendimento.</p>
                    <p className="mt-1 text-xs text-slate-600 tabular-nums">{appointment.time}{procedure ? ` · ${procedure}` : ""}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button type="button" className="button-primary min-h-8 px-2.5 py-1.5 text-xs" onClick={async () => setAlertError(await resolveAlert(alert.id, true) ?? "")}>Iniciar atendimento</button>
                  <button type="button" className="button-secondary min-h-8 px-2.5 py-1.5 text-xs" onClick={async () => setAlertError(await resolveAlert(alert.id, false) ?? "")}>Ciente</button>
                </div>
              </div>
            );
          })}
          {alertError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-800">{alertError}</p>}
        </section>
      )}
      <div className="fixed right-3 bottom-4 z-30 flex max-w-[calc(100%-1.5rem)] flex-col items-end gap-2 sm:right-5 sm:bottom-5 print:hidden">
        {open && (
          <section id="clinic-chat" aria-label="Painel de comunicação interna" className="surface-card flex max-h-[min(37rem,65dvh)] w-[min(23rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-lg shadow-lg">
            <div className="flex items-start justify-between gap-3 border-b border-card-border px-3.5 py-3">
              <div><h2 className="text-sm font-semibold">Comunicação Interna</h2><p className="mt-0.5 text-xs text-slate-600">Conversando com {role === "doctor" ? "a recepção" : "o consultório"}</p></div>
              <div className="flex gap-1">
                {role === "doctor" && (
                  <button type="button" aria-label={sound ? "Desativar som da recepção" : "Ativar som da recepção"} aria-pressed={sound} className="rounded-md p-1.5 text-teal-800 hover:bg-teal-50" onClick={() => void toggleSound()}>
                    {sound ? <Volume2 size={17} strokeWidth={1.75} /> : <VolumeX size={17} strokeWidth={1.75} />}
                  </button>
                )}
                <button type="button" aria-label="Fechar comunicação" className="rounded-md p-1.5 hover:bg-slate-100" onClick={() => setOpen(false)}><X size={18} strokeWidth={1.75} /></button>
              </div>
            </div>
            <div role="log" aria-label="Mensagens da clínica" className="min-h-25 flex-1 space-y-2.5 overflow-y-auto bg-slate-50/70 p-3">
              {!(messages?.length) && <p className="p-2 text-sm text-slate-600">Nenhuma mensagem. Use um atalho ou escreva para a equipe.</p>}
              {messages?.map((message) => (
                <div key={message.id} className={`flex ${message.sender === role ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[88%] rounded-lg border border-card-border px-2.5 py-1.5 ${message.sender === role ? "bg-teal-50" : "bg-white"}`}>
                    <p className="mb-0.5 flex items-center gap-2 text-[11px] font-medium text-slate-600">{roleNames[message.sender]} <time className="tabular-nums" dateTime={message.sentAt}>{messageTime.format(new Date(message.sentAt))}</time></p>
                    <p className="text-sm break-words whitespace-pre-wrap">{message.text}</p>
                  </div>
                </div>
              ))}
              <div ref={panelEnd} />
            </div>
            <div className="space-y-2 border-t border-card-border p-3">
              <div className="flex flex-wrap gap-1.5" aria-label="Mensagens rápidas">
                {quickReplies.map((reply) => <button type="button" key={reply} disabled={sending} className="rounded-full border border-card-border px-2 py-1 text-[11px] font-medium text-teal-900 hover:bg-teal-50 disabled:opacity-50" onClick={() => void send(reply)}>{reply}</button>)}
              </div>
              <form onSubmit={submit} className="flex items-center gap-1.5">
                <input aria-label="Mensagem interna" className="field" placeholder="Escreva uma mensagem" value={draft} maxLength={500} onChange={(event) => setDraft(event.target.value)} />
                <button type="submit" aria-label="Enviar mensagem" disabled={sending || !draft.trim()} className="button-primary min-h-9 px-2.5 py-1 disabled:opacity-50"><Send size={16} strokeWidth={1.75} /></button>
              </form>
              {error && <p role="alert" className="text-xs text-red-800">{error}</p>}
            </div>
          </section>
        )}
        <button type="button" aria-controls={open ? "clinic-chat" : undefined} aria-expanded={open} onClick={() => setOpen(!open)}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-teal-800 bg-sidebar px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sidebar-hover">
          <MessageSquare size={17} strokeWidth={1.75} aria-hidden="true" className="text-teal-300" /> Comunicação Interna
          {unread > 0 && <span aria-label={`${unread} não lidas`} className="rounded-full bg-teal-200 px-1.5 py-0.5 text-sidebar tabular-nums">{unread}</span>}
        </button>
      </div>
    </>
  );
}
