"use client";

import Link from "next/link";
import { ArrowDown, ArrowRight, CalendarDays, ChartNoAxesCombined, Clock3, House, ScanLine, Wallet } from "lucide-react";
import { motion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { ToothMark } from "./ToothMark";
import { useMarketingReducedMotion } from "./useMarketingReducedMotion";

const previewLinks = [[House, "Início"], [CalendarDays, "Agenda"], [ScanLine, "Orçamentos"], [ChartNoAxesCombined, "Precificação"], [Wallet, "Financeiro"]] as const;

function DashboardPreview() {
  return (
    <div className="mk-hero-window" aria-hidden="true">
      <div className="mk-window-bar"><div className="mk-window-dots"><i /><i /><i /></div><span>OdontoBrain · Visão da clínica</span></div>
      <div className="mk-preview-grid">
        <div className="mk-preview-sidebar">
          <strong>OdontoBrain</strong>
          {previewLinks.map(([Icon, label]) => <span key={label}><Icon size={14} strokeWidth={1.75} />{label}</span>)}
        </div>
        <div className="mk-preview-content">
          <p>Visão geral</p><strong>Bom dia, Dra. Laura</strong>
          <div className="mk-preview-metrics">
            <div><span><CalendarDays size={14} /> Consultas hoje</span><b>12</b></div>
            <div><span><Clock3 size={14} /> Ocupação de cadeira</span><b>78%</b></div>
            <div><span><Wallet size={14} /> A receber</span><b>R$ 8.420</b></div>
          </div>
          <div className="mk-preview-chart"><b>Faturamento do mês</b><span>R$ 36.540</span><div>{[22, 40, 33, 54, 47, 58, 63, 57, 76, 69, 87, 93].map((height, i) => <i key={i} style={{ height: `${height}%` }} />)}</div></div>
        </div>
      </div>
    </div>
  );
}

export function Hero() {
  const visual = useRef<HTMLDivElement>(null);
  const reduce = useMarketingReducedMotion();
  const { scrollYProgress } = useScroll({ target: visual, offset: ["start 80%", "end 52%"] });
  const iconScale = useTransform(scrollYProgress, [0, .35, .82], [1, 1.16, 3.25]);
  const iconOpacity = useTransform(scrollYProgress, [0, .35, .76], [1, 1, 0]);
  const previewScale = useTransform(scrollYProgress, [0, .35, .85], [.93, .96, 1]);
  const previewOpacity = useTransform(scrollYProgress, [0, .30, .84], [.64, .75, 1]);
  const curtainOpacity = useTransform(scrollYProgress, [0, .32, .82], [1, .98, 0]);

  return (
    <section className="mk-hero">
      <div className="mk-shell mk-hero-copy">
        <p className="mk-hero-tag">Gestão Clínica &amp; Inteligência Financeira</p>
        <h1>Seu paciente precisa <span>ver o que você vai fazer nele.</span></h1>
        <p className="mk-hero-description">Apresente implantes e coroas direto na radiografia panorâmica, automatize o retorno no WhatsApp e precifique cada minuto da sua cadeira com precisão.</p>
        <Link href="/cadastro" className="mk-button mk-button-light mk-hero-cta">Começar agora <ArrowRight size={18} strokeWidth={1.75} /></Link>
      </div>
      <div ref={visual} className="mk-shell mk-hero-visual">
        <div className="mk-hero-sticky">
          <motion.div style={reduce ? undefined : { scale: previewScale, opacity: previewOpacity }}><DashboardPreview /></motion.div>
          <motion.div className="mk-hero-curtain" aria-hidden="true" style={reduce ? { opacity: 0 } : { opacity: curtainOpacity }} />
          <motion.div className="mk-hero-tooth-wrap" style={reduce ? { opacity: 0 } : { scale: iconScale, opacity: iconOpacity }}>
            <ToothMark />
          </motion.div>
        </div>
      </div>
      <a className="mk-scroll-link" href="#panoramica">Veja o OdontoBrain em ação <ArrowDown size={16} strokeWidth={1.75} /></a>
    </section>
  );
}
