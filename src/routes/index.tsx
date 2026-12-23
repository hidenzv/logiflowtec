import { createFileRoute } from "@tanstack/react-router";
import { isCancelled, useDB } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Package, CheckCircle2, Clock, Truck, Inbox, DollarSign } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell, Legend } from "recharts";
import { StatusBadge } from "@/components/StatusBadge";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Painel de controle" }] }),
  component: Dashboard,
});

function Stat({ icon: Icon, label, value, hint, color }: { icon: any; label: string; value: string | number; hint?: string; color: string }) {
  return (
    <Card className="bg-card border-border">
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground font-medium">{label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-foreground">{value}</p>
            {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
          </div>
          <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${color}`}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function Dashboard() {
  const { deliveries, collects, vehicles } = useDB();
  const today = new Date().toISOString().slice(0, 10);
  const todayDeliveries = deliveries.filter(d => d.data === today);
  const finalized = deliveries.filter(d => d.status === "Entregue").length;
  const pending = deliveries.filter(d => d.status === "Pendente" || d.status === "Em rota").length;
  const inRoute = vehicles.filter(v => v.status === "Em rota").length;
  const totalRevenue = deliveries.reduce((s, d) => s + d.valorEntrega + d.valorCidade, 0);

  const byCity = Object.entries(
    deliveries.reduce<Record<string, number>>((acc, d) => { acc[d.cidade] = (acc[d.cidade] || 0) + 1; return acc; }, {})
  ).map(([cidade, total]) => ({ cidade, total })).slice(0, 6);

  const statusGroups = [
    { name: "Pendente", value: deliveries.filter(d => d.status === "Pendente").length + collects.filter(c => c.status === "Pendente").length },
    { name: "Em rota", value: deliveries.filter(d => d.status === "Em rota").length + collects.filter(c => c.status === "Em rota").length },
    { name: "Entregue", value: deliveries.filter(d => d.status === "Entregue").length },
    { name: "Coleta realizada", value: collects.filter(c => c.status === "Coleta realizada").length },
    { name: "Cancelada / não realizada", value: deliveries.filter(d => isCancelled(d.status)).length + collects.filter(c => isCancelled(c.status)).length },
  ];
  const byStatus = statusGroups.filter(x => x.value > 0);
  const COLORS = ["hsl(45 95% 60%)", "hsl(210 80% 60%)", "hsl(150 60% 55%)", "hsl(28 100% 60%)", "hsl(15 80% 55%)"];

  const recent = [...deliveries].slice(0, 6);

  return (
    <div>
      <PageHeader title="Painel de controle" description="Resumo operacional em tempo real." />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
        <Stat icon={Package} label="Entregas hoje" value={todayDeliveries.length} color="bg-primary/15 text-primary" />
        <Stat icon={Inbox} label="Coletas" value={collects.length} color="bg-info/15 text-info" />
        <Stat icon={CheckCircle2} label="Finalizadas" value={finalized} color="bg-success/15 text-success" />
        <Stat icon={Clock} label="Pendentes" value={pending} color="bg-warning/15 text-warning" />
        <Stat icon={Truck} label="Veículos em rota" value={inRoute} color="bg-accent text-accent-foreground" />
        <Stat icon={DollarSign} label="Receita total" value={totalRevenue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} color="bg-success/15 text-success" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <Card className="lg:col-span-2 bg-card border-border">
          <CardHeader><CardTitle className="text-base">Entregas por cidade</CardTitle></CardHeader>
          <CardContent>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byCity}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsla(20, 20%, 50%, 0.15)" />
                  <XAxis dataKey="cidade" stroke="hsl(240 6% 40%)" fontSize={12} />
                  <YAxis stroke="hsl(240 6% 40%)" fontSize={12} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: "hsl(0 0% 100%)", border: "1px solid hsl(28 100% 60% / 0.4)", borderRadius: 8, color: "hsl(240 10% 15%)" }} />
                  <Bar dataKey="total" fill="hsl(28 100% 60%)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardHeader><CardTitle className="text-base">Distribuição por status</CardTitle></CardHeader>
          <CardContent>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={byStatus} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} paddingAngle={3}>
                    {byStatus.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Legend wrapperStyle={{ fontSize: 12, color: "hsl(240 10% 25%)" }} />
                  <Tooltip contentStyle={{ background: "hsl(0 0% 100%)", border: "1px solid hsl(28 100% 60% / 0.4)", borderRadius: 8, color: "hsl(240 10% 15%)" }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="bg-card border-border">
        <CardHeader><CardTitle className="text-base">Últimas movimentações</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground border-b border-border">
                  <th className="py-2 pr-4 font-medium">Data</th>
                  <th className="py-2 pr-4 font-medium">Cliente</th>
                  <th className="py-2 pr-4 font-medium">Cidade</th>
                  <th className="py-2 pr-4 font-medium">Motorista</th>
                  <th className="py-2 pr-4 font-medium">Valor</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {recent.map(d => (
                  <tr key={d.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                    <td className="py-3 pr-4 text-muted-foreground">{d.data}</td>
                    <td className="py-3 pr-4">
                      <div className="font-medium text-foreground">{d.cliente}</div>
                      {d.pedido && <div className="text-xs text-muted-foreground">Pedido: <span className="font-mono font-semibold text-primary">{d.pedido}</span></div>}
                    </td>
                    <td className="py-3 pr-4">{d.cidade}</td>
                    <td className="py-3 pr-4">{d.motorista}</td>
                    <td className="py-3 pr-4">{(d.valorEntrega + d.valorCidade).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</td>
                    <td className="py-3 pr-4"><StatusBadge status={d.status} /></td>
                  </tr>
                ))}
                {recent.length === 0 && (
                  <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">Nenhuma movimentação ainda.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
