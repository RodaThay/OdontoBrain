"use client";

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import type { ClinicSession } from "@/lib/clinic-session";
import { clinicDate, timeInMinutes, validDate } from "@/lib/demo-format";
import { installmentDueDate, newPanoramicPlan, quoteTotal } from "@/lib/quotes";
import type { DocumentDraft } from "@/lib/signatures";
import { rateLabels, type FixedCost, type PricingParameter } from "@/lib/calculations/pricing";
import { canEditAgenda, canUseFeature, type StaffPermissions } from "@/lib/clinic-access";
import type { PlanFeature } from "@/lib/plans";
import { clinicDocumentsBucket } from "@/lib/supabase/private-storage";
import { clinicalText, phoneField } from "@/lib/security/fields";
import { plainText } from "@/lib/security/plain-text";
import { createClient } from "@/lib/supabase/client";
import type { MemberRole } from "@/types/database";
import { type Appointment, type AppointmentStatus, type CashEntry, type DemoData, type FinancialEntry, type LabStatus, type ImportedDocument, type Patient, type Procedure, type Quote } from "./demo-data";
import { addMessage, clinicAddress, markMessagesRead, uniqueId, type ReceiptMovement, type RecipientId } from "./clinic-collaboration";
import { ClinicSessionContext, clinicProfileFor } from "./clinic-profile";
import { editStockMovementDate, registerStockMovement, saveStockItem, type StockItemInput, type StockMovementInput } from "./inventory";
import { addCash, addGuide, addLabJob, changeLabStatus, editSettings, reconcileGuide, removeProcedure, saveFixedCost, saveProcedure, settle, storeDocumentDraft, type ClinicSettings, type GuideDetails, type Payment } from "./operations";
import { demoFixedCosts } from "./pricing-seed";
import { hasSchedulingConflict, prepareImport } from "./import-data";
import { maxImportRows, importDefinitions, type ImportKind, type ImportRow } from "@/lib/data-import";
import { loadWorkspace, saveWorkspace } from "./supabase-workspace";

const documentMimeTypes: Record<string, string> = {
  pdf: "application/pdf", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain", md: "text/markdown", odt: "application/vnd.oasis.opendocument.text", rtf: "application/rtf",
};

const emptySnapshot = { data: null, error: null, session: null } as { data: DemoData | null; error: string | null; session: ClinicSession | null };

