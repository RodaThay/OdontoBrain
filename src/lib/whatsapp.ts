export const messageTags = [
  ["paciente", "Primeiro nome do paciente", "Maria"],
  ["paciente_completo", "Nome completo", "Maria Silva"],
  ["clinica", "Nome da sua clínica", ""],
  ["ultima_limpeza", "Data da última visita", "15/05/2026"],
] as const;

export const samplePatient = { paciente: "Maria", paciente_completo: "Maria Silva", ultima_limpeza: "15/05/2026" };
type TemplateVariables = Record<(typeof messageTags)[number][0], string>;
export type Variations = Record<string, string[]>;
export type SpecialDate = { id: string; title: string; day: string };

export const observances = [
  ["natal", "Natal"], ["ano-novo", "Ano Novo"], ["pascoa", "Páscoa"], ["maes", "Dia das Mães"],
  ["pais", "Dia dos Pais"], ["dentista", "Dia do Dentista (25/10)"],
  ["outubro-rosa", "Outubro Rosa (01/10)"], ["novembro-azul", "Novembro Azul (01/11)"],
] as const;
export const campaignLabels = { recall: "Retorno a cada 6 meses", birthday: "Aniversário", holiday: "Feriados & Datas Especiais" };
export const cooldownDefault = 5;
export const maxVariations = 12;

export function personalize(template: string, variables: TemplateVariables) {
  return template.replace(/\{\{(paciente|paciente_completo|clinica|ultima_limpeza)\}\}/g, (_, key: keyof TemplateVariables) => variables[key]);
}

export function generateVariations(message: string) {
  const text = message.trim();
  if (!text) return [];
  const greeting = text.match(/^(?:olá|oi|bom dia|boa tarde|boa noite)[,!]?\s*(\{\{paciente(?:_completo)?\}\})?[!,.]?\s*/iu);
  const name = greeting?.[1] ?? (text.includes("{{paciente_completo}}") ? "{{paciente_completo}}" : "{{paciente}}");
  const body = (greeting ? text.slice(greeting[0].length) : text).trim() || text;
  const title = body.charAt(0).toLocaleUpperCase("pt-BR") + body.slice(1);
  return [
    "Oi, " + name + "! Tudo bem? " + title,
    title + "\n\nUm abraço, " + name + "!",
    "Olá, " + name + "! 😊\n" + title,
  ].filter((candidate) => candidate !== text && candidate.length <= 2000);
}
