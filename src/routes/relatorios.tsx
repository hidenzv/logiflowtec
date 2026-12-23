import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { isCancelled, useDB, type Collect, type Delivery } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/StatusBadge";
import { ArrowDown, ArrowUp, Minus, Search } from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell,
  LineChart, Line, PieChart, Pie, Legend,
} from "recharts";

export const Route = createFileRoute("/relatorios")({
  head: () => ({ meta: [{ title: "Relatórios" }] }),
  component: Page,
});

const selectCls = "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

function brl(n: number) { return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }
function monthKey(iso: string) { return iso.slice(0, 7); }
function monthLabel(k: string) {
  const [y, m] = k.split("-");
  const months = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  return `${months[Number(m) - 1] ?? m}/${y.slice(2)}`;
}
function todayIso() { return new Date().toISOString().slice(0, 10); }
function shiftMonth(yyyymm: string, delta: number) {
  const [y, m] = yyyymm.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

type Period = "day" | "week" | "month" | "year" | "custom";

function periodRange(p: Period, ref: Date = new Date()): { from: string; to: string } {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  if (p === "day") return { from: iso(ref), to: iso(ref) };
  if (p === "week") {
    const start = new Date(ref); start.setDate(ref.getDate() - 6);
    return { from: iso(start), to: iso(ref) };
  }
  if (p === "month") {
    const start = new Date(ref.getFullYear(), ref.getMonth(), 1);
    return { from: iso(start), to: iso(ref) };
  }
  if (p === "year") {
    const start = new Date(ref.getFullYear(), 0, 1);
    return { from: iso(start), to: iso(ref) };
  }
  return { from: "", to: "" };
}

function Page() {
  const [tab, setTab] = useState<"entregas" | "coletas" | "cidades" | "comparativo" | "graficos">("entregas");
  return (
    <div>
      <PageHeader title="Relatórios" description="Controle operacional, análise logística e acompanhamento de desempenho." />

      <div className="mb-6 flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1">
        {([
          ["entregas", "Entregas"],
          ["coletas", "Coletas"],
          ["cidades", "Cidades"],
          ["comparativo", "Comparativos"],
          ["graficos", "Gráficos"],
        ] as const).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`flex-1 min-w-[110px] rounded-md px-3 py-2 text-sm font-medium transition ${tab === k ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-accent"}`}
          >{label}</button>
        ))}
      </div>

      {tab === "entregas" && <DeliveriesReport />}
      {tab === "coletas" && <CollectsReport />}
      {tab === "cidades" && <CitiesReport />}
      {tab === "comparativo" && <ComparativeReport />}
      {tab === "graficos" && <ChartsReport />}
    </div>
  );
}

function PeriodFilter({ period, setPeriod, from, to, setFrom, setTo }: {
  period: Period; setPeriod: (p: Period) => void;
  from: string; to: string; setFrom: (s: string) => void; setTo: (s: string) => void;
}) {
  return (
    <Card className="mb-4 bg-card border-border">
      <CardContent className="p-4 flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs uppercase text-muted-foreground">Período</Label>
          <select className={selectCls + " w-40"} value={period} onChange={(e) => {
            const p = e.target.value as Period;
            setPeriod(p);
            if (p !== "custom") { const r = periodRange(p); setFrom(r.from); setTo(r.to); }
          }}>
            <option value="day">Hoje</option>
            <option value="week">Últimos 7 dias</option>
            <option value="month">Mês atual</option>
            <option value="year">Ano atual</option>
            <option value="custom">Personalizado</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs uppercase text-muted-foreground">De</Label>
          <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPeriod("custom"); }} className="w-44" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs uppercase text-muted-foreground">Até</Label>
          <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPeriod("custom"); }} className="w-44" />
        </div>
      </CardContent>
    </Card>
  );
}

