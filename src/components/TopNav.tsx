import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, Truck, BarChart3, Settings, ArrowLeftRight } from "lucide-react";
import { Logo } from "@/components/Logo";
import { useBranding } from "@/lib/branding";

const items = [
  { title: "Painel", url: "/", icon: LayoutDashboard },
  { title: "Movimentações", url: "/entregas", icon: ArrowLeftRight },
  { title: "Veículos", url: "/veiculos", icon: Truck },
  { title: "Relatórios", url: "/relatorios", icon: BarChart3 },
  { title: "Configurações", url: "/configuracoes", icon: Settings },
];

export function TopNav() {
  const currentPath = useRouterState({ select: (r) => r.location.pathname });
  const { name } = useBranding();

  return (
    <header className="sticky top-0 z-40 border-b border-border" style={{ background: "var(--header, var(--card))", color: "var(--header-foreground, var(--foreground))" }}>
      <div className="max-w-[1400px] mx-auto h-16 px-6 flex items-center gap-8">
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <Logo />
          <span className="font-semibold tracking-tight hidden sm:inline">{name}</span>
        </Link>

        <nav className="flex items-center gap-1 overflow-x-auto flex-1">
          {items.map((it) => {
            const active = currentPath === it.url || (it.url === "/entregas" && currentPath === "/coletas");
            return (
              <Link
                key={it.url}
                to={it.url}
                className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap ${
                  active ? "text-foreground bg-accent" : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
                }`}
              >
                <it.icon className={`h-4 w-4 ${active ? "text-primary" : ""}`} />
                {it.title}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
