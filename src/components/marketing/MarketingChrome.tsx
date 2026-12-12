import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { BrandEmblem } from "@/components/layout/BrandEmblem";

const sections = [
  ["panoramica", "Panorâmica"],
  ["agente-whatsapp", "Agente WhatsApp"],
  ["precificacao", "Precificação"],
  ["planos", "Planos"],
] as const;

export function MarketingNav() {
  return (
    <header className="mk-navbar">
      <Link href="/" className="mk-brand"><BrandEmblem size={29} />OdontoBrain</Link>
      <nav aria-label="Navegação principal" className="mk-navigation">
        {sections.map(([id, label]) => <a href={`#${id}`} key={id}>{label}</a>)}
      </nav>
      <div className="mk-navigation-actions">
        <Link href="/login">Entrar</Link>
        <Link href="/cadastro" className="mk-button mk-button-light">Começar agora</Link>
        <ThemeToggle className="mk-theme-toggle" />
      </div>
    </header>
  );
}

export function MarketingFooter() {
  return (
    <footer className="mk-footer">
      <div className="mk-shell mk-footer-grid">
        <div>
          <Link href="/" className="mk-brand"><BrandEmblem size={34} />OdontoBrain</Link>
          <p>Gestão clínica e inteligência financeira para consultórios odontológicos.</p>
        </div>
        <nav aria-label="Produto">
          <h2>Produto</h2>
          {sections.map(([id, label]) => <a href={`#${id}`} key={id}>{label}</a>)}
        </nav>
        <nav aria-label="Acesso">
          <h2>Acesso</h2>
          <a href="#perguntas">Perguntas frequentes</a>
          <Link href="/login">Entrar</Link>
          <Link href="/cadastro" className="mk-footer-cta">Começar agora <ArrowUpRight size={14} strokeWidth={1.75} /></Link>
        </nav>
      </div>
      <div className="mk-footer-mark" aria-hidden="true">OdontoBrain</div>
    </footer>
  );
}
