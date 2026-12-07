import { clinicDate, validDate } from "@/lib/demo-format";
import { sumMoney } from "@/lib/calculations/finance";
import type { DocumentDraft } from "@/lib/signatures";
import { aestheticStages, aestheticTypes, type AestheticCaseDetails, type AestheticPhoto, type AestheticStage } from "@/lib/aesthetic-cases";
import { labStatusLabels, type CashEntry, type Clinic, type DemoData, type Dentist, type FinancialEntry, type LabStatus, type Procedure } from "./demo-data";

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

export function moveStock(data: DemoData, id: string, delta: 1 | -1): DemoData | string {
  const item = data.inventory.find((entry) => entry.id === id);
  if (!item || item.quantity + delta < 0) return "Não há unidades disponíveis para registrar a saída.";
  return { ...data, inventory: data.inventory.map((entry) => entry.id === id ? { ...entry, quantity: entry.quantity + delta } : entry) };
}

export function changeLabStatus(data: DemoData, id: string, status: LabStatus): DemoData | string {
  if (!Object.hasOwn(labStatusLabels, status)) return "Selecione um status válido.";
  return { ...data, labJobs: data.labJobs.map((job) => job.id === id ? { ...job, status } : job) };
}

export function addLabJob(data: DemoData, job: Omit<DemoData["labJobs"][number], "id">): DemoData | string {
  if (!job.description.trim() || !job.laboratory.trim() || !validDate(job.dueOn) || !data.patients.some(({ id }) => id === job.patientId) ||
    !Object.hasOwn(labStatusLabels, job.status)) {
    return "Informe a peça, o paciente, o laboratório e um prazo válido.";
  }
  const next = { ...job, id: id(), description: job.description.trim(), laboratory: job.laboratory.trim() };
  return { ...data, labJobs: [...data.labJobs, next] };
}

export function addMaterial(data: DemoData, item: Omit<DemoData["inventory"][number], "id">): DemoData | string {
  if (!item.name.trim() || !validDate(item.expiresOn) || !Number.isSafeInteger(item.quantity) || item.quantity < 0 ||
    !Number.isSafeInteger(item.minimum) || item.minimum < 0 || !Number.isFinite(item.unitCost) || item.unitCost < 0) {
    return "Informe o nome, a validade, quantidades inteiras e um valor unitário válido.";
  }
  return { ...data, inventory: [...data.inventory, { ...item, id: id(), name: item.name.trim() }] };
}

export function addProcedure(data: DemoData, procedure: Omit<Procedure, "id">): DemoData | string {
  const { name, duration, material, laboratory, taxes, cardFee, commission, margin } = procedure;
  if (!name.trim() || !Number.isInteger(duration) || duration < 1 || duration > 480 ||
    ![material, laboratory].every((value) => Number.isFinite(value) && value >= 0 && value <= 999999) ||
    ![taxes, cardFee, commission, margin].every((value) => Number.isFinite(value) && value >= 0 && value <= 100)) {
    return "Revise o nome, a duração, os custos e percentuais.";
  }
  return { ...data, procedures: [...data.procedures, { ...procedure, id: id(), name: name.trim() }] };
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
  return { ...data, documentDrafts: { ...data.documentDrafts, [key]: draft } };
}

export function addAestheticCase(data: DemoData, details: AestheticCaseDetails): DemoData | string {
  if (!data.patients.some(({ id }) => id === details.patientId) || !Object.hasOwn(aestheticTypes, details.type) || !Object.hasOwn(aestheticStages, details.stage)) {
    return "Selecione o paciente, o tipo e a etapa do planejamento.";
  }
  if (details.value !== null && (!Number.isFinite(details.value) || details.value < 0 || details.value > 9999999)) return "Informe um valor válido.";
  const item = {
    ...details,
    id: id(),
    teeth: details.teeth.trim(),
    shade: details.shade.trim().toUpperCase(),
    material: details.material.trim(),
    value: details.value === null ? null : Math.round(details.value * 100) / 100,
    photos: {},
  };
  return { ...data, aestheticCases: [...(data.aestheticCases ?? []), item] };
}

export function changeAestheticStage(data: DemoData, id: string, stage: AestheticStage): DemoData | string {
  if (!Object.hasOwn(aestheticStages, stage) || !data.aestheticCases?.some((item) => item.id === id)) return "Caso ou etapa indisponível.";
  return { ...data, aestheticCases: data.aestheticCases.map((item) => item.id === id ? { ...item, stage } : item) };
}

export function saveAestheticPhoto(data: DemoData, id: string, side: AestheticPhoto, url: string): DemoData | string {
  if ((side !== "before" && side !== "after") || !/^data:image\/(webp|jpeg);base64,/.test(url) || url.length > 190000) return "Escolha uma foto válida para comparar.";
  if (!data.aestheticCases?.some((item) => item.id === id)) return "Caso indisponível.";
  return { ...data, aestheticCases: data.aestheticCases.map((item) => item.id === id ? { ...item, photos: { ...item.photos, [side]: url } } : item) };
}

export function editSettings(data: DemoData, clinic: ClinicSettings, dentists: Dentist[]): DemoData | string {
  if (!clinic.name.trim() || !clinic.cro.trim() || !Number.isInteger(clinic.chairs) || clinic.chairs < 1 || clinic.chairs > 50 ||
    !Number.isFinite(clinic.hoursPerMonth) || clinic.hoursPerMonth <= 0 || clinic.hoursPerMonth > 744 || !Number.isFinite(clinic.monthlyGoal) || clinic.monthlyGoal <= 0 ||
    dentists.some((dentist) => !dentist.name.trim() || !dentist.cro.trim() || !Number.isFinite(dentist.commission) || dentist.commission < 0 || dentist.commission > 100)) {
    return "Revise os dados da clínica, os registros CRO e os percentuais da equipe.";
  }
  const team = data.dentists.map((current) => current.inactive ? current : dentists.find(({ id }) => id === current.id) ?? current);
  const emails = [...team.filter(({ inactive }) => !inactive).map(({ email }) => email?.trim().toLowerCase() ?? ""),
    ...(data.assistants ?? []).map(({ email }) => email.toLowerCase())];
  if (emails.some((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || new Set(emails).size !== emails.length) {
    return "Informe e-mails válidos e exclusivos para a equipe.";
  }
  return { ...data, clinic: { ...data.clinic, ...clinic }, dentists: team };
}
