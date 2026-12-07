import { commissionForEntry, sumMoney } from "./finance";
import type { CashCategory, DemoData } from "@/store/demo-data";

export function calculateDre(data: DemoData, month: string) {
  const billed = data.financialEntries.filter((entry) => entry.status !== "denied" && entry.billedOn.startsWith(month));
  const manual = data.cashEntries.filter((entry) => entry.date.startsWith(month));
  const amountFor = (...categories: CashCategory[]) => sumMoney(manual.filter((entry) => categories.includes(entry.category)).map((entry) => entry.amount));
  const gross = sumMoney([...billed.map((entry) => entry.amount), amountFor("otherIncome")]);
  const deductions = sumMoney([amountFor("tax", "card"), ...billed.map((entry) => entry.cardFee ?? 0)]);
  const netRevenue = sumMoney([gross, -deductions]);
  const commissions = billed.map((entry) => {
    const rate = entry.commissionRate ?? data.dentists.find(({ id }) => id === entry.dentistId)?.commission ?? 0;
    return commissionForEntry(entry, rate).amount;
  });
  const variable = sumMoney([amountFor("supplies", "lab", "otherExpense"), ...billed.map((entry) => entry.laboratoryCost ?? 0), ...commissions]);
  const contribution = sumMoney([netRevenue, -variable]);
  const fixed = amountFor("fixed");
  const result = sumMoney([contribution, -fixed]);

  return [
    { label: "Receita Bruta", amount: gross, subtotal: true },
    { label: "(-) Impostos e Taxas", amount: -deductions, subtotal: false },
    { label: "Receita Líquida", amount: netRevenue, subtotal: true },
    { label: "(-) Insumos Variáveis", amount: -variable, subtotal: false },
    { label: "Margem de Contribuição", amount: contribution, subtotal: true },
    { label: "(-) Despesas Fixas", amount: -fixed, subtotal: false },
    { label: "Resultado Líquido", amount: result, subtotal: true },
  ].map((row) => {
    const amount = row.amount || 0;
    return { ...row, amount, percent: gross ? amount / gross * 100 : null };
  });
}
