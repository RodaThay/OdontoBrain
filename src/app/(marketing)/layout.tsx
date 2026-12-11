import type { ReactNode } from "react";
import "@fontsource-variable/inter";
import { MarketingFooter, MarketingNav } from "@/components/marketing/MarketingChrome";
import "./marketing.css";

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="marketing-site">
      <MarketingNav />
      <main id="conteudo">{children}</main>
      <MarketingFooter />
    </div>
  );
}
