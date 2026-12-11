"use client";

import { animate, motion, useInView, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Calculator, CalendarDays, Check, CheckCheck, ChevronDown, CircleCheck, Clock3, MessageCircle, MousePointer2, Pause, Play } from "lucide-react";
import { calculateClinicalHour } from "@/lib/calculations/clinical-hour";
import { calculateScenario, defaultPricing, type PricingProcedure } from "@/lib/calculations/pricing";
import { money } from "@/lib/demo-format";
import { useMarketingReducedMotion } from "./useMarketingReducedMotion";
import { ShowcasePanoramica } from "./ShowcasePanoramica";
import { panoramaSequence, showcaseEase, showcaseTransition } from "./showcaseMotion";

type Timeline = { progress: MotionValue<number>; step: number; reduced: boolean };
type Point = readonly [time: number, x: number, y: number];
const scenes = {
  panorama: {
    duration: panoramaSequence.duration,
    steps: [panoramaSequence.zoom.end, panoramaSequence.implant.snap, panoramaSequence.crown.snap],
    labels: ["Panorâmica inicial", "Zoom de inspeção", "Implante posicionado", "Plano atualizado"],
  },
  whatsapp: { duration: 7, steps: [1.35, 3.35, 5.35], labels: ["Consulta agendada", "Lembrete enviado", "Consulta confirmada", "Orçamento em acompanhamento"] },
  pricing: { duration: 6, steps: [1, 2, 3, 5], labels: ["Configuração de custos", "Equipe preenchida", "Estrutura preenchida", "Custo por minuto calculado", "Margem calculada"] },
} as const;

function DemoFrame({ scene, label, children }: {
  scene: keyof typeof scenes;
  label: string;
  children: (timeline: Timeline) => ReactNode;
}) {
  const reference = useRef<HTMLDivElement>(null);
  const visible = useInView(reference, { amount: .25 });
  const reduce = useMarketingReducedMotion();
  const progress = useMotionValue(0);
  const stopCurrent = useRef<(() => void) | null>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const animation = scenes[scene];

  useMotionValueEvent(progress, "change", (value) => {
    setStep(animation.steps.filter((threshold) => value >= threshold).length);
  });

  useEffect(() => {
    if (reduce) {
      progress.set(animation.duration);
      return;
    }
    if (!playing || !visible) return;
    if (progress.get() >= animation.duration) progress.set(0);
    function playPass() {
      return animate(progress, animation.duration, {
        duration: animation.duration - progress.get(), ease: "linear",
        onComplete: () => {
          progress.set(0);
          controls = playPass();
        },
      });
    }
    let controls = playPass();
    stopCurrent.current = () => controls.stop();
    return () => {
      controls.stop();
      stopCurrent.current = null;
    };
  }, [animation.duration, playing, progress, reduce, visible]);

  return (
    <div className="mk-stage" ref={reference} role="region" aria-label={label}>
      <div className="mk-stage-window">
        <div className="mk-window-bar">
          <div className="mk-window-dots" aria-hidden="true"><i /><i /><i /></div>
          <span>{label}</span>
          {!reduce && <button type="button" aria-label={playing ? "Pausar demonstração" : "Reproduzir demonstração"} onClick={() => {
            if (playing) stopCurrent.current?.();
            setPlaying(!playing);
          }}>
            {playing ? <Pause size={15} strokeWidth={1.75} /> : <Play size={15} strokeWidth={1.75} />}
          </button>}
        </div>
        <div className="mk-stage-body">{children({ progress, step, reduced: reduce })}</div>
      </div>
      <div className="mk-stage-caption">
        <span>{animation.labels[step]}</span>
        <div aria-hidden="true">{animation.labels.map((item, i) => <i key={item} data-active={i <= step} />)}</div>
      </div>
    </div>
  );
}

function Cursor({ progress, path, disappearWhileDragging = false }: { progress: MotionValue<number>; path: readonly Point[]; disappearWhileDragging?: boolean }) {
  const reduce = useMarketingReducedMotion();
  const times = path.map(([time]) => time);
  const left = useTransform(progress, times, path.map(([, x]) => `${x}%`), { ease: showcaseEase });
  const top = useTransform(progress, times, path.map(([, , y]) => `${y}%`), { ease: showcaseEase });
  const end = times.at(-1) ?? 6;
  const { implant, crown } = panoramaSequence;
  const opacity = useTransform(progress, disappearWhileDragging
    ? [0, .18, implant.drag - .17, implant.drag, implant.snap, implant.snap + .15, crown.drag - .17, crown.drag, crown.snap, crown.snap + .15, end - .25, end]
    : [0, .18, end - .25, end], disappearWhileDragging ? [0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0] : [0, 1, 1, 0]);
  return reduce ? null : <motion.span className="mk-cursor" aria-hidden="true" style={{ left, top, opacity }}><MousePointer2 size={23} strokeWidth={1.8} fill="#0D4359" /></motion.span>;
}

const panoPath: Point[] = [
  [0, 19, 78], [.65, 19, 78], [1, 57, 9], [2, 57, 9], [2.35, 22, 83], [3, 22, 83],
  [3.35, 46, 64], [4, 46, 64], [4.35, 32, 83], [5, 32, 83], [5.35, 17, 42], [6, 17, 42], [6.35, 84, 78],
];
const chatPath: Point[] = [
  [0, 20, 20], [.65, 20, 20], [1, 48, 40], [2, 48, 40], [2.35, 42, 61], [3, 42, 61],
  [3.35, 75, 46], [4, 75, 46], [4.35, 50, 74], [5, 50, 74], [5.35, 45, 83], [6, 45, 83], [6.35, 77, 70], [7, 77, 70],
];
const pricingPath: Point[] = [
  [0, 19, 28], [.65, 19, 28], [1, 48, 36], [1.65, 48, 36], [2, 48, 48], [2.65, 48, 48],
  [3, 48, 60], [3.65, 48, 60], [4, 48, 75], [4.65, 48, 75], [5, 80, 73], [5.65, 80, 73], [6, 84, 73],
];

