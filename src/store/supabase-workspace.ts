import { isClinicObjectPath, panoramicBucket as bucket, panoramicUrlLifetime } from "@/lib/supabase/private-storage";
import { createClient } from "@/lib/supabase/client";
import type { StaffPermissions } from "@/lib/clinic-access";
import type { ClinicSession } from "@/lib/clinic-session";
import { calculateClinicalHour } from "@/lib/calculations/clinical-hour";
import { defaultPricing, normalizeSpecialty } from "@/lib/calculations/pricing";
import { clinicDate } from "@/lib/demo-format";
import { newPanoramicPlan, quoteTotal } from "@/lib/quotes";
import type { Json, Row } from "@/types/database";
import type { Appointment, CashCategory, CashEntry, DemoData, FinancialEntry, Patient, Quote } from "./demo-data";
import { demoFixedCosts, demoProcedures } from "./pricing-seed";

const time = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
type Supabase = ReturnType<typeof createClient>;
type Workspace = { data: DemoData; version: number; session: ClinicSession };
type BudgetDetails = Pick<Quote, "followUp" | "items" | "signatures"> & { stage: Quote["status"]; panoramic: Quote["panoramic"] };
type SimulatorPayload = Omit<DemoData["clinic"], "name"> & { hourCost: number };

const asJson = (value: unknown): Json => JSON.parse(JSON.stringify(value)) as Json;
const payload = <T>(value: Json | undefined): Partial<T> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Partial<T> : {};

async function allRows<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  const batch = 500;
  for (let offset = 0; ; offset += batch) {
    const { data, error } = await read(offset, offset + batch - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < batch) return rows;
  }
}

function changeSet<T extends { id: string }>(before: T[], after: T[]) {
  const previous = new Map(before.map((item) => [item.id, item]));
  const current = new Set(after.map((item) => item.id));
  return { upsert: after.filter((item) => previous.get(item.id) !== item), remove: before.filter((item) => !current.has(item.id)).map(({ id }) => id) };
}

function readPatient(row: Row<"patients">): Patient {
  return {
    id: row.id, name: row.full_name, phone: row.phone, birthDate: row.birth_date ?? undefined, code: row.code,
    lastCleaningDate: row.last_cleaning_date ?? undefined, whatsappOptIn: row.whatsapp_opt_in, notes: row.notes,
  };
}

async function readQuote(row: Row<"budgets">, client: Supabase): Promise<Quote> {
  const details = payload<BudgetDetails>(row.overlays_json);
  const panoramic = details.panoramic ?? newPanoramicPlan();
  const model = panoramic.source?.kind === "model" ? { kind: "model" as const } : null;
  panoramic.source = model;
  if (row.panoramic_image_url && isClinicObjectPath(row.panoramic_image_url, row.clinic_id)) {
    const { data } = await client.storage.from(bucket).createSignedUrl(row.panoramic_image_url, panoramicUrlLifetime);
    // Preserve the object reference on a signing failure while ignoring persisted image URLs in overlays_json.
    panoramic.source = { kind: "image", dataUrl: data?.signedUrl ?? "", storagePath: row.panoramic_image_url };
  }
  return {
    id: row.id, patientId: row.patient_id, dentistId: row.dentist_id, panoramic, items: (details.items ?? []).map((item) => ({ ...item, specialty: normalizeSpecialty(item.specialty) })),
    status: row.status === "approved" ? "approved" : details.stage === "lost" ? "lost" : row.status === "sent" ? "negotiation" : "presentation",
    followUp: details.followUp ?? "", signatures: details.signatures,
  };
}

function readAppointment(row: Row<"appointments">): Appointment {
  const date = new Date(row.scheduled_at);
  return {
    id: row.id, patientId: row.patient_id, dentistId: row.dentist_id, procedureName: row.procedure_name,
    procedureId: row.procedure_id, date: clinicDate(date), time: time.format(date), duration: row.duration, chair: row.chair, status: row.status,
  };
}

