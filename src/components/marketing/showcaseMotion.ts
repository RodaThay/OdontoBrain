import { cubicBezier } from "framer-motion";

export const showcaseTransition = { duration: 0.35, ease: [0.22, 1, 0.36, 1] } as const;
export const showcaseEase = cubicBezier(...showcaseTransition.ease);

export const panoramaSequence = {
  duration: 6.35,
  zoom: { start: 1, end: 1.35 },
  implant: { select: 2.35, drag: 3, snap: 3.35 },
  crown: { select: 4.35, drag: 5, snap: 5.35 },
} as const;