function createWorkspaceStore(session: ClinicSession) {
  const listeners = new Set<() => void>();
  let state = emptySnapshot;
  let workspace: Awaited<ReturnType<typeof loadWorkspace>> | undefined;
  let client: ReturnType<typeof createClient> | undefined;
  let channel: BroadcastChannel | undefined;
  let poll: number | undefined;
  let queue: Promise<unknown> = Promise.resolve();
  const getClient = () => client ??= createClient();
  const currentProfile = () => clinicProfileFor(workspace?.session ?? session);

  function enqueue<T>(work: () => Promise<T>) {
    const result = queue.then(work);
    queue = result.catch(() => undefined);
    return result;
  }

  function publish(next: typeof emptySnapshot) {
    state = next;
    listeners.forEach((listener) => listener());
  }

  async function reload() {
    workspace = await loadWorkspace(getClient(), session);
    publish({ data: workspace.data, error: null, session: workspace.session });
  }

  function refresh() {
    void enqueue(reload).catch(() => {
      workspace = undefined;
      publish({ data: null, error: "Não foi possível carregar os dados da clínica.", session: null });
    });
  }

  function checkForChanges() {
    if (!workspace) return;
    void enqueue(async () => {
      const { data, error } = await getClient().from("clinics").select("workspace_version").eq("id", session.clinicId).single();
      if (error?.code === "PGRST116") {
        workspace = undefined;
        publish({ data: null, session: null, error: "O acesso à clínica foi encerrado." });
      } else if (!error && workspace?.version !== data.workspace_version) {
        await reload();
      }
    }).catch(() => undefined);
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    if (listeners.size === 1) {
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(`odontobrain:${session.clinicId}`);
        channel.onmessage = refresh;
      }
      window.addEventListener("focus", refresh);
      poll = window.setInterval(checkForChanges, 4000);
      refresh();
    }
    return () => {
      listeners.delete(listener);
      if (!listeners.size) {
        channel?.close();
        channel = undefined;
        window.removeEventListener("focus", refresh);
        window.clearInterval(poll);
      }
    };
  }

  async function persist(data: DemoData) {
    if (!workspace) throw new Error("Dados indisponíveis.");
    workspace = await saveWorkspace(getClient(), workspace, data, session);
    publish({ data: workspace.data, error: null, session: workspace.session });
    channel?.postMessage(workspace.version);
    return workspace.data;
  }

  function allowed(feature: PlanFeature) {
    const currentSession = workspace?.session ?? session;
    return feature === "agenda" ? canEditAgenda(currentSession) : canUseFeature(currentSession, feature);
  }

  async function writeError(error: unknown) {
    const code = (error as { code?: string } | null)?.code;
    if (code === "40001") {
      await reload().catch(() => undefined);
      return "A clínica foi atualizada em outra sessão. Tente novamente.";
    }
    return code === "42501" ? "Seu perfil ou plano não permite esta operação." : "Não foi possível salvar os dados da clínica.";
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
      ? [...otherAlerts, { id: uniqueId(), appointmentId: id, doctorId, sender: clinicAddress(currentProfile()), sentAt: new Date().toISOString() }]
      : otherAlerts;
    return allowed("communication") ? { ...data, appointments, receptionAlerts } : { ...data, appointments };
  }

  function updateAppointmentStatus(id: string, status: AppointmentStatus) {
    return commitOperation((data) => updateStatus(data, id, status), "agenda");
  }

  function sendReceptionAlert(appointmentId: string, doctorId: string) {
    return commitOperation((data) => {
      if (!allowed("agenda")) return "Seu perfil não pode alterar a agenda.";
      const appointment = data.appointments.find(({ id }) => id === appointmentId);
      if (!appointment || appointment.date !== clinicDate() || !["scheduled", "confirmed", "waiting"].includes(appointment.status)) {
        return "Selecione uma consulta de hoje que esteja aguardando atendimento.";
      }
      if (!data.dentists.some(({ id, inactive }) => id === doctorId && !inactive)) return "Selecione um doutor ativo.";
      return updateStatus(data, appointmentId, "waiting", doctorId);
    }, "communication");
  }

  function resolveAlert(id: string, start: boolean) {
    return commitOperation((data) => {
      const alert = data.receptionAlerts?.find((item) => item.id === id);
      const appointment = data.appointments.find(({ id }) => id === alert?.appointmentId);
      if (!alert || !appointment || appointment.status !== "waiting") return data;
      if (clinicAddress(currentProfile()) !== `doctor:${alert.doctorId ?? appointment.dentistId}`) return "Este aviso pertence a outro profissional.";
      if (start && !allowed("agenda")) return "Seu perfil não pode alterar a agenda.";
      if (start) return updateStatus(data, alert.appointmentId, "inProgress");
      return { ...data, receptionAlerts: data.receptionAlerts?.map((item) => item.id === id ? { ...item, acknowledged: true } : item) };
    }, "communication");
  }

  type NewAppointment = Omit<Appointment, "id" | "status">;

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
    }, "agenda");
  }

  type NewQuote = Pick<Quote, "patientId" | "dentistId" | "followUp">;
  type QuoteResult = { quote: Quote; error?: never } | { quote?: never; error: string };

  async function createQuote(data: DemoData, details: NewQuote): Promise<QuoteResult> {
    if (!data.patients.some(({ id }) => id === details.patientId) || !data.dentists.some(({ id, inactive }) => id === details.dentistId && !inactive)) {
      return { error: "Selecione o paciente e o responsável pelo orçamento." };
    }
    const quote: Quote = {
      ...details,
      id: `OB-${crypto.randomUUID().slice(0, 12).replace("-", "").toUpperCase()}`,
      status: "presentation",
      items: [],
      panoramic: newPanoramicPlan(),
    };
    await persist({ ...data, quotes: [...data.quotes, quote] });
    return { quote };
  }

  async function saveQuote(data: DemoData, id: string, draft: QuoteDraft): Promise<QuoteResult> {
    const current = data.quotes.find((quote) => quote.id === id);
    if (!current) return { error: "Orçamento não encontrado." };

    const approved = current.status === "approved";
    const quote: Quote = {
      ...current,
      items: approved ? current.items.map((item) => {
        const edited = draft.items.find(({ id }) => id === item.id);
        return edited ? { ...item, done: edited.done } : item;
      }) : draft.items,
      status: !allowed("commercial") || approved || draft.status === "approved" ? current.status : draft.status,
      followUp: draft.followUp,
      panoramic: draft.panoramic,
      signatures: draft.signatures,
    };
    const quotes = data.quotes.map((item) => item.id === id ? quote : item);
    const saved = await persist({ ...data, quotes });
    return { quote: saved.quotes.find((item) => item.id === id) ?? quote };
  }

  async function approveQuote(data: DemoData, id: string, draft: QuoteDraft, count: number, firstDueOn: string): Promise<QuoteResult> {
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
    const saved = await persist({ ...data, quotes, financialEntries });
    return { quote: saved.quotes.find((item) => item.id === id) ?? quote };
  }

  function writeQuote(feature: PlanFeature, write: (data: DemoData) => Promise<QuoteResult>, create = false): Promise<QuoteResult> {
    return enqueue(async (): Promise<QuoteResult> => {
      if (!allowed(feature) || (!create && currentProfile().role !== "doctor")) return { error: "Seu perfil ou plano não permite esta operação." };
      if (!workspace) return { error: "Dados da clínica indisponíveis." };
      try { return await write(workspace.data); }
      catch (error) { return { error: await writeError(error) }; }
    });
  }

  const quoteCommands = {
    createQuote: (details: NewQuote) => writeQuote("studio", (data) => createQuote(data, details), true),
    saveQuote: (id: string, draft: QuoteDraft) => writeQuote("studio", (data) => saveQuote(data, id, draft)),
    approveQuote: (id: string, draft: QuoteDraft, count: number, firstDueOn: string) =>
      writeQuote("commercial", (data) => approveQuote(data, id, draft, count, firstDueOn)),
  };

  function commitOperation(change: (data: DemoData) => DemoData | string, feature: PlanFeature): Promise<string | null> {
    return enqueue(async () => {
      if (!allowed(feature)) return "Seu perfil ou plano não permite esta operação.";
      if (!workspace) return "Dados da clínica indisponíveis.";
      const current = workspace.data;
      const next = change(current);
      if (typeof next === "string") return next;
      if (next === current) return null;
      try { await persist(next); return null; }
      catch (error) { return writeError(error); }
    });
  }

  function editMember(member_id: string, member?: { name: string; specialty: string; room: string; commission: number; permissions?: StaffPermissions; role?: "assistant" | "secretary" }) {
    return enqueue(async () => {
      if (!allowed("team")) return "Equipe indisponível para este perfil.";
      const { error } = await getClient().rpc("edit_clinic_member", {
        member_id, display_name: member?.name ?? "", specialty_name: member?.specialty ?? "",
        room_name: member?.room ?? "", share: member?.commission ?? 0, deactivate: !member, access_patch: member?.permissions, new_role: member?.role,
      });
      if (error) return writeError(error);
      await reload().catch(() => undefined);
      channel?.postMessage("members");
      return null;
    });
  }

  const operations = {
    importRows: (kind: ImportKind, rows: ImportRow[]) => commitOperation((data) => {
      if (!rows.length || rows.length > maxImportRows) return "Selecione um lote válido.";
      if (kind === "receivables" && currentProfile().role !== "doctor") return "Seu perfil pode dar baixa em recebíveis existentes.";
      const prepared = prepareImport(kind, rows, data, currentProfile().role === "doctor", (workspace?.session ?? session).plan === "estudante");
      const first = prepared.errors[0];
      return first ? "Linha " + first.row + " · " + first.message : prepared.next;
    }, importDefinitions[kind].feature),
    importRadiographs: (images: { id: string; dataUrl: string }[]) => commitOperation((data) => {
      if (currentProfile().role !== "doctor" || !images.length || images.length > 20) return "Importação indisponível para este perfil ou lote.";
      const index = new Map(images.map(({ id, dataUrl }) => [id, dataUrl]));
      if (index.size !== images.length || images.some(({ id }) => !data.quotes.some((quote) => quote.id === id && !quote.panoramic.source))) return "Vincule cada imagem a um orçamento sem radiografia.";
      return { ...data, quotes: data.quotes.map((quote) => index.has(quote.id) ? { ...quote, panoramic: { ...quote.panoramic, source: { kind: "image", dataUrl: index.get(quote.id)! } } } : quote) };
    }, "studio"),
    importDocumentFiles: (files: File[]) => enqueue(async () => {
      if (!allowed("documents") || !workspace || !files.length || files.length > 20) return "Importação indisponível para este perfil ou lote.";
      const client = getClient();
      const storage = client.storage.from(clinicDocumentsBucket);
      const imported: ImportedDocument[] = [];
      const attempted: string[] = [];
      let saving = false;
      try {
        for (const file of files) {
          const extension = file.name.split(".").at(-1)?.toLowerCase() ?? "";
          if (!Object.hasOwn(documentMimeTypes, extension) || !file.size || file.size > 8 * 1024 * 1024) throw new Error("Arquivo inválido.");
          const id = crypto.randomUUID();
          const path = session.clinicId + "/" + id;
          attempted.push(path);
          const { error } = await storage.upload(path, file, { contentType: documentMimeTypes[extension] });
          if (error) throw error;
          imported.push({ id, name: plainText(file.name).slice(0, 160) || "Documento", path, bytes: file.size });
        }
        saving = true;
        await persist({ ...workspace.data, importedDocuments: [...(workspace.data.importedDocuments ?? []), ...imported] });
        return null;
      } catch (error) {
        if (!saving || (error as { code?: string } | null)?.code) await storage.remove(attempted).catch(() => undefined);
        return writeError(error);
      }
    }),
    savePatient: (patient: Omit<Patient, "id" | "code">, patientId?: string) => commitOperation((data) => {
      const name = clinicalText(100).safeParse(patient.name);
      const notes = clinicalText(2400).safeParse(patient.notes ?? "");
      const phone = phoneField.safeParse(patient.phone);
      if (!name.success || !name.data.trim() || !notes.success || !phone.success || (patient.birthDate && !validDate(patient.birthDate)) ||
        (patient.lastCleaningDate && !validDate(patient.lastCleaningDate))) return "Informe nome, telefone, datas e anotações válidos.";
      const updated = { ...patient, name: name.data.trim(), notes: notes.data, phone: phone.data };
      if (patientId) {
        if (!data.patients.some(({ id }) => id === patientId)) return "Paciente não encontrado.";
        return { ...data, patients: data.patients.map((existing) => existing.id === patientId ? { ...existing, ...updated } : existing) };
      }
      const id = crypto.randomUUID();
      return { ...data, patients: [...data.patients, { ...updated, id, code: `PAC-${id.slice(0, 8).toUpperCase()}` }] };
    }, "patients"),
    setPricingParameter: (key: PricingParameter, value: number) => commitOperation((data) => {
      const floor = key === "totalHours" ? 0.01 : 0;
      const max = key === "totalHours" ? 37200 : key === "idleRate" || key === "discountRate" || key === "targetMargin" ? 99.99 : 100;
      if (!Number.isFinite(value) || value < floor || value > max) return "Valor fora do intervalo permitido.";
      const { pricing } = data.clinic;
      const next = Object.hasOwn(rateLabels, key) ? { ...pricing, rates: { ...pricing.rates, [key]: value } } : { ...pricing, [key]: value };
      return { ...data, clinic: { ...data.clinic, pricing: next } };
    }, ["totalHours", "idleRate", "evaluationRate"].includes(key) ? "simulator" : "pricing"),
    savePricingCost: (cost: Omit<FixedCost, "id">, id?: string) => commitOperation((data) => saveFixedCost(data, cost, id), "simulator"),
    deletePricingCost: (id: string) => commitOperation((data) => {
      const fixedCosts = data.clinic.fixedCosts.filter((cost) => cost.id !== id);
      return { ...data, clinic: { ...data.clinic, fixedCosts: fixedCosts.length ? fixedCosts : demoFixedCosts } };
    }, "simulator"),
    savePricingProcedure: (procedure: Omit<Procedure, "id">, id?: string) => commitOperation((data) => saveProcedure(data, procedure, id), "pricing"),
    updatePricingProcedure: (id: string, patch: Partial<Pick<Procedure, "currentPrice" | "desiredPrice" | "dentistPay">>) => commitOperation((data) => {
      const procedure = data.procedures.find((item) => item.id === id);
      return procedure ? saveProcedure(data, { ...procedure, ...patch }, id) : "Procedimento não encontrado.";
    }, "pricing"),
    deleteProcedure: (id: string) => commitOperation((data) => removeProcedure(data, id), "pricing"),
    createLabJob: (job: Omit<DemoData["labJobs"][number], "id">) => commitOperation((data) => addLabJob(data, job), "laboratory"),
    saveMaterial: (item: StockItemInput, id?: string, openingQuantity?: number) => commitOperation((data) =>
      saveStockItem(data, currentProfile().role === "doctor" ? item : { ...item, unitCost: undefined }, id, openingQuantity), "stock"),
    deleteMaterial: (id: string) => commitOperation((data) => ({ ...data, inventory: data.inventory.filter((item) => item.id !== id) }), "stock"),
    moveInventory: (id: string, movement: StockMovementInput) => commitOperation((data) => registerStockMovement(data, id, movement), "stock"),
    editInventoryMovementDate: (id: string, date: string) => commitOperation((data) => editStockMovementDate(data, id, date), "stock"),
    saveDocumentDraft: (key: string, draft: DocumentDraft) => commitOperation((data) => storeDocumentDraft(data, key, draft), "documents"),
    settleReceivable: (id: string, payment: Payment) => commitOperation((data) => settle(data, id, payment), "receivables"),
    addCashEntry: (entry: Omit<CashEntry, "id">) => commitOperation((data) => addCash(data, entry), "cash"),
    removeCashEntry: (id: string) => commitOperation((data) => ({ ...data, cashEntries: data.cashEntries.filter((entry) => entry.id !== id) }), "cash"),
    excludeReceiptMovement: (receiptId: string, movement: ReceiptMovement) => commitOperation((data) => ({
      ...data,
      cashExclusions: {
        ...data.cashExclusions,
        [receiptId]: movement === "receipt" ? ["receipt", "card", "lab"] : [...new Set([...(data.cashExclusions?.[receiptId] ?? []), movement])],
      },
    }), "cash"),
    createGuide: (guide: GuideDetails) => commitOperation((data) => addGuide(data, guide), "insurance"),
    updateGuide: (id: string, action: "denial" | "appeal" | "recovery", date: string, notes: string) => commitOperation((data) => reconcileGuide(data, id, action, date, notes), "insurance"),
    updateLabStatus: (id: string, status: LabStatus) => commitOperation((data) => changeLabStatus(data, id, status), "laboratory"),
    saveClinicSettings: (clinic: ClinicSettings) => commitOperation((data) => editSettings(data, clinic), "team"),
    editMember,
    async generateInvite(invited_role: Exclude<MemberRole, "owner">) {
      if (!allowed("team") || (invited_role === "dentist" && session.plan !== "scale")) return { error: "Convite indisponível para este plano." };
      const { data, error } = await getClient().rpc("create_clinic_invite", { invited_role });
      if (error) return { error: error.code === "23514" ? "O plano Pro permite até dois assentos para Secretárias e Assistentes ativos." : "Não foi possível gerar o convite." };
      return { token: data };
    },
    resolveAlert,
    sendReceptionAlert,
    sendClinicMessage: (recipient: RecipientId, text: string) => commitOperation((data) => addMessage(data, currentProfile(), recipient, text), "communication"),
    readClinicMessages: (contact: RecipientId) => commitOperation((data) => markMessagesRead(data, currentProfile(), contact), "communication"),
  };

  return { subscribe, refresh, getSnapshot: () => state, actions: { updateAppointmentStatus, addAppointment, ...quoteCommands, ...operations } };
}

export type QuoteDraft = Pick<Quote, "items" | "panoramic" | "followUp" | "status" | "signatures">;
type Store = ReturnType<typeof createWorkspaceStore>;
type StoreValue = typeof emptySnapshot & Store["actions"] & { refresh: Store["refresh"] };
const OdontoBrainContext = createContext<StoreValue | null>(null);
const getServerSnapshot = () => emptySnapshot;

export function OdontoBrainProvider({ session, children }: { session: ClinicSession; children: ReactNode }) {
  const [store] = useState(() => createWorkspaceStore(session));
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, getServerSnapshot);
  return (
    <ClinicSessionContext.Provider value={state.session ?? session}>
      <OdontoBrainContext.Provider value={{ ...state, ...store.actions, refresh: store.refresh }}>{children}</OdontoBrainContext.Provider>
    </ClinicSessionContext.Provider>
  );
}

export function useOdontoBrain() {
  const context = useContext(OdontoBrainContext);
  if (!context) throw new Error("OdontoBrainProvider ausente.");
  return context;
}
