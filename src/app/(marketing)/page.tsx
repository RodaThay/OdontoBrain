import type { Metadata } from "next";
import { ChevronDown, Star } from "lucide-react";
import { Hero } from "@/components/marketing/Hero";
import { PanoramaDemo, PricingDemo, WhatsAppDemo } from "@/components/marketing/DemoStages";
import { PricingSection } from "@/components/marketing/PricingSection";

export const metadata: Metadata = {
  title: "OdontoBrain — Gestão Clínica & Inteligência Financeira",
  description: "Planeje tratamentos, acompanhe a recepção e calcule o preço de cada procedimento em uma única plataforma.",
};

const audiences = [
  { title: "Dentista Titular", description: "Mostre o plano sobre a panorâmica e apresente um orçamento que o paciente consegue entender." },
  { title: "Recepção & Comercial", description: "Organize agendas, acompanhe confirmações e veja quais orçamentos precisam de retorno." },
  { title: "Gestão Financeira", description: "Calcule a hora clínica, revise margens e acompanhe recebíveis, caixa e DRE." },
];
const questions = [
  { title: "O que posso testar no OdontoBrain?", answer: "O protótipo permite cadastrar pacientes, abrir a agenda e anotar panorâmicas. Os recursos de precificação, orçamentos comerciais e financeiro variam conforme o plano." },
  { title: "Posso usar uma radiografia própria?", answer: "Sim. No estúdio, importe uma imagem JPG, PNG ou WebP ou use a panorâmica modelo. A marcação e o posicionamento de peças são manuais." },
  { title: "O agente de WhatsApp já envia mensagens?", answer: "O palco apresenta uma simulação de lembrete, confirmação e acompanhamento. O protótipo atual não envia mensagens reais pelo WhatsApp." },
  { title: "Como o custo da hora clínica é calculado?", answer: "A calculadora divide os custos fixos pelas horas úteis, aplica o fator de avaliação e converte o resultado em custo por minuto. Você pode editar os parâmetros para simular a realidade da clínica." },
  { title: "Preciso criar uma conta para experimentar?", answer: "Sim. Crie uma conta para abrir o espaço da sua clínica. Conforme a configuração do serviço, você também recebe um link de confirmação por e-mail." },
];

function StageHeading({ id, name, title, description }: { id: string; name: string; title: string; description: string }) {
  return <div className="mk-section-heading"><p className="mk-kicker">{name}</p><h2 id={id}>{title}</h2><p>{description}</p></div>;
}

function Testimonial({ text, initials, name }: { text: string; initials: string; name: string }) {
  return (
    <figure className="mk-testimonial">
      <div className="mk-stars" aria-label="Cinco estrelas">{Array.from({ length: 5 }, (_, i) => <Star key={i} size={15} strokeWidth={1.75} fill="currentColor" aria-hidden="true" />)}</div>
      <blockquote>“{text}”</blockquote>
      <figcaption><span className="mk-avatar" aria-hidden="true">{initials}</span><span><strong>{name}</strong><small>CRO-SP fictício · Depoimento ilustrativo</small></span></figcaption>
    </figure>
  );
}

export default function MarketingPage() {
  return (
    <>
      <Hero />
      <div className="mk-shell mk-showcase">
        <section id="panoramica" className="mk-anchored" aria-labelledby="panoramica-title">
          <StageHeading id="panoramica-title" name="Estúdio de Panorâmica & Orçamento" title="O plano ganha forma." description="Mostre implantes, coroas e etapas na radiografia. O orçamento acompanha a conversa com o paciente." />
          <PanoramaDemo />
        </section>
        <Testimonial initials="LM" name="Dra. Laura Mendes" text="Quando mostro o implante na panorâmica, o paciente entende onde vamos trabalhar e o que está incluído no orçamento." />
        <section id="agente-whatsapp" className="mk-anchored" aria-labelledby="whatsapp-title">
          <StageHeading id="whatsapp-title" name="Agente WhatsApp · Demonstração" title="A conversa continua." description="Veja um fluxo de lembrete, confirmação de consulta e follow-up de orçamento pelo WhatsApp." />
          <WhatsAppDemo />
        </section>
        <Testimonial initials="CN" name="Dra. Camila Nogueira" text="Ver quem confirmou e quais orçamentos aguardam retorno ajuda a recepção a decidir o que fazer primeiro." />
        <section id="precificacao" className="mk-anchored" aria-labelledby="precificacao-title">
          <StageHeading id="precificacao-title" name="Precificação & Hora Clínica" title="Preço com margem conhecida." description="Calcule quanto custa um minuto de atendimento e veja a margem do procedimento antes de fechar o orçamento." />
          <PricingDemo />
        </section>
      </div>
      <section className="mk-team" aria-labelledby="team-title">
        <div className="mk-shell">
          <h2 id="team-title">Feito para toda a clínica</h2>
          <div className="mk-team-grid">{audiences.map(({ title, description }) => <div key={title}><h3>{title}</h3><p>{description}</p></div>)}</div>
        </div>
      </section>
      <PricingSection />
      <section id="perguntas" className="mk-shell mk-faq mk-anchored" aria-labelledby="faq-title">
        <h2 id="faq-title">Perguntas frequentes</h2>
        {questions.map(({ title, answer }) => (
          <details key={title}><summary>{title}<ChevronDown size={19} strokeWidth={1.75} aria-hidden="true" className="disclosure-chevron" /></summary><p>{answer}</p></details>
        ))}
      </section>
    </>
  );
}
