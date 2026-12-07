"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

type NumberFieldProps = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  integer?: boolean;
  min?: number;
  max?: number;
  className?: string;
};

const numberFormat = new Intl.NumberFormat("pt-BR", { useGrouping: false, maximumFractionDigits: 2 });

export function NumberField({ label, value, onChange, integer = false, min = 0, max = 999999, className }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);

  function edit(text: string) {
    const format = integer ? /^\d{0,6}$/ : /^\d{0,6}(?:[,.]\d{0,2})?$/;
    if (!format.test(text)) return;

    const number = Number(text.replace(",", "."));
    if (Number.isFinite(number) && number > max) return;
    setDraft(text);
    if (Number.isFinite(number) && number >= min) onChange(number);
  }

  return (
    <input
      type="text"
      inputMode={integer ? "numeric" : "decimal"}
      aria-label={label}
      value={draft ?? numberFormat.format(value)}
      onChange={(event) => edit(event.target.value)}
      onBlur={() => setDraft(null)}
      className={cn("field", className)}
    />
  );
}
