"use client";

import { motion, useTransform, type MotionValue } from "framer-motion";
import { Check, Minus, MousePointer2, Plus, ScanLine } from "lucide-react";
import Image from "next/image";
import { useId, type ReactNode } from "react";
import { money } from "@/lib/demo-format";
import { DentalPieceArtwork, DentalPieceGradients, toothSites } from "./ShowcaseRadiograph";
import { panoramaSequence, showcaseEase, showcaseTransition } from "./showcaseMotion";
import { useMarketingReducedMotion } from "./useMarketingReducedMotion";

const treatments = [
  { kind: "implant", tooth: "36", name: "Implante unitário", value: 2350, step: 2, startX: 260, startY: 382 },
  { kind: "crown", tooth: "16", name: "Coroa em zircônia", value: 1990, step: 3, startX: 483, startY: 380 },
] as const;
type Treatment = (typeof treatments)[number];

function PiecePlacement({ id, progress, treatment }: { id: string; progress: MotionValue<number>; treatment: Treatment }) {
  const reduce = useMarketingReducedMotion();
  const { kind, tooth, startX, startY } = treatment;
  const site = toothSites[kind];
  const { select, drag, snap } = panoramaSequence[kind];
  const transform = useTransform(progress, (time) => {
    const travel = showcaseEase(Math.min(1, Math.max(0, (time - drag) / (snap - drag))));
    return `translate(${startX + (site.x - startX) * travel}px, ${startY + (site.y - startY) * travel}px) rotate(${site.angle * travel}deg)`;
  });
  const guideOpacity = useTransform(progress, [select - .18, select, snap, snap + .28], [0, .95, .95, 0]);
  const pieceOpacity = useTransform(progress, [drag - .17, drag], [0, 1]);
  const pointerOpacity = useTransform(progress, [drag - .17, drag, snap, snap + .15], [0, 1, 1, 0]);

  return (
    <>
      {!reduce && <motion.g data-guide={tooth} style={{ opacity: guideOpacity }} aria-hidden="true">
        <g transform={`translate(${site.x} ${site.y}) rotate(${site.angle})`}>
          <DentalPieceArtwork id={id} kind={kind} guide />
        </g>
        <g transform={`translate(${site.x + 36} ${site.y + (kind === "implant" ? 35 : -30)})`}>
          <rect x="-2" y="-12" width="47" height="23" rx="5" fill="#152d38" stroke="#78BE9F" strokeWidth="1.4" />
          <text x="21" y="5" textAnchor="middle" fontSize="15" fill="#daeee7" className="tabular-nums">{tooth}</text>
        </g>
      </motion.g>}
      <motion.g data-piece={tooth} data-target={`${site.x},${site.y}`} style={{ transform, transformOrigin: "0 0", transformBox: "view-box", opacity: pieceOpacity }}>
        <DentalPieceArtwork id={id} kind={kind} />
        {!reduce && <motion.g style={{ opacity: pointerOpacity }} aria-hidden="true">
          <MousePointer2 x={kind === "implant" ? 8 : 10} y={kind === "implant" ? 14 : -13} size={37} strokeWidth={1.75} color="#fff" fill="#0D4359" />
        </motion.g>}
      </motion.g>
    </>
  );
}

export function ShowcasePanoramica({ progress, step, children }: { progress: MotionValue<number>; step: number; children?: ReactNode }) {
  const id = useId();
  const reduce = useMarketingReducedMotion();
  const { zoom } = panoramaSequence;
  const scale = useTransform(progress, [zoom.start, zoom.end], [1, 1.16], { ease: showcaseEase });
  const selected = treatments.filter(({ step: required }) => step >= required);
  const total = 180 + selected.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="mk-demo-columns">
      <div className="mk-demo-primary">
        <div className="mk-demo-toolbar">
          <span className="mk-demo-heading"><ScanLine size={16} strokeWidth={1.75} /> Radiografia panorâmica</span>
          <span className="mk-demo-zoom"><Minus size={13} /> {step > 0 ? "116%" : "100%"} <Plus size={13} /></span>
        </div>
        <div className="mk-radiograph">
          <motion.div className="absolute inset-0" style={{ scale }}>
            {/* Pano-GH21101912.jpg by Fastsmiles, Wikimedia Commons (CC0). */}
            <Image src="/images/panoramica-demo.jpg" alt="Radiografia panorâmica usada na demonstração do implante e da coroa"
              fill sizes="(max-width: 767px) 100vw, 720px" className="object-cover" />
            <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 1200 480" aria-hidden="true">
              <DentalPieceGradients id={id} />
              {treatments.map((treatment) => <PiecePlacement key={treatment.kind} treatment={treatment} id={id} progress={progress} />)}
            </svg>
          </motion.div>
        </div>
        <div className="mk-piece-row"><span>Peças odontológicas</span><span>Implante · 36</span><span>Coroa unitária · 16</span></div>
      </div>
      <div className="mk-demo-side">
        <div className="mk-panel-title"><p>Orçamento</p><strong>Plano de tratamento</strong></div>
        <dl className="mk-demo-list">
          <div><dt>Avaliação clínica</dt><dd>{money(180)}</dd></div>
          {selected.map(({ kind, name, tooth, value }) => (
            <motion.div key={kind} initial={reduce ? false : { opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} transition={showcaseTransition}>
              <dt><Check size={13} strokeWidth={1.75} className="text-[#267364]" aria-hidden="true" />{name} · {tooth}</dt><dd>{money(value)}</dd>
            </motion.div>
          ))}
        </dl>
        <div className="mk-panel-total"><span>Valor total</span><strong>{money(total)}</strong></div>
      </div>
      {children}
    </div>
  );
}
