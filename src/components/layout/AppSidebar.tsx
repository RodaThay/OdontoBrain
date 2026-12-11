"use client";

import {
  Archive, Beaker, CalendarDays, Calculator, ChartNoAxesCombined, ChevronDown, ChevronsUpDown, ClipboardList,
  FileText, Handshake, House, Landmark, Menu, PanelLeftClose, PanelLeftOpen, Percent, Settings, Users, Wallet, WalletCards, X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { canAccessClinicRoute, clinicHome, roleNames, type ClinicRole } from "@/lib/clinic-access";
import { cn } from "@/lib/utils";
import { doctorAddress, doctorLabel } from "@/store/clinic-collaboration";
import { useClinicRole } from "@/store/clinic-profile";
import { useOdontoBrain } from "@/store/odontobrain-context";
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

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [financeDisclosure, setFinanceDisclosure] = useState<{ path: string; open: boolean }>();
  const { data } = useOdontoBrain();
  const { profile, role, setClinicRole } = useClinicRole();
  const dentists = data?.dentists.filter(({ inactive }) => !inactive) ?? [];
  const doctor = role === "doctor" ? dentists.find(({ id }) => id === profile?.doctorId) ?? dentists[0] : undefined;
  const staff = role === "secretary" ? data?.secretaries?.[0] : role === "assistant" ? data?.assistants?.[0] : undefined;
  const profileName = doctor?.name ?? staff?.name ?? (role ? roleNames[role] : "Perfil da clínica");
  const profileTitle = role === "doctor" ? "Consultório" : role ? roleNames[role] : "";
  const address = doctor ? doctorAddress(doctor.id) : role ?? "";
  const clinicName = data?.clinic.name ?? "Instituto Odontológico Prime";
  const permitted = ({ href }: MenuItem) => !!role && canAccessClinicRoute(role, href);
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const financeItems = finance.filter(permitted);
  const financeActive = financeItems.some(({ href }) => active(href));
  const financeOpen = financeDisclosure?.path === pathname ? financeDisclosure.open : financeActive;
  const managementItems = management.filter(permitted);
  const MobileIcon = menuOpen ? X : Menu;
  const CompactIcon = compact ? PanelLeftOpen : PanelLeftClose;

  function navItem({ href, label, icon: Icon }: MenuItem) {
    const selected = active(href);
    return (
      <li key={href}>
        <Link href={href} title={compact ? label : undefined} aria-current={selected ? "page" : undefined} onClick={() => setMenuOpen(false)}
          className={cn(rowClass, compact && "lg:justify-center lg:px-0", selected && "bg-sidebar-active font-semibold text-sidebar-ink")}>
          <Icon size={17} strokeWidth={1.75} aria-hidden="true" className={cn("shrink-0 text-slate-500", selected && "fill-primary-hover/10 text-primary-hover")} />
          <span className={cn(compact && "lg:sr-only")}>{label}</span>
        </Link>
      </li>
    );
  }

  return (
    <aside className={cn("flex shrink-0 flex-col border-b border-sidebar-border bg-sidebar-surface text-sidebar-ink print:hidden lg:sticky lg:top-0 lg:h-dvh lg:border-r lg:border-b-0", compact ? "lg:w-16" : "lg:w-64")}>
      <header className={cn("flex shrink-0 items-center justify-between gap-1 border-b border-sidebar-border px-2 py-2.5", compact && "lg:flex-col lg:gap-1 lg:px-2")}>
        <div className="relative min-w-0 flex-1 rounded-lg hover:bg-sidebar-active focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-primary">
          <div aria-hidden="true" className={cn("flex min-h-10 items-center gap-2 rounded-lg px-1.5 py-1", compact && "lg:justify-center")}>
            <BrandEmblem />
            <span className={cn("min-w-0 flex-1 break-words", compact && "lg:hidden")}>
              <span className="block text-xs leading-4 font-semibold">OdontoBrain</span>
              <span className="block text-[11px] leading-3.5 text-slate-600">{clinicName}</span>
            </span>
            <ChevronDown size={14} strokeWidth={1.75} className={cn("shrink-0 text-slate-500", compact && "lg:hidden")} />
          </div>
          <select key={clinicName} aria-label="Selecionar clínica" title={clinicName} defaultValue={clinicName} className="absolute inset-0 size-full cursor-pointer opacity-0">
            <option value={clinicName}>{clinicName}</option>
          </select>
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
                <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" className={cn("shrink-0 text-slate-500 transition-transform motion-reduce:transition-none", financeOpen && "rotate-180", compact && "lg:hidden")} />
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

        <footer className="shrink-0 border-t border-sidebar-border p-2.5">
          <div className="relative rounded-lg hover:bg-sidebar-active focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-primary">
            <div aria-hidden="true" className={cn("flex min-h-10 items-center gap-2 p-1.5", compact && "lg:justify-center")}>
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sidebar-active text-xs font-semibold text-sidebar-ink uppercase">{initials(profileName)}</span>
              <span className={cn("min-w-0 flex-1", compact && "lg:hidden")}>
                <span className="block text-xs leading-4 font-semibold break-words">{profileName}</span>
                <span id="sidebar-profile-role" className="block text-[11px] leading-4 text-slate-500">{profileTitle}</span>
              </span>
              <ChevronsUpDown size={14} strokeWidth={1.75} className={cn("shrink-0 text-slate-500", compact && "lg:hidden")} />
            </div>
            <select aria-label="Perfil de acesso" aria-describedby="sidebar-profile-role" title={profileName} value={address} disabled={!role || !data} onChange={(event) => {
              const [selectedRole, doctorId] = event.target.value.split(":", 2) as [ClinicRole, string?];
              setClinicRole(selectedRole, doctorId);
              setMenuOpen(false);
              if (!canAccessClinicRoute(selectedRole, pathname)) router.replace(clinicHome(selectedRole));
            }} className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default">
              {(!address || (role === "doctor" && !doctor)) && <option value={address}>Selecionar perfil</option>}
              <optgroup label={roleNames.doctor}>
                {dentists.map((dentist) => <option key={dentist.id} value={doctorAddress(dentist.id)}>{doctorLabel(dentist)}</option>)}
              </optgroup>
              <option value="secretary">{roleNames.secretary}</option>
              <option value="assistant">{roleNames.assistant}</option>
            </select>
          </div>
        </footer>
      </div>
    </aside>
  );
}
