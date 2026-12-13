import { phoneField } from "@/lib/security/fields";
import { plainText } from "@/lib/security/plain-text";
import { costCategories, pricingSpecialties, normalizeSpecialty, type CostCategory } from "@/lib/calculations/pricing";
import { clinicDate, timeInMinutes, validDate } from "@/lib/demo-format";
import { normalize, type ImportKind, type ImportRow, type ImportValue } from "@/lib/data-import";
import { newPanoramicPlan } from "@/lib/quotes";
import { cashCategories } from "@/lib/calculations/finance";
import { appointmentStatuses, labStatusLabels, quoteStatuses, type Appointment, type CashCategory, type DemoData, type FinancialEntry, type Quote, type QuoteStatus } from "./demo-data";
import { uniqueId } from "./clinic-collaboration";
import { saveStockItem } from "./inventory";
import { addGuide, addLabJob, saveFixedCost, saveProcedure } from "./operations";

const localTime = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Sao_Paulo" });

function fail(message: string): never { throw new Error(message); }

function text(row: ImportRow, key: string, required = false, max = 160) {
  const result = plainText(String(row[key] ?? "")).trim();
  if (required && !result) fail("Preencha " + key + ".");
  if (result.length > max) fail(key + " deve ter até " + max + " caracteres.");
  return result;
}

function numeric(row: ImportRow, key: string, fallback?: number, min = 0, max = 999999, integer = false) {
  if (row[key] === "" || row[key] === undefined) {
    if (fallback === undefined) fail("Preencha " + key + ".");
    return fallback;
  }
  let raw = String(row[key]).trim().replace(/^R\$\s*/i, "").replace(/\s/g, "");
  if (raw.includes(",")) raw = raw.replace(/\./g, "").replace(",", ".");
  const value = Number(raw);
  if (!raw || !/^[-+]?\d+(?:\.\d+)?$/.test(raw) || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) fail("Valor inválido para " + key + ".");
  return value;
}

function isoDate(raw: string, key: string) {
  const br = raw.match(/^(\d{2})[/.\-](\d{2})[/.\-](\d{4})$/);
  const compact = raw.match(/^(\d{4})(\d{2})(\d{2})$/);
  const date = br ? [br[3], br[2], br[1]].join("-") : compact ? compact.slice(1).join("-") : raw;
  return validDate(date) ? date : fail("Data inválida em " + key + ". Use AAAA-MM-DD ou DD/MM/AAAA.");
}

function date(row: ImportRow, key: string, fallback?: string) {
  const raw = text(row, key, fallback === undefined);
  return raw ? isoDate(raw, key) : fallback!;
}

