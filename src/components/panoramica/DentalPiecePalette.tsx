import { ChevronDown } from "lucide-react";
import { useId, useRef, type MouseEvent } from "react";
import { dentalPieces, pieceLabel, piecePhoto, toothQuadrants, type CatalogPiece } from "@/lib/quotes";
import { DentalSymbol } from "./DentalSymbol";

const defaults: CatalogPiece[] = [
  { kind: "crown", variant: "16" },
  { kind: "implantCrown", variant: "16" },
  { kind: "implant", variant: "regular" },
  { kind: "graft", variant: "catalog" },
  { kind: "extraction", variant: "catalog" },
];

const screws: CatalogPiece[] = [
  { kind: "implant", variant: "regular" },
  { kind: "implant", variant: "thin" },
];

function Thumbnail({ piece }: { piece: CatalogPiece }) {
  return (
    <svg viewBox="-52 -47 104 94" className="size-9 max-w-full shrink-0 rounded-md bg-sidebar" aria-hidden="true">
      <DentalSymbol kind={piece.kind} photo={piecePhoto(piece)} />
    </svg>
  );
}

function PieceButton({ piece, disabled, onAdd }: { piece: CatalogPiece; disabled: boolean; onAdd: (piece: CatalogPiece) => void }) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const title = dentalPieces[piece.kind];
  const isScrew = piece.kind === "implant";
  const toothKind = piece.kind === "crown" || piece.kind === "implantCrown" ? piece.kind : null;

  function positionPopover(event: MouseEvent<HTMLButtonElement>) {
    if (!panel.current) return;
    const anchor = event.currentTarget.getBoundingClientRect();
    const viewport = document.documentElement;
    const width = Math.min(isScrew ? 272 : 380, viewport.clientWidth - 24);
    const below = viewport.clientHeight - anchor.bottom - 16;
    const above = anchor.top - 16;
    const opensAbove = below < (isScrew ? 128 : 215) && above > below;
    Object.assign(panel.current.style, {
      width: `${width}px`,
      left: `${Math.max(12, Math.min(anchor.right - width, viewport.clientWidth - width - 12))}px`,
      top: opensAbove ? "auto" : `${anchor.bottom + 6}px`,
      bottom: opensAbove ? `${viewport.clientHeight - anchor.top + 6}px` : "auto",
      maxHeight: `${opensAbove ? above : below}px`,
    });
  }

  function option(choice: CatalogPiece, label: string) {
    return (
      <button key={choice.variant} type="button" aria-label={`Adicionar ${pieceLabel(choice)}`}
        className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-md border border-card-border px-0.5 py-1.5 text-xs font-medium tabular-nums text-slate-700 hover:border-primary hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-primary"
        onClick={() => { panel.current?.hidePopover(); onAdd(choice); }}>
        <Thumbnail piece={choice} />
        {label}
      </button>
    );
  }

  return (
    <div className="flex min-w-0 rounded-lg border border-card-border hover:border-primary">
      <button type="button" disabled={disabled} onClick={() => onAdd(piece)} aria-label={`Adicionar ${title}`}
        className="flex min-h-15 min-w-0 flex-1 items-center gap-2 rounded-md p-2 text-left text-xs font-medium text-slate-700 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50">
        <Thumbnail piece={piece} />
        {title}
      </button>
      {(toothKind || isScrew) && (
        <>
          <button type="button" disabled={disabled} popoverTarget={id} onClick={positionPopover} aria-label={`Variações de ${title}`} aria-haspopup="dialog"
            className="grid w-9 shrink-0 place-items-center rounded-r-md border-l border-card-border text-slate-600 hover:bg-teal-50 hover:text-teal-800 focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50">
            <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" className="disclosure-chevron" />
          </button>
          <div ref={panel} id={id} popover="auto" role="dialog" aria-label={`Variações de ${title}`}
            className="surface-card fixed inset-auto m-0 space-y-2 overflow-auto rounded-lg p-2.5 shadow-sm print:hidden">
            {toothKind && toothQuadrants.map((teeth, index) => (
              <fieldset key={teeth[0]} className="min-w-0">
                <legend className="mb-1 text-xs font-semibold text-slate-600">Quadrante {index + 1}</legend>
                <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
                  {teeth.map((variant) => option({ kind: toothKind, variant }, variant))}
                </div>
              </fieldset>
            ))}
            {isScrew && <div className="grid grid-cols-2 gap-2">{screws.map((choice) => option(choice, pieceLabel(choice)))}</div>}
          </div>
        </>
      )}
    </div>
  );
}

export function DentalPiecePalette({ disabled, onAdd }: { disabled: boolean; onAdd: (piece: CatalogPiece) => void }) {
  return (
    <div className="mt-2 grid grid-cols-1 gap-2 min-[380px]:grid-cols-2 xl:grid-cols-5">
      {defaults.map((piece) => <PieceButton key={piece.kind} piece={piece} disabled={disabled} onAdd={onAdd} />)}
    </div>
  );
}
