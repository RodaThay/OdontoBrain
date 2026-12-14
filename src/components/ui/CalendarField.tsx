"use client";

import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { useId, useRef, useState, type ComponentProps } from "react";
import { clinicDate, formatDate, shiftDate, startOfWeek } from "@/lib/demo-format";
import { cn } from "@/lib/utils";

type Props = Omit<ComponentProps<"input">, "type" | "onChange"> & {
  mode?: "date" | "month";
  onValueChange?: (value: string) => void;
};

function monthKey(year: number, month: number) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

export function CalendarField({ mode = "date", onValueChange, className, min, max, disabled, readOnly, ...inputProps }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const [period, setPeriod] = useState(() => clinicDate().slice(0, 7));
  const [view, setView] = useState<"days" | "months" | "years">(mode === "month" ? "months" : "days");
  const [selected, setSelected] = useState("");
  const [year, month] = period.split("-").map(Number);

  function open() {
    const field = inputRef.current;
    const popup = panel.current;
    if (!field || disabled || readOnly) return;

    // iOS exposes showPicker but does not open native date and month pickers through it.
    const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
      || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
    if (!isIOS && field.type === mode && typeof field.showPicker === "function") {
      try {
        field.focus({ preventScroll: true });
        field.showPicker();
        return;
      } catch {
        // Fall back to the existing calendar when the browser rejects the native picker.
      }
    }
    if (!popup?.showPopover) return;
    if (popup.matches(":popover-open")) {
      popup.hidePopover();
      return;
    }
    const current = field.value || String(min ?? "").slice(0, mode === "month" ? 7 : 10) || clinicDate();
    setPeriod(current.slice(0, 7));
    setSelected(field.value);
    setView(mode === "month" ? "months" : "days");
    const bounds = field.getBoundingClientRect();
    const panelWidth = Math.min(316, window.innerWidth - 16);
    const below = window.innerHeight - bounds.bottom;
    popup.style.width = `${panelWidth}px`;
    popup.style.left = `${Math.max(8, Math.min(bounds.left, window.innerWidth - panelWidth - 8))}px`;
    const above = below < 370 && bounds.top > below;
    popup.style.top = above ? "auto" : `${bounds.bottom + 6}px`;
    popup.style.bottom = above ? `${window.innerHeight - bounds.top + 6}px` : "auto";
    popup.style.maxHeight = `${Math.max(100, (above ? bounds.top : below) - 14)}px`;
    popup.showPopover();
    popup.querySelector<HTMLButtonElement>("button")?.focus();
  }

  function choose(value: string) {
    if (!inputRef.current) return;
    if (inputProps.value === undefined) inputRef.current.value = value;
    onValueChange?.(value);
    panel.current?.hidePopover();
    inputRef.current.focus();
  }

  function shift(direction: number) {
    if (view === "days") {
      const next = new Date(Date.UTC(year, month - 1 + direction, 1)).toISOString().slice(0, 7);
      if (/^\d{4}-\d\d$/.test(next) && next >= "0100-01") setPeriod(next);
    } else {
      const next = year + direction * (view === "years" ? 12 : 1);
      if (next >= 100 && next <= 9999) setPeriod(monthKey(next, month));
    }
  }

  const first = `${period}-01`;
  const firstDay = startOfWeek(first);
  const inRange = (value: string) => (!min || value >= String(min)) && (!max || value <= String(max));
  const monthInRange = (value: string) => (!min || value >= String(min).slice(0, 7)) && (!max || value <= String(max).slice(0, 7));
  const firstYear = Math.floor(year / 12) * 12;

  return (
    <span className="calendar-field relative block w-full min-w-[168px]">
      <input {...inputProps} ref={inputRef} type={mode} min={min} max={max} disabled={disabled} readOnly={readOnly}
        className={cn("calendar-field-input field w-full min-w-[168px] rounded-xl border-slate-200 pr-10 tabular-nums focus:border-[#2589A8] focus:ring-[#2589A8]/20 dark:[color-scheme:dark]", className)}
        onChange={(event) => onValueChange?.(event.target.value)}
        onClick={(event) => { event.preventDefault(); open(); }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && event.altKey) {
            event.preventDefault();
            open();
          }
        }} aria-haspopup="dialog" aria-controls={id} />
      <button type="button" disabled={disabled || readOnly} aria-label={`Abrir calendário${inputProps["aria-label"] ? `: ${inputProps["aria-label"]}` : ""}`}
        className="absolute right-2 top-1/2 z-10 grid size-7 -translate-y-1/2 place-items-center rounded-md bg-transparent text-slate-500 hover:bg-slate-50 hover:text-[#2589A8]" onClick={(event) => { event.preventDefault(); open(); }}>
        <Calendar size={17} strokeWidth={1.75} className="pointer-events-none" aria-hidden="true" />
      </button>
      <div id={id} ref={panel} popover="auto" role="dialog" aria-label={mode === "month" ? "Selecionar competência" : "Selecionar data"}
        className="calendar-popover surface-card fixed inset-auto m-0 overflow-auto rounded-lg p-3 text-slate-900 shadow-lg print:hidden">
        <div className="mb-2 flex items-center justify-between gap-1">
          <button type="button" aria-label="Período anterior" className="calendar-option" onClick={() => shift(-1)}><ChevronLeft size={16} strokeWidth={1.75} /></button>
          <div className="flex flex-wrap justify-center gap-1">
            {view === "days" && <button type="button" className="calendar-option capitalize" onClick={() => setView("months")}>{formatDate(first, { month: "long" })}</button>}
            {view === "years" ? <span className="px-2 text-sm tabular-nums">{firstYear} – {Math.min(9999, firstYear + 11)}</span>
              : <button type="button" aria-label={`Selecionar ano, ${year}`} className="calendar-option tabular-nums" onClick={() => setView("years")}>{year}</button>}
          </div>
          <button type="button" aria-label="Próximo período" className="calendar-option" onClick={() => shift(1)}><ChevronRight size={16} strokeWidth={1.75} /></button>
        </div>
        {view === "days" && (
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((day) => <span key={day} className="py-1 text-[11px] font-medium text-slate-500">{day}</span>)}
            {Array.from({ length: 42 }, (_, i) => shiftDate(firstDay, i)).map((day) => (
              <button key={day} type="button" disabled={!inRange(day)} aria-label={formatDate(day, { day: "numeric", month: "long", year: "numeric" })}
                aria-pressed={day === selected} className={cn("calendar-option tabular-nums", day.slice(0, 7) !== period && "text-slate-500")}
                onClick={() => choose(day)}>{Number(day.slice(-2))}</button>
            ))}
          </div>
        )}
        {view === "months" && (
          <div className="grid grid-cols-3 gap-1">
            {Array.from({ length: 12 }, (_, i) => monthKey(year, i + 1)).map((key) => (
              <button key={key} type="button" disabled={!monthInRange(key)} aria-pressed={selected.slice(0, 7) === key} className="calendar-option capitalize"
                onClick={() => { if (mode === "month") choose(key); else { setPeriod(key); setView("days"); } }}>
                {formatDate(`${key}-01`, { month: "short" }).replace(".", "")}
              </button>
            ))}
          </div>
        )}
        {view === "years" && (
          <div className="grid grid-cols-3 gap-1">
            {Array.from({ length: 12 }, (_, i) => firstYear + i).filter((number) => number >= 100 && number <= 9999).map((number) => (
              <button key={number} type="button" aria-pressed={number === year} className="calendar-option tabular-nums"
                onClick={() => { setPeriod(monthKey(number, month)); setView("months"); }}>{number}</button>
            ))}
          </div>
        )}
        {!inputProps.required && (
          <div className="mt-2 border-t border-card-border pt-2">
            <button type="button" className="calendar-option" onClick={() => choose("")}>Limpar</button>
          </div>
        )}
      </div>
    </span>
  );
}
