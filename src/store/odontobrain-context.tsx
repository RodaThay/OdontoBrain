"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { clinicDate, timeInMinutes } from "@/lib/demo-format";
import { installmentDueDate, newPanoramicPlan, quoteTotal } from "@/lib/quotes";
import type { DocumentDraft } from "@/lib/signatures";
import { rateLabels, type FixedCost, type PricingParameter } from "@/lib/calculations/pricing";
import { createDemoData, type Appointment, type AppointmentStatus, type CashEntry, type DemoData, type FinancialEntry, type LabStatus, type Procedure, type Quote } from "./demo-data";
import { migrateDemoData } from "./migrate-quotes";
import { addMessage, clinicAddress, markMessagesRead, redeemInvite, removeMember, saveMember, uniqueId, type NewMember, type ReceiptMovement, type RecipientId } from "./clinic-collaboration";
import { getClinicProfile, getClinicRole } from "./clinic-profile";
import { editStockMovementDate, registerStockMovement, saveStockItem, type StockItemInput, type StockMovementInput } from "./inventory";
import { addCash, addGuide, addLabJob, changeLabStatus, editSettings, reconcileGuide, removeProcedure, saveFixedCost, saveProcedure, settle, storeDocumentDraft, type ClinicSettings, type GuideDetails, type Payment } from "./operations";

const STORAGE_KEY = "odontobrain-demo-v1";
const listeners = new Set<() => void>();
let snapshot: DemoData | undefined;
let storedSnapshot: string | null | undefined;

function readLatestSnapshot(): DemoData {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored !== storedSnapshot) {
      const parsed = stored ? JSON.parse(stored) : null;
      snapshot = parsed ? migrateDemoData(parsed) : createDemoData();
      storedSnapshot = stored;
    }
  } catch {
    // Keep the current snapshot if browser storage cannot be read.
  }
  return snapshot ??= createDemoData();
}

function getSnapshot(): DemoData {
  return snapshot ?? readLatestSnapshot();
}

function syncBrowserTabs(event: StorageEvent) {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  const previous = snapshot;
  if (readLatestSnapshot() !== previous) listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    window.addEventListener("storage", syncBrowserTabs);
    try {
      if (localStorage.getItem(STORAGE_KEY) === null) {
        const serialized = JSON.stringify(getSnapshot());
        localStorage.setItem(STORAGE_KEY, serialized);
        storedSnapshot = serialized;
      }
    } catch {
      // An in-memory snapshot is still available.
    }
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage", syncBrowserTabs);
  };
}

function saveDemoData(data: DemoData): boolean {
  try {
    const serialized = JSON.stringify(data);
    localStorage.setItem(STORAGE_KEY, serialized);
    storedSnapshot = serialized;
  } catch {
    return false;
  }
  snapshot = data;
  listeners.forEach((listener) => listener());
  return true;
}

function getServerSnapshot() {
  return null;
}

export function resetDemoData() {
  return commitOperation(() => createDemoData(), true);
}

function updateStatus(data: DemoData, id: string, status: AppointmentStatus, destination?: string): DemoData | string {
  const appointment = data.appointments.find((item) => item.id === id);
  if (!appointment || (appointment.status === status && !destination)) return data;

  if ((appointment.status === "canceled" || appointment.status === "noShow") && status !== "canceled" && status !== "noShow" && hasSchedulingConflict(appointment, data.appointments)) {
    return "Já existe uma consulta nesse horário para a cadeira, o profissional ou o paciente.";
  }

  const appointments = data.appointments.map((item) => item.id === id ? { ...item, status } : item);
  const otherAlerts = (data.receptionAlerts ?? []).filter((alert) => alert.appointmentId !== id);
  const doctorId = destination ?? appointment.dentistId;
  const receptionAlerts = status === "waiting"
    ? [...otherAlerts, { id: uniqueId(), appointmentId: id, doctorId, sentAt: new Date().toISOString() }]
    : otherAlerts;
  return { ...data, appointments, receptionAlerts };
}

function updateAppointmentStatus(id: string, status: AppointmentStatus) {
  return commitOperation((data) => updateStatus(data, id, status), "reception");
}

function sendReceptionAlert(appointmentId: string, doctorId: string) {
  return commitOperation((data) => {
    const appointment = data.appointments.find(({ id }) => id === appointmentId);
    if (!appointment || appointment.date !== clinicDate() || !["scheduled", "confirmed", "waiting"].includes(appointment.status)) {
      return "Selecione uma consulta de hoje que esteja aguardando atendimento.";
    }
    if (!data.dentists.some(({ id, inactive }) => id === doctorId && !inactive)) return "Selecione um doutor ativo.";
    return updateStatus(data, appointmentId, "waiting", doctorId);
  }, "reception");
}

