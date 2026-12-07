"use client";

import { Percent, Users, Wallet } from "lucide-react";
import { useState } from "react";
import { DemoLoading } from "@/components/ui/DemoLoading";
import { MonthPicker } from "@/components/ui/FinanceUi";
import { MetricCard } from "@/components/ui/OperationsUi";
import { calculateCommissions, sumMoney } from "@/lib/calculations/finance";
import { clinicDate, money } from "@/lib/demo-format";
import { useOdontoBrain } from "@/store/odontobrain-context";

export default function CommissionsPage() {
  const { data } = useOdontoBrain();
  const [month, setMonth] = useState(() => clinicDate().slice(0, 7));
  if (!data) return <DemoLoading title="Comissões" />;

  const rows = calculateCommissions(data, month);
  const total = sumMoney(rows.map((row) => row.commission));
  const base = sumMoney(rows.map((row) => row.base));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><h1>Comissões</h1><MonthPicker month={month} onChange={setMonth} /></div>
      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Total de comissões" value={money(total)} icon={Percent} />
        <MetricCard label="Base líquida de repasse" value={money(base)} icon={Wallet} />
        <MetricCard label="Dentistas com recebimentos" value={rows.filter(({ count }) => count > 0).length} icon={Users} />
      </div>
      <section className="surface-card overflow-hidden rounded-lg">
        <div className="px-5 py-4"><h2 className="font-semibold">Repasse mensal por dentista</h2><p className="mt-1 text-sm text-slate-600">A comissão incide sobre o valor recebido depois das taxas de cartão e dos custos de laboratório. A baixa registra o percentual usado naquele pagamento.</p></div>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[47rem] border-t border-card-border">
            <thead><tr><th scope="col">Dentista</th><th scope="col" className="text-right">Recebido</th><th scope="col" className="text-right">Cartão</th><th scope="col" className="text-right">Laboratório</th><th scope="col" className="text-right">Base líquida</th><th scope="col" className="text-right">Taxa atual</th><th scope="col" className="text-right">Comissão</th></tr></thead>
            <tbody>{rows.map((row) => <tr key={row.dentist.id}>
              <td className="font-medium">{row.dentist.name}</td>
              {[row.revenue, row.cardFees, row.laboratoryCosts, row.base].map((value, index) => <td key={index} className="text-right whitespace-nowrap tabular-nums">{money(value)}</td>)}
              <td className="text-right whitespace-nowrap tabular-nums">{row.dentist.commission.toLocaleString("pt-BR")}%</td>
              <td className="text-right font-semibold whitespace-nowrap text-teal-800 tabular-nums">{money(row.commission)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
