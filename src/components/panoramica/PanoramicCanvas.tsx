"use client";

import { Eraser, Hand, ImagePlus, Minus, Move, Pencil, Plus, RotateCcw, ScanLine, Undo2, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clinicalColors, newPanoramicPlan, pieceLabel, piecePhoto, type CatalogPiece, type ClinicalColor, type ClinicalStroke, type DentalPiece, type PanoramicPlan, type PanoramicSource, type PanoramicView, type Point } from "@/lib/quotes";
import { cn } from "@/lib/utils";
import { compressRadiograph } from "./compress-radiograph";
import { DentalPiecePalette } from "./DentalPiecePalette";
import { DentalSymbol } from "./DentalSymbol";
import { PanoramicModel } from "./PanoramicModel";
import { HEIGHT, MAX_ZOOM, MIN_ZOOM, WIDTH, usePanoramicViewport } from "./usePanoramicViewport";

type Tool = "brush" | "select" | "eraser" | "pan";
type PieceGesture = { kind: "piece"; pointerId: number; piece: DentalPiece; origin: Point; initial: DentalPiece; action: "move" | "resize" | "rotate" };
type Gesture =
  | { kind: "stroke"; pointerId: number; stroke: ClinicalStroke }
  | { kind: "erase"; pointerId: number; target: "stroke" | "piece"; id: string }
  | PieceGesture;

const colors = Object.keys(clinicalColors) as ClinicalColor[];
const startingPositions = [240, 350, 135].flatMap((y) => [520, 680, 360, 840, 200, 1000].map((x) => ({ x, y })));

function clamp(value: number, maximum: number) {
  return Math.min(maximum, Math.max(0, value));
}

function drawingPath(points: Point[]): string {
  const [first, ...rest] = points;
  return `M ${first.x} ${first.y}${rest.length ? rest.map(({ x, y }) => ` L ${x} ${y}`).join("") : " l .01 0"}`;
}

