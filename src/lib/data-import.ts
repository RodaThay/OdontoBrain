import { plainText } from "@/lib/security/plain-text";

export type ImportValue = string | number | boolean;
export type ImportRow = Record<string, ImportValue>;
type Field = readonly [name: string, aliases: string, example: ImportValue];
const patient: Field = ["paciente", "patient,patient_name,patient_id", "Maria Souza"];
const dentist: Field = ["dentista", "dentist,dentist_name,dentist_id", "Dra. Laura Mendes"];
const description: Field = ["descricao", "description,memo,name,historico", "Consulta de avaliação"];
const amount: Field = ["valor", "amount,total,value", "150,00"];
const due: Field = ["vencimento", "due_date,date,data,data_vencimento", "2026-12-15"];
const status: Field = ["status", "situacao,state", "Em aberto"];
const finance: Field[] = [["tipo", "type,direction", "receita"], ["categoria", "category", "Outras entradas"], description, amount, due, status, ["data_pagamento", "paid_at,payment_date,data_recebimento", ""]];
const procedure: Field = ["procedimento", "procedure,procedure_name,treatment", "Avaliação clínica"];
const specialty: Field = ["especialidade", "specialty", "Dentística"];
export const importDefinitions = {
  patients: { feature: "patients", title: "Pacientes", fields: [["nome", "name,full_name,nome_completo", "Maria Souza"], ["telefone", "phone,whatsapp,celular", "11987654321"], ["data_nascimento", "birth_date,birthday,nascimento", "1990-04-09"], ["ultima_limpeza", "last_cleaning_date,last_cleaning", "2026-08-01"], ["whatsapp_opt_in", "opt_in,consent,autoriza_whatsapp", "sim"], ["observacoes", "notes,observacao,anotacoes", ""]] },
  agenda: { feature: "agenda", title: "Agenda", fields: [patient, dentist, procedure, ["data_hora", "scheduled_at,datetime,date_time,inicio", "2026-12-15 09:30"], ["status", "state,situacao", "Agendado"], ["duracao_min", "duration,minutes", "30"], ["cadeira", "chair,room", "1"]] },
  fixedCosts: { feature: "simulator", title: "Custos fixos", fields: [["categoria", "category", "Estrutura e Utilidades"], ["nome", "name,cost,descricao", "Aluguel"], amount] },
  pricing: { feature: "pricing", title: "Tabela de procedimentos", fields: [procedure, specialty, ["duracao_min", "duration,duration_minutes,minutes,duracao", "30"], ["preco_atual", "current_price,price,preco", "150,00"], ["custo_variavel", "variable_cost,material,custo_material", "20,00"], ["laboratorio", "laboratory,lab_cost", ""]] },
  cash: { feature: "cash", title: "Fluxo de Caixa", fields: finance },
  receivables: { feature: "receivables", title: "Recebíveis", fields: [...finance, patient, dentist] },
  insurance: { feature: "insurance", title: "Convênios", fields: [...finance, patient, dentist, ["operadora", "payer,insurer,convenio", "Convênio Exemplo"], ["guia", "guide,claim_number", "001"], ["motivo_glosa", "denial_reason", ""]] },
  stock: { feature: "stock", title: "Estoque", fields: [["nome", "name,item,material", "Luva de procedimento"], ["categoria", "category", "Proteção"], ["quantidade", "quantity,qty", "20"], ["estoque_minimo", "minimum,minimum_stock,min_stock", "5"], ["unidade", "unit", "caixa"], ["custo_unitario", "unit_cost,cost", "0,00"], ["fornecedor", "supplier,vendor", "Dental Exemplo"], ["validade", "expires_on,expiry_date", ""]] },
  lab: { feature: "laboratory", title: "Laboratório", fields: [patient, ["laboratorio", "laboratory,lab", "Laboratório Exemplo"], ["trabalho", "work,description,descricao", "Coroa de zircônia"], ["data_envio", "sent_on,sent_at", "2026-12-08"], ["previsao_entrega", "due_date,delivery_date,prazo", "2026-12-16"], amount, ["status", "state,situacao", "Em andamento"]] },
  quotes: { feature: "studio", title: "Orçamentos & Raio-X", fields: [["referencia", "reference,quote_id,budget_id,orcamento", "OB-001"], patient, dentist, procedure, specialty, ["fase", "phase", "1"], ["regiao", "region,teeth,dentes", "36"], amount, ["follow_up", "followup,follow_up_date,retorno", ""], ["status", "state,situacao", "Apresentação"]] },
  documents: { feature: "documents", title: "Modelos de documentos", fields: [["titulo", "title,name,nome", "Orientações pós-consulta"], ["conteudo", "content,text,corpo", "Inclua aqui as orientações da clínica."]] },
} satisfies Record<string, { feature: import("@/lib/plans").PlanFeature; title: string; fields: Field[] }>;