function resolveAlert(id: string, start: boolean) {
  return commitOperation((data) => {
    const alert = data.receptionAlerts?.find((item) => item.id === id);
    const appointment = data.appointments.find(({ id }) => id === alert?.appointmentId);
    if (!alert || !appointment || appointment.status !== "waiting") return data;
    if (clinicAddress(data, getClinicProfile()) !== `doctor:${alert.doctorId ?? appointment.dentistId}`) return "Este aviso pertence a outro profissional.";
    if (start) return updateStatus(data, alert.appointmentId, "inProgress");
    return { ...data, receptionAlerts: data.receptionAlerts?.map((item) => item.id === id ? { ...item, acknowledged: true } : item) };
  }, true);
}

type NewAppointment = Omit<Appointment, "id" | "status">;

function hasSchedulingConflict(candidate: NewAppointment & { id?: string }, appointments: Appointment[]) {
  const start = timeInMinutes(candidate.time);
  const end = start + candidate.duration;

  return appointments.some((item) => {
    if (candidate.id === item.id || item.date !== candidate.date || item.status === "canceled" || item.status === "noShow") return false;
    if (item.chair !== candidate.chair && item.dentistId !== candidate.dentistId && item.patientId !== candidate.patientId) return false;
    const itemStart = timeInMinutes(item.time);
    return start < itemStart + item.duration && itemStart < end;
  });
}

function addAppointment(candidate: NewAppointment) {
  return commitOperation((data) => {
    const procedure = data.procedures.find(({ id }) => id === candidate.procedureId);
    if (!procedure) return "Selecione um procedimento cadastrado na Precificação.";
    if (!data.dentists.some(({ id, inactive }) => id === candidate.dentistId && !inactive)) return "Selecione um dentista ativo.";
    if (hasSchedulingConflict(candidate, data.appointments)) {
      return "Já existe uma consulta nesse horário para a cadeira, o profissional ou o paciente.";
    }
    if (timeInMinutes(candidate.time) + candidate.duration > 24 * 60) {
      return "Escolha um horário e uma duração que terminem no mesmo dia.";
    }
    const appointment: Appointment = { ...candidate, id: uniqueId(), status: "scheduled", procedureName: procedure.name };
    return { ...data, appointments: [...data.appointments, appointment] };
  }, "reception");
}

const quoteStorageError = "Não foi possível salvar no navegador. Verifique o espaço disponível e tente usar uma radiografia menor.";
const doctorOnly = "Esta ação está disponível no modo Doutor(a).";

type NewQuote = Pick<Quote, "patientId" | "dentistId" | "followUp">;
export type QuoteDraft = Pick<Quote, "items" | "panoramic" | "followUp" | "status" | "signatures">;
type QuoteResult = { quote: Quote; error?: never } | { quote?: never; error: string };

function createQuote(details: NewQuote): QuoteResult {
  const data = readLatestSnapshot();
  if (!data.patients.some(({ id }) => id === details.patientId) || !data.dentists.some(({ id, inactive }) => id === details.dentistId && !inactive)) {
    return { error: "Selecione o paciente e o responsável pelo orçamento." };
  }
  const nextNumber = Math.max(1023, ...data.quotes.map(({ id }) => Number(id.slice(3)) || 0)) + 1;
  const quote: Quote = {
    ...details,
    id: `OB-${nextNumber}`,
    status: "presentation",
    items: [],
    panoramic: newPanoramicPlan(),
  };
  return saveDemoData({ ...data, quotes: [...data.quotes, quote] }) ? { quote } : { error: quoteStorageError };
}

function saveQuote(id: string, draft: QuoteDraft): QuoteResult {
  const data = readLatestSnapshot();
  const current = data.quotes.find((quote) => quote.id === id);
  if (!current) return { error: "Orçamento não encontrado." };

  const approved = current.status === "approved";
  const quote: Quote = {
    ...current,
    items: approved ? current.items.map((item) => {
      const edited = draft.items.find(({ id }) => id === item.id);
      return edited ? { ...item, done: edited.done } : item;
    }) : draft.items,
    status: approved || draft.status === "approved" ? current.status : draft.status,
    followUp: draft.followUp,
    panoramic: draft.panoramic,
    signatures: draft.signatures,
  };
  const quotes = data.quotes.map((item) => item.id === id ? quote : item);
  return saveDemoData({ ...data, quotes }) ? { quote } : { error: quoteStorageError };
}

