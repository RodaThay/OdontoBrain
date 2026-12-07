import type { ClinicRole } from "@/lib/clinic-access";
import type { DemoData } from "./demo-data";

export type AssistantMember = { id: string; name: string; email: string };
export type AssistantInvite = { token: string; used?: boolean };
export type NewMember = { name: string; email: string } & (
  { role: "doctor"; cro: string; commission: number } | { role: "assistant" }
);
export type ClinicMessage = { id: string; sender: ClinicRole; text: string; sentAt: string; read?: boolean };
export type ReceptionAlert = { id: string; appointmentId: string; acknowledged?: boolean };
export type ReceiptMovement = "receipt" | "card" | "lab";

export function uniqueId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function addMember(data: DemoData, details: NewMember): DemoData | string {
  const name = details.name.trim();
  const email = details.email.trim().toLowerCase();
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Informe o nome e um e-mail válido.";
  if (data.dentists.some((dentist) => !dentist.inactive && dentist.email?.toLowerCase() === email) ||
      data.assistants?.some((assistant) => assistant.email.toLowerCase() === email)) return "Este e-mail já pertence à equipe.";
  const member = { id: uniqueId(), email, name };
  if (details.role === "assistant") return { ...data, assistants: [...(data.assistants ?? []), member] };
  if (!details.cro.trim() || !Number.isFinite(details.commission) || details.commission < 0 || details.commission > 100) {
    return "Informe o CRO e uma comissão entre 0% e 100%.";
  }
  return { ...data, dentists: [...data.dentists, { ...member, cro: details.cro.trim(), commission: details.commission }] };
}

export function removeMember(data: DemoData, id: string): DemoData {
  return {
    ...data,
    assistants: data.assistants?.filter((assistant) => assistant.id !== id),
    dentists: data.dentists.map((dentist) => dentist.id === id ? { ...dentist, inactive: true } : dentist),
  };
}

export function redeemInvite(data: DemoData, token: string, details: Pick<AssistantMember, "name" | "email">): DemoData | string {
  if (!data.assistantInvite || data.assistantInvite.token !== token || data.assistantInvite.used) return "Este convite está indisponível neste navegador.";
  const updated = addMember(data, { ...details, role: "assistant" });
  return typeof updated === "string" ? updated : { ...updated, assistantInvite: { ...data.assistantInvite, used: true } };
}

export function addMessage(data: DemoData, sender: ClinicRole, value: string): DemoData | string {
  const text = value.trim();
  if (!text || text.length > 500) return "Escreva uma mensagem de até 500 caracteres.";
  const message = { id: uniqueId(), sender, text, sentAt: new Date().toISOString() };
  return { ...data, clinicMessages: [...(data.clinicMessages ?? []), message] };
}

export function markMessagesRead(data: DemoData, reader: ClinicRole): DemoData {
  const messages = data.clinicMessages ?? [];
  if (!messages.some((message) => message.sender !== reader && !message.read)) return data;
  return { ...data, clinicMessages: messages.map((message) => message.sender === reader || message.read ? message : { ...message, read: true }) };
}
