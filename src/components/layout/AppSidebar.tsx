"use client";

import { CustomSelect, SelectOption } from "@/components/ui/CustomSelect";
import {
  Archive, Beaker, CalendarDays, Calculator, ChartNoAxesCombined, ChevronDown, ClipboardList,
  FileText, Handshake, House, Landmark, LockKeyhole, LogOut, Menu, MessageCircle, PanelLeftClose, PanelLeftOpen, Percent, Settings, Users, Wallet, WalletCards, X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { canAccessClinicRoute } from "@/lib/clinic-access";
import { cn } from "@/lib/utils";
import { hasFeature, planNames, routeFeature, type PlanFeature } from "@/lib/plans";
import { logout } from "@/server/actions/auth.actions";
import { useClinicSession } from "@/store/clinic-profile";
import { useOdontoBrain } from "@/store/odontobrain-context";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { BrandEmblem } from "./BrandEmblem";

type MenuItem = { href: string; label: string; icon: LucideIcon };

const mainGroups: { title: string; items: MenuItem[] }[] = [
  {
    title: "Principal",
    items: [
      { href: "/dashboard", label: "Início", icon: House },
      { href: "/agenda", label: "Agenda", icon: CalendarDays },
      { href: "/pacientes", label: "Pacientes", icon: Users },
    ],
  },
  {
    title: "Comercial e clínico",
    items: [
      { href: "/orcamentos", label: "Orçamentos & Raio-X", icon: ClipboardList },
      { href: "/precificacao", label: "Precificação & Hora", icon: Calculator },
      { href: "/laboratorio", label: "Laboratório", icon: Beaker },
      { href: "/whatsapp", label: "Agente WhatsApp", icon: MessageCircle },
    ],
  },
];

const finance: MenuItem[] = [
  { href: "/financeiro/recebiveis", label: "Recebíveis", icon: WalletCards },
  { href: "/financeiro/caixa", label: "Fluxo de Caixa", icon: Wallet },
  { href: "/financeiro/convenios", label: "Convênios & Glosas", icon: Handshake },
  { href: "/financeiro/comissoes", label: "Comissões", icon: Percent },
  { href: "/financeiro/dre", label: "Relatórios & DRE", icon: ChartNoAxesCombined },
];

const management: MenuItem[] = [
  { href: "/estoque", label: "Estoque", icon: Archive },
  { href: "/documentos", label: "Documentos", icon: FileText },
  { href: "/configuracoes", label: "Configurações", icon: Settings },
];

const rowClass = "flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-slate-600 hover:bg-sidebar-active hover:text-sidebar-ink";
const iconButton = "grid size-8 shrink-0 place-items-center rounded-md text-slate-500 hover:bg-sidebar-active hover:text-sidebar-ink";
const sectionLabel = "mb-1 px-2.5 text-[11px] font-medium text-slate-500";

function initials(name: string) {
  const parts = name.replace(/^dra?\.?\s+/i, "").trim().split(/\s+/);
  return (parts[0]?.[0] ?? "") + (parts.length > 1 ? parts.at(-1)?.[0] ?? "" : "");
}

export function AppSidebar({ onUpgrade }: { onUpgrade: (feature: PlanFeature) => void }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [financeDisclosure, setFinanceDisclosure] = useState<{ path: string; open: boolean }>();
  const { data } = useOdontoBrain();
  const session = useClinicSession();
  const { plan, memberRole, fullName, userId, clinicName: originalName } = session;
  const profileName = data?.dentists.find(({ id }) => id === userId)?.name ?? data?.assistants?.find(({ id }) => id === userId)?.name ?? data?.secretaries?.find(({ id }) => id === userId)?.name ?? fullName;
  const clinicName = data?.clinic.name ?? originalName;
  const permitted = ({ href }: MenuItem) => canAccessClinicRoute(session, href);
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const financeItems = finance.filter(permitted);
  const financeActive = financeItems.some(({ href }) => active(href));
  const financeOpen = financeDisclosure?.path === pathname ? financeDisclosure.open : financeActive;
  const managementItems = management.filter(permitted);
  const MobileIcon = menuOpen ? X : Menu;
  const CompactIcon = compact ? PanelLeftOpen : PanelLeftClose;

  function navItem({ href, label, icon: Icon }: MenuItem) {
    const selected = active(href);
    const feature = routeFeature(href);
    const locked = !!feature && !hasFeature(plan, feature);
    const visibleLabel = href === "/precificacao" && plan === "estudante" ? "Simulador de Hora Clínica" : label;
    const className = cn(rowClass, compact && "lg:justify-center lg:px-0", selected && "bg-sidebar-active font-semibold text-sidebar-ink");
    const contents = (
      <>
        <Icon size={17} strokeWidth={1.75} aria-hidden="true" className={cn("shrink-0 text-slate-500", selected && "fill-primary-hover/10 text-primary-hover")} />
        <span className={cn("flex-1", compact && "lg:sr-only")}>{visibleLabel}</span>
        {locked && <LockKeyhole size={13} strokeWidth={1.75} aria-hidden="true" className={cn("shrink-0 text-slate-500", compact && "lg:size-3")} />}
      </>
    );
    return (
      <li key={href}>
        {locked ? <button type="button" className={className} aria-label={`${visibleLabel} (recurso bloqueado)`} title={`${visibleLabel} · Ver planos`} onClick={() => onUpgrade(feature)}>{contents}</button>
          : <Link href={href} title={compact ? visibleLabel : undefined} aria-current={selected ? "page" : undefined} onClick={() => setMenuOpen(false)} className={className}>{contents}</Link>}
      </li>
    );
  }

  return (
    <aside className={cn("flex shrink-0 flex-col border-b border-sidebar-border bg-sidebar-surface text-sidebar-ink print:hidden lg:sticky lg:top-0 lg:h-dvh lg:border-r lg:border-b-0", compact ? "lg:w-16" : "lg:w-64")}>
      <header className={cn("flex shrink-0 items-center justify-between gap-1 border-b border-sidebar-border px-2 py-2.5", compact && "lg:flex-col lg:gap-1 lg:px-2")}>
        <div className="clinic-switcher relative min-w-0 flex-1 rounded-lg hover:bg-sidebar-active focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-primary">
          <div aria-hidden="true" className={cn("flex min-h-10 items-center gap-2 rounded-lg px-1.5 py-1", compact && "lg:justify-center")}>
            <BrandEmblem />
            <span className={cn("min-w-0 flex-1 break-words", compact && "lg:hidden")}>
              <span className="block text-xs leading-4 font-semibold">OdontoBrain</span>
              <span className="block text-[11px] leading-3.5 text-slate-600">{clinicName}</span>
            </span>
            <ChevronDown size={14} strokeWidth={1.75} className={cn("disclosure-chevron clinic-switcher-chevron shrink-0 text-slate-500", compact && "lg:hidden")} />
          </div>
          <CustomSelect key={clinicName} aria-label="Selecionar clínica" title={clinicName} defaultValue={clinicName} className="absolute inset-0 size-full [&>button]:size-full [&>button]:opacity-0">
            <SelectOption value={clinicName}>{clinicName}</SelectOption>
          </CustomSelect>
        </div>
        <button type="button" title={compact ? "Expandir sidebar" : "Recolher sidebar"} aria-label={compact ? "Expandir sidebar" : "Recolher sidebar"} aria-expanded={!compact} aria-controls="app-navigation"
          className={cn(iconButton, "hidden lg:grid")} onClick={() => setCompact(!compact)}>
          <CompactIcon size={17} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <button type="button" aria-label={menuOpen ? "Fechar navegação" : "Abrir navegação"} aria-expanded={menuOpen} aria-controls="sidebar-content"
          className={cn(iconButton, "lg:hidden")} onClick={() => setMenuOpen(!menuOpen)}>
          <MobileIcon size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>

      <div id="sidebar-content" className={cn("min-h-0 flex-1 flex-col lg:flex", menuOpen ? "flex" : "hidden")}>
        <nav aria-label="Navegação do sistema" id="app-navigation" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2.5 py-3">
          {mainGroups.map(({ title, items }) => {
            const links = items.filter(permitted);
            return links.length > 0 && (
              <section key={title}>
                <h2 className={cn(sectionLabel, compact && "lg:sr-only")}>{title}</h2>
                <ul className="space-y-0.5">{links.map(navItem)}</ul>
              </section>
            );
          })}
          {financeItems.length > 0 && (
            <section>
              <button type="button" aria-expanded={financeOpen} aria-controls="sidebar-finance" title={compact ? "Financeiro" : undefined} onClick={() => setFinanceDisclosure({ path: pathname, open: !financeOpen })}
                className={cn(rowClass, compact && "lg:justify-center lg:px-0", financeActive && "bg-sidebar-active font-semibold text-sidebar-ink")}>
                <Landmark size={17} strokeWidth={1.75} aria-hidden="true" className={cn("shrink-0 text-slate-500", financeActive && "fill-primary-hover/10 text-primary-hover")} />
                <span className={cn("flex-1", compact && "lg:sr-only")}>Financeiro</span>
                <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" className={cn("disclosure-chevron shrink-0 text-slate-500", compact && "lg:hidden")} />
              </button>
              <ul id="sidebar-finance" hidden={!financeOpen} className={cn("mt-1 ml-4 space-y-0.5 border-l border-sidebar-border pl-2", compact && "lg:ml-0 lg:border-l-0 lg:pl-0")}>
                {financeItems.map(navItem)}
              </ul>
            </section>
          )}
          {managementItems.length > 0 && (
            <section className="mt-auto border-t border-sidebar-border pt-3">
              <h2 className={cn(sectionLabel, compact && "lg:sr-only")}>Gestão e ajustes</h2>
              <ul className="space-y-0.5">{managementItems.map(navItem)}</ul>
            </section>
          )}
        </nav>

        <footer className={cn("flex shrink-0 items-center gap-1 border-t border-sidebar-border p-2.5", compact && "lg:flex-col")}>
          <div className={cn("flex min-h-10 min-w-0 flex-1 items-center gap-2 p-1.5", compact && "lg:justify-center")}>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sidebar-active text-xs font-semibold text-sidebar-ink uppercase">{initials(profileName)}</span>
            <span className={cn("min-w-0 flex-1", compact && "lg:sr-only")}>
              <span className="block text-xs leading-4 font-semibold break-words">{profileName}</span>
              <span className="block text-[11px] leading-4 text-slate-500">{memberRole === "assistant" ? "Assistente" : memberRole === "secretary" ? "Secretária" : "Consultório"} · {planNames[plan]}</span>
            </span>
          </div>
          <ThemeToggle className={iconButton} />
          <form action={logout}><button type="submit" aria-label="Sair da conta" title="Sair da conta" className={iconButton}><LogOut size={17} strokeWidth={1.75} aria-hidden="true" /></button></form>
        </footer>
      </div>
    </aside>
  );
}
