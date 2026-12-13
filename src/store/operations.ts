import { plainText } from "@/lib/security/plain-text";
import { amountField } from "@/lib/security/fields";
import { clinicDate, validDate } from "@/lib/demo-format";
import { sumMoney } from "@/lib/calculations/finance";
import type { DocumentDraft } from "@/lib/signatures";
import { costCategories, pricingSpecialties, type FixedCost } from "@/lib/calculations/pricing";
import { labStatusLabels, type CashEntry, type Clinic, type DemoData, type FinancialEntry, type LabStatus, type Procedure } from "./demo-data";

export type Payment = { date: string; cardFee: number; laboratoryCost: number; dentistId?: string };
export type GuideDetails = Pick<FinancialEntry, "patientId" | "dentistId" | "payer" | "dueOn" | "amount" | "status" | "guide" | "denialReason">;
export type ClinicSettings = Pick<Clinic, "name" | "cro" | "phone" | "address" | "chairs" | "hoursPerMonth" | "monthlyGoal">;

function id() {
  return crypto.getRandomValues(new Uint32Array(4)).join("-");
}

function replaceEntry(data: DemoData, updated: FinancialEntry): DemoData {
  return { ...data, financialEntries: data.financialEntries.map((entry) => entry.id === updated.id ? updated : entry) };
}

export function settle(data: DemoData, entryId: string, payment: Payment): DemoData | string {
  const entry = data.financialEntries.find((item) => item.id === entryId);
  if (!entry || entry.status !== "open") return "O lançamento já foi baixado ou deixou de estar em aberto.";
  if (!validDate(payment.date) || payment.date > clinicDate() || payment.date < entry.billedOn) return "Informe uma data entre a emissão e hoje.";
  if (![payment.cardFee, payment.laboratoryCost].every((amount) => Number.isFinite(amount) && amount >= 0) ||
    sumMoney([payment.cardFee, payment.laboratoryCost]) > entry.amount) return "As deduções devem caber no valor recebido.";
  const dentist = data.dentists.find((item) => item.id === (payment.dentistId ?? entry.dentistId));
  return replaceEntry(data, {
    ...entry,
    status: "received",
    receivedOn: payment.date,
    dentistId: dentist?.id,
    commissionRate: dentist?.commission,
    cardFee: payment.cardFee,
    laboratoryCost: payment.laboratoryCost,
  });
}

export function addCash(data: DemoData, entry: Omit<CashEntry, "id">): DemoData | string {
  if (!validDate(entry.date) || entry.date > clinicDate() || !entry.description.trim() || !Number.isFinite(entry.amount) || entry.amount <= 0) return "Preencha a descrição, um valor positivo e uma data até hoje.";
  return { ...data, cashEntries: [...data.cashEntries, { ...entry, description: entry.description.trim(), id: id() }] };
}

export function addGuide(data: DemoData, guide: GuideDetails): DemoData | string {
  const number = guide.guide?.trim();
  const payer = guide.payer?.trim();
  if (!number || !payer || !validDate(guide.dueOn) || !Number.isFinite(guide.amount) || guide.amount <= 0) return "Preencha a operadora, o número da guia, o vencimento e um valor positivo.";
  if (!data.patients.some(({ id }) => id === guide.patientId) || !data.dentists.some(({ id, inactive }) => id === guide.dentistId && !inactive)) return "Selecione um paciente e um dentista da clínica.";
  if (guide.status === "denied" && !guide.denialReason?.trim()) return "Informe o motivo da glosa.";
  if (data.financialEntries.some((entry) => entry.guide === number && entry.payer?.toLowerCase() === payer.toLowerCase())) return "Já existe uma guia com esse número e operadora.";
  const entry: FinancialEntry = { ...guide, guide: number, payer, id: id(), billedOn: clinicDate(), description: `Guia ${number} · ${payer}` };
  return { ...data, financialEntries: [...data.financialEntries, entry] };
}

export function reconcileGuide(data: DemoData, id: string, action: "denial" | "appeal" | "recovery", date: string, notes: string): DemoData | string {
  const entry = data.financialEntries.find((item) => item.id === id);
  if (!entry?.payer || entry.status !== (action === "denial" ? "open" : "denied")) return "A guia já foi conciliada ou o status não permite esta ação.";
  if (!validDate(date) || date < entry.billedOn || date > clinicDate() || !notes.trim()) return "Informe uma data entre a emissão e hoje e descreva o registro.";
  if (action === "denial") return replaceEntry(data, { ...entry, status: "denied", denialReason: notes.trim(), deniedOn: date });
  if (entry.deniedOn && date < entry.deniedOn) return "Use a data da glosa ou uma data posterior.";
  if (action === "appeal") return replaceEntry(data, { ...entry, appeal: { on: date, notes: notes.trim() } });
  if (entry.appeal && date < entry.appeal.on) return "A recuperação deve ocorrer na data do recurso ou depois.";
  const commissionRate = data.dentists.find(({ id }) => id === entry.dentistId)?.commission;
  return replaceEntry(data, { ...entry, status: "received", receivedOn: date, commissionRate, recovered: { on: date, notes: notes.trim() } });
}

