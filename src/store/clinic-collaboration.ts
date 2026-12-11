import type { ClinicProfile } from "@/lib/clinic-access";
import type { DemoData, Dentist } from "./demo-data";

export type StaffMember = { id: string; name: string; email: string };
export type AssistantInvite = { token: string; used?: boolean };
export type NewMember = { name: string; email: string } & (
  { role: "doctor"; cro: string; commission: number; specialty: string; room: string } | { role: "secretary" | "assistant" }
);
export type RecipientId = `doctor:${string}` | "secretary" | "assistant";
export type ClinicMessage = { id: string; sender: RecipientId | "doctor"; recipient?: RecipientId; text: string; sentAt: string; read?: boolean };
export type ReceptionAlert = { id: string; appointmentId: string; doctorId?: string; sentAt?: string; acknowledged?: boolean };
export type ReceiptMovement = "receipt" | "card" | "lab";

export function uniqueId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function doctorAddress(id: string): RecipientId {
  return `doctor:${id}`;
}

export function doctorLabel({ name, room }: Pick<Dentist, "name" | "room">) {
  return room ? `${name} — ${room}` : name;
}

export function clinicAddress(data: DemoData, profile: ClinicProfile): RecipientId | undefined {
  if (profile.role !== "doctor") return profile.role;
  const doctors = data.dentists.filter(({ inactive }) => !inactive);
  const doctor = doctors.find(({ id }) => id === profile.doctorId) ?? doctors[0];
  return doctor && doctorAddress(doctor.id);
}

export function clinicRecipients(data: DemoData) {
  return [
    ...data.dentists.filter(({ inactive }) => !inactive).map((doctor) => ({ id: doctorAddress(doctor.id), label: doctorLabel(doctor), role: "doctor" as const })),
    ...(data.secretaries?.length ? [{ id: "secretary" as const, label: "Recepção / Secretária", role: "secretary" as const }] : []),
    ...(data.assistants?.length ? [{ id: "assistant" as const, label: "Assistente (Estoque)", role: "assistant" as const }] : []),
  ];
}

export function saveMember(data: DemoData, details: NewMember, memberId?: string): DemoData | string {
  const name = details.name.trim();
  const email = details.email.trim().toLowerCase();
  const activeDoctor = data.dentists.find(({ id, inactive }) => id === memberId && !inactive);
  const staff = [...(data.assistants ?? []), ...(data.secretaries ?? [])];
  if (memberId && !activeDoctor && !staff.some(({ id }) => id === memberId)) return "Membro não encontrado.";
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Informe o nome e um e-mail válido.";
  if (data.dentists.some((dentist) => dentist.id !== memberId && !dentist.inactive && dentist.email?.toLowerCase() === email) ||
      staff.some((member) => member.id !== memberId && member.email.toLowerCase() === email)) return "Este e-mail já pertence à equipe.";
  if (activeDoctor && details.role !== "doctor" && data.dentists.filter(({ inactive }) => !inactive).length === 1) {
    return "Mantenha ao menos um doutor administrador na equipe.";
  }
  const member = { id: memberId ?? uniqueId(), email, name };
  const assistants = (data.assistants ?? []).filter(({ id }) => id !== member.id);
  const secretaries = (data.secretaries ?? []).filter(({ id }) => id !== member.id);
  if (details.role === "doctor") {
    if (!details.cro.trim() || !details.specialty.trim() || !details.room.trim() ||
      !Number.isFinite(details.commission) || details.commission < 0 || details.commission > 100) {
      return "Informe o CRO, a especialidade, o consultório e a comissão entre 0% e 100%.";
    }
    const doctor = { ...member, cro: details.cro.trim(), specialty: details.specialty.trim(), room: details.room.trim(), commission: details.commission };
    const dentists = data.dentists.some(({ id }) => id === member.id)
      ? data.dentists.map((current) => current.id === member.id ? doctor : current)
      : [...data.dentists, doctor];
    return { ...data, dentists, assistants, secretaries };
  }
  return {
    ...data,
    dentists: data.dentists.map((doctor) => doctor.id === member.id ? { ...doctor, inactive: true } : doctor),
    assistants: details.role === "assistant" ? [...assistants, member] : assistants,
    secretaries: details.role === "secretary" ? [...secretaries, member] : secretaries,
  };
}

export function removeMember(data: DemoData, id: string): DemoData | string {
  const doctors = data.dentists.filter(({ inactive }) => !inactive);
  if (doctors.length === 1 && doctors[0].id === id) return "Mantenha ao menos um doutor administrador na equipe.";
  return {
    ...data,
    assistants: data.assistants?.filter((assistant) => assistant.id !== id),
    secretaries: data.secretaries?.filter((secretary) => secretary.id !== id),
    dentists: data.dentists.map((dentist) => dentist.id === id ? { ...dentist, inactive: true } : dentist),
  };
}

export function redeemInvite(data: DemoData, token: string, details: Pick<StaffMember, "name" | "email">): DemoData | string {
  if (!data.assistantInvite || data.assistantInvite.token !== token || data.assistantInvite.used) return "Este convite está indisponível neste navegador.";
  const updated = saveMember(data, { ...details, role: "assistant" });
  return typeof updated === "string" ? updated : { ...updated, assistantInvite: { ...data.assistantInvite, used: true } };
}

export function addMessage(data: DemoData, profile: ClinicProfile, recipient: RecipientId, value: string): DemoData | string {
  const sender = clinicAddress(data, profile);
  if (!sender || sender === recipient || !clinicRecipients(data).some(({ id }) => id === recipient)) return "Selecione um destinatário da equipe.";
  const text = value.trim();
  if (!text || text.length > 500) return "Escreva uma mensagem de até 500 caracteres.";
  const message = { id: uniqueId(), sender, recipient, text, sentAt: new Date().toISOString() };
  return { ...data, clinicMessages: [...(data.clinicMessages ?? []), message] };
}

export function markMessagesRead(data: DemoData, profile: ClinicProfile, contact: RecipientId): DemoData {
  const reader = clinicAddress(data, profile);
  if (!reader) return data;
  const messages = data.clinicMessages ?? [];
  const unread = (message: ClinicMessage) => message.recipient === reader && message.sender === contact && !message.read;
  if (!messages.some(unread)) return data;
  return { ...data, clinicMessages: messages.map((message) => unread(message) ? { ...message, read: true } : message) };
}