export async function loadWorkspace(client: Supabase, session: ClinicSession): Promise<Workspace> {
  const id = session.clinicId;
  const { data: clinic, error } = await client.from("clinics").select("*").eq("id", id).single();
  if (error) throw new Error(error.message);
  const [patients, budgets, appointments, transactions, profiles, workspace, collaboration, agendaPatients] = await Promise.all([
    allRows((from, to) => client.from("patients").select("*").eq("clinic_id", id).order("id").range(from, to)),
    allRows((from, to) => client.from("budgets").select("*").eq("clinic_id", id).order("id").range(from, to)),
    allRows((from, to) => client.from("appointments").select("*").eq("clinic_id", id).order("id").range(from, to)),
    allRows((from, to) => client.from("transactions").select("*").eq("clinic_id", id).order("id").range(from, to)),
    allRows((from, to) => client.from("profiles").select("*").eq("clinic_id", id).order("id").range(from, to)),
    allRows((from, to) => client.from("clinic_workspace").select("*").eq("clinic_id", id).order("area").range(from, to)),
    client.rpc("read_clinic_collaboration"),
    session.memberRole === "assistant" || session.memberRole === "secretary"
      ? allRows((from, to) => client.rpc("read_agenda_patients").range(from, to)) : [],
  ]);
  if (collaboration?.error) throw collaboration.error;
  const member = profiles.find((profile) => profile.id === session.userId && profile.active);
  if (!member) throw new Error("Acesso à clínica indisponível.");
  const currentSession = { ...session, fullName: member.full_name, memberRole: member.role, permissions: member.permissions as StaffPermissions, plan: clinic.plan_tier };
  const areas = new Map(workspace.map(({ area, payload }) => [area, payload]));
  const simulator = payload<SimulatorPayload>(areas.get("simulator"));
  const stock = payload<Pick<DemoData, "inventory" | "inventoryMovements">>(areas.get("stock"));
  const cash = transactions.filter(({ category }) => category.startsWith("cash:"));
  const financial = transactions.filter(({ category }) => category === "receivable" || category === "insurance");
  return {
    version: clinic.workspace_version, session: currentSession,
    data: {
      clinic: {
        name: clinic.name, cro: simulator.cro ?? (clinic.plan_tier === "estudante" ? "" : clinic.document_number),
        phone: simulator.phone ?? "", address: simulator.address ?? "", chairs: simulator.chairs ?? 1,
        hoursPerMonth: simulator.hoursPerMonth ?? 160, monthlyGoal: simulator.monthlyGoal ?? 0,
        pricing: { ...defaultPricing, ...simulator.pricing }, fixedCosts: simulator.fixedCosts?.length ? simulator.fixedCosts : demoFixedCosts,
      },
      dentists: profiles.filter(({ role }) => role === "owner" || role === "dentist").map((row) => ({
        id: row.id, name: row.full_name, cro: row.cro ?? "", email: row.email ?? "", commission: row.commission,
        specialty: row.specialty ? normalizeSpecialty(row.specialty) : undefined, room: row.room ?? undefined, inactive: !row.active,
      })),
      assistants: profiles.filter(({ role, active }) => role === "assistant" && active).map((row) => ({ id: row.id, name: row.full_name, email: row.email ?? "", permissions: row.permissions as StaffPermissions })),
      secretaries: profiles.filter(({ role, active }) => role === "secretary" && active).map((row) => ({ id: row.id, name: row.full_name, email: row.email ?? "", permissions: row.permissions as StaffPermissions })),
      agendaPatientNames: Object.fromEntries(agendaPatients.map(({ id, full_name }) => [id, full_name])),
      patients: patients.map(readPatient), appointments: appointments.map(readAppointment),
      quotes: await Promise.all(budgets.map((row) => readQuote(row, client))),
      cashEntries: cash.map((row) => ({ id: row.id, description: row.description, amount: row.amount, category: row.category.slice(5) as CashCategory, date: row.paid_at ? clinicDate(new Date(row.paid_at)) : row.due_date, dueOn: row.due_date, status: row.paid_at ? "received" : "open",
        ...payload<Pick<CashEntry, "categoryLabel" | "importRef">>(row.details) })),
      financialEntries: financial.map((row) => {
        const detailed = payload<FinancialEntry>(row.details);
        return { ...detailed, id: row.id, amount: row.amount, description: row.description, dueOn: row.due_date,
          patientId: row.patient_id ?? "", quoteId: row.budget_id ?? undefined,
          billedOn: detailed.billedOn ?? row.due_date, status: detailed.status ?? (row.paid_at ? "received" : "open") };
      }),
      procedures: (payload<Pick<DemoData, "procedures">>(areas.get("pricing")).procedures ?? demoProcedures).map((item) => ({ ...item, specialty: normalizeSpecialty(item.specialty) })),
      inventory: stock.inventory ?? [], inventoryMovements: stock.inventoryMovements,
      labJobs: payload<Pick<DemoData, "labJobs">>(areas.get("lab")).labJobs ?? [],
      ...payload<Pick<DemoData, "cashExclusions">>(areas.get("cash_exclusions")),
      ...payload<Pick<DemoData, "documentDrafts" | "importedDocuments">>(areas.get("documents")),
      ...payload<Pick<DemoData, "clinicMessages" | "receptionAlerts">>(collaboration?.data),
    },
  };
}

