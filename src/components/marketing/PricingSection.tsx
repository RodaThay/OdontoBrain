"use client";

import { Check, Minus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";

type BillingCycle = "monthly" | "annual";
type Plan = {
  id: "estudante" | "basico" | "pro" | "scale";
  name: string;
  description: string;
  monthPrice: number;
  action: string;
  features: readonly string[];
  restriction?: string;
};

const plans: readonly Plan[] = [
  {
    id: "estudante",
    name: "Estudante",
    description: "Para graduandos em Odontologia organizarem casos e estudos.",
    monthPrice: 29,
    action: "Começar como estudante",
    features: [
      "Estúdio de panorâmica com zoom e peças",
      "Odontograma interativo",
      "Prontuário de casos acadêmicos",
      "Simulador básico de hora clínica",
      "Orçamentos em PDF (marca d’água acadêmica)",
    ],
    restriction: "Sem módulos financeiros ou gestão de caixa",
  },
  {
    id: "basico",
    name: "Básico",
    description: "Para o dentista autônomo estruturar atendimento e precificação.",
    monthPrice: 89,
    action: "Assinar Básico",
    features: [
      "Tudo do plano Estudante (sem marca d’água)",
      "Orçamentos comerciais com logo da clínica",
      "Agenda clínica e pacientes ilimitados",
      "Calculadora de Hora Clínica e Markup Reverso",
      "Fluxo de caixa e controle de recebíveis",
      "Validação profissional (CRO)",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    description: "Para consultórios que querem escalar conversão e operação.",
    monthPrice: 169,
    action: "Começar no Pro",
    features: [
      "Tudo do plano Básico",
      "Agente Automático no WhatsApp (lembretes e follow-up)",
      "Até 2 auxiliares/recepção com controle de acesso",
      "Controle de estoque e gestão de laboratório",
      "DRE gerencial completo e comissões",
      "Gestão de convênios e glosas",
    ],
  },
  {
    id: "scale",
    name: "Clínica Scale",
    description: "Para clínicas multi-cadeiras com vários profissionais.",
    monthPrice: 349,
    action: "Assinar Clínica Scale",
    features: [
      "Tudo do plano Pro",
      "Dentistas e cadeiras ilimitados",
      "Recepção e auxiliares ilimitados",
      "Permissões granulares por perfil",
      "Relatórios e DRE por profissional",
      "Suporte prioritário na implantação",
    ],
  },
];

const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency", currency: "BRL", maximumFractionDigits: 0, minimumFractionDigits: 0,
});

export function PricingSection() {
  const [billing, setBilling] = useState<BillingCycle>("monthly");
  const annual = billing === "annual";

  return (
    <section id="planos" className="mk-pricing mk-anchored" aria-labelledby="plan-title">
      <div className="mk-section-heading">
        <h2 id="plan-title">Planos e preços</h2>
        <p>Compare os recursos para cada etapa, da graduação à gestão de uma clínica com vários profissionais.</p>
      </div>

      <fieldset className="mk-billing">
        <legend className="sr-only">Ciclo de cobrança</legend>
        <label>
          <input className="sr-only" type="radio" name="billing-cycle" checked={!annual} onChange={() => setBilling("monthly")} />
          <span>Mensal</span>
        </label>
        <label>
          <input className="sr-only" type="radio" name="billing-cycle" checked={annual} onChange={() => setBilling("annual")} />
          <span>Anual <small>2 meses grátis</small></span>
        </label>
      </fieldset>

      <div className="mk-pricing-grid">
        {plans.map((plan) => {
          const featured = plan.id === "pro";
          const yearlyTotal = plan.monthPrice * 10;
          const monthlyEquivalent = Math.round(yearlyTotal / 12);

          return (
            <article key={plan.id} className={cn("mk-pricing-card", featured && "mk-pricing-card-featured")} aria-labelledby={`plano-${plan.id}`}>
              <header className="mk-pricing-card-header">
                <div className="mk-pricing-card-title">
                  <h3 id={`plano-${plan.id}`}>{plan.name}</h3>
                  {featured && <span className="mk-pricing-featured-badge">Mais escolhido</span>}
                </div>
                <p>{plan.description}</p>
              </header>

              <div className="mk-pricing-amount" aria-live="polite" aria-atomic="true">
                <p><strong>{currency.format(annual ? monthlyEquivalent : plan.monthPrice)}</strong><span>/mês</span></p>
                <p className="mk-pricing-period">{annual ? `${currency.format(yearlyTotal)} cobrados por ano` : "Cobrança mensal"}</p>
              </div>
              {plan.id === "estudante" && <p className="mk-academic-badge">Requer comprovação acadêmica</p>}

              <ul className="mk-pricing-features">
                {plan.features.map((feature) => (
                  <li key={feature}><Check size={16} strokeWidth={1.75} aria-hidden="true" />{feature}</li>
                ))}
                {plan.restriction && <li className="mk-pricing-exclusion"><Minus size={16} strokeWidth={1.75} aria-hidden="true" />{plan.restriction}</li>}
              </ul>

              <Link href={`/cadastro?plano=${plan.id}`} className={cn("mk-button", featured ? "mk-button-dark" : "mk-button-outline")}>{plan.action}</Link>
            </article>
          );
        })}
      </div>

      <p className="mk-pricing-note">Os planos profissionais exigem registro ativo no CRO. O plano Estudante passa por validação de matrícula.</p>
    </section>
  );
}
