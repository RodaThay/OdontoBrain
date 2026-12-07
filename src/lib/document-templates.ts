export const documentTemplates = {
  anamnese: {
    title: "Anamnese",
    fields: ["Queixa principal", "Histórico médico e odontológico", "Alergias e reações conhecidas", "Medicamentos em uso", "Observações"],
  },
  tcle: {
    title: "Termo de Consentimento (TCLE)",
    fields: ["Procedimento proposto e objetivo", "Benefícios esperados", "Riscos e possíveis intercorrências", "Alternativas discutidas", "Dúvidas esclarecidas", "Manifestação do paciente ou responsável"],
  },
  receita: {
    title: "Receituário",
    fields: ["Medicamento, concentração e apresentação", "Quantidade", "Via e modo de uso", "Frequência e duração", "Orientações do profissional"],
  },
  atestado: {
    title: "Atestado Odontológico",
    fields: ["Declaração do profissional", "Data e horário do atendimento", "Período indicado", "Observações"],
  },
  exames: {
    title: "Solicitação de Exames",
    fields: ["Exames solicitados", "Indicação clínica", "Região / dentes", "Orientações para a realização"],
  },
} as const;

export type DocumentKind = keyof typeof documentTemplates;