function Chat({ progress, step, reduced }: Timeline) {
  const messageEntry = { initial: reduced ? false : { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, transition: showcaseTransition };
  return (
    <div className="mk-demo-columns">
      <div className="mk-demo-primary mk-chat">
        <div className="mk-demo-toolbar">
          <span className="mk-chat-avatar">MA</span><span className="mk-demo-heading">Mariana Alves <small>WhatsApp</small></span>
        </div>
        <div className="mk-chat-messages" aria-label="Conversa de demonstração">
          {step > 0 && <motion.p {...messageEntry} className="mk-chat-outbound">
            Olá, Mariana! Sua consulta é amanhã às 14h. Você consegue confirmar?<small>09:00 <CheckCheck size={13} /></small>
          </motion.p>}
          {step > 1 && <motion.p {...messageEntry}>Oi! Confirmo, sim. Obrigada!<small>09:02</small></motion.p>}
          {step > 2 && <motion.p {...messageEntry} className="mk-chat-outbound">
            Perfeito, Mariana. Sobre o orçamento da coroa, quer que eu envie o plano novamente?<small>09:03 <CheckCheck size={13} /></small>
          </motion.p>}
        </div>
      </div>
      <div className="mk-demo-side">
        <div className="mk-panel-title"><p>Recepção</p><strong>Acompanhamento</strong></div>
        <dl className="mk-demo-list">
          <div><dt><CalendarDays size={14} /> Consulta</dt><dd>Amanhã · 14h</dd></div>
          <div><dt>Status da agenda</dt><dd className={step > 1 ? "mk-confirmed" : ""}>{step > 1 ? <><Check size={12} /> Confirmado</> : step === 1 ? "Lembrete enviado" : "Agendado"}</dd></div>
          <div><dt>Orçamento</dt><dd>{step > 2 ? "Follow-up enviado" : "Pendente"}</dd></div>
        </dl>
        <div className="mk-panel-total"><span><MessageCircle size={14} /> Canal</span><strong>WhatsApp</strong></div>
      </div>
      <Cursor progress={progress} path={chatPath} />
    </div>
  );
}

const example: PricingProcedure = {
  id: "resina", name: "Restauração em resina", specialty: "Dentística", duration: 60, material: 86, laboratory: 0,
  currentPrice: 680, desiredPrice: 680, rateOverrides: {}, dentistPay: { kind: "fixed", value: 0 },
};
const hourlyCost = calculateClinicalHour(16800, 160, 20, 15);
const priceExample = calculateScenario(example, hourlyCost.costPerMinute, defaultPricing, 680);
const breakevenWithMargin = Math.ceil((hourlyCost.costPerMinute * example.duration + example.material) / (1 - (.032 + .06 + .25 + .02 + .25)) * 100) / 100;

function Pricing({ progress, step, reduced }: Timeline) {
  const costs = [["Equipe e encargos", 7200], ["Estrutura e utilidades", 5400], ["Administrativo e insumos", 4200]] as const;
  return (
    <div className="mk-demo-columns">
      <div className="mk-demo-primary">
        <div className="mk-demo-toolbar"><span className="mk-demo-heading"><Calculator size={16} strokeWidth={1.75} /> Custo Hora Clínica</span><span className="mk-demo-zoom">160 h/mês <ChevronDown size={13} /></span></div>
        <div className="mk-pricing-inputs">
          {costs.map(([label, value], i) => <div key={label}><span>{label}</span>
            {step > i ? <motion.b initial={reduced ? false : { opacity: .35 }} animate={{ opacity: 1 }} transition={showcaseTransition}>{money(value)}</motion.b> : <b>R$ 0,00</b>}
          </div>)}
        </div>
        <div className="mk-minute"><Clock3 size={18} strokeWidth={1.75} /><div><span>Custo por minuto clínico</span><strong>{step >= 3 ? money(hourlyCost.costPerMinute) : "—"}</strong></div></div>
      </div>
      <div className="mk-demo-side">
        <div className="mk-panel-title"><p>Markup reverso</p><strong>{example.name}</strong></div>
        <dl className="mk-demo-list">
          <div><dt>Margem desejada</dt><dd>25%</dd></div>
          <div><dt>Preço sugerido</dt><dd>{step >= 4 ? money(breakevenWithMargin) : "—"}</dd></div>
          <div><dt>Preço simulado</dt><dd>{money(680)}</dd></div>
        </dl>
        <div className="mk-panel-total"><span>Margem líquida</span><strong className={step >= 4 ? "mk-confirmed" : ""}>{step >= 4 ? <><CircleCheck size={15} />{priceExample.margin?.toFixed(1).replace(".", ",")}%</> : "—"}</strong></div>
      </div>
      <Cursor progress={progress} path={pricingPath} />
    </div>
  );
}

export function PanoramaDemo() {
  return <DemoFrame scene="panorama" label="Estúdio de Panorâmica">{({ progress, step }) => (
    <ShowcasePanoramica progress={progress} step={step}><Cursor progress={progress} path={panoPath} disappearWhileDragging /></ShowcasePanoramica>
  )}</DemoFrame>;
}
export function WhatsAppDemo() { return <DemoFrame scene="whatsapp" label="Agente WhatsApp · Demonstração">{(timeline) => <Chat {...timeline} />}</DemoFrame>; }
export function PricingDemo() { return <DemoFrame scene="pricing" label="Precificação & Hora">{(timeline) => <Pricing {...timeline} />}</DemoFrame>; }
