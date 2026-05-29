import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, Truck, BarChart3, Settings, ArrowLeftRight } from "lucide-react";
import logoUrl from "@/assets/embalarapido-logo.png";

const items = [
  { title: "Painel de controle", url: "/", icon: LayoutDashboard },
  { title: "Movimentações", url: "/entregas", icon: ArrowLeftRight },
  { title: "Veículos", url: "/veiculos", icon: Truck },
  { title: "Relatórios", url: "/relatorios", icon: BarChart3 },
  { title: "Configurações", url: "/configuracoes", icon: Settings },
];

export function AppSidebar() {
  const currentPath = useRouterState({ select: (r) => r.location.pathname });

  return (
    <aside className="w-64 shrink-0 bg-sidebar border-r border-sidebar-border flex flex-col">
      <div className="h-16 flex items-center gap-3 px-5 border-b border-sidebar-border">
        <img src={logoUrl} alt="Embala rapido" className="h-9 w-auto object-contain" />
        <div className="flex flex-col leading-tight">
          <span className="font-semibold text-sidebar-foreground">Embala rapido</span>
          <span className="text-[11px] text-muted-foreground">Sistema operacional</span>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {items.map((it) => {
          const active = currentPath === it.url || (it.url === "/entregas" && currentPath === "/coletas");
          return (
            <Link
              key={it.url}
              to={it.url}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${
                active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60"
              }`}
            >
              <it.icon className={`h-4 w-4 ${active ? "text-primary" : "text-muted-foreground"}`} />
              <span className="font-medium">{it.title}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
