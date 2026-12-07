"use client";

import { Trash2, Undo2 } from "lucide-react";
import { useEffect, useRef, type PointerEvent } from "react";
import { CalendarField } from "@/components/ui/CalendarField";
import { formatDate } from "@/lib/demo-format";
import type { SignaturePoint, Signatures, SignatureStroke } from "@/lib/signatures";

const WIDTH = 1000;
const HEIGHT = 280;

function renderSignature(canvas: HTMLCanvasElement, strokes: SignatureStroke[]) {
  const context = canvas.getContext("2d");
  if (!context) return;
  context.clearRect(0, 0, WIDTH, HEIGHT);
  context.strokeStyle = "#091518";
  context.lineWidth = 4;
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const [[x, y], ...points] of strokes) {
    context.beginPath();
    context.moveTo(x, y);
    if (!points.length) context.lineTo(x + 0.01, y);
    for (const [nextX, nextY] of points) context.lineTo(nextX, nextY);
    context.stroke();
  }
}

function SignaturePad({ title, strokes, onChange }: { title: string; strokes: SignatureStroke[]; onChange: (value: SignatureStroke[]) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pending = useRef<{ pointer: number; points: SignatureStroke } | null>(null);

  useEffect(() => {
    if (canvas.current) renderSignature(canvas.current, strokes);
  }, [strokes]);

  function point(event: PointerEvent<HTMLCanvasElement>): SignaturePoint {
    const bounds = event.currentTarget.getBoundingClientRect();
    return [
      Math.round(Math.max(0, Math.min(WIDTH, (event.clientX - bounds.left) * WIDTH / bounds.width))),
      Math.round(Math.max(0, Math.min(HEIGHT, (event.clientY - bounds.top) * HEIGHT / bounds.height))),
    ];
  }

  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (!event.isPrimary || event.button !== 0 || pending.current) return;
    const points = [point(event)];
    pending.current = { pointer: event.pointerId, points };
    event.currentTarget.setPointerCapture(event.pointerId);
    renderSignature(event.currentTarget, [...strokes, points]);
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    const active = pending.current;
    if (active?.pointer !== event.pointerId) return;
    const [x, y] = point(event);
    const [lastX, lastY] = active.points[active.points.length - 1];
    if (Math.hypot(x - lastX, y - lastY) < 2) return;
    active.points.push([x, y]);
    renderSignature(event.currentTarget, [...strokes, active.points]);
  }

  function finish(event: PointerEvent<HTMLCanvasElement>, canceled = false) {
    const active = pending.current;
    if (active?.pointer !== event.pointerId) return;
    pending.current = null;
    if (canceled) renderSignature(event.currentTarget, strokes);
    else onChange([...strokes, active.points]);
  }

  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 text-sm font-medium text-slate-800">{title}</figcaption>
      <canvas ref={canvas} width={WIDTH} height={HEIGHT} aria-label={title}
        className="block h-auto w-full touch-none rounded-lg border border-card-border bg-white print:border-slate-300"
        onPointerDown={start} onPointerMove={move} onPointerUp={(event) => finish(event)}
        onPointerCancel={(event) => finish(event, true)} onLostPointerCapture={(event) => finish(event, true)} />
      <div className="mt-2 flex gap-2 print:hidden">
        <button type="button" disabled={!strokes.length} className="button-secondary min-h-8 px-2 py-1 text-xs disabled:opacity-50"
          onClick={() => onChange(strokes.slice(0, -1))}><Undo2 size={14} strokeWidth={1.75} /> Voltar</button>
        <button type="button" disabled={!strokes.length} className="button-secondary min-h-8 px-2 py-1 text-xs disabled:opacity-50"
          onClick={() => onChange([])}><Trash2 size={14} strokeWidth={1.75} /> Limpar</button>
      </div>
    </figure>
  );
}

export function SignatureSection({ value, onChange }: { value: Signatures; onChange: (value: Signatures) => void }) {
  return (
    <section aria-label="Assinaturas" className="break-inside-avoid border-t border-card-border pt-4">
      <div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">
        <SignaturePad title="Assinatura do paciente ou responsável" strokes={value.patient} onChange={(patient) => onChange({ ...value, patient })} />
        <SignaturePad title="Assinatura do dentista" strokes={value.dentist} onChange={(dentist) => onChange({ ...value, dentist })} />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm tabular-nums">
        <time dateTime={value.date}>{formatDate(value.date, { day: "numeric", month: "long", year: "numeric" })}.</time>
        <div className="print:hidden">
          <CalendarField required aria-label="Data da assinatura" value={value.date} onValueChange={(date) => date && onChange({ ...value, date })} />
        </div>
      </div>
    </section>
  );
}