function usePeriod(initial: Period = "month") {
  const r = periodRange(initial);
  const [period, setPeriod] = useState<Period>(initial);
  const [from, setFrom] = useState(r.from);
  const [to, setTo] = useState(r.to);
  return { period, setPeriod, from, setFrom, to, setTo };
}

function inRange(date: string, from: string, to: string) {
  if (from && date < from) return false;
  if (to && date > to) return false;
  return true;
}

/* ============ ENTREGAS ============ */
function DeliveriesReport() {
  const { deliveries } = useDB();
  const f = usePeriod("month");
  const [cliente, setCliente] = useState("");
  const [cidade, setCidade] = useState("");
  const [veiculo, setVeiculo] = useState("");
  const [motorista, setMotorista] = useState("");

  const filtered = useMemo(() => deliveries.filter((d) =>
    inRange(d.data, f.from, f.to)
    && (!cliente || d.cliente.toLowerCase().includes(cliente.toLowerCase()))
    && (!cidade || d.cidade.toLowerCase().includes(cidade.toLowerCase()))
    && (!veiculo || d.veiculo.toLowerCase().includes(veiculo.toLowerCase()))
    && (!motorista || d.motorista.toLowerCase().includes(motorista.toLowerCase()))
  ), [deliveries, f.from, f.to, cliente, cidade, veiculo, motorista]);

  const totalValue = filtered.reduce((s, d) => s + d.valorEntrega + d.valorCidade, 0);
  const byVehicle = groupCount(filtered, (d) => d.veiculo || "—");
  const byCity = groupCount(filtered, (d) => d.cidade || "—");
  const byDriver = groupCount(filtered, (d) => d.motorista || "—");

  return (
    <>
      <PeriodFilter {...f} />
      <FilterStrip cliente={cliente} setCliente={setCliente} cidade={cidade} setCidade={setCidade} veiculo={veiculo} setVeiculo={setVeiculo} motorista={motorista} setMotorista={setMotorista} clienteLabel="Cliente" />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Entregas" value={filtered.length} />
        <KpiCard label="Clientes únicos" value={new Set(filtered.map((d) => d.cliente)).size} />
        <KpiCard label="Cidades" value={new Set(filtered.map((d) => d.cidade)).size} />
        <KpiCard label="Valor total" value={brl(totalValue)} accent />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BarReport title="Entregas por cidade" data={byCity} mode="count" />
        <BarReport title="Entregas por veículo" data={byVehicle} mode="count" />
        <BarReport title="Entregas por motorista" data={byDriver} mode="count" />
        <BarReport title="Valor por cidade" data={byCity} mode="value" />
      </div>

      <HistoryTable rows={filtered.map((d) => ({
        id: d.id, data: d.data, nome: d.cliente, pedido: d.pedido, cidade: d.cidade,
        veiculo: d.veiculo, responsavel: d.motorista, status: d.status, valor: d.valorEntrega + d.valorCidade,
      }))} showValue />
    </>
  );
}

