import type { CashCategory, DemoData, FinancialEntry } from "@/store/demo-data";

export const cashCategories: Record<CashCategory, string> = {
  otherIncome: "Outras entradas",
  tax: "Impostos",
  card: "Taxas de cartão",
  supplies: "Insumos",
  lab: "Laboratório",
  fixed: "Despesas fixas",
  otherExpense: "Outras despesas",
};

export function sumMoney(values: number[]): number {
  return values.reduce((cents, amount) => cents + Math.round(amount * 100), 0) / 100;
}

export function receiptDate(entry: FinancialEntry): string {
  return entry.receivedOn ?? entry.dueOn;
}

export function commissionForEntry(entry: FinancialEntry, rate: number) {
  const base = Math.max(0, sumMoney([entry.amount, -(entry.cardFee ?? 0), -(entry.laboratoryCost ?? 0)]));
  const baseCents = Math.round(base * 100);
  const rateBasisPoints = Math.round(rate * 100);
  return { base, amount: Math.round(baseCents * rateBasisPoints / 10_000) / 100 };
}

export function calculateCommissions(data: DemoData, month: string) {
  const received = data.financialEntries.filter((entry) => entry.status === "received" && receiptDate(entry).startsWith(month));
  return data.dentists.map((dentist) => {
    const entries = received.filter((entry) => entry.dentistId === dentist.id);
    const results = entries.map((entry) => commissionForEntry(entry, entry.commissionRate ?? dentist.commission));
    return {
      dentist,
      count: entries.length,
      revenue: sumMoney(entries.map(({ amount }) => amount)),
      cardFees: sumMoney(entries.map(({ cardFee }) => cardFee ?? 0)),
      laboratoryCosts: sumMoney(entries.map(({ laboratoryCost }) => laboratoryCost ?? 0)),
      base: sumMoney(results.map(({ base }) => base)),
      commission: sumMoney(results.map(({ amount }) => amount)),
    };
  });
}

export function cashRows(data: DemoData, month: string) {
  const manual = data.cashEntries.filter((entry) => entry.date.startsWith(month) && entry.status !== "open").map((entry) => ({ ...entry, receiptId: null }));
  const receipts = data.financialEntries.filter((entry) => entry.status === "received" && receiptDate(entry).startsWith(month));
  const connected = receipts.flatMap((entry) => {
    const date = receiptDate(entry);
    const receiptId = entry.id;
    return [
      { id: entry.id, receiptId, date, description: entry.description, category: "receipt" as const, amount: entry.amount },
      { id: `${entry.id}-card`, receiptId, date, description: `Cartão · ${entry.description}`, category: "card" as const, amount: entry.cardFee ?? 0 },
      { id: `${entry.id}-lab`, receiptId, date, description: `Laboratório · ${entry.description}`, category: "lab" as const, amount: entry.laboratoryCost ?? 0 },
    ].filter(({ amount, category }) => amount > 0 && !data.cashExclusions?.[receiptId]?.includes(category));
  });
  return [...manual, ...connected].sort((a, b) => b.date.localeCompare(a.date));
}
