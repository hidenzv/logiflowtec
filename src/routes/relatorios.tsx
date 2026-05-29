import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useDB } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell } from "recharts";

export const Route = createFileRoute("/relatorios")({
  head: () => ({ meta: [{ title: "Relatórios — Embala rapido" }] }),
  component: Page,
});

function brl(n: number) { return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }

function Page() {
  const { deliveries } = useDB();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const filtered = useMemo(() => {
    return deliveries.filter(d => {
      if (from && d.data < from) return false;
      if (to && d.data > to) return false;
      return true;
    });
  }, [deliveries, from, to]);

  const totalValue = filtered.reduce((s, d) => s + d.valorEntrega + d.valorCidade, 0);

  const byVehicle = group(filtered, d => d.veiculo || "—");
  const byCity = group(filtered, d => d.cidade || "—");
  const byDriver = group(filtered, d => d.motorista || "—");

  return (
    <div>
      <PageHeader title="Relatórios" description="Análise consolidada por período, veículo, cidade e motorista." />

      <Card className="bg-card border-border mb-6">
        <CardContent className="p-4 flex flex-wrap gap-4 items-end">
          <div className="space-y-1.5">
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">De</Label>
            <Input type="date" value={from} onChange={e => setFrom(e.target.value)} className="w-44" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">Até</Label>
            <Input type="date" value={to} onChange={e => setTo(e.target.value)} className="w-44" />
          </div>
          <div className="ml-auto text-right">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Total no período</p>
            <p className="text-2xl font-semibold text-primary">{brl(totalValue)}</p>
            <p className="text-xs text-muted-foreground">{filtered.length} entregas</p>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ReportCard title="Custos por veículo" data={byVehicle} />
        <ReportCard title="Entregas por cidade" data={byCity} valueLabel="Entregas" mode="count" />
        <ReportCard title="Custos por cidade" data={byCity} />
        <ReportCard title="Entregas por motorista" data={byDriver} valueLabel="Entregas" mode="count" />
      </div>

      <Card className="bg-card border-border mt-6">
        <CardHeader><CardTitle className="text-base">Histórico completo</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground border-b border-border">
                  <th className="py-2 pr-3 font-medium">Data</th>
                  <th className="py-2 pr-3 font-medium">Cliente</th>
                  <th className="py-2 pr-3 font-medium">Cidade</th>
                  <th className="py-2 pr-3 font-medium">Veículo</th>
                  <th className="py-2 pr-3 font-medium">Motorista</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium text-right">Valor</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(d => (
                  <tr key={d.id} className="border-b border-border/50 hover:bg-muted/30">
                    <td className="py-2 pr-3 text-muted-foreground">{d.data}</td>
                    <td className="py-2 pr-3">
                      <div className="font-medium text-foreground">{d.cliente}</div>
                      {d.pedido && <div className="text-xs text-muted-foreground">Pedido: <span className="font-mono font-semibold text-primary">{d.pedido}</span></div>}
                    </td>
                    <td className="py-2 pr-3">{d.cidade}</td>
                    <td className="py-2 pr-3">{d.veiculo}</td>
                    <td className="py-2 pr-3">{d.motorista}</td>
                    <td className="py-2 pr-3">{d.status}</td>
                    <td className="py-2 pr-3 text-right">{brl(d.valorEntrega + d.valorCidade)}</td>
                  </tr>
                ))}
                {filtered.length === 0 && <tr><td colSpan={7} className="py-8 text-center text-muted-foreground">Sem dados no período.</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function group(items: ReturnType<typeof useDB>["deliveries"], by: (d: any) => string) {
  const map = new Map<string, { name: string; total: number; count: number }>();
  items.forEach(d => {
    const k = by(d);
    if (!map.has(k)) map.set(k, { name: k, total: 0, count: 0 });
    const g = map.get(k)!;
    g.total += d.valorEntrega + d.valorCidade;
    g.count += 1;
  });
  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

function ReportCard({ title, data, valueLabel = "Valor (R$)", mode = "value" }: { title: string; data: { name: string; total: number; count: number }[]; valueLabel?: string; mode?: "value" | "count" }) {
  const [active, setActive] = useState<number | null>(null);
  const gradId = `grad-${title.replace(/\s+/g, "-")}`;
  const gradActiveId = `${gradId}-active`;
  return (
    <Card className="bg-card border-border transition-shadow hover:shadow-lg">
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} onMouseLeave={() => setActive(null)}>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(28 100% 60%)" />
                  <stop offset="100%" stopColor="hsl(20 95% 50%)" />
                </linearGradient>
                <linearGradient id={gradActiveId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(35 100% 65%)" />
                  <stop offset="100%" stopColor="hsl(18 100% 48%)" />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsla(20, 20%, 50%, 0.15)" />
              <XAxis dataKey="name" stroke="hsl(240 6% 40%)" fontSize={12} />
              <YAxis stroke="hsl(240 6% 40%)" fontSize={12} />
              <Tooltip
                cursor={{ fill: "hsla(28, 100%, 60%, 0.08)" }}
                contentStyle={{ background: "hsl(0 0% 100%)", border: "1px solid hsl(28 100% 60% / 0.4)", borderRadius: 10, color: "hsl(240 10% 15%)", boxShadow: "0 8px 24px hsla(28, 100%, 50%, 0.18)" }}
                labelStyle={{ color: "hsl(20 95% 45%)", fontWeight: 600 }}
                formatter={(v: number) => mode === "value" ? brl(v) : v}
              />
              <Bar
                dataKey={mode === "value" ? "total" : "count"}
                name={valueLabel}
                radius={[8, 8, 0, 0]}
                animationDuration={650}
                onMouseLeave={() => setActive(null)}
              >
                {data.map((_, i) => (
                  <Cell
                    key={i}
                    fill={active === i ? `url(#${gradActiveId})` : `url(#${gradId})`}
                    onMouseEnter={() => setActive(i)}
                    style={{ transition: "opacity 200ms", opacity: active === null || active === i ? 1 : 0.5, cursor: "pointer" }}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
