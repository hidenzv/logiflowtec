import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, Package, Inbox, Truck, ClipboardList, BarChart3, Settings, Boxes } from "lucide-react";

const items = [
  { title: "Painel de controle", url: "/", icon: LayoutDashboard },
  { title: "Entregas", url: "/entregas", icon: Package },
  { title: "Coletas", url: "/coletas", icon: Inbox },
  { title: "Veículos", url: "/veiculos", icon: Truck },
  { title: "Romaneios", url: "/romaneios", icon: ClipboardList },
  { title: "Relatórios", url: "/relatorios", icon: BarChart3 },
  { title: "Configurações", url: "/configuracoes", icon: Settings },
];

export function TopNav() {
  const currentPath = useRouterState({ select: (r) => r.location.pathname });

  return (
    <header className="sticky top-0 z-40 bg-card/95 backdrop-blur border-b border-border">
      <div className="max-w-[1400px] mx-auto h-16 px-6 flex items-center gap-8">
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <div
            className="h-9 w-9 rounded-lg flex items-center justify-center text-primary-foreground"
            style={{ background: "var(--gradient-primary)", boxShadow: "var(--shadow-glow)" }}
          >
            <Boxes className="h-5 w-5" />
          </div>
          <span className="font-semibold text-foreground tracking-tight">Embala rapido</span>
        </Link>

        <nav className="flex items-center gap-1 overflow-x-auto flex-1">
          {items.map((it) => {
            const active = currentPath === it.url;
            return (
              <Link
                key={it.url}
                to={it.url}
                className={`group inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap transition-all ${
                  active
                    ? "text-foreground bg-accent"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
                }`}
              >
                <it.icon className={`h-4 w-4 ${active ? "text-primary" : ""}`} />
                {it.title}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-2 shrink-0">
          <span className="h-2 w-2 rounded-full bg-success" />
          <span className="text-xs text-muted-foreground">Offline · dados locais</span>
        </div>
      </div>
    </header>
  );
}