async function prepareQuote(client: Supabase, clinicId: string, quote: Quote) {
  const source = quote.panoramic.source;
  if (source?.kind !== "image" || source.storagePath) return quote;
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(source.dataUrl)) throw new Error("Imagem inválida.");
  const blob = await (await fetch(source.dataUrl)).blob();
  const path = `${clinicId}/${crypto.randomUUID()}`;
  const { error } = await client.storage.from(bucket).upload(path, blob, { contentType: blob.type });
  if (error) throw new Error("Não foi possível enviar a radiografia.");
  return { ...quote, panoramic: { ...quote.panoramic, source: { ...source, storagePath: path } } };
}

export async function saveWorkspace(client: Supabase, current: Workspace, next: DemoData, session: ClinicSession) {
  const patch: Record<string, unknown> = {};
  const before = current.data;

  if (before.clinic !== next.clinic) {
    const { name, ...simulator } = next.clinic;
    if (name !== before.clinic.name) patch.clinic = { name };
    const fixed = simulator.fixedCosts.reduce((sum, cost) => sum + cost.amount, 0);
    const { totalHours, idleRate, evaluationRate } = simulator.pricing;
    patch.simulator = { ...simulator, hourCost: calculateClinicalHour(fixed, totalHours, idleRate, evaluationRate).realHour };
  }
  if (before.procedures !== next.procedures) patch.pricing = { procedures: next.procedures };
  if (before.inventory !== next.inventory || before.inventoryMovements !== next.inventoryMovements) patch.stock = { inventory: next.inventory, inventoryMovements: next.inventoryMovements };
  if (before.labJobs !== next.labJobs) patch.lab = { labJobs: next.labJobs };
  if (before.documentDrafts !== next.documentDrafts || before.importedDocuments !== next.importedDocuments) {
    patch.documents = { documentDrafts: next.documentDrafts, importedDocuments: next.importedDocuments };
  }
  if (before.cashExclusions !== next.cashExclusions) patch.cash_exclusions = { cashExclusions: next.cashExclusions };
  if (before.clinicMessages !== next.clinicMessages || before.receptionAlerts !== next.receptionAlerts) {
    patch.collaboration = {
      clinicMessages: changeSet(before.clinicMessages ?? [], next.clinicMessages ?? []).upsert,
      receptionAlerts: changeSet(before.receptionAlerts ?? [], next.receptionAlerts ?? []).upsert,
    };
  }
  if (before.patients !== next.patients) patch.patients = { upsert: changeSet(before.patients, next.patients).upsert.map((patient) => ({
    id: patient.id, full_name: patient.name, phone: patient.phone, birth_date: patient.birthDate, code: patient.code,
    last_cleaning_date: patient.lastCleaningDate, whatsapp_opt_in: patient.whatsappOptIn ?? true, notes: patient.notes ?? "",
  })) };
  if (before.appointments !== next.appointments) patch.appointments = { upsert: changeSet(before.appointments, next.appointments).upsert.map((item) => ({
    id: item.id, patient_id: item.patientId, dentist_id: item.dentistId, scheduled_at: `${item.date}T${item.time}:00-03:00`,
    procedure_name: item.procedureName ?? item.procedureId, procedure_id: item.procedureId, duration: item.duration, chair: item.chair, status: item.status,
  })) };

  const newUploads: string[] = [];
  let savedQuotes = next.quotes;
  if (before.quotes !== next.quotes) {
    const prepared = new Map<string, Quote>();
    for (const quote of changeSet(before.quotes, next.quotes).upsert) {
      try {
        const result = await prepareQuote(client, session.clinicId, quote);
        prepared.set(result.id, result);
        if (quote.panoramic.source?.kind === "image" && !quote.panoramic.source.storagePath && result.panoramic.source?.kind === "image" && result.panoramic.source.storagePath) {
          newUploads.push(result.panoramic.source.storagePath);
        }
      } catch (error) {
        if (newUploads.length) await client.storage.from(bucket).remove(newUploads);
        throw error;
      }
    }
    savedQuotes = next.quotes.map((quote) => prepared.get(quote.id) ?? quote);
    patch.budgets = { upsert: [...prepared.values()].map((quote) => {
      const source = quote.panoramic.source;
      const overlays: BudgetDetails = { stage: quote.status, items: quote.items, followUp: quote.followUp, signatures: quote.signatures,
        panoramic: { ...quote.panoramic, source: source?.kind === "model" ? source : null } };
      return {
        id: quote.id, patient_id: quote.patientId, dentist_id: quote.dentistId, title: quote.id,
        panoramic_image_url: source?.kind === "image" ? source.storagePath : null, overlays_json: overlays,
        total_amount: quoteTotal(quote), status: quote.status === "approved" ? "approved" : quote.status === "negotiation" ? "sent" : "draft",
      };
    }) };
  }

  if (before.cashEntries !== next.cashEntries || before.financialEntries !== next.financialEntries) {
    const cash = changeSet(before.cashEntries, next.cashEntries);
    const receivables = changeSet(before.financialEntries, next.financialEntries);
    patch.transactions = {
      remove: [...cash.remove, ...receivables.remove],
      upsert: [
        ...cash.upsert.map((item) => ({ id: item.id, description: item.description, amount: item.amount,
          type: item.category === "otherIncome" ? "income" : "expense", category: `cash:${item.category}`, due_date: item.dueOn ?? item.date, paid_at: item.status === "open" ? null : `${item.date}T12:00:00-03:00`, details: { categoryLabel: item.categoryLabel, importRef: item.importRef } })),
        ...receivables.upsert.map((item) => ({ id: item.id, description: item.description, amount: item.amount,
          type: "income", category: item.payer ? "insurance" : "receivable", due_date: item.dueOn, patient_id: item.patientId || null, budget_id: item.quoteId,
          paid_at: item.status === "received" ? `${item.receivedOn ?? item.dueOn}T12:00:00-03:00` : null, details: item })),
      ],
    };
  }

  const { data, error } = await client.rpc("save_clinic_workspace", { expected_version: current.version, patch: asJson(patch) });
  if (error) {
    if (newUploads.length && error.code) await client.storage.from(bucket).remove(newUploads);
    throw error;
  }
  const used = new Set(savedQuotes.flatMap(({ panoramic }) => panoramic.source?.kind === "image" && panoramic.source.storagePath ? [panoramic.source.storagePath] : []));
  const oldFiles = before.quotes.flatMap(({ panoramic }) => panoramic.source?.kind === "image" && panoramic.source.storagePath && !used.has(panoramic.source.storagePath) ? [panoramic.source.storagePath] : []);
  if (oldFiles.length) await client.storage.from(bucket).remove(oldFiles);
  return { data: { ...next, quotes: savedQuotes }, version: data, session: current.session };
}
