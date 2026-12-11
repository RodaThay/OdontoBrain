import type { Quote } from "@/store/demo-data";
import { pricingSpecialties } from "./calculations/pricing";

export const specialties = [...pricingSpecialties, "Prótese", "Implantodontia"] as const;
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
  crown: "Coroa Unitária",
  implantCrown: "Implante + Coroa",
  implant: "Implante (Parafuso)",
  bridge: "Prótese Protocolo",
  graft: "Levantamento de Seio / Enxerto",
  post: "Pino Intrarradicular",
  braces: "Aparelho Ortodôntico",
  extraction: "X (Exodontia)",
} as const;

export type PieceKind = keyof typeof dentalPieces;
export const toothQuadrants = [
  ["17", "16", "15", "14", "13", "12", "11"],
  ["21", "22", "23", "24", "25", "26", "27"],
] as const;
type ToothFdi = (typeof toothQuadrants)[number][number];
export const screwVariants = {
  regular: { name: "Implante Regular", file: "parafuso-largo.png" },
  thin: { name: "Implante Fino", file: "parafuso-fino.png" },
} as const;
type ScrewVariant = keyof typeof screwVariants;

export type CatalogPiece =
  | { kind: "crown" | "implantCrown"; variant: ToothFdi }
  | { kind: "implant"; variant: ScrewVariant }
  | { kind: "graft" | "extraction"; variant: "catalog" };

const legacyPhotos = {
  crown: "/dental-assets/coroa.png",
  implant: "/dental-assets/implante.png",
  graft: "/dental-assets/enxerto.png",
};
type LegacyPhotoKind = keyof typeof legacyPhotos;
type PieceAppearance = CatalogPiece | { kind: PieceKind; variant?: undefined };
export type DentalPiece = Point & PieceAppearance & { id: string; scale: number; rotation: number };

export function piecePhoto(piece: PieceAppearance, saved?: PanoramicPlan["piecePhotos"]): string | undefined {
  if (!piece.variant) {
    if (piece.kind === "crown" || piece.kind === "implant" || piece.kind === "graft") return saved?.[piece.kind] ?? legacyPhotos[piece.kind];
    return undefined;
  }
  switch (piece.kind) {
    case "crown": return `/dental-assets/coroas/${piece.variant}.png`;
    case "implantCrown": return `/dental-assets/implantes/${piece.variant}.png`;
    case "implant": return `/dental-assets/parafusos/${screwVariants[piece.variant].file}`;
    case "graft": return "/dental-assets/enxerto.png";
    case "extraction": return undefined;
  }
}

export function pieceLabel(piece: PieceAppearance): string {
  if (piece.variant && (piece.kind === "crown" || piece.kind === "implantCrown")) return `${dentalPieces[piece.kind]} ${piece.variant}`;
  if (piece.variant && piece.kind === "implant") return screwVariants[piece.variant].name;
  return dentalPieces[piece.kind];
}
export type ClinicalStroke = { id: string; color: ClinicalColor; width: number; points: Point[] };

export type PanoramicSource = { kind: "model" } | { kind: "image"; dataUrl: string; storagePath?: string };
export type PanoramicView = Point & { scale: number };
export type PanoramicPlan = {
  source: PanoramicSource | null;
  pieces: DentalPiece[];
  strokes: ClinicalStroke[];
  viewport?: PanoramicView;
  piecePhotos?: Partial<Record<LegacyPhotoKind, string>>;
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