function approveQuote(id: string, draft: QuoteDraft, count: number, firstDueOn: string): QuoteResult {
  const data = readLatestSnapshot();
  const current = data.quotes.find((quote) => quote.id === id);
  if (!current) return { error: "Orçamento não encontrado." };
  if (current.status === "approved") return { quote: current };
  if (draft.status === "lost") return { error: "Mude o estágio do orçamento para continuar." };

  const totalCents = Math.round(quoteTotal(draft) * 100);
  if (!Number.isSafeInteger(totalCents) || totalCents < 1 || draft.items.some((item) => !item.procedure.trim() || !Number.isFinite(item.amount) || item.amount < 0)) {
    return { error: "Preencha o procedimento de todas as fases e informe um total maior que zero." };
  }

  const today = clinicDate();
  if (!Number.isInteger(count) || count < 1 || count > 24 || count > totalCents) {
    return { error: "Informe de 1 a 24 parcelas com valor de pelo menos R$ 0,01." };
  }
  const dueDate = new Date(firstDueOn);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(firstDueOn) || Number.isNaN(dueDate.valueOf()) || dueDate.toISOString().slice(0, 10) !== firstDueOn || firstDueOn < today) {
    return { error: "Informe um primeiro vencimento válido, a partir de hoje." };
  }

  const cents = Math.floor(totalCents / count);
  const remainder = totalCents % count;
  const installments: FinancialEntry[] = Array.from({ length: count }, (_, index) => ({
    id: `${id}-${index + 1}`,
    quoteId: id,
    patientId: current.patientId,
    dentistId: current.dentistId,
    description: `Orçamento ${id} · Parcela ${index + 1}/${count}`,
    installmentNumber: index + 1,
    installmentCount: count,
    amount: (cents + (index < remainder ? 1 : 0)) / 100,
    billedOn: today,
    dueOn: installmentDueDate(firstDueOn, index),
    status: "open",
  }));
  const quote: Quote = { ...current, ...draft, status: "approved" };
  const quotes = data.quotes.map((item) => item.id === id ? quote : item);
  const financialEntries = [...data.financialEntries, ...installments];
  return saveDemoData({ ...data, quotes, financialEntries }) ? { quote } : { error: quoteStorageError };
}

async function writeQuote(write: () => QuoteResult): Promise<QuoteResult> {
  const authorized = (): QuoteResult => getClinicRole() === "doctor" ? write() : { error: doctorOnly };
  try {
    return await (navigator.locks ? navigator.locks.request(STORAGE_KEY, authorized) : authorized());
  } catch {
    return { error: quoteStorageError };
  }
}

const quoteCommands = {
  createQuote: (details: NewQuote) => writeQuote(() => createQuote(details)),
  saveQuote: (id: string, draft: QuoteDraft) => writeQuote(() => saveQuote(id, draft)),
  approveQuote: (id: string, draft: QuoteDraft, count: number, firstDueOn: string) =>
    writeQuote(() => approveQuote(id, draft, count, firstDueOn)),
};

async function commitOperation(change: (data: DemoData) => DemoData | string, access?: true | "reception" | "inventory"): Promise<string | null> {
  function write() {
    const role = getClinicRole();
    if (access === true && role !== "doctor") return doctorOnly;
    if ((access === "reception" && role === "assistant") || (access === "inventory" && role === "secretary")) return "Seu perfil não tem acesso a esta operação.";
    const current = readLatestSnapshot();
    const next = change(current);
    if (typeof next === "string") return next;
    if (next === current) return null;
    return saveDemoData(next) ? null : "Não foi possível salvar os dados neste navegador.";
  }
  try {
    return await (navigator.locks ? navigator.locks.request(STORAGE_KEY, write) : write());
  } catch {
    return "Não foi possível salvar os dados neste navegador.";
  }
}

