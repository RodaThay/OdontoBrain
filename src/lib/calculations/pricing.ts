export const pricingSpecialties = [
  "Dentística", "Endodontia", "Periodontia", "Cirurgia", "Implante", "Ortodontia", "Harmonização Orofacial", "Prótese",
] as const;
export type PricingSpecialty = (typeof pricingSpecialties)[number];

const formerSpecialties: Record<string, PricingSpecialty> = {
  "Prótese Convencional": "Prótese",
  "Implante - Cirúrgica": "Implante",
  "Implante - Protética": "Implante",
  "Implantodontia": "Implante",
  "Estética": "Dentística",
  "Radiologia": "Dentística",
  "Urgências": "Cirurgia"
};

export function normalizeSpecialty(value: string): PricingSpecialty {
  return pricingSpecialties.find((specialty) => specialty === value) ?? (Object.hasOwn(formerSpecialties, value) ? formerSpecialties[value] : "Dentística");
}

export const costCategories = {
  team: "Equipe e Encargos",
  structure: "Estrutura e Utilidades",
  maintenance: "Manutenção e Insumos",
  administration: "Administrativo e Fundos de Reserva",
};
export type CostCategory = keyof typeof costCategories;
export type FixedCost = { id: string; name: string; amount: number; category: CostCategory };

export const rateLabels = {
  cardFee: "Taxa Média Cartão (%)",
  taxes: "Imposto (%)",
  commission: "Comissões (%)",
  delinquency: "Inadimplência (%)",
};
export type PricingRates = Record<keyof typeof rateLabels, number>;
export const defaultPricing = {
  totalHours: 160, idleRate: 20, evaluationRate: 15, discountRate: 30, targetMargin: 20,
  rates: { cardFee: 3.2, taxes: 6, commission: 25, delinquency: 2 } satisfies PricingRates,
};
export type PricingSettings = typeof defaultPricing;
export type PricingParameter = keyof Omit<PricingSettings, "rates"> | keyof PricingRates;

export type DentistPay =
  | { kind: "fixed" | "percentage"; value: number }
  | { kind: "daily"; value: number; hours: number; minutes?: number };

export type PricingProcedure = {
  id: string;
  name: string;
  specialty: PricingSpecialty;
  duration: number;
  material: number;
  laboratory: number;
  currentPrice: number;
  desiredPrice: number;
  rateOverrides: Partial<PricingRates>;
  dentistPay: DentistPay;
};

export function dailyDentistValue(value: number, hours: number, minutes: number) {
  return hours > 0 ? value / hours / 60 * minutes : 0;
}

export function tablePrice(desiredPrice: number, discountRate: number) {
  return Math.ceil(Number((desiredPrice / (1 - discountRate / 100) * 100).toFixed(8))) / 100;
}

export function calculateScenario(procedure: PricingProcedure, costPerMinute: number, settings: PricingSettings, price: number) {
  const rates = { ...settings.rates, ...procedure.rateOverrides };
  const fixed = procedure.duration * costPerMinute;
  const supplies = procedure.laboratory + procedure.material;
  const fees = price * (rates.cardFee + rates.commission + rates.delinquency) / 100;
  const variable = supplies + fees;
  const tax = price * rates.taxes / 100;
  const pay = procedure.dentistPay;
  const dentist = pay.kind === "daily" ? dailyDentistValue(pay.value, pay.hours, pay.minutes ?? procedure.duration)
    : pay.kind === "percentage" ? price * pay.value / 100 : pay.value;
  const profit = price - fixed - variable - tax - dentist;
  const margin = price > 0 ? profit / price * 100 : null;
  return { price, fixed, variable, supplies, fees, tax, dentist, profit, margin };
}

export function suggestedPrice(procedure: PricingProcedure, costPerMinute: number, settings: PricingSettings) {
  const rates = { ...settings.rates, ...procedure.rateOverrides };
  const dentistRate = procedure.dentistPay.kind === "percentage" ? procedure.dentistPay.value : 0;
  const cost = calculateScenario(procedure, costPerMinute, settings, 0);
  const retainedRate = 1 - (rates.cardFee + rates.commission + rates.delinquency + rates.taxes + dentistRate + settings.targetMargin) / 100;
  return retainedRate > 0 ? Math.ceil(Number(((cost.fixed + cost.variable + cost.dentist) / retainedRate * 100).toFixed(8))) / 100 : null;
}

export function calculatePricing(procedure: PricingProcedure, costPerMinute: number, settings: PricingSettings) {
  const { currentPrice, desiredPrice } = procedure;
  const price = tablePrice(desiredPrice, settings.discountRate);
  return {
    current: calculateScenario(procedure, costPerMinute, settings, currentPrice),
    desired: calculateScenario(procedure, costPerMinute, settings, desiredPrice),
    table: calculateScenario(procedure, costPerMinute, settings, price),
    discount: price - desiredPrice,
  };
}

export function marginStatus({ margin, profit }: ReturnType<typeof calculateScenario>) {
  if (Number(profit.toFixed(10)) < 0) return "Prejuízo";
  if (margin === null) return "Sem preço";
  return Number(margin.toFixed(10)) < 15 ? "Margem Baixa" : "Saudável";
}
