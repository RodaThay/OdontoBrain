import type { CashEntry, FinancialEntry } from "./demo-data";

export const clinicDetails = {
  cro: "CRO-SP CLÍNICA DEMO",
  phone: "(11) 90000-0100",
  address: "Av. Paulista, 1000 · São Paulo - SP",
};

export const demoPatientContacts = Array.from({ length: 6 }, (_, index) => ({
  phone: `(11) 90000-01${String(index + 1).padStart(2, "0")}`,
  code: `PAC-${String(index + 1).padStart(3, "0")}`,
}));

export const demoDentistCros = ["CRO-SP DEMO-01", "CRO-SP DEMO-02", "CRO-SP DEMO-03"];
export const demoDentistRooms: Record<string, { room: string; specialty: string } | undefined> = {
  laura: { room: "Consultório 1", specialty: "Prótese" },
  camila: { room: "Consultório 2", specialty: "Dentística" },
  rafael: { room: "Consultório 1", specialty: "Implantodontia" },
};
export const demoStockCosts = [82.9, 96.5, 29.8, 132.4];

export function demoReceivableDetails(id: string, receivedOn: string): Partial<FinancialEntry> {
  const initialReceipts: Record<string, Partial<FinancialEntry>> = {
    f1: { dentistId: "laura", cardFee: 217.6, laboratoryCost: 960, commissionRate: 25 },
    f2: { dentistId: "rafael", cardFee: 167, laboratoryCost: 420, commissionRate: 28 },
    f3: { dentistId: "camila", cardFee: 150.4, laboratoryCost: 0, commissionRate: 23 },
  };
  if (initialReceipts[id]) return { ...initialReceipts[id], receivedOn };

  const entries: Record<string, Partial<FinancialEntry>> = {
    f4: { dentistId: "rafael" },
    f5: { dentistId: "laura" },
    f6: { dentistId: "camila" },
    f7: { dentistId: "rafael" },
    f8: { dentistId: "camila", guide: "GUIA-0148", denialReason: "Divergência entre o código informado e o procedimento autorizado." },
    f9: { dentistId: "camila", guide: "GUIA-0152" },
    f10: { dentistId: "laura" },
    "OB-1026-1": { dentistId: "camila" },
  };
  return entries[id] ?? {};
}

export function demoCashEntries(today: string): CashEntry[] {
  const date = `${today.slice(0, 7)}-01`;
  return [
    { id: "cash-1", date, description: "Aluguel do consultório", category: "fixed", amount: 4200 },
    { id: "cash-2", date, description: "Equipe clínica e administrativa", category: "fixed", amount: 7100 },
    { id: "cash-3", date, description: "Pró-labore", category: "fixed", amount: 5000 },
    { id: "cash-4", date, description: "Softwares e contabilidade", category: "fixed", amount: 1300 },
    { id: "cash-5", date: today, description: "Insumos odontológicos", category: "supplies", amount: 1260 },
    { id: "cash-6", date: today, description: "Impostos sobre os serviços", category: "tax", amount: 1180 },
  ];
}