const operations = {
  setPricingParameter: (key: PricingParameter, value: number) => commitOperation((data) => {
    const floor = key === "totalHours" ? 0.01 : 0;
    const max = key === "totalHours" ? 37200 : key === "idleRate" || key === "discountRate" ? 99.99 : 100;
    if (!Number.isFinite(value) || value < floor || value > max) return "Valor fora do intervalo permitido.";
    const { pricing } = data.clinic;
    const next = Object.hasOwn(rateLabels, key) ? { ...pricing, rates: { ...pricing.rates, [key]: value } } : { ...pricing, [key]: value };
    return { ...data, clinic: { ...data.clinic, pricing: next } };
  }, true),
  savePricingCost: (cost: Omit<FixedCost, "id">, id?: string) => commitOperation((data) => saveFixedCost(data, cost, id), true),
  savePricingProcedure: (procedure: Omit<Procedure, "id">, id?: string) => commitOperation((data) => saveProcedure(data, procedure, id), true),
  updatePricingProcedure: (id: string, patch: Partial<Pick<Procedure, "desiredPrice" | "dentistPay">>) => commitOperation((data) => {
    const procedure = data.procedures.find((item) => item.id === id);
    return procedure ? saveProcedure(data, { ...procedure, ...patch }, id) : "Procedimento não encontrado.";
  }, true),
  deleteProcedure: (id: string) => commitOperation((data) => removeProcedure(data, id), true),
  createLabJob: (job: Omit<DemoData["labJobs"][number], "id">) => commitOperation((data) => addLabJob(data, job), "reception"),
  saveMaterial: (item: StockItemInput, id?: string, openingQuantity?: number) => commitOperation((data) =>
    saveStockItem(data, getClinicRole() === "doctor" ? item : { ...item, unitCost: undefined }, id, openingQuantity), "inventory"),
  deleteMaterial: (id: string) => commitOperation((data) => ({ ...data, inventory: data.inventory.filter((item) => item.id !== id) }), "inventory"),
  moveInventory: (id: string, movement: StockMovementInput) => commitOperation((data) => registerStockMovement(data, id, movement), "inventory"),
  editInventoryMovementDate: (id: string, date: string) => commitOperation((data) => editStockMovementDate(data, id, date), "inventory"),
  saveDocumentDraft: (key: string, draft: DocumentDraft) => commitOperation((data) => storeDocumentDraft(data, key, draft), "reception"),
  settleReceivable: (id: string, payment: Payment) => commitOperation((data) => settle(data, id, payment), true),
  addCashEntry: (entry: Omit<CashEntry, "id">) => commitOperation((data) => addCash(data, entry), true),
  removeCashEntry: (id: string) => commitOperation((data) => ({ ...data, cashEntries: data.cashEntries.filter((entry) => entry.id !== id) }), true),
  excludeReceiptMovement: (receiptId: string, movement: ReceiptMovement) => commitOperation((data) => ({
    ...data,
    cashExclusions: {
      ...data.cashExclusions,
      [receiptId]: movement === "receipt" ? ["receipt", "card", "lab"] : [...new Set([...(data.cashExclusions?.[receiptId] ?? []), movement])],
    },
  }), true),
  createGuide: (guide: GuideDetails) => commitOperation((data) => addGuide(data, guide), true),
  updateGuide: (id: string, action: "denial" | "appeal" | "recovery", date: string, notes: string) => commitOperation((data) => reconcileGuide(data, id, action, date, notes), true),
  updateLabStatus: (id: string, status: LabStatus) => commitOperation((data) => changeLabStatus(data, id, status), "reception"),
  saveClinicSettings: (clinic: ClinicSettings) => commitOperation((data) => editSettings(data, clinic), true),
  saveTeamMember: (member: NewMember, id?: string) => commitOperation((data) => saveMember(data, member, id), true),
  removeTeamMember: (id: string) => commitOperation((data) => removeMember(data, id), true),
  generateAssistantInvite: () => commitOperation((data) => ({ ...data, assistantInvite: { token: uniqueId() } }), true),
  acceptAssistantInvite: (token: string, name: string, email: string) => commitOperation((data) => redeemInvite(data, token, { name, email })),
  resolveAlert,
  sendReceptionAlert,
  sendClinicMessage: (recipient: RecipientId, text: string) => {
    const profile = getClinicProfile();
    return commitOperation((data) => addMessage(data, profile, recipient, text));
  },
  readClinicMessages: (contact: RecipientId) => {
    const profile = getClinicProfile();
    return commitOperation((data) => markMessagesRead(data, profile, contact));
  },
};

const OdontoBrainContext = createContext<DemoData | null | undefined>(undefined);

export function OdontoBrainProvider({ children }: { children: ReactNode }) {
  const data = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return <OdontoBrainContext.Provider value={data}>{children}</OdontoBrainContext.Provider>;
}

export function useOdontoBrain() {
  const data = useContext(OdontoBrainContext);
  if (data === undefined) throw new Error("OdontoBrainProvider ausente.");
  return { data, resetDemoData, updateAppointmentStatus, addAppointment, ...quoteCommands, ...operations };
}
