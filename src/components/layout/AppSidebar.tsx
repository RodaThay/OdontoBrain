"use client";

import {
  Archive, Beaker, CalendarDays, Calculator, ChartNoAxesCombined, ClipboardList,
  FileText, Handshake, House, Menu, Percent, Settings, Users, Wallet, WalletCards, X, UserRound,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { canAccessClinicRoute, clinicHome, roleNames, type ClinicRole } from "@/lib/clinic-access";
import { clinicAddress, doctorAddress, doctorLabel } from "@/store/clinic-collaboration";
import { useClinicRole } from "@/store/clinic-profile";
import { useOdontoBrain } from "@/store/odontobrain-context";
import { BrandEmblem } from "./BrandEmblem";

type MenuItem = { href: string; label: string; icon: LucideIcon };

const navigation: { title: string; items: MenuItem[] }[] = [
  {
    title: "Principal",
    items: [
      { href: "/dashboard", label: "Início", icon: House },
      { href: "/agenda", label: "Agenda", icon: CalendarDays },
      { href: "/pacientes", label: "Pacientes", icon: Users },
    ],
  },
  {
    title: "Comercial & Clínico",
    items: [
      { href: "/orcamentos", label: "Orçamentos & Raio-X", icon: ClipboardList },
      { href: "/precificacao", label: "Precificação & Hora", icon: Calculator },
      { href: "/laboratorio", label: "Laboratório", icon: Beaker },
    ],
  },
  {
    title: "Financeiro",
    items: [
      { href: "/financeiro/recebiveis", label: "Recebíveis", icon: WalletCards },
      { href: "/financeiro/caixa", label: "Fluxo de Caixa", icon: Wallet },
      { href: "/financeiro/convenios", label: "Convênios & Glosas", icon: Handshake },
      { href: "/financeiro/comissoes", label: "Comissões", icon: Percent },
      { href: "/financeiro/dre", label: "Relatórios & DRE", icon: ChartNoAxesCombined },
    ],
  },
  {
    title: "Gestão & Ajustes",
    items: [
      { href: "/estoque", label: "Estoque", icon: Archive },
      { href: "/documentos", label: "Documentos", icon: FileText },
      { href: "/configuracoes", label: "Configurações", icon: Settings },
    ],
  },
];

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const { data } = useOdontoBrain();
  const { profile, role, setClinicRole } = useClinicRole();
  const dentists = data?.dentists.filter(({ inactive }) => !inactive) ?? [];
  const address = profile && data ? clinicAddress(data, profile) : role;
  const MenuIcon = menuOpen ? X : Menu;
  const groups = navigation
    .map((group) => ({ ...group, items: group.items.filter(({ href }) => role && canAccessClinicRoute(role, href)) }))
    .filter(({ items }) => items.length);

  return (
    <aside className="flex shrink-0 flex-col bg-sidebar text-white lg:sticky lg:top-0 lg:h-dvh lg:w-60">
      <div className="mb-3 flex min-h-21 items-center justify-between gap-3 border-b border-white/10 px-4">
        <Link href={clinicHome(role ?? "doctor")} onClick={() => setMenuOpen(false)} className="flex min-w-0 items-center gap-2.5 rounded-lg">
          <BrandEmblem />
          <span>
            <span className="block text-xl leading-tight font-semibold tracking-tight text-white">Odonto<span className="text-[#14B8A6]">Brain</span></span>
            <span className="mt-1 block text-[8px] leading-none font-semibold tracking-[0.18em] whitespace-nowrap text-slate-400">GESTÃO &amp; INTELIGÊNCIA</span>
          </span>
        </Link>
        <button type="button" className="rounded-lg p-2 text-slate-200 hover:bg-sidebar-hover lg:hidden" aria-label={menuOpen ? "Fechar navegação" : "Abrir navegação"} aria-expanded={menuOpen} aria-controls="app-navigation" onClick={() => setMenuOpen(!menuOpen)}>
          <MenuIcon size={22} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
      <nav aria-label="Navegação do sistema" id="app-navigation" className={cn("flex-1 space-y-4 overflow-y-auto px-3 pb-4 lg:block", !menuOpen && "hidden")}>
        {groups.map(({ title, items }) => (
          <section key={title}>
            <h2 className="mb-1 px-3 text-[10px] font-semibold tracking-[0.12em] text-slate-400 uppercase">{title}</h2>
            <ul className="grid gap-0.5 sm:grid-cols-2 lg:grid-cols-1">
              {items.map(({ href, label, icon: Icon }) => {
                const isCurrentPage = pathname === href;
                const isActive = isCurrentPage || pathname.startsWith(`${href}/`);
                return (
                  <li key={href}>
                    <Link href={href} aria-current={isCurrentPage ? "page" : undefined} onClick={() => setMenuOpen(false)}
                      className={cn("flex min-h-9 items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] font-medium text-slate-300 hover:bg-sidebar-hover hover:text-white", isActive && "bg-sidebar-hover text-teal-200")}>
                      <Icon size={16} strokeWidth={1.75} aria-hidden="true" className={isActive ? "shrink-0 text-teal-400" : "shrink-0 text-slate-400"} />
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </nav>
      <div className={cn("space-y-2 border-t border-white/10 px-4 py-3 text-slate-300 lg:block", !menuOpen && "hidden")}>
        <div className="flex items-center gap-2 text-xs font-medium">
          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-teal-400" />
          <span className="truncate">{data?.clinic.name ?? "Instituto Odontológico Prime"}</span>
        </div>
        <div className="relative">
          <UserRound size={15} strokeWidth={1.75} className="pointer-events-none absolute top-2.5 left-2.5 text-teal-300" aria-hidden="true" />
          <select aria-label="Perfil de acesso" value={address ?? ""} disabled={!role || !data} onChange={(event) => {
            const [selectedRole, doctorId] = event.target.value.split(":", 2) as [ClinicRole, string?];
            setClinicRole(selectedRole, doctorId);
            if (!canAccessClinicRoute(selectedRole, pathname)) router.replace(clinicHome(selectedRole));
          }}
            className="min-h-9 w-full rounded-lg border border-white/12 bg-sidebar-hover py-1 pr-2 pl-8 text-xs font-medium text-white">
            {!address || !data ? <option value={address ?? ""}>Selecionar perfil</option> : null}
            <optgroup label={roleNames.doctor}>
              {dentists.map((dentist) => <option key={dentist.id} value={doctorAddress(dentist.id)}>{doctorLabel(dentist)}</option>)}
            </optgroup>
            <option value="secretary">{roleNames.secretary}</option>
            <option value="assistant">{roleNames.assistant}</option>
          </select>
        </div>
      </div>
    </aside>
  );
}
