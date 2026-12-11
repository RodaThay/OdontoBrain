export const planNames = {
  estudante: "Estudante",
  basico: "Básico",
  pro: "Pro",
  scale: "Clínica Scale",
} as const;

export type PlanTier = keyof typeof planNames;
export const memberLimits = { estudante: 0, basico: 0, pro: 2, scale: Infinity } satisfies Record<PlanTier, number>;

const rank: Record<PlanTier, number> = { estudante: 0, basico: 1, pro: 2, scale: 3 };
const requirements = {
  dashboard: "estudante", patients: "estudante", agenda: "estudante", studio: "estudante", odontogram: "estudante", simulator: "estudante",
  commercial: "basico", pricing: "basico", cash: "basico", receivables: "basico", documents: "basico",
  whatsapp: "pro", dre: "pro", stock: "pro", laboratory: "pro", team: "pro", insurance: "pro", commissions: "pro",
} satisfies Record<string, PlanTier>;

export type PlanFeature = keyof typeof requirements;

export const featureNames: Record<PlanFeature, string> = {
  dashboard: "Início", patients: "Pacientes", agenda: "Agenda", studio: "Estúdio de Panorâmica", odontogram: "Odontograma",
  simulator: "Simulador de Hora Clínica", commercial: "Orçamentos comerciais", pricing: "Precificação e Markup",
  cash: "Fluxo de Caixa", receivables: "Recebíveis", documents: "Documentos", whatsapp: "Agente WhatsApp", dre: "Relatórios e DRE",
  stock: "Estoque", laboratory: "Laboratório", team: "Equipe e acessos", insurance: "Convênios e Glosas", commissions: "Comissões",
};

const routes: Record<string, PlanFeature> = {
  "/dashboard": "dashboard", "/pacientes": "patients", "/agenda": "agenda", "/orcamentos": "studio",
  "/odontograma": "odontogram", "/precificacao": "simulator", "/documentos": "documents", "/whatsapp": "whatsapp",
  "/financeiro/caixa": "cash", "/financeiro/recebiveis": "receivables", "/financeiro/convenios": "insurance",
  "/financeiro/comissoes": "commissions", "/financeiro/dre": "dre", "/estoque": "stock", "/laboratorio": "laboratory",
  "/configuracoes": "team",
};

export function parsePlan(value: unknown): PlanTier {
  return typeof value === "string" && Object.hasOwn(planNames, value) ? value as PlanTier : "pro";
}

export function requiredPlan(feature: PlanFeature) {
  return requirements[feature];
}

export function hasFeature(plan: PlanTier, feature: PlanFeature) {
  return rank[plan] >= rank[requiredPlan(feature)];
}

export function routeFeature(pathname: string) {
  return Object.entries(routes).find(([route]) => pathname === route || pathname.startsWith(`${route}/`))?.[1];
}