export function changeLabStatus(data: DemoData, id: string, status: LabStatus): DemoData | string {
  if (!Object.hasOwn(labStatusLabels, status)) return "Selecione um status válido.";
  return { ...data, labJobs: data.labJobs.map((job) => job.id === id ? { ...job, status } : job) };
}

export function addLabJob(data: DemoData, job: Omit<DemoData["labJobs"][number], "id">): DemoData | string {
  if (!job.description.trim() || !job.laboratory.trim() || !validDate(job.dueOn) || !data.patients.some(({ id }) => id === job.patientId) && !data.agendaPatientNames?.[job.patientId] ||
    !Object.hasOwn(labStatusLabels, job.status)) {
    return "Informe a peça, o paciente, o laboratório e um prazo válido.";
  }
  const next = { ...job, id: id(), description: job.description.trim(), laboratory: job.laboratory.trim() };
  return { ...data, labJobs: [...data.labJobs, next] };
}

export function saveFixedCost(data: DemoData, cost: Omit<FixedCost, "id">, costId?: string): DemoData | string {
  if (!cost.name.trim() || !Object.hasOwn(costCategories, cost.category) || !Number.isFinite(cost.amount) || cost.amount < 0 || cost.amount > 999999) {
    return "Revise o nome, a categoria e o valor mensal do custo.";
  }
  if (costId && !data.clinic.fixedCosts.some(({ id }) => id === costId)) return "Custo fixo não encontrado.";
  const item = { ...cost, id: costId ?? id(), name: cost.name.trim() };
  const fixedCosts = costId ? data.clinic.fixedCosts.map((cost) => cost.id === costId ? item : cost) : [...data.clinic.fixedCosts, item];
  return { ...data, clinic: { ...data.clinic, fixedCosts } };
}

export function saveProcedure(data: DemoData, procedure: Omit<Procedure, "id">, procedureId?: string): DemoData | string {
  const { name, specialty, duration, material, laboratory, currentPrice, desiredPrice, rateOverrides, dentistPay } = procedure;
  const amount = (value: number) => amountField.safeParse(value).success;
  const percent = (value: number) => Number.isFinite(value) && value >= 0 && value <= 100;
  const validMinutes = (value: number) => Number.isInteger(value) && value >= 1 && value <= 480;
  if (!name.trim() || !pricingSpecialties.includes(specialty) || !validMinutes(duration) ||
    ![material, laboratory, currentPrice, desiredPrice, dentistPay.value].every(amount) ||
    !Object.values(rateOverrides).every(percent) || (dentistPay.kind === "percentage" && !percent(dentistPay.value)) ||
    (dentistPay.kind === "daily" && (!Number.isFinite(dentistPay.hours) || dentistPay.hours < 0.01 || dentistPay.hours > 24 || !validMinutes(dentistPay.minutes ?? duration)))) {
    return "Revise o nome, a especialidade, a duração, os custos, os preços e os percentuais.";
  }
  const found = data.procedures.find((item) => item.id === procedureId);
  if (procedureId && !found) return "Procedimento não encontrado.";
  const updated = { ...procedure, id: procedureId ?? id(), name: name.trim() };
  return { ...data, procedures: found ? data.procedures.map((item) => item.id === found.id ? updated : item) : [...data.procedures, updated] };
}

export function removeProcedure(data: DemoData, procedureId: string): DemoData {
  const removed = data.procedures.find(({ id }) => id === procedureId);
  if (!removed) return data;
  return {
    ...data,
    procedures: data.procedures.filter(({ id }) => id !== procedureId),
    appointments: data.appointments.map((appointment) => appointment.procedureId === procedureId
      ? { ...appointment, procedureName: appointment.procedureName ?? removed.name } : appointment),
  };
}

export function storeDocumentDraft(data: DemoData, key: string, draft: DocumentDraft): DemoData {
  const fields = Object.fromEntries(Object.entries(draft.fields).map(([label, value]) => [label, plainText(value)]));
  return { ...data, documentDrafts: { ...data.documentDrafts, [key]: { ...draft, fields } } };
}

export function editSettings(data: DemoData, clinic: ClinicSettings): DemoData | string {
  if (!clinic.name.trim() || !clinic.cro.trim() || !Number.isInteger(clinic.chairs) || clinic.chairs < 1 || clinic.chairs > 50 ||
    !Number.isFinite(clinic.hoursPerMonth) || clinic.hoursPerMonth <= 0 || clinic.hoursPerMonth > 744 || !Number.isFinite(clinic.monthlyGoal) || clinic.monthlyGoal < 0) {
    return "Revise os dados da clínica.";
  }
  return { ...data, clinic: { ...data.clinic, ...clinic } };
}