/* ============ COLETAS ============ */
function CollectsReport() {
  const { collects } = useDB();
  const f = usePeriod("month");
  const [cliente, setCliente] = useState("");
  const [cidade, setCidade] = useState("");
  const [veiculo, setVeiculo] = useState("");
  const [motorista, setMotorista] = useState("");

  const filtered = useMemo(() => collects.filter((c) =>
    inRange(c.data, f.from, f.to)
    && (!cliente || c.fornecedor.toLowerCase().includes(cliente.toLowerCase()))
    && (!cidade || c.cidade.toLowerCase().includes(cidade.toLowerCase()))
    && (!veiculo || c.veiculo.toLowerCase().includes(veiculo.toLowerCase()))
    && (!motorista || c.responsavel.toLowerCase().includes(motorista.toLowerCase()))
  ), [collects, f.from, f.to, cliente, cidade, veiculo, motorista]);

  const byVehicle = groupCount(filtered, (c) => c.veiculo || "—");
  const byCity = groupCount(filtered, (c) => c.cidade || "—");
  const byDriver = groupCount(filtered, (c) => c.responsavel || "—");
  const statusBuckets = ["Pendente", "Agendada", "Em preparação", "Em rota", "Coleta realizada", "Cancelada", "Não realizada"].map((s) => ({ name: s, count: filtered.filter((c) => c.status === s).length, total: 0 }));

  return (
    <>
      <PeriodFilter {...f} />
      <FilterStrip cliente={cliente} setCliente={setCliente} cidade={cidade} setCidade={setCidade} veiculo={veiculo} setVeiculo={setVeiculo} motorista={motorista} setMotorista={setMotorista} clienteLabel="Fornecedor" />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Coletas" value={filtered.length} accent />
        <KpiCard label="Fornecedores" value={new Set(filtered.map((c) => c.fornecedor)).size} />
        <KpiCard label="Cidades" value={new Set(filtered.map((c) => c.cidade)).size} />
        <KpiCard label="Veículos usados" value={new Set(filtered.map((c) => c.veiculo).filter(Boolean)).size} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BarReport title="Coletas por cidade" data={byCity} mode="count" />
        <BarReport title="Coletas por veículo" data={byVehicle} mode="count" />
        <BarReport title="Coletas por responsável" data={byDriver} mode="count" />
        <BarReport title="Coletas por status" data={statusBuckets} mode="count" />
      </div>

      <HistoryTable rows={filtered.map((c) => ({
        id: c.id, data: c.data, nome: c.fornecedor, pedido: c.pedido, cidade: c.cidade,
        veiculo: c.veiculo, responsavel: c.responsavel, status: c.status, valor: 0,
      }))} />
    </>
  );
}

