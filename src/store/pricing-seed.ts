import { defaultPricing, type FixedCost, type PricingProcedure, type PricingSpecialty } from "@/lib/calculations/pricing";

export const demoFixedCosts: FixedCost[] = [
  { id: "draw", name: "Pró-labore", amount: 5000, category: "team" },
  { id: "team", name: "Salários/Benefícios", amount: 7100, category: "team" },
  { id: "vacation", name: "Férias/13º", amount: 1120, category: "team" },
  { id: "payroll", name: "GPS/FGTS", amount: 960, category: "team" },
  { id: "rent", name: "Aluguel/Condomínio/IPTU", amount: 4200, category: "structure" },
  { id: "utilities", name: "Energia/Água", amount: 780, category: "structure" },
  { id: "internet", name: "Internet/Telefone", amount: 220, category: "structure" },
  { id: "maintenance", name: "Manutenção Equipamentos", amount: 450, category: "maintenance" },
  { id: "dental", name: "Dental", amount: 350, category: "maintenance" },
  { id: "waste", name: "Taxas/Lixo Séptico", amount: 250, category: "maintenance" },
  { id: "accounting", name: "Contabilidade", amount: 730, category: "administration" },
  { id: "cro", name: "CRO", amount: 95, category: "administration" },
  { id: "software", name: "Software", amount: 570, category: "administration" },
  { id: "marketing", name: "Marketing", amount: 400, category: "administration" },
  { id: "reserve", name: "Fundo de Reserva", amount: 650, category: "administration" },
];

type ProcedureSeed = [id: string, name: string, specialty: PricingSpecialty, minutes: number, material: number, lab: number, current: number, desired: number];

const catalog: ProcedureSeed[] = [
  ["avaliacao", "Avaliação clínica", "Dentística", 30, 14, 0, 180, 250],
  ["resina", "Restauração em resina", "Dentística", 60, 74, 0, 480, 620],
  ["resina-1", "Restauração em resina · 1 face", "Dentística", 40, 48, 0, 340, 430],
  ["resina-2", "Restauração em resina · 2 faces", "Dentística", 50, 62, 0, 410, 530],
  ["resina-3", "Restauração em resina · 3 faces", "Dentística", 60, 74, 0, 480, 620],
  ["endodontia-anterior", "Canal anterior", "Endodontia", 60, 112, 0, 850, 1050],
  ["endodontia-pre", "Canal pré-molar", "Endodontia", 75, 145, 0, 1150, 1450],
  ["endodontia", "Canal molar", "Endodontia", 90, 180, 0, 1450, 1750],
  ["profilaxia", "Profilaxia / Limpeza", "Periodontia", 45, 32, 0, 280, 360],
  ["raspagem", "Raspagem periodontal por quadrante", "Periodontia", 45, 55, 0, 390, 510],
  ["coroa", "Coroa em zircônia", "Prótese Convencional", 120, 185, 670, 1990, 2420],
  ["coroa-porcelana", "Coroa de porcelana", "Prótese Convencional", 110, 152, 560, 1580, 2100],
  ["ppr", "Prótese parcial removível (PPR)", "Prótese Convencional", 140, 185, 740, 2150, 2680],
  ["protese-total", "Prótese total", "Prótese Convencional", 150, 195, 820, 2190, 2900],
  ["exodontia", "Exodontia simples", "Cirurgia", 45, 58, 0, 390, 520],
  ["siso", "Exodontia de siso", "Cirurgia", 75, 105, 0, 720, 950],
  ["implante", "Implante unitário", "Implante - Cirúrgica", 120, 620, 0, 2350, 2950],
  ["coroa-implante", "Coroa sobre implante", "Implante - Protética", 90, 280, 680, 2400, 2890],
  ["orto-manutencao", "Manutenção ortodôntica", "Ortodontia", 30, 38, 0, 195, 290],
  ["rx-periapical", "Radiografia periapical", "Radiologia", 15, 18, 0, 75, 115],
  ["clareamento", "Clareamento em consultório", "Estética", 60, 178, 0, 1450, 1600],
  ["faceta-resina", "Faceta direta em resina", "Estética", 90, 140, 0, 790, 1020],
  ["toxina", "Toxina botulínica", "Harmonização Orofacial", 60, 460, 0, 1450, 1690],
  ["urgencia", "Consulta de urgência odontológica", "Urgências", 40, 55, 0, 260, 370],
];

export const demoProcedures: PricingProcedure[] = catalog.map(([id, name, specialty, duration, material, laboratory, currentPrice, desiredPrice]) => ({
  id, name, specialty, duration, material, laboratory, currentPrice, desiredPrice, rateOverrides: {}, dentistPay: { kind: "fixed", value: 0 },
}));

type LegacyCost = Omit<FixedCost, "category"> & Partial<Pick<FixedCost, "category">>;
type LegacyProcedure = Pick<PricingProcedure, "id" | "name" | "duration" | "material" | "laboratory"> & { taxes?: number; cardFee?: number; commission?: number };

export function migrateFixedCosts(costs: LegacyCost[]): FixedCost[] {
  const formerNames: Record<string, string> = { team: "Equipe", rent: "Aluguel", software: "Softwares" };
  const migrated = costs.map((cost): FixedCost => {
    const seed = demoFixedCosts.find(({ id }) => id === cost.id);
    const name = seed && formerNames[cost.id] === cost.name ? seed.name : cost.name;
    return { ...cost, name, category: cost.category ?? seed?.category ?? "administration" };
  });
  return [...migrated, ...demoFixedCosts.filter(({ id }) => !migrated.some((cost) => cost.id === id)).map((cost) => ({ ...cost, amount: 0 }))];
}

export function migrateProcedures(procedures: (LegacyProcedure | PricingProcedure)[]): PricingProcedure[] {
  const formerNames: Record<string, string> = { endodontia: "Endodontia", implante: "Implante", profilaxia: "Profilaxia" };
  const existing = procedures.filter(({ id }) => id !== "placa").map((procedure): PricingProcedure => {
    if ("specialty" in procedure) return procedure;
    const { id, name, duration, material, laboratory, taxes, cardFee, commission } = procedure;
    const seed = demoProcedures.find((item) => item.id === id);
    return {
      id, name: seed && formerNames[id] === name ? seed.name : name, duration, material, laboratory, specialty: seed?.specialty ?? "Dentística",
      currentPrice: seed?.currentPrice ?? 0, desiredPrice: seed?.desiredPrice ?? 0,
      rateOverrides: { taxes: taxes ?? defaultPricing.rates.taxes, cardFee: cardFee ?? defaultPricing.rates.cardFee, commission: commission ?? defaultPricing.rates.commission },
      dentistPay: { kind: "fixed", value: 0 },
    };
  });
  return [...existing, ...demoProcedures.filter(({ id }) => !existing.some((item) => item.id === id))];
}
