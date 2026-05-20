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

export function AppSidebar() {
  const currentPath = useRouterState({ select: (r) => r.location.pathname });

  return (
    <aside className="w-64 shrink-0 bg-sidebar border-r border-sidebar-border flex flex-col">
      <div className="h-16 flex items-center gap-3 px-5 border-b border-sidebar-border">
        <div
          className="h-9 w-9 rounded-lg flex items-center justify-center text-primary-foreground"
          style={{ background: "var(--gradient-primary)", boxShadow: "var(--shadow-glow)" }}
        >
          <Boxes className="h-5 w-5" />
        </div>
        <div className="flex flex-col leading-tight">
          <span className="font-semibold text-sidebar-foreground">Embala rapido</span>
          <span className="text-[11px] text-muted-foreground">Sistema operacional</span>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {items.map((it) => {
          const active = currentPath === it.url;
          return (
            <Link
              key={it.url}
              to={it.url}
              className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-all ${
                active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
              }`}
            >
              <it.icon className={`h-4.5 w-4.5 transition-colors ${active ? "text-primary" : "text-muted-foreground group-hover:text-sidebar-foreground"}`} />
              <span className="font-medium">{it.title}</span>
              {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-sidebar-border">
        <div className="rounded-lg p-3 bg-sidebar-accent/40">
          <p className="text-xs text-muted-foreground">Modo offline</p>
          <p className="text-sm font-medium text-sidebar-foreground mt-0.5">Dados salvos localmente</p>
        </div>
      </div>
    </aside>
  );
}
