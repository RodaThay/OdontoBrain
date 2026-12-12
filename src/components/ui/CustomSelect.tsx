"use client";

import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { Children, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type OptionProps = { value?: string | number; disabled?: boolean; children?: ReactNode };
type GroupProps = { label: string; children: ReactNode };

export const SelectOption: (props: OptionProps) => null = () => null;
export const SelectGroup: (props: GroupProps) => null = () => null;

function readText(node: ReactNode): string {
  return Children.toArray(node).map((part) => typeof part === "string" || typeof part === "number"
    ? String(part) : isValidElement<{ children?: ReactNode }>(part) ? readText(part.props.children) : "").join("");
}

type Option = { label: string; value: string; disabled?: boolean; group?: string };

function optionsFrom(children: ReactNode, group?: string): Option[] {
  return Children.toArray(children).flatMap((child): Option[] => {
    if (!isValidElement(child)) return [];
    if (child.type === SelectOption) {
      const { value, disabled, children } = (child as ReactElement<OptionProps>).props;
      const label = readText(children);
      return [{ label, value: String(value ?? label), disabled, group }];
    }
    const props = (child as ReactElement<GroupProps>).props;
    return optionsFrom(props.children, child.type === SelectGroup ? props.label : group);
  });
}

type Props = {
  children: ReactNode; name?: string; value?: string | number; defaultValue?: string | number;
  disabled?: boolean; required?: boolean; className?: string; title?: string; placeholder?: string;
  "aria-label"?: string;
  onValueChange?: (value: string) => void;
};

export function CustomSelect({ children, name, value, defaultValue, disabled, required, className, title, placeholder = "Selecione", onValueChange, "aria-label": label }: Props) {
  const options = optionsFrom(children);
  const initial = String(defaultValue ?? options.find(({ disabled }) => !disabled)?.value ?? "");
  const [selection, setSelection] = useState<string>();
  const [isOpen, setOpen] = useState(false);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const expanded = isOpen && !disabled && options.length > 0;
  const [cursor, setCursor] = useState(-1);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const search = useRef({ text: "", at: 0 });
  const listId = useId();
  const selected = String(value ?? selection ?? initial);
  const current = options.find((option) => option.value === selected);
  const submitted = current && !current.disabled ? current.value : "";

  useEffect(() => {
    const form = triggerRef.current?.form;
    const reset = () => setSelection(undefined);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);

  useLayoutEffect(() => {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!expanded || !trigger || !menu) return;
    const modal = portalTarget instanceof HTMLDialogElement ? portalTarget : null;

    function reposition() {
      if (!trigger || !menu) return;
      const rect = trigger.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom;
      const upward = below < 220;
      const width = Math.max(rect.width, Math.min(176, window.innerWidth - 16));
      Object.assign(menu.style, {
        left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) + "px",
        minWidth: rect.width + "px",
        width: width + "px",
        top: upward ? "auto" : rect.bottom + 6 + "px",
        bottom: upward ? window.innerHeight - rect.top + 6 + "px" : "auto",
        maxHeight: Math.max(0, Math.min(280, (upward ? rect.top : below) - 14)) + "px",
      });
    }

    function dismiss(event: PointerEvent) {
      const path = event.composedPath();
      if (trigger && menu && !path.includes(trigger) && !path.includes(menu)) setOpen(false);
    }

    function escape(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger?.focus({ preventScroll: true });
    }

    const modalClosed = () => setOpen(false);
    reposition();
    // A native modal makes document.body siblings inert. Keep the popup inside that modal,
    // then lift it into the top layer so the modal’s scroll container cannot clip it.
    if (modal && typeof menu.showPopover === "function") menu.showPopover();
    modal?.addEventListener("close", modalClosed);
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", escape, true);
    window.addEventListener("scroll", reposition, true);
    window.addEventListener("resize", reposition);
    const observer = new ResizeObserver(reposition);
    observer.observe(trigger);
    return () => {
      observer.disconnect();
      modal?.removeEventListener("close", modalClosed);
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", escape, true);
      window.removeEventListener("scroll", reposition, true);
      window.removeEventListener("resize", reposition);
      if (modal && menu.matches(":popover-open")) menu.hidePopover();
    };
  }, [expanded, portalTarget]);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    const option = cursor >= 0 ? menu?.querySelectorAll("[role=option]")[cursor] : undefined;
    if (!expanded || !menu || !option) return;
    const bounds = menu.getBoundingClientRect();
    const row = option.getBoundingClientRect();
    if (row.top < bounds.top) menu.scrollTop += row.top - bounds.top;
    else if (row.bottom > bounds.bottom) menu.scrollTop += row.bottom - bounds.bottom;
  }, [cursor, expanded]);

  function prepareMenu(direction = 1) {
    const trigger = triggerRef.current;
    if (disabled || !trigger || !options.length) return false;
    const modal = trigger.closest("dialog:modal");
    setPortalTarget(modal instanceof HTMLElement ? modal : document.body);
    const index = options.findIndex((option) => option.value === selected && !option.disabled);
    setCursor(index >= 0 ? index : direction > 0 ? options.findIndex((option) => !option.disabled) : options.findLastIndex((option) => !option.disabled));
    return true;
  }

  function open(direction = 1) {
    if (prepareMenu(direction)) setOpen(true);
  }

  function choose(option?: Option) {
    if (!option || option.disabled) return;
    if (value === undefined) setSelection(option.value);
    onValueChange?.(option.value);
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const { key } = event;
    if (key === "Enter" || key === " ") {
      if (!expanded) return;
      event.preventDefault();
      choose(options[cursor]);
      return;
    }
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(key)) {
      event.preventDefault();
      if (!expanded) { open(key === "ArrowUp" || key === "End" ? -1 : 1); return; }
      const direction = key === "ArrowUp" || key === "End" ? -1 : 1;
      const start = key === "Home" ? -1 : key === "End" ? options.length : cursor;
      for (let index = start + direction; index >= 0 && index < options.length; index += direction) {
        if (!options[index].disabled) { setCursor(index); break; }
      }
    } else if (key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const at = Date.now();
      const text = (at - search.current.at > 650 ? "" : search.current.text) + key.toLocaleLowerCase("pt-BR");
      search.current = { at, text };
      const match = options.findIndex((option) => !option.disabled && option.label.toLocaleLowerCase("pt-BR").startsWith(text));
      if (match >= 0) { event.preventDefault(); if (!expanded) open(); setCursor(match); }
    }
  }

  return (
    <span className={cn("relative inline-block w-full min-w-0", className)}>
      <button ref={triggerRef} type="button" role="combobox" aria-label={label} aria-expanded={expanded} aria-controls={expanded ? listId : undefined}
        aria-activedescendant={expanded && cursor >= 0 ? listId + "-" + cursor : undefined} aria-required={required}
        title={title} disabled={disabled}
        className="flex min-h-10 w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-800 outline-none focus-visible:border-[#2589A8] focus-visible:ring-2 focus-visible:ring-[#2589A8]/20 disabled:opacity-50"
        onKeyDown={onKeyDown} onClick={() => {
          if (expanded || prepareMenu()) setOpen((previous) => !previous);
        }}>
        <span className="min-w-0 truncate">{current?.label ?? placeholder}</span>
        <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" className="disclosure-chevron shrink-0 text-slate-500" />
      </button>
      {name && <input name={name} type={required ? "text" : "hidden"} value={submitted} onChange={() => undefined} required={required}
        disabled={disabled} aria-hidden tabIndex={-1} className="pointer-events-none absolute bottom-0 left-0 size-px opacity-0"
        onInvalid={(event) => { event.preventDefault(); triggerRef.current?.focus(); open(); }} />}
      {expanded && portalTarget && createPortal(
        <div ref={menuRef} id={listId} popover={portalTarget instanceof HTMLDialogElement && typeof HTMLElement.prototype.showPopover === "function" ? "manual" : undefined} role="listbox" aria-label={label}
          className="fixed inset-auto z-[9999] m-0 overflow-auto overscroll-contain rounded-xl border border-slate-200/80 bg-white p-1.5 text-sm text-slate-800 shadow-lg shadow-slate-900/5 print:hidden">
          {options.map((option, index) => (
            <div key={option.value}>
              {option.group && option.group !== options[index - 1]?.group && <p aria-hidden="true" className="px-2.5 py-1 text-xs font-medium text-slate-500">{option.group}</p>}
              <div id={listId + "-" + index} role="option" aria-selected={option.value === selected} aria-disabled={option.disabled}
                className={cn("flex min-h-9 cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 hover:bg-slate-50",
                  cursor === index && "bg-slate-50 outline-1 -outline-offset-1 outline-[#2589A8]/30",
                  option.value === selected && "bg-[#2589A8]/10 font-medium text-[#0D4359] hover:bg-[#2589A8]/10",
                  option.disabled && "cursor-not-allowed opacity-50")}
                onMouseDown={(event) => event.preventDefault()} onClick={(event) => { event.preventDefault(); choose(option); }}>
                <span className="min-w-0 break-words">{option.label}</span>
                {option.value === selected && <Check size={16} strokeWidth={1.75} className="shrink-0 text-[#2589A8]" aria-hidden="true" />}
              </div>
            </div>
          ))}
        </div>,
        portalTarget,
      )}
    </span>
  );
}