export function PanoramicCanvas({ value, onChange, onViewportChange }: { value: PanoramicPlan; onChange?: (value: PanoramicPlan) => void; onViewportChange?: (view: PanoramicView) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const viewport = usePanoramicViewport(svg, !!value.source, gesture, value.viewport);
  const { view } = viewport;
  const [tool, setTool] = useState<Tool>("brush");
  const [color, setColor] = useState<ClinicalColor>("nerve");
  const [width, setWidth] = useState(6);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftStroke, setDraftStroke] = useState<ClinicalStroke | null>(null);
  const [draftPiece, setDraftPiece] = useState<DentalPiece | null>(null);
  const [rotating, setRotating] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [history, setHistory] = useState<ClinicalStroke[][]>([]);
  const selected = value.pieces.find(({ id }) => id === selectedId);
  const selection = draftPiece ?? selected;
  const ready = !!onChange && !!value.source && !isLoading;
  useEffect(() => onViewportChange?.(view), [onViewportChange, view]);

  function canReplace() {
    return (value.pieces.length === 0 && value.strokes.length === 0)
      || window.confirm("Trocar a imagem e remover as anotações e peças da radiografia atual?");
  }

  function replace(source: PanoramicSource) {
    viewport.reset();
    setSelectedId(null);
    setTool("brush");
    setHistory([]);
    onChange?.({ ...newPanoramicPlan(source), piecePhotos: value.piecePhotos });
  }

  async function upload(file: File) {
    if (!canReplace()) return;
    setError("");
    setIsLoading(true);
    try {
      replace({ kind: "image", dataUrl: await compressRadiograph(file) });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Não foi possível abrir a imagem.");
    } finally {
      setIsLoading(false);
    }
  }

  function addPiece(choice: CatalogPiece) {
    const center = { x: (WIDTH / 2 - view.x) / view.scale, y: (HEIGHT / 2 - view.y) / view.scale };
    const candidates = view.scale > 1 ? [center, ...startingPositions.filter(({ x, y }) =>
      Math.abs(x - center.x) < WIDTH * 0.35 / view.scale && Math.abs(y - center.y) < HEIGHT * 0.32 / view.scale,
    )] : startingPositions;
    const position = candidates.find(({ x, y }) => value.pieces.every((item) => Math.hypot(x - item.x, y - item.y) > 62 * (item.scale + 0.7)))
      ?? candidates[value.pieces.length % candidates.length];
    const piece: DentalPiece = { id: crypto.getRandomValues(new Uint32Array(2)).join("-"), ...choice, ...position, scale: 1.35, rotation: 0 };
    setTool("select");
    setSelectedId(piece.id);
    onChange?.({ ...value, pieces: [...value.pieces, piece] });
    requestAnimationFrame(() => focusPiece(piece.id));
  }

  function focusPiece(id: string) {
    svg.current?.querySelector<SVGGElement>(`[data-piece-id="${id}"]`)?.focus({ preventScroll: true });
  }

  function changePiece(piece: DentalPiece) {
    onChange?.({ ...value, pieces: value.pieces.map((item) => item.id === piece.id ? piece : item) });
  }

  function removePiece(id: string) {
    onChange?.({ ...value, pieces: value.pieces.filter((item) => item.id !== id) });
    setSelectedId(null);
  }

  function commitStrokes(strokes: ClinicalStroke[]) {
    setHistory((previous) => [...previous.slice(-19), value.strokes]);
    onChange?.({ ...value, strokes });
  }

  function undo() {
    const previous = history.at(-1);
    setHistory(history.slice(0, -1));
    onChange?.({ ...value, strokes: previous ?? value.strokes.slice(0, -1) });
  }

  function startBrush(event: PointerEvent<SVGSVGElement>) {
    if (!ready || !event.isPrimary || event.button !== 0 || gesture.current) return;
    if (tool === "select") {
      setSelectedId(null);
      return;
    }
    if (tool !== "brush") return;
    const position = viewport.canvasPoint(event, event.currentTarget);
    if (!position) return;
    if (position.x < 0 || position.x > WIDTH || position.y < 0 || position.y > HEIGHT) return;
    const stroke = { id: crypto.getRandomValues(new Uint32Array(2)).join("-"), color, width, points: [position] };
    gesture.current = { kind: "stroke", pointerId: event.pointerId, stroke };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraftStroke(stroke);
  }

  function startDrag(event: PointerEvent<SVGElement>, piece: DentalPiece, action: PieceGesture["action"] = "move") {
    const target = svg.current;
    if (!ready || !target || !event.isPrimary || event.button !== 0 || gesture.current) return;
    const position = viewport.canvasPoint(event, target);
    if (!position) return;
    event.stopPropagation();
    focusPiece(piece.id);
    setTool("select");
    setSelectedId(piece.id);
    gesture.current = { kind: "piece", pointerId: event.pointerId, piece, initial: piece, origin: position, action };
    setRotating(action === "rotate");
    target.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    if (viewport.move(event)) return;
    const current = gesture.current;
    if (!current || event.pointerId !== current.pointerId || current.kind === "erase") return;
    const position = viewport.canvasPoint(event, event.currentTarget);
    if (!position) return;

    if (current.kind === "piece") {
      const { initial, origin, action } = current;
      if (action === "rotate") {
        const start = Math.atan2(origin.y - initial.y, origin.x - initial.x);
        const angle = Math.atan2(position.y - initial.y, position.x - initial.x);
        const degrees = Math.round(initial.rotation + (angle - start) * 180 / Math.PI);
        current.piece = { ...initial, rotation: ((degrees % 360) + 540) % 360 - 180 };
      } else if (action === "resize") {
        const start = Math.hypot(origin.x - initial.x, origin.y - initial.y);
        const end = Math.hypot(position.x - initial.x, position.y - initial.y);
        const scale = Math.max(0.4, Math.min(3, initial.scale * end / Math.max(1, start)));
        current.piece = { ...initial, scale: Math.round(scale * 100) / 100 };
      } else {
        current.piece = { ...initial, x: clamp(initial.x + position.x - origin.x, WIDTH), y: clamp(initial.y + position.y - origin.y, HEIGHT) };
      }
      setDraftPiece(current.piece);
      return;
    }

    const last = current.stroke.points.at(-1);
    if (last && Math.hypot(last.x - position.x, last.y - position.y) < 1.5) return;
    current.stroke = { ...current.stroke, points: [...current.stroke.points, { x: clamp(position.x, WIDTH), y: clamp(position.y, HEIGHT) }] };
    setDraftStroke(current.stroke);
  }

  function cancelEdit() {
    gesture.current = null;
    setDraftStroke(null);
    setDraftPiece(null);
    setRotating(false);
  }

  function startErase(event: PointerEvent<SVGElement>, target: "stroke" | "piece", id: string) {
    if (!ready || !event.isPrimary || event.button !== 0 || gesture.current) return;
    event.stopPropagation();
    svg.current?.setPointerCapture(event.pointerId);
    gesture.current = { kind: "erase", pointerId: event.pointerId, target, id };
  }

  function finish(event: PointerEvent<SVGSVGElement>, canceled = false) {
    viewport.end(event);
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    cancelEdit();
    if (canceled) return;
    if (current.kind === "piece") {
      if (current.piece !== current.initial) changePiece(current.piece);
    } else if (current.kind === "stroke") {
      commitStrokes([...value.strokes, current.stroke]);
    } else if (current.target === "piece") {
      removePiece(current.id);
    } else {
      commitStrokes(value.strokes.filter(({ id }) => id !== current.id));
    }
  }

  function pieceKey(event: KeyboardEvent<SVGGElement>, piece: DentalPiece) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setTool("select");
      setSelectedId(piece.id);
      return;
    }
    if (selectedId !== piece.id) return;
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      removePiece(piece.id);
      return;
    }
    const step = event.shiftKey ? 10 : 2;
    const shifts: Record<string, Point> = { ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step }, ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 } };
    const shift = shifts[event.key];
    if (!shift) return;
    event.preventDefault();
    changePiece({ ...piece, x: clamp(piece.x + shift.x, WIDTH), y: clamp(piece.y + shift.y, HEIGHT) });
  }

  return (
    <section className={cn("surface-card quote-panorama min-w-0 overflow-hidden rounded-lg", !value.source && "print:hidden")} aria-labelledby="image-view">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-card-border px-4 py-3 sm:px-5">
        <h2 id="image-view" className="text-base font-semibold">Radiografia panorâmica</h2>
        {onChange && <div className="flex flex-wrap gap-2 print:hidden">
          <label className={cn("button-secondary cursor-pointer focus-within:outline-2 focus-within:outline-primary", isLoading && "pointer-events-none opacity-60")}>
            <ImagePlus size={17} strokeWidth={1.75} aria-hidden="true" />
            {isLoading ? "Preparando radiografia…" : "Subir Radiografia"}
            <input aria-label="Subir Radiografia" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" disabled={isLoading} className="sr-only"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void upload(file);
              }} />
          </label>
          <button type="button" className="button-secondary disabled:opacity-50" disabled={isLoading || value.source?.kind === "model"} onClick={() => {
            if (!canReplace()) return;
            setError("");
            replace({ kind: "model" });
          }}>
            <ScanLine size={17} strokeWidth={1.75} aria-hidden="true" /> Carregar Panorâmica Modelo
          </button>
        </div>}
      </div>
      {error && <p role="alert" className="bg-red-50 px-5 py-2 text-sm text-red-700 print:hidden">{error}</p>}
      {(onChange || value.source) && <div role="group" aria-label="Controles da radiografia" className="quote-editor-tools space-y-2 bg-slate-50 px-4 py-3 sm:px-5 print:hidden">
        {onChange && <div role="group" aria-label="Ferramentas de edição" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={!ready} aria-pressed={tool === "brush"} className="panoramic-tool" onClick={() => { setTool("brush"); setSelectedId(null); }}>
              <Pencil size={16} strokeWidth={1.75} aria-hidden="true" /> Pincel Clínico
            </button>
            <button type="button" disabled={!ready} aria-pressed={tool === "select"} className="panoramic-tool" onClick={() => setTool("select")}>
              <Hand size={16} strokeWidth={1.75} aria-hidden="true" /> Mover peças
            </button>
            <button type="button" disabled={!ready || (!value.strokes.length && !history.length)} className="panoramic-tool" onClick={undo}>
              <Undo2 size={17} strokeWidth={1.75} aria-hidden="true" /> Desfazer
            </button>
            <label className="ml-1 flex items-center gap-2 text-xs text-slate-600">
              Espessura
              <input className="w-20 accent-primary" type="range" min="2" max="22" step="1" value={width} disabled={!ready}
                onChange={(event) => { setWidth(Number(event.target.value)); setTool("brush"); setSelectedId(null); }} />
              <span className="min-w-7 font-medium tabular-nums">{width} px</span>
            </label>
          </div>
          <div aria-label="Legenda das cores clínicas" className="flex flex-wrap items-center gap-1.5">
            {colors.map((id) => {
              const entry = clinicalColors[id];
              return (
                <button key={id} type="button" title={entry.detail ? `${entry.label} (${entry.detail})` : entry.label} disabled={!ready}
                  aria-pressed={tool === "brush" && color === id} className="panoramic-tool"
                  onClick={() => { setColor(id); setTool("brush"); setSelectedId(null); }}>
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: entry.color }} aria-hidden="true" />
                  {entry.label}{entry.detail && <span className="text-slate-500">({entry.detail})</span>}
                </button>
              );
            })}
          </div>
        </div>}

        {value.source && (
          <div role="group" aria-label="Visualização da radiografia" className={cn("flex flex-wrap items-center gap-2", onChange && "border-t border-card-border pt-2")}>
            <button type="button" aria-label="Afastar radiografia" title="Afastar radiografia" className="panoramic-tool" disabled={view.scale <= MIN_ZOOM} onClick={() => viewport.step(0.8)}>
              <Minus size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <output aria-label="Zoom atual" className="min-w-11 text-center text-xs font-semibold tabular-nums">{Math.round(view.scale * 100)}%</output>
            <button type="button" aria-label="Aproximar radiografia" title="Aproximar radiografia" className="panoramic-tool" disabled={view.scale >= MAX_ZOOM} onClick={() => viewport.step(1.25)}>
              <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button type="button" aria-label="Resetar zoom para 100%" title="Resetar zoom para 100%" className="panoramic-tool" disabled={view.scale === 1} onClick={viewport.reset}>
              <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button type="button" aria-pressed={tool === "pan"} title="Arraste a radiografia ampliada" className="panoramic-tool"
              onClick={() => setTool(tool === "pan" ? (onChange ? "select" : "brush") : "pan")}>
              <Move size={16} strokeWidth={1.75} aria-hidden="true" /> Mover imagem
            </button>
          </div>
        )}
      </div>}

      <figure className="quote-radiograph bg-[#111418]">
        {value.source ? (
          <svg ref={svg} width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            aria-label="Áreas e peças da radiografia panorâmica"
            className={cn("block h-auto w-full touch-none overflow-hidden select-none", onChange && tool === "brush" && "cursor-crosshair", onChange && tool === "eraser" && "cursor-cell", tool === "pan" && view.scale > 1 && "cursor-grab active:cursor-grabbing")}
            onPointerDownCapture={(event) => viewport.start(event, tool === "pan", cancelEdit)}
            onPointerDown={startBrush} onPointerMove={move} onPointerUp={(event) => finish(event)}
            onPointerCancel={(event) => finish(event, true)} onLostPointerCapture={(event) => finish(event, true)}>
            <rect width={WIDTH} height={HEIGHT} fill="#111418" />
            <g className="quote-radiograph-plane" transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
              {value.source.kind === "model" ? <PanoramicModel /> : <image href={value.source.dataUrl} width={WIDTH} height={HEIGHT} aria-label="Radiografia enviada" />}
              <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                {value.strokes.map((stroke) => (
                  <g key={stroke.id}>
                    <path d={drawingPath(stroke.points)} stroke={clinicalColors[stroke.color].color} strokeWidth={stroke.width} pointerEvents="none" />
                    {tool === "eraser" && (
                      <path d={drawingPath(stroke.points)} stroke="transparent" strokeWidth={Math.max(stroke.width + 14, 24)} pointerEvents="stroke"
                        onPointerDown={(event) => startErase(event, "stroke", stroke.id)} />
                    )}
                  </g>
                ))}
                {draftStroke && <path d={drawingPath(draftStroke.points)} stroke={clinicalColors[draftStroke.color].color} strokeWidth={draftStroke.width} pointerEvents="none" />}
              </g>
              {value.pieces.map((item) => {
                const piece = draftPiece?.id === item.id ? draftPiece : item;
                return (
                  <g key={piece.id} data-piece-id={piece.id} role={onChange ? "button" : undefined} tabIndex={onChange ? 0 : undefined} aria-label={pieceLabel(piece)} aria-pressed={onChange ? selectedId === piece.id : undefined}
                    className={onChange && tool !== "eraser" && tool !== "pan" ? "cursor-grab active:cursor-grabbing" : undefined}
                    transform={`translate(${piece.x} ${piece.y}) rotate(${piece.rotation}) scale(${piece.scale})`}
                    onPointerDown={onChange ? (event) => {
                      if (tool === "eraser") {
                        startErase(event, "piece", piece.id);
                      } else {
                        startDrag(event, piece);
                      }
                    } : undefined} onKeyDown={onChange ? (event) => pieceKey(event, piece) : undefined}>
                    <rect x="-48" y="-43" width="96" height="86" rx="6" fill="transparent" />
                    <DentalSymbol kind={piece.kind} photo={piecePhoto(piece, value.piecePhotos)} />
                  </g>
                );
              })}
              {selection && tool !== "pan" && (
                <g className="print:hidden" transform={`translate(${selection.x} ${selection.y}) rotate(${selection.rotation}) scale(${selection.scale})`}>
                  <rect x="-48" y="-43" width="96" height="86" rx="4" fill="none" stroke="#5eead4" strokeWidth="1.5" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                  <path d="M0-43V-70" fill="none" stroke="#5eead4" strokeWidth="1.5" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                  <g aria-label="Alça de rotação" className="cursor-grab active:cursor-grabbing" onPointerDown={(event) => startDrag(event, selection, "rotate")}>
                    <circle cx="0" cy="-70" r={Math.max(11, 23 / selection.scale)} fill="transparent" />
                    <circle cx="0" cy="-70" r="6" fill="#091518" stroke="#5eead4" strokeWidth="1.7" vectorEffect="non-scaling-stroke" />
                  </g>
                  {[[-48, -43], [48, -43], [-48, 43], [48, 43]].map(([x, y], index) => (
                    <g key={index} aria-label={`Alça de redimensionamento ${index + 1}`} className={index === 0 || index === 3 ? "cursor-nwse-resize" : "cursor-nesw-resize"}
                      onPointerDown={(event) => startDrag(event, selection, "resize")}>
                      <circle cx={x} cy={y} r={Math.max(10, 20 / selection.scale)} fill="transparent" />
                      <rect x={x - 4} y={y - 4} width="8" height="8" rx="1.3" fill="#f0fdfa" stroke="#0D9488" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />
                    </g>
                  ))}
                </g>
              )}
              {selection && rotating && (
                <g className="print:hidden" pointerEvents="none" transform={`translate(${Math.min(WIDTH - 58, selection.x + 56 * selection.scale)} ${Math.max(0, selection.y - 66 * selection.scale)})`}>
                  <rect width="55" height="25" rx="5" fill="#091518" stroke="#5eead4" />
                  <text x="27.5" y="17" textAnchor="middle" fontSize="14" fill="#f0fdfa" className="tabular-nums">{selection.rotation}°</text>
                </g>
              )}
            </g>
          </svg>
        ) : (
          <div className="grid min-h-48 place-content-center justify-items-center gap-2 px-4 text-center text-sm text-slate-300 sm:min-h-64">
            <ScanLine size={33} strokeWidth={1.75} aria-hidden="true" className="mb-1 text-teal-300" />
            {onChange ? "Suba uma radiografia ou carregue o modelo para iniciar." : "Nenhuma radiografia vinculada a este orçamento."}
          </div>
        )}
        {value.source?.kind === "model" && <figcaption className="border-t border-white/10 px-4 py-1.5 text-xs text-slate-300">Panorâmica modelo · Ilustração</figcaption>}
      </figure>
      {value.strokes.length > 0 && (
        <ul className="hidden gap-4 px-4 py-1.5 text-xs print:flex" aria-label="Legenda das anotações">
          {colors.filter((id) => value.strokes.some((stroke) => stroke.color === id)).map((id) => (
            <li key={id} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ backgroundColor: clinicalColors[id].color }} aria-hidden="true" />
              {clinicalColors[id].label}
            </li>
          ))}
        </ul>
      )}

      {onChange && <div className="border-t border-card-border px-4 py-3 sm:px-5 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <h3 className="text-sm font-semibold">Peças odontológicas</h3>
          <div className="flex items-center gap-2">
            <button type="button" className="panoramic-tool" disabled={!ready}
              aria-pressed={tool === "eraser"} onClick={() => selected ? removePiece(selected.id) : setTool(tool === "eraser" ? "brush" : "eraser")}>
              {selected ? <X size={16} strokeWidth={1.75} aria-hidden="true" /> : <Eraser size={16} strokeWidth={1.75} aria-hidden="true" />}
              {selected ? "Remover selecionado" : "Borracha"}
            </button>
            <button type="button" className="panoramic-tool" disabled={!ready || !value.strokes.length} onClick={() => {
              if (window.confirm("Limpar todos os traços desta radiografia?")) commitStrokes([]);
            }}>Limpar traços</button>
          </div>
        </div>
        <DentalPiecePalette disabled={!ready} onAdd={addPiece} />
        <div className="mt-2 text-right text-xs">
          <a className="text-teal-800 hover:underline" href="/dental-assets/credits.txt" target="_blank" rel="noreferrer">Créditos das imagens</a>
        </div>
        {selected && (
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-teal-100 bg-teal-50 px-3 py-2 text-xs text-slate-700">
            <span className="font-semibold text-teal-900">{pieceLabel(selected)}</span>
            <label className="flex items-center gap-2">
              Tamanho <input type="range" min=".4" max="3" step=".05" value={selected.scale} className="w-24 accent-primary"
                onChange={(event) => changePiece({ ...selected, scale: Number(event.target.value) })} />
              <span className="tabular-nums">{Math.round(selected.scale * 100)}%</span>
            </label>
            <label className="flex items-center gap-2">
              Rotação <input type="range" min="-180" max="180" step="1" value={selected.rotation} className="w-24 accent-primary"
                onChange={(event) => changePiece({ ...selected, rotation: Number(event.target.value) })} />
              <span className="tabular-nums">{selected.rotation}°</span>
            </label>
          </div>
        )}
      </div>}
    </section>
  );
}