export type ImportKind = keyof typeof importDefinitions;
export const isFinanceImport = (kind: ImportKind) => kind === "cash" || kind === "receivables" || kind === "insurance";
export const normalize = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

export const maxImportRows = 500;
const maxBytes = 8 * 1024 * 1024;

export function mapRows(source: Record<string, unknown>[], kind: ImportKind) {
  const fields = importDefinitions[kind].fields;
  const aliases = new Map<string, string>();
  for (const [key, names] of fields) {
    for (const name of [key, ...names.split(",")]) aliases.set(normalize(name), key);
  }
  const mapped = source.map((row) => {
    const result: ImportRow = {};
    for (const [header, value] of Object.entries(row)) {
      const key = aliases.get(normalize(header));
      if (!key || value === undefined || value === null || value === "") continue;
      if (Object.hasOwn(result, key)) throw new Error("Há duas colunas preenchidas para " + key + ".");
      if (value instanceof Date) {
        if (!Number.isFinite(value.getTime())) throw new Error("Há uma data inválida na planilha.");
        result[key] = value.toISOString().slice(0, key === "data_hora" ? 16 : 10);
      } else if (typeof value === "string") result[key] = plainText(value);
      else if (typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value))) result[key] = value;
      else throw new Error("A coluna " + key + " precisa conter um valor simples.");
    }
    return result;
  });
  if (!mapped.some((row) => Object.keys(row).length)) throw new Error("Nenhum cabeçalho foi reconhecido. Confira o modelo CSV.");
  return mapped;
}

function readOfx(text: string): ImportRow[] {
  const blocks = text.match(/<STMTTRN(?=[\s>])[^>]*>[\s\S]*?(?=<\/STMTTRN\s*>|<STMTTRN(?=[\s>])|<\/BANKTRANLIST\s*>)/gi) ?? [];
  if (!blocks.length) throw new Error("O extrato não contém lançamentos OFX.");
  const tag = (entry: string, name: string) => entry.match(new RegExp("<" + name + "\\s*>\\s*([^<\\r\\n]+)", "i"))?.[1].trim() ?? "";
  return blocks.map((entry) => {
    const raw = tag(entry, "TRNAMT");
    const date = tag(entry, "DTPOSTED");
    const value = Number(raw.replace(",", "."));
    const fitId = tag(entry, "FITID");
    return {
      tipo: raw === "" ? "" : (value < 0 ? "despesa" : "receita"),
      descricao: (tag(entry, "MEMO") || tag(entry, "NAME") || tag(entry, "TRNTYPE")).replaceAll("&amp;", "&"),
      valor: Number.isFinite(value) ? Math.abs(value) : raw,
      vencimento: date.slice(0, 8), status: "pago",
      referencia_extrato: fitId ? [tag(text, "BANKID"), tag(text, "ACCTID"), fitId].filter(Boolean).join(":") : "",
    };
  });
}

export async function parseImport(file: File, kind: ImportKind): Promise<ImportRow[]> {
  if (!file.size || file.size > maxBytes) throw new Error("Envie um arquivo de até 8 MB.");
  const extension = file.name.split(".").at(-1)?.toLowerCase();
  const bytes = await file.arrayBuffer();
  const decoded = () => {
    try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
    catch { return new TextDecoder("windows-1252").decode(bytes); }
  };
  let rows: unknown;
  if (extension === "ofx" && isFinanceImport(kind)) {
    rows = readOfx(decoded());
    if ((rows as ImportRow[]).length > maxImportRows) throw new Error("Divida o extrato em lotes de até " + maxImportRows + " lançamentos.");
    return rows as ImportRow[];
  }
  if (extension === "json") rows = JSON.parse(decoded());
  else if (extension === "csv" || extension === "xls" || extension === "xlsx") {
    const { read, utils } = await import("xlsx");
    const workbook = read(extension === "csv" ? decoded() : bytes, { type: extension === "csv" ? "string" : "array", raw: true, cellDates: true, sheetRows: maxImportRows + 2 });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    rows = sheet ? utils.sheet_to_json(sheet, { defval: "", raw: true }) : [];
  } else throw new Error("Formato de arquivo não aceito para este módulo.");
  if (!Array.isArray(rows) || !rows.length || rows.some((row) => !row || typeof row !== "object" || Array.isArray(row))) {
    throw new Error("O arquivo precisa conter uma tabela ou uma lista JSON de registros.");
  }
  if (rows.length > maxImportRows) throw new Error("Divida o arquivo em lotes de até " + maxImportRows + " linhas.");
  return mapRows(rows, kind);
}

export function csvTemplate(kind: ImportKind) {
  const fields = importDefinitions[kind].fields;
  const cell = (value: ImportValue) => '"' + String(value).replaceAll('"', '""') + '"';
  return "\uFEFF" + [fields.map(([key]) => cell(key)).join(";"), fields.map(([, , example]) => cell(example)).join(";")].join("\r\n");
}