/* ============ CIDADES ============ */
function CitiesReport() {
  const { deliveries, collects } = useDB();
  const f = usePeriod("year");
  const [q, setQ] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [sortBy, setSortBy] = useState<"total" | "name">("total");

  const rows = useMemo(() => {
    const map = new Map<string, { name: string; entregas: number; coletas: number; ultimo: string }>();
    const visit = (city: string, kind: "e" | "c", date: string) => {
      if (!inRange(date, f.from, f.to)) return;
      const key = city || "—";
      if (!map.has(key)) map.set(key, { name: key, entregas: 0, coletas: 0, ultimo: date });
      const g = map.get(key)!;
      if (kind === "e") g.entregas++; else g.coletas++;
      if (date > g.ultimo) g.ultimo = date;
    };
    deliveries.forEach((d) => visit(d.cidade, "e", d.data));
    collects.forEach((c) => visit(c.cidade, "c", c.data));
    let arr = Array.from(map.values());
    if (q) arr = arr.filter((r) => r.name.toLowerCase().includes(q.toLowerCase()));
    const grandTotal = arr.reduce((s, r) => s + r.entregas + r.coletas, 0) || 1;
    arr = arr.map((r) => ({ ...r, total: r.entregas + r.coletas, pct: ((r.entregas + r.coletas) / grandTotal) * 100 }) as any);
    arr.sort((a: any, b: any) => sortBy === "name" ? a.name.localeCompare(b.name) : b.total - a.total);
    return arr as any as { name: string; entregas: number; coletas: number; ultimo: string; total: number; pct: number }[];
  }, [deliveries, collects, f.from, f.to, q, sortBy]);

  const visible = showAll ? rows : rows.slice(0, 10);

  return (
    <>
      <PeriodFilter {...f} />
      <Card className="bg-card border-border">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base">Relatório de Cidades ({rows.length})</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="Pesquisar cidade" value={q} onChange={(e) => setQ(e.target.value)} className="w-56 pl-9" />
              </div>
              <select className={selectCls + " w-44"} value={sortBy} onChange={(e) => setSortBy(e.target.value as any)}>
                <option value="total">Ordenar por quantidade</option>
                <option value="name">Ordenar por nome</option>
              </select>
              <Button variant={showAll ? "default" : "outline"} onClick={() => setShowAll(!showAll)}>
                {showAll ? "Mostrar top 10" : "Ver todas as cidades"}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Cidade</th>
                  <th className="py-2 pr-3 font-medium text-right">Entregas</th>
                  <th className="py-2 pr-3 font-medium text-right">Coletas</th>
                  <th className="py-2 pr-3 font-medium text-right">Total</th>
                  <th className="py-2 pr-3 font-medium text-right">%</th>
                  <th className="py-2 pr-3 font-medium">Último registro</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.name} className="border-b border-border/50 hover:bg-muted/30">
                    <td className="py-2 pr-3 font-medium text-foreground">{r.name}</td>
                    <td className="py-2 pr-3 text-right">{r.entregas}</td>
                    <td className="py-2 pr-3 text-right">{r.coletas}</td>
                    <td className="py-2 pr-3 text-right font-semibold text-primary">{r.total}</td>
                    <td className="py-2 pr-3 text-right text-muted-foreground">{r.pct.toFixed(1)}%</td>
                    <td className="py-2 pr-3 text-muted-foreground">{r.ultimo}</td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">Sem cidades no período.</td></tr>}
              </tbody>
            </table>
          </div>
          {!showAll && rows.length > 10 && (
            <p className="mt-3 text-xs text-muted-foreground">Mostrando 10 de {rows.length}. Clique em "Ver todas as cidades" para listar tudo.</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}

/* ============ COMPARATIVO ============ */
function ComparativeReport() {
  const { deliveries, collects, vehicles } = useDB();
  const currentKey = monthKey(todayIso());
  const [refMonth, setRefMonth] = useState(currentKey);
  const prevMonth = shiftMonth(refMonth, -1);

  const inMonth = (date: string, k: string) => date.slice(0, 7) === k;
  const cur = {
    entregas: deliveries.filter((d) => inMonth(d.data, refMonth)),
    coletas: collects.filter((c) => inMonth(c.data, refMonth)),
  };
  const prev = {
    entregas: deliveries.filter((d) => inMonth(d.data, prevMonth)),
    coletas: collects.filter((c) => inMonth(c.data, prevMonth)),
  };

  const mov = (x: typeof cur) => x.entregas.length + x.coletas.length;
  const cidades = (x: typeof cur) => new Set([...x.entregas.map((d) => d.cidade), ...x.coletas.map((c) => c.cidade)]).size;
  const pedidos = (x: typeof cur) => new Set([...x.entregas.map((d) => d.pedido), ...x.coletas.map((c) => c.pedido)].filter(Boolean)).size;
  const veics = (x: typeof cur) => new Set([...x.entregas.map((d) => d.veiculo), ...x.coletas.map((c) => c.veiculo)].filter(Boolean)).size;

  const metrics = [
    { label: "Movimentações", cur: mov(cur), prev: mov(prev) },
    { label: "Cidades atendidas", cur: cidades(cur), prev: cidades(prev) },
    { label: "Pedidos realizados", cur: pedidos(cur), prev: pedidos(prev) },
    { label: "Veículos utilizados", cur: veics(cur), prev: veics(prev) },
  ];

  // 12-month evolution
  const evolution = useMemo(() => {
    const out: { mes: string; entregas: number; coletas: number; total: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const k = shiftMonth(currentKey, -i);
      const e = deliveries.filter((d) => inMonth(d.data, k)).length;
      const c = collects.filter((x) => inMonth(x.data, k)).length;
      out.push({ mes: monthLabel(k), entregas: e, coletas: c, total: e + c });
    }
    return out;
  }, [deliveries, collects, currentKey, vehicles.length]);

  return (
    <>
      <Card className="mb-4 bg-card border-border">
        <CardContent className="p-4 flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs uppercase text-muted-foreground">Mês de referência</Label>
            <Input type="month" value={refMonth} onChange={(e) => setRefMonth(e.target.value)} className="w-48" />
          </div>
          <div className="ml-auto text-right text-xs text-muted-foreground">
            Comparando <span className="font-medium text-foreground">{monthLabel(refMonth)}</span> com <span className="font-medium text-foreground">{monthLabel(prevMonth)}</span>
          </div>
        </CardContent>
      </Card>

      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((m) => <ComparativeKpi key={m.label} {...m} />)}
      </div>

      <Card className="bg-card border-border">
        <CardHeader><CardTitle className="text-base">Evolução mensal — últimos 12 meses</CardTitle></CardHeader>
        <CardContent>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={evolution}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsla(20,20%,50%,0.15)" />
                <XAxis dataKey="mes" stroke="hsl(240 6% 40%)" fontSize={12} />
                <YAxis stroke="hsl(240 6% 40%)" fontSize={12} allowDecimals={false} />
                <Tooltip contentStyle={{ background: "hsl(0 0% 100%)", border: "1px solid hsl(28 100% 60% / 0.4)", borderRadius: 8, color: "hsl(240 10% 15%)" }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="entregas" stroke="hsl(28 100% 55%)" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="coletas" stroke="hsl(210 75% 55%)" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="total" stroke="hsl(150 60% 45%)" strokeWidth={2} strokeDasharray="4 3" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </>
  );
}

function ComparativeKpi({ label, cur, prev }: { label: string; cur: number; prev: number }) {
  const diff = cur - prev;
  const pct = prev === 0 ? (cur > 0 ? 100 : 0) : (diff / prev) * 100;
  const up = diff > 0; const down = diff < 0;
  const tone = up ? "text-success" : down ? "text-destructive" : "text-muted-foreground";
  const Icon = up ? ArrowUp : down ? ArrowDown : Minus;
  return (
    <Card className="bg-card border-border">
      <CardContent className="p-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="mt-1.5 text-3xl font-semibold text-foreground">{cur}</p>
        <div className={`mt-2 flex items-center gap-1 text-sm font-medium ${tone}`}>
          <Icon className="h-4 w-4" />
          <span>{pct >= 0 ? "+" : ""}{pct.toFixed(1)}%</span>
          <span className="text-xs text-muted-foreground">vs {prev}</span>
        </div>
      </CardContent>
    </Card>
  );
}

/* ============ GRÁFICOS ============ */
function ChartsReport() {
  const { deliveries, collects } = useDB();
  const currentKey = monthKey(todayIso());

  const monthly = useMemo(() => {
    const out: { mes: string; entregas: number; coletas: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const k = shiftMonth(currentKey, -i);
      out.push({
        mes: monthLabel(k),
        entregas: deliveries.filter((d) => d.data.slice(0, 7) === k).length,
        coletas: collects.filter((c) => c.data.slice(0, 7) === k).length,
      });
    }
    return out;
  }, [deliveries, collects, currentKey]);

  const yearly = useMemo(() => {
    const years = new Set<string>();
    deliveries.forEach((d) => years.add(d.data.slice(0, 4)));
    collects.forEach((c) => years.add(c.data.slice(0, 4)));
    return Array.from(years).sort().map((y) => ({
      ano: y,
      entregas: deliveries.filter((d) => d.data.startsWith(y)).length,
      coletas: collects.filter((c) => c.data.startsWith(y)).length,
    }));
  }, [deliveries, collects]);

  const status = [
    { name: "Pendente", value: deliveries.filter((d) => d.status === "Pendente").length + collects.filter((c) => c.status === "Pendente").length },
    { name: "Em rota", value: deliveries.filter((d) => d.status === "Em rota").length + collects.filter((c) => c.status === "Em rota").length },
    { name: "Entregue", value: deliveries.filter((d) => d.status === "Entregue").length },
    { name: "Coleta realizada", value: collects.filter((c) => c.status === "Coleta realizada").length },
    { name: "Cancelada / não realizada", value: deliveries.filter((d) => isCancelled(d.status)).length + collects.filter((c) => isCancelled(c.status)).length },
  ].filter((s) => s.value > 0);
  const STATUS_COLORS = ["hsl(45 95% 60%)", "hsl(210 80% 60%)", "hsl(150 60% 55%)", "hsl(28 100% 60%)", "hsl(15 80% 55%)"];

  const veicCount = groupCount([...deliveries, ...collects], (x: any) => x.veiculo || "—").slice(0, 8);
  const cityCount = groupCount([...deliveries, ...collects], (x: any) => x.cidade || "—").slice(0, 10);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="bg-card border-border lg:col-span-2">
        <CardHeader><CardTitle className="text-base">Entregas × Coletas (mensal — 12 meses)</CardTitle></CardHeader>
        <CardContent>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsla(20,20%,50%,0.15)" />
                <XAxis dataKey="mes" stroke="hsl(240 6% 40%)" fontSize={12} />
                <YAxis stroke="hsl(240 6% 40%)" fontSize={12} allowDecimals={false} />
                <Tooltip contentStyle={{ background: "hsl(0 0% 100%)", border: "1px solid hsl(28 100% 60% / 0.4)", borderRadius: 8 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="entregas" fill="hsl(28 100% 60%)" radius={[6, 6, 0, 0]} />
                <Bar dataKey="coletas" fill="hsl(210 75% 55%)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-card border-border">
        <CardHeader><CardTitle className="text-base">Distribuição por status</CardTitle></CardHeader>
        <CardContent>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={status} dataKey="value" nameKey="name" innerRadius={45} outerRadius={85} paddingAngle={3}>
                  {status.map((_, i) => <Cell key={i} fill={STATUS_COLORS[i % STATUS_COLORS.length]} />)}
                </Pie>
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Tooltip contentStyle={{ background: "hsl(0 0% 100%)", border: "1px solid hsl(28 100% 60% / 0.4)", borderRadius: 8 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-card border-border">
        <CardHeader><CardTitle className="text-base">Movimentações por ano</CardTitle></CardHeader>
        <CardContent>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yearly}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsla(20,20%,50%,0.15)" />
                <XAxis dataKey="ano" stroke="hsl(240 6% 40%)" fontSize={12} />
                <YAxis stroke="hsl(240 6% 40%)" fontSize={12} allowDecimals={false} />
                <Tooltip contentStyle={{ background: "hsl(0 0% 100%)", border: "1px solid hsl(28 100% 60% / 0.4)", borderRadius: 8 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="entregas" fill="hsl(28 100% 60%)" radius={[6, 6, 0, 0]} />
                <Bar dataKey="coletas" fill="hsl(210 75% 55%)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <BarReport title="Top 8 veículos" data={veicCount} mode="count" />
      <BarReport title="Top 10 cidades" data={cityCount} mode="count" />
    </div>
  );
}

/* ============ HELPERS ============ */

function KpiCard({ label, value, accent }: { label: string; value: string | number; accent?: boolean }) {
  return (
    <Card className="bg-card border-border">
      <CardContent className="p-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className={`mt-1.5 text-2xl font-semibold ${accent ? "text-primary" : "text-foreground"}`}>{value}</p>
      </CardContent>
    </Card>
  );
}

function FilterStrip({ cliente, setCliente, cidade, setCidade, veiculo, setVeiculo, motorista, setMotorista, clienteLabel }: any) {
  return (
    <Card className="mb-4 bg-card border-border">
      <CardContent className="p-4 grid grid-cols-1 gap-3 md:grid-cols-4">
        <Input placeholder={clienteLabel} value={cliente} onChange={(e) => setCliente(e.target.value)} />
        <Input placeholder="Cidade" value={cidade} onChange={(e) => setCidade(e.target.value)} />
        <Input placeholder="Veículo" value={veiculo} onChange={(e) => setVeiculo(e.target.value)} />
        <Input placeholder="Motorista" value={motorista} onChange={(e) => setMotorista(e.target.value)} />
      </CardContent>
    </Card>
  );
}

function groupCount<T>(items: T[], by: (x: T) => string) {
  const map = new Map<string, { name: string; count: number; total: number }>();
  items.forEach((x: any) => {
    const k = by(x);
    if (!map.has(k)) map.set(k, { name: k, count: 0, total: 0 });
    const g = map.get(k)!;
    g.count++;
    g.total += (Number(x?.valorEntrega) || 0) + (Number(x?.valorCidade) || 0);
  });
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

function BarReport({ title, data, mode }: { title: string; data: { name: string; count: number; total: number }[]; mode: "count" | "value" }) {
  const [active, setActive] = useState<number | null>(null);
  const safeId = title.replace(/[^a-zA-Z0-9]/g, "-");
  const gradId = `grad-${safeId}`;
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
              <CartesianGrid strokeDasharray="3 3" stroke="hsla(20,20%,50%,0.15)" />
              <XAxis dataKey="name" stroke="hsl(240 6% 40%)" fontSize={12} />
              <YAxis stroke="hsl(240 6% 40%)" fontSize={12} allowDecimals={mode === "value"} />
              <Tooltip
                cursor={{ fill: "hsla(28,100%,60%,0.08)" }}
                contentStyle={{ background: "hsl(0 0% 100%)", border: "1px solid hsl(28 100% 60% / 0.4)", borderRadius: 10, color: "hsl(240 10% 15%)", boxShadow: "0 8px 24px hsla(28,100%,50%,0.18)" }}
                labelStyle={{ color: "hsl(20 95% 45%)", fontWeight: 600 }}
                formatter={(v: number) => mode === "value" ? brl(v) : v}
              />
              <Bar dataKey={mode === "value" ? "total" : "count"} radius={[8, 8, 0, 0]} animationDuration={650}>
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

function HistoryTable({ rows, showValue }: {
  rows: { id: string; data: string; nome: string; pedido: string; cidade: string; veiculo: string; responsavel: string; status: string; valor: number }[];
  showValue?: boolean;
}) {
  return (
    <Card className="mt-6 bg-card border-border">
      <CardHeader><CardTitle className="text-base">Histórico ({rows.length})</CardTitle></CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Data</th>
                <th className="py-2 pr-3 font-medium">Cliente / Fornecedor</th>
                <th className="py-2 pr-3 font-medium">Cidade</th>
                <th className="py-2 pr-3 font-medium">Veículo</th>
                <th className="py-2 pr-3 font-medium">Responsável</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                {showValue && <th className="py-2 pr-3 font-medium text-right">Valor</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-border/50 hover:bg-muted/30">
                  <td className="py-2 pr-3 text-muted-foreground">{r.data}</td>
                  <td className="py-2 pr-3">
                    <div className="font-medium text-foreground">{r.nome}</div>
                    {r.pedido && <div className="text-xs text-muted-foreground">Pedido: <span className="font-mono font-semibold text-primary">{r.pedido}</span></div>}
                  </td>
                  <td className="py-2 pr-3">{r.cidade}</td>
                  <td className="py-2 pr-3">{r.veiculo}</td>
                  <td className="py-2 pr-3">{r.responsavel || "—"}</td>
                  <td className="py-2 pr-3"><StatusBadge status={r.status} /></td>
                  {showValue && <td className="py-2 pr-3 text-right">{brl(r.valor)}</td>}
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={showValue ? 7 : 6} className="py-8 text-center text-muted-foreground">Sem dados no período.</td></tr>}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

// satisfy ts unused
export type _ = Delivery | Collect;
