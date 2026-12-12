import { defaultPricing, normalizeSpecialty, type FixedCost, type PricingProcedure, type PricingSpecialty } from "@/lib/calculations/pricing";

export const demoFixedCosts: FixedCost[] = [
  { id: "standard-team-1", name: "Pró-labore", amount: 0, category: "team" },
  { id: "standard-team-2", name: "Salários Funcionários / Condução / Alimentação / Cesta Básica", amount: 0, category: "team" },
  { id: "standard-team-3", name: "Exames Admissional / Demissional", amount: 0, category: "team" },
  { id: "standard-team-4", name: "Provisionamento férias e 13º", amount: 0, category: "team" },
  { id: "standard-team-5", name: "Rescisões", amount: 0, category: "team" },
  { id: "standard-team-6", name: "GPS", amount: 0, category: "team" },
  { id: "standard-team-7", name: "FGTS", amount: 0, category: "team" },
  { id: "standard-team-8", name: "Prime / Select", amount: 0, category: "team" },
  { id: "standard-team-9", name: "Sindicatos", amount: 0, category: "team" },
  { id: "standard-team-10", name: "Uniforme", amount: 0, category: "team" },
  { id: "standard-structure-1", name: "Aluguel / IPTU / Condomínio", amount: 0, category: "structure" },
  { id: "standard-structure-2", name: "Energia / Água", amount: 0, category: "structure" },
  { id: "standard-structure-3", name: "Telefonia / Internet", amount: 0, category: "structure" },
  { id: "standard-structure-4", name: "Segurança / Alarme", amount: 0, category: "structure" },
  { id: "standard-structure-5", name: "Dedetização", amount: 0, category: "structure" },
  { id: "standard-maintenance-1", name: "Manutenções: Computadores (CPU) / Equipamentos Odontológicos / Geral", amount: 0, category: "maintenance" },
  { id: "standard-maintenance-2", name: "Material Higiene / Limpeza", amount: 0, category: "maintenance" },
  { id: "standard-maintenance-3", name: "Brindes / Kit Higiene", amount: 0, category: "maintenance" },
  { id: "standard-maintenance-4", name: "Café e açúcar (comes e bebes)", amount: 0, category: "maintenance" },
  { id: "standard-maintenance-5", name: "Dental", amount: 0, category: "maintenance" },
  { id: "standard-administration-1", name: "Contabilidade", amount: 0, category: "administration" },
  { id: "standard-administration-2", name: "Taxas: Licença / Lixo séptico / Publicidade", amount: 0, category: "administration" },
  { id: "standard-administration-3", name: "Assistência Jurídica", amount: 0, category: "administration" },
  { id: "standard-administration-4", name: "CRO", amount: 0, category: "administration" },
  { id: "standard-administration-5", name: "Encargos bancários", amount: 0, category: "administration" },
  { id: "standard-administration-6", name: "Software", amount: 0, category: "administration" },
  { id: "standard-administration-7", name: "Gráfica", amount: 0, category: "administration" },
  { id: "standard-administration-8", name: "Site (domínio / hospedagem)", amount: 0, category: "administration" },
  { id: "standard-administration-9", name: "Marketing (empresa + patrocínio)", amount: 0, category: "administration" },
  { id: "standard-administration-10", name: "Material escritório", amount: 0, category: "administration" },
  { id: "standard-administration-11", name: "Correios", amount: 0, category: "administration" },
  { id: "standard-administration-12", name: "Motoboy", amount: 0, category: "administration" },
  { id: "standard-administration-13", name: "Fundo de reserva", amount: 0, category: "administration" },
  { id: "standard-administration-14", name: "Fundo de melhorias", amount: 0, category: "administration" },
  { id: "standard-administration-15", name: "Outros", amount: 0, category: "administration" },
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
  ["coroa", "Coroa em zircônia", "Prótese", 120, 185, 670, 1990, 2420],
  ["coroa-porcelana", "Coroa de porcelana", "Prótese", 110, 152, 560, 1580, 2100],
  ["ppr", "Prótese parcial removível (PPR)", "Prótese", 140, 185, 740, 2150, 2680],
  ["protese-total", "Prótese total", "Prótese", 150, 195, 820, 2190, 2900],
  ["exodontia", "Exodontia simples", "Cirurgia", 45, 58, 0, 390, 520],
  ["siso", "Exodontia de siso", "Cirurgia", 75, 105, 0, 720, 950],
  ["implante", "Implante unitário", "Implante", 120, 620, 0, 2350, 2950],
  ["coroa-implante", "Coroa sobre implante", "Implante", 90, 280, 680, 2400, 2890],
  ["orto-manutencao", "Manutenção ortodôntica", "Ortodontia", 30, 38, 0, 195, 290],
  ["rx-periapical", "Radiografia periapical", "Dentística", 15, 18, 0, 75, 115],
  ["clareamento", "Clareamento em consultório", "Dentística", 60, 178, 0, 1450, 1600],
  ["faceta-resina", "Faceta direta em resina", "Dentística", 90, 140, 0, 790, 1020],
  ["toxina", "Toxina botulínica", "Harmonização Orofacial", 60, 460, 0, 1450, 1690],
  ["urgencia", "Consulta de urgência odontológica", "Cirurgia", 40, 55, 0, 260, 370],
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
  return migrated.length ? migrated : demoFixedCosts;
}

export function migrateProcedures(procedures: (LegacyProcedure | PricingProcedure)[]): PricingProcedure[] {
  const formerNames: Record<string, string> = { endodontia: "Endodontia", implante: "Implante", profilaxia: "Profilaxia" };
  const existing = procedures.filter(({ id }) => id !== "placa").map((procedure): PricingProcedure => {
    if ("specialty" in procedure) return { ...procedure, specialty: normalizeSpecialty(procedure.specialty) };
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
