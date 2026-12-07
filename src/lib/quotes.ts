import type { Quote } from "@/store/demo-data";

export const specialties = ["Periodontia", "Cirurgia", "Dentística", "Prótese", "Ortodontia", "Endodontia", "Implantodontia"] as const;
export type Specialty = (typeof specialties)[number];

export const clinicalColors = {
  nerve: { color: "#EAB308", label: "Nervo", detail: "Canal mandibular" },
  sinus: { color: "#22C55E", label: "Seio Maxilar", detail: "" },
  lesion: { color: "#EF4444", label: "Lesão", detail: "" },
  caries: { color: "#A855F7", label: "Cárie", detail: "" },
} as const;

export type ClinicalColor = keyof typeof clinicalColors;
export type Point = { x: number; y: number };

export const dentalPieces = {
  crown: "Coroa / Dente Unitário",
  implant: "Implante",
  bridge: "Prótese Protocolo",
  graft: "Levantamento de Seio / Enxerto Ósseo",
  post: "Pino Intrarradicular",
  braces: "Aparelho Ortodôntico",
  extraction: "X",
} as const;

export type PieceKind = keyof typeof dentalPieces;
export const placeablePieces = ["crown", "implant", "graft", "extraction"] as const satisfies readonly PieceKind[];
export const dentalPhotos = {
  crown: "/dental-assets/coroa.png",
  implant: "/dental-assets/implante.png",
  graft: "/dental-assets/enxerto.png",
};
export type PhotoPieceKind = keyof typeof dentalPhotos;
export type DentalPiece = Point & { id: string; kind: PieceKind; scale: number; rotation: number };
export type ClinicalStroke = { id: string; color: ClinicalColor; width: number; points: Point[] };

export type PanoramicSource = { kind: "model" } | { kind: "image"; dataUrl: string };
export type PanoramicPlan = {
  source: PanoramicSource | null;
  pieces: DentalPiece[];
  strokes: ClinicalStroke[];
  piecePhotos?: Partial<Record<PhotoPieceKind, string>>;
};

export function newPanoramicPlan(source: PanoramicSource | null = null): PanoramicPlan {
  return { source, pieces: [], strokes: [] };
}

export function quoteTotal(quote: Pick<Quote, "items">): number {
  return quote.items.reduce((cents, item) => cents + Math.round(item.amount * 100), 0) / 100;
}

export function installmentDueDate(firstDueOn: string, months: number): string {
  const [year, month, day] = firstDueOn.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay))).toISOString().slice(0, 10);
}
