"use client";

import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { themeStorageKey } from "@/lib/theme";

export function ThemeToggle({ className }: { className?: string }) {
  function select(dark: boolean, trigger: HTMLButtonElement, keyboard: boolean) {
    document.documentElement.classList.toggle("dark", dark);
    try { localStorage.setItem(themeStorageKey, dark ? "dark" : "light"); } catch {}
    if (keyboard) {
      const next = dark ? trigger.nextElementSibling : trigger.previousElementSibling;
      if (next instanceof HTMLButtonElement) next.focus();
    }
  }

  return (
    <div className="shrink-0 print:hidden">
      <button type="button" className={cn("theme-toggle-to-dark rounded-lg", className)}
        aria-label="Modo noturno" title="Modo noturno" onClick={(event) => select(true, event.currentTarget, event.detail === 0)}>
        <Moon size={17} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <button type="button" className={cn("theme-toggle-to-light rounded-lg", className)}
        aria-label="Modo claro" title="Modo claro" onClick={(event) => select(false, event.currentTarget, event.detail === 0)}>
        <Sun size={17} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}