function dateTime(row: ImportRow) {
  const raw = text(row, "data_hora", true);
  const parts = raw.match(/^(\S+?)[T ](\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/i);
  if (!parts || !/^([01]\d|2[0-3]):[0-5]\d$/.test(parts[2])) return fail("Use data e horário válidos em data_hora.");
  const day = isoDate(parts[1], "data_hora");
  if (!parts[3]) return { date: day, time: parts[2] };
  const timestamp = new Date(day + "T" + parts[2] + ":00" + parts[3]);
  if (!Number.isFinite(timestamp.getTime())) fail("Fuso horário inválido.");
  return { date: clinicDate(timestamp), time: localTime.format(timestamp) };
}

function reference(value: string, options: { id: string; name: string; code?: string }[], field: string) {
  const match = options.filter((item) => item.id === value || normalize(item.name) === normalize(value) || (item.code && normalize(item.code) === normalize(value)));
  if (match.length !== 1) fail(field + (match.length ? " ambíguo. Use o ID ou código." : " não encontrado na clínica."));
  return match[0].id;
}

function patientId(row: ImportRow, data: DemoData, required = true) {
  const name = text(row, "paciente", required);
  if (!name) return "";
  const index = new Map(Object.entries(data.agendaPatientNames ?? {}).map(([id, name]) => [id, { id, name, code: undefined as string | undefined }]));
  data.patients.forEach((patient) => index.set(patient.id, patient));
  return reference(name, [...index.values()], "Paciente");
}

function dentistId(row: ImportRow, data: DemoData, required = true) {
  const name = text(row, "dentista", required);
  return name ? reference(name, data.dentists.filter(({ inactive }) => !inactive), "Dentista") : undefined;
}

function choice<T extends string>(value: string, options: Record<T, string>, fallback: T, aliases?: Record<string, T>): T {
  const key = normalize(value);
  if (!key) return fallback;
  if (aliases && Object.hasOwn(aliases, key)) return aliases[key];
  const match = (Object.entries(options) as [T, string][]).find(([id, label]) => normalize(id) === key || normalize(label) === key);
  return match ? match[0] : fail("Opção desconhecida: " + value + ".");
}

function consent(value: ImportValue | undefined) {
  if (value === undefined || value === "") return false;
  const normalized = normalize(String(value));
  if (["sim", "true", "yes", "1"].includes(normalized)) return true;
  if (["nao", "false", "no", "0"].includes(normalized)) return false;
  return fail("Use sim ou não em whatsapp_opt_in.");
}

function specialty(row: ImportRow, required = true) {
  const value = text(row, "especialidade", required);
  if (!value) return "Dentística" as const;
  const normalized = normalize(value);
  const known = [...pricingSpecialties, "Prótese Convencional", "Implante - Cirúrgica", "Implante - Protética", "Implantodontia", "Estética", "Radiologia", "Urgências"].find((item) => normalize(item) === normalized);
  return known ? normalizeSpecialty(known) : fail("Especialidade não reconhecida.");
}

export function hasSchedulingConflict(candidate: Omit<Appointment, "id" | "status"> & { id?: string }, appointments: Appointment[]) {
  const start = timeInMinutes(candidate.time);
  return appointments.some((item) => {
    if (item.id === candidate.id || item.date !== candidate.date || item.status === "canceled" || item.status === "noShow") return false;
    if (item.chair !== candidate.chair && item.dentistId !== candidate.dentistId && item.patientId !== candidate.patientId) return false;
    const itemStart = timeInMinutes(item.time);
    return start < itemStart + item.duration && itemStart < start + candidate.duration;
  });
}

function importFinance(kind: "cash" | "receivables" | "insurance", row: ImportRow, data: DemoData) {
  const dueOn = date(row, "vencimento");
  const amount = numeric(row, "valor", undefined, 0.01);
  const description = text(row, "descricao", true, 240);
  const importRef = text(row, "referencia_extrato", false, 240);
  if (importRef && (data.cashEntries.some((item) => item.importRef === importRef) || data.financialEntries.some((item) => item.importRef === importRef))) fail("Este lançamento OFX já foi importado.");
  const rawDirection = normalize(text(row, "tipo", kind === "cash"));
  if (rawDirection && !["receipt", "credit", "deposit", "receita", "entrada", "income", "despesa", "saida", "expense", "debit"].includes(rawDirection)) fail("Use receita ou despesa em tipo.");
  const expense = ["despesa", "saida", "expense", "debit"].includes(rawDirection);
  const category = text(row, "categoria");
  const status = choice(text(row, "status"), { open: "Em aberto", received: "Recebido", denied: "Glosa" }, "open",
    { paid: "received", pago: "received", recebido: "received", recebida: "received", baixado: "received", pendente: "open", pending: "open", vencido: "open", overdue: "open", glosado: "denied" });
  const paidOn = date(row, "data_pagamento", status === "received" ? dueOn : "");
  if (paidOn && (status !== "received" || paidOn > clinicDate())) fail("A data do pagamento só pode ser informada para um lançamento recebido e não pode estar no futuro.");
  if (kind === "cash") {
    if (status === "denied") fail("Glosas devem ser importadas em Convênios.");
    const cashCategory: CashCategory = Object.keys(cashCategories).find((key) => normalize(key) === normalize(category) || normalize(cashCategories[key as CashCategory]) === normalize(category)) as CashCategory
      ?? (expense ? "otherExpense" : "otherIncome");
    if (expense === (cashCategory === "otherIncome")) fail("A categoria não corresponde ao tipo de lançamento.");
    return { ...data, cashEntries: [...data.cashEntries, { id: uniqueId(), description, date: paidOn || dueOn, dueOn, amount, category: cashCategory, categoryLabel: category || undefined, status, importRef: importRef || undefined }] };
  }
  if (expense) fail("Importe despesas no Fluxo de Caixa.");
  if (kind === "receivables" && status === "denied") fail("Glosas devem ser importadas em Convênios.");
  const entry: FinancialEntry = {
    id: uniqueId(), patientId: patientId(row, data, kind === "insurance"), dentistId: dentistId(row, data, kind === "insurance"),
    description, amount, dueOn, billedOn: paidOn && paidOn < dueOn ? paidOn : dueOn, status, receivedOn: paidOn || undefined,
    categoryLabel: category || undefined, importRef: importRef || undefined,
  };
  if (kind === "insurance") {
    const payer = text(row, "operadora") || category;
    const guide = text(row, "guia") || importRef;
    const result = addGuide(data, { ...entry, payer, guide, denialReason: text(row, "motivo_glosa") });
    if (typeof result === "string") fail(result);
    const added = result.financialEntries.at(-1)!;
    return { ...result, financialEntries: [...data.financialEntries, { ...added, ...entry, guide, payer, denialReason: added.denialReason }] };
  }
  return { ...data, financialEntries: [...data.financialEntries, entry] };
}

function addRow(kind: ImportKind, row: ImportRow, data: DemoData, doctor: boolean, quoteRefs: Map<string, string>): DemoData | string {
  switch (kind) {
    case "patients": {
      const id = crypto.randomUUID();
      const birthDate = date(row, "data_nascimento", "");
      const lastCleaningDate = date(row, "ultima_limpeza", "");
      if (birthDate > clinicDate() || lastCleaningDate > clinicDate() || (birthDate && lastCleaningDate && lastCleaningDate < birthDate)) fail("Confira as datas do paciente.");
      const phone = text(row, "telefone", false, 32);
      if (!phoneField.safeParse(phone).success) fail("Telefone inválido.");
      return { ...data, patients: [...data.patients, { id, name: text(row, "nome", true, 100), phone, code: "PAC-" + id.slice(0, 8).toUpperCase(), birthDate: birthDate || undefined,
        lastCleaningDate: lastCleaningDate || undefined, whatsappOptIn: consent(row.whatsapp_opt_in), notes: text(row, "observacoes", false, 2400) }] };
    }
    case "agenda": {
      const name = text(row, "procedimento", true);
      const procedure = data.procedures.find((item) => item.id === name || normalize(item.name) === normalize(name));
      const when = dateTime(row);
      const appointment: Appointment = { id: uniqueId(), patientId: patientId(row, data), dentistId: dentistId(row, data)!,
        procedureId: procedure?.id ?? "importado", procedureName: procedure?.name ?? name, ...when,
        duration: numeric(row, "duracao_min", procedure?.duration ?? 30, 1, 480, true),
        chair: numeric(row, "cadeira", 1, 1, Math.max(data.clinic.chairs, ...data.appointments.map((item) => item.chair)), true),
        status: choice(text(row, "status"), appointmentStatuses, "scheduled", { booked: "scheduled", cancelled: "canceled", missed: "noShow", realizado: "completed" }) };
      if (timeInMinutes(appointment.time) + appointment.duration > 1440) fail("A consulta precisa terminar no mesmo dia.");
      if (!["canceled", "noShow"].includes(appointment.status) && hasSchedulingConflict(appointment, data.appointments)) fail("Consulta em conflito com a cadeira, o paciente ou o dentista.");
      return { ...data, appointments: [...data.appointments, appointment] };
    }
    case "fixedCosts":
      return saveFixedCost(data, { name: text(row, "nome", true, 100), amount: numeric(row, "valor"),
        category: choice(text(row, "categoria", true), costCategories, "administration" as CostCategory) });
    case "pricing": {
      const price = numeric(row, "preco_atual");
      return saveProcedure(data, { name: text(row, "procedimento", true), specialty: specialty(row),
        duration: numeric(row, "duracao_min", undefined, 1, 480, true), material: numeric(row, "custo_variavel", 0),
        laboratory: numeric(row, "laboratorio", 0), currentPrice: price, desiredPrice: price, rateOverrides: {}, dentistPay: { kind: "fixed", value: 0 } });
    }
    case "cash": case "receivables": case "insurance": return importFinance(kind, row, data);
    case "stock": {
      const cost = numeric(row, "custo_unitario", 0);
      if (!doctor && cost) fail("Seu perfil não pode cadastrar custo unitário. Deixe esse campo vazio ou zero.");
      return saveStockItem(data, { name: text(row, "nome", true), minimum: numeric(row, "estoque_minimo", 0, 0, 999999, true),
        unitCost: doctor ? cost : undefined,
        category: text(row, "categoria"), unit: text(row, "unidade"), supplier: text(row, "fornecedor"),
        expiresOn: date(row, "validade", ""), registeredOn: clinicDate() }, undefined, numeric(row, "quantidade", undefined, 0, 999999, true));
    }
    case "lab": {
      const sentOn = date(row, "data_envio", "");
      const dueOn = date(row, "previsao_entrega");
      if (sentOn && sentOn > dueOn) fail("A previsão de entrega vem antes do envio.");
      return addLabJob(data, { patientId: patientId(row, data), laboratory: text(row, "laboratorio", true), description: text(row, "trabalho", true),
        dueOn, sentOn: sentOn || undefined, amount: numeric(row, "valor", 0), status: choice(text(row, "status"), labStatusLabels, "inProgress",
          { pending: "inProgress", overdue: "late", completed: "delivered" }) });
    }
    case "quotes": {
      const patient = patientId(row, data);
      const dentist = dentistId(row, data)!;
      const procedure = text(row, "procedimento");
      const amount = numeric(row, "valor", 0);
      const status = choice<QuoteStatus>(text(row, "status"), quoteStatuses, "presentation", { draft: "presentation", sent: "negotiation" });
      if (status === "approved") fail("Aprove o orçamento no estúdio para gerar as parcelas.");
      if (!doctor && (procedure || amount || status !== "presentation")) fail("Seu cargo pode importar apenas orçamentos vazios em apresentação.");
      if (!procedure && amount) fail("Informe o procedimento para registrar o valor.");
      const followUp = date(row, "follow_up", "");
      const item = procedure ? { id: uniqueId(), phase: numeric(row, "fase", 1, 1, 100, true), specialty: specialty(row, false),
        procedure, region: text(row, "regiao"), amount, notes: "" } : undefined;
      const key = text(row, "referencia");
      const existing = key ? data.quotes.find(({ id }) => id === quoteRefs.get(key)) : undefined;
      if (existing) {
        if (existing.patientId !== patient || existing.dentistId !== dentist || existing.status !== status || existing.followUp !== followUp) fail("As linhas da mesma referência precisam ter paciente, dentista, estágio e follow-up iguais.");
        if (!item) return data;
        return { ...data, quotes: data.quotes.map((quote) => quote.id === existing.id ? { ...quote, items: [...quote.items, item] } : quote) };
      }
      const quote: Quote = { id: "OB-" + uniqueId().slice(0, 12).toUpperCase(), patientId: patient, dentistId: dentist, status, followUp, items: item ? [item] : [], panoramic: newPanoramicPlan() };
      if (key) quoteRefs.set(key, quote.id);
      return { ...data, quotes: [...data.quotes, quote] };
    }
    case "documents":
      return { ...data, importedDocuments: [...(data.importedDocuments ?? []), {
        id: uniqueId(), name: text(row, "titulo", true), content: text(row, "conteudo", true, 8000),
      }] };
  }
}

export function prepareImport(kind: ImportKind, rows: ImportRow[], data: DemoData, doctor: boolean, academic: boolean) {
  const quoteRefs = new Map<string, string>();
  const errors: { row: number; message: string }[] = [];
  let next = data;
  rows.forEach((row, index) => {
    try {
      const prepared = addRow(kind, row, next, doctor, quoteRefs);
      if (typeof prepared === "string") return fail(prepared);
      if (kind === "quotes" && academic && prepared.quotes.some((quote) => !next.quotes.includes(quote) && quote.status !== "presentation")) {
        return fail("No plano Estudante, use o estágio Apresentação.");
      }
      next = prepared;
    } catch (error) {
      errors.push({ row: index + 1, message: error instanceof Error ? error.message : "Erro ao validar a linha." });
    }
  });
  return { next, errors };
}
