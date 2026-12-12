"use client";

import { CustomSelect, SelectOption } from "@/components/ui/CustomSelect";
import { Bell, MessageSquare, Send, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { canEditAgenda, type ClinicProfile } from "@/lib/clinic-access";
import { clinicDate } from "@/lib/demo-format";
import { clinicAddress, clinicRecipients, doctorAddress, type RecipientId } from "@/store/clinic-collaboration";
import { useClinicSession } from "@/store/clinic-profile";
import { useOdontoBrain } from "@/store/odontobrain-context";

const quickReplies = ["Pode liberar o próximo", "Solicitar apoio na sala"];
const messageTime = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

function playChime(context: AudioContext, delay = 0) {
  if (context.state !== "running") return;
  const oscillator = context.createOscillator();
  const volume = context.createGain();
  const start = context.currentTime + delay;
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

export function ClinicCommunications({ profile }: { profile: ClinicProfile }) {
  const { data, sendClinicMessage, readClinicMessages, resolveAlert, sendReceptionAlert } = useOdontoBrain();
  const editable = canEditAgenda(useClinicSession());
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [alertError, setAlertError] = useState("");
  const [sound, setSound] = useState(false);
  const [sending, setSending] = useState(false);
  const [contactId, setContactId] = useState<RecipientId>();
  const [appointmentId, setAppointmentId] = useState("");
  const [notice, setNotice] = useState("");
  const panelEnd = useRef<HTMLDivElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const incoming = useRef<Set<string> | null>(null);
  const heard = useRef(new Set<string>());
  const address = data && clinicAddress(profile);
  const recipients = data ? clinicRecipients(data) : [];
  const ownLabel = recipients.find(({ id }) => id === address)?.label;
  const contacts = recipients.filter(({ id }) => id !== address);
  const contact = contacts.find(({ id }) => id === contactId) ?? contacts.find(({ role }) => role === "secretary") ?? contacts[0];
  const channel = contact?.id;
  const messages = data?.clinicMessages;
  const thread = messages?.filter(({ sender, recipient }) => (sender === address && recipient === channel) || (sender === channel && recipient === address)) ?? [];
  const inbox = messages?.filter(({ recipient, read }) => recipient && recipient === address && !read) ?? [];
  const unreadInThread = inbox.filter(({ sender }) => sender === channel).length;
  const alerts = data?.receptionAlerts;
  const appointments = data?.appointments;
  const today = clinicDate();
  const arrivals = appointments?.filter(({ date, status }) => date === today && ["scheduled", "confirmed", "waiting"].includes(status)) ?? [];
  const pendingAlerts = useMemo(() => alerts?.filter((alert) => {
    const appointment = appointments?.find(({ id }) => id === alert.appointmentId);
    return !alert.acknowledged && appointment?.status === "waiting" && appointment.date === today &&
      address === doctorAddress(alert.doctorId ?? appointment.dentistId);
  }) ?? [], [address, alerts, appointments, today]);

  useEffect(() => {
    if (open && channel && unreadInThread) void readClinicMessages(channel);
  }, [open, channel, unreadInThread, readClinicMessages]);

  useEffect(() => {
    if (open) panelEnd.current?.scrollIntoView({ block: "nearest" });
  }, [open, channel, messages]);

  useEffect(() => {
    if (sound && audio.current && pendingAlerts.some(({ id }) => !heard.current.has(id))) playChime(audio.current);
    heard.current = new Set(pendingAlerts.map(({ id }) => id));
  }, [pendingAlerts, sound]);

  useEffect(() => {
    if (!address || !data) return;
    const next = new Set((messages ?? []).filter(({ recipient }) => recipient === address).map(({ id }) => id));
    const previous = incoming.current;
    incoming.current = next;
    const context = audio.current;
    if (!previous || !sound || !context) return;
    [...next].filter((id) => !previous.has(id)).forEach((_, index) => playChime(context, index * 0.42));
  }, [address, data, messages, sound]);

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
    if (!channel || sending || !value.trim()) return;
    setNotice("");
    setSending(true);
    const result = await sendClinicMessage(channel, value);
    setSending(false);
    setError(result ?? "");
    if (!result && clear) setDraft("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(draft, true);
  }

  async function alertReception(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!contact || !contact.id.startsWith("doctor:") || !appointmentId || sending) return;
    setSending(true);
    const result = await sendReceptionAlert(appointmentId, contact.id.slice(7));
    setSending(false);
    setError(result ?? "");
    setNotice(result ? "" : `Aviso enviado para ${contact.label}.`);
  }

  return (
    <>
      {pendingAlerts.length > 0 && (
        <section aria-label="Alertas da recepção" aria-live="polite" className="fixed top-4 right-3 z-40 grid max-h-[50dvh] w-[min(23rem,calc(100%-1.5rem))] gap-2 overflow-y-auto sm:right-5 print:hidden">
          {pendingAlerts.map((alert) => {
            const appointment = data?.appointments.find(({ id }) => id === alert.appointmentId);
            if (!appointment || appointment.status !== "waiting") return null;
            const patient = data?.patients.find(({ id }) => id === appointment.patientId)?.name ?? data?.agendaPatientNames?.[appointment.patientId];
            const procedure = data?.procedures.find(({ id }) => id === appointment.procedureId)?.name ?? appointment.procedureName;
            return (
              <div key={alert.id} className="surface-card rounded-lg border-l-4 border-l-primary p-4 shadow-md">
                <div className="flex items-start gap-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-800"><Bell size={16} strokeWidth={1.75} aria-hidden="true" /></span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-teal-800">Paciente chegou na recepção</p>
                    <p className="mt-0.5 text-sm font-semibold">Paciente {patient ?? ""} está na recepção aguardando atendimento.</p>
                    <p className="mt-1 text-xs text-slate-600 tabular-nums">{alert.sentAt ? `Aviso às ${messageTime.format(new Date(alert.sentAt))} · ` : ""}Consulta às {appointment.time}{procedure ? ` · ${procedure}` : ""}</p>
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
              <h2 className="text-sm font-semibold">Comunicação Interna</h2>
              <div className="flex gap-1">
                <button type="button" aria-label={sound ? "Desativar som das mensagens" : "Ativar som das mensagens"} aria-pressed={sound} className="rounded-md p-1.5 text-teal-800 hover:bg-teal-50" onClick={() => void toggleSound()}>
                  {sound ? <Volume2 size={17} strokeWidth={1.75} /> : <VolumeX size={17} strokeWidth={1.75} />}
                </button>
                <button type="button" aria-label="Fechar comunicação" className="rounded-md p-1.5 hover:bg-slate-100" onClick={() => setOpen(false)}><X size={18} strokeWidth={1.75} /></button>
              </div>
            </div>
            <label className="form-label border-b border-card-border px-3 py-2">Para:
              <CustomSelect className="" value={channel ?? ""} onValueChange={(value) => {
                setContactId(value as RecipientId);
                setDraft("");
                setError("");
                setNotice("");
              }}>
                {contacts.map(({ id, label }) => {
                  const count = inbox.filter(({ sender }) => sender === id).length;
                  return <SelectOption key={id} value={id}>{label}{count > 0 ? ` (${count} ${count === 1 ? "não lida" : "não lidas"})` : ""}</SelectOption>;
                })}
              </CustomSelect>
            </label>
            <div role="log" aria-label="Mensagens da conversa" className="min-h-15 flex-1 space-y-2.5 overflow-y-auto bg-slate-50/70 p-3">
              {!thread.length && <p className="text-sm text-slate-600">Nenhuma mensagem nesta conversa.</p>}
              {thread.map((message) => (
                <div key={message.id} className={`flex ${message.sender === address ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[88%] rounded-lg border border-card-border px-2.5 py-1.5 ${message.sender === address ? "bg-teal-50" : "bg-white"}`}>
                    <p className="mb-0.5 flex items-center gap-2 text-[11px] font-medium text-slate-600">{message.sender === address ? ownLabel : contact?.label} <time className="tabular-nums" dateTime={message.sentAt}>{messageTime.format(new Date(message.sentAt))}</time></p>
                    <p className="text-sm break-words whitespace-pre-wrap">{message.text}</p>
                  </div>
                </div>
              ))}
              <div ref={panelEnd} />
            </div>
            <div className="space-y-2 border-t border-card-border p-3">
              {editable && profile.role === "secretary" && contact?.role === "doctor" && (
                <form className="grid gap-1.5 border-b border-card-border pb-2" onSubmit={alertReception}>
                  <label className="form-label text-xs">Paciente na recepção
                    <CustomSelect className="" required value={appointmentId} onValueChange={(value) => setAppointmentId(value)}>
                      <SelectOption value="">Selecione uma consulta de hoje</SelectOption>
                      {arrivals.map(({ id, patientId, time }) => <SelectOption key={id} value={id}>{time} · {data?.patients.find((patient) => patient.id === patientId)?.name ?? data?.agendaPatientNames?.[patientId]}</SelectOption>)}
                    </CustomSelect>
                  </label>
                  <button type="submit" className="button-secondary min-h-8 justify-self-start text-xs disabled:opacity-50" disabled={sending || !appointmentId}>
                    <Bell size={15} strokeWidth={1.75} /> Paciente chegou na recepção
                  </button>
                </form>
              )}
              <div className="flex flex-wrap gap-1.5" aria-label="Mensagens rápidas">
                {quickReplies.map((reply) => <button type="button" key={reply} disabled={sending} className="rounded-full border border-card-border px-2 py-1 text-[11px] font-medium text-teal-900 hover:bg-teal-50 disabled:opacity-50" onClick={() => void send(reply)}>{reply}</button>)}
              </div>
              <form onSubmit={submit} className="flex items-center gap-1.5">
                <input aria-label="Mensagem interna" className="field" placeholder="Escreva uma mensagem" value={draft} maxLength={500} onChange={(event) => setDraft(event.target.value)} />
                <button type="submit" aria-label="Enviar mensagem" disabled={sending || !draft.trim()} className="button-primary min-h-9 px-2.5 py-1 disabled:opacity-50"><Send size={16} strokeWidth={1.75} /></button>
              </form>
              {error && <p role="alert" className="text-xs text-red-800">{error}</p>}
              {notice && <p role="status" className="text-xs text-teal-800">{notice}</p>}
            </div>
          </section>
        )}
        <button type="button" aria-controls={open ? "clinic-chat" : undefined} aria-expanded={open} onClick={() => setOpen(!open)}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-teal-800 bg-sidebar px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sidebar-hover">
          <MessageSquare size={17} strokeWidth={1.75} aria-hidden="true" className="text-teal-300" /> Comunicação Interna
          {inbox.length > 0 && <span aria-label={`${inbox.length} não lidas`} className="rounded-full bg-teal-200 px-1.5 py-0.5 text-sidebar tabular-nums">{inbox.length}</span>}
        </button>
      </div>
    </>
  );
}
