import { createFileRoute } from "@tanstack/react-router";
import { db, useDB, type Collect, type Delivery, type DeliveryStatus } from "@/lib/store";
import { useBranding, useLogo, hexToRgb, type Branding } from "@/lib/branding";
import { PageHeader } from "@/components/PageHeader";
import { BrandingCard } from "@/components/BrandingCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Upload, FileSpreadsheet, FileDown, FileText, Printer, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useMemo, useRef, useState } from "react";

const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "sistema";

type JsPdfModule = typeof import("jspdf");
type AutoTableModule = typeof import("jspdf-autotable");
let jspdfPromise: Promise<{ jsPDF: JsPdfModule["jsPDF"]; autoTable: AutoTableModule["default"] }> | null = null;
function loadJsPdf() {
  jspdfPromise ??= Promise.all([import("jspdf"), import("jspdf-autotable")]).then(([j, a]) => ({ jsPDF: j.jsPDF, autoTable: a.default }));
  return jspdfPromise;
}

type XlsxModule = typeof import("xlsx-js-style");

let xlsxModulePromise: Promise<XlsxModule> | null = null;

function loadXlsx() {
  xlsxModulePromise ??= import("xlsx-js-style") as unknown as Promise<XlsxModule>;
  return xlsxModulePromise;
}


export const Route = createFileRoute("/configuracoes")({
  head: () => ({ meta: [{ title: "Configurações" }] }),
  component: Page,
});

const norm = (s: unknown) =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");

// Maps a variety of column header names to our canonical fields
const COLUMN_MAP: Record<string, string[]> = {
  data: ["data", "dia", "date"],
  cliente: ["cliente", "clientefornecedor", "fornecedor", "destinatario"],
  pedido: ["pedido", "numpedido", "numero", "nf", "notafiscal", "nfe", "of"],
  cidade: ["cidade", "destino", "city"],
  veiculo: ["veiculo", "placa", "carro"],
  motorista: ["motorista", "entregador", "assentregador", "responsavel", "driver"],
  tipo: ["tipo", "movimentacao", "categoria"],
  observacoes: ["observacao", "observacoes", "obs", "notes"],
};

function detectField(headerNorm: string): string | null {
  for (const [field, candidates] of Object.entries(COLUMN_MAP)) {
    if (candidates.some((c) => headerNorm === c || headerNorm.includes(c))) return field;
  }
  return null;
}

type ReportTipo = "entregas" | "coletas" | "ambos";
type ReportPeriod = "hoje" | "semana" | "mes_atual" | "mes" | "intervalo";
type ReportStatus = "todos" | "pendente" | "em_rota" | "finalizado" | "cancelado";

type ReportRow = {
  tipo: "Entrega" | "Coleta";
  data: string;
  nome: string;
  pedido: string;
  cidade: string;
  veiculo: string;
  responsavel: string;
  status: string;
  observacoes: string;
  valor: number;
};

const selectCls = "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring";

function isoLocal(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function monthName(month: string) {
  const [y, m] = month.split("-").map(Number);
  const date = new Date(y, (m || 1) - 1, 1);
  return date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}

function defaultRange(period: ReportPeriod, month: string) {
  const now = new Date();
  if (period === "hoje") return { from: isoLocal(now), to: isoLocal(now) };
  if (period === "semana") {
    const start = new Date(now);
    const day = start.getDay() || 7;
    start.setDate(start.getDate() - day + 1);
    return { from: isoLocal(start), to: isoLocal(now) };
  }
  const sourceMonth = period === "mes" ? month : isoLocal(now).slice(0, 7);
  const [year, monthNumber] = sourceMonth.split("-").map(Number);
  const start = new Date(year, monthNumber - 1, 1);
  const end = new Date(year, monthNumber, 0);
  return { from: isoLocal(start), to: isoLocal(end) };
}

function statusMatches(status: string, filter: ReportStatus) {
  if (filter === "todos") return true;
  if (filter === "pendente") return status === "Pendente";
  if (filter === "em_rota") return status === "Em rota";
  if (filter === "cancelado") return status === "Cancelado";
  return status === "Entregue" || status === "Coletado";
}

function brl(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function escapeHtml(value: string | number) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function parseExcelDate(v: unknown): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number") {
    const d = new Date(Date.UTC(1899, 11, 30));
    d.setUTCDate(d.getUTCDate() + Math.floor(v));
    return d.toISOString().slice(0, 10);
  }
  if (typeof v === "string" && v.trim()) {
    const s = v.trim();
    // dd/mm or dd/mm/yyyy
    const m = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})(?:[\/\-\.](\d{2,4}))?$/);
    if (m) {
      const d = m[1].padStart(2, "0");
      const mo = m[2].padStart(2, "0");
      const y = (m[3] ?? String(new Date().getFullYear())).padStart(4, "20");
      return `${y}-${mo}-${d}`;
    }
    const parsed = new Date(s);
    if (!isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  }
  return db.today();
}

function PdfExportCard({ deliveries, collects, logo, brand }: { deliveries: Delivery[]; collects: Collect[]; logo: string; brand: Branding }) {
  const [pr, pg, pb] = hexToRgb(brand.colors.primary);
  const primaryHex = brand.colors.primary.replace("#", "").toUpperCase();
  const currentMonth = isoLocal(new Date()).slice(0, 7);
  const initial = defaultRange("mes_atual", currentMonth);
  const [tipo, setTipo] = useState<ReportTipo>("ambos");
  const [period, setPeriod] = useState<ReportPeriod>("mes_atual");
  const [month, setMonth] = useState(currentMonth);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [status, setStatus] = useState<ReportStatus>("todos");

  const rows = useMemo(() => {
    const dRows: ReportRow[] = tipo === "coletas" ? [] : deliveries.map((d) => ({
      tipo: "Entrega",
      data: d.data,
      nome: d.cliente,
      pedido: d.pedido,
      cidade: d.cidade,
      veiculo: d.veiculo,
      responsavel: d.motorista || d.responsavel,
      status: d.status,
      observacoes: d.observacoes,
      valor: Number(d.valorEntrega || 0) + Number(d.valorCidade || 0),
    }));
    const cRows: ReportRow[] = tipo === "entregas" ? [] : collects.map((c) => ({
      tipo: "Coleta",
      data: c.data,
      nome: c.fornecedor,
      pedido: c.pedido,
      cidade: c.cidade,
      veiculo: c.veiculo,
      responsavel: c.responsavel,
      status: c.status,
      observacoes: c.observacoes,
      valor: 0,
    }));
    return [...dRows, ...cRows]
      .filter((row) => (!from || row.data >= from) && (!to || row.data <= to) && statusMatches(row.status, status))
      .sort((a, b) => a.data.localeCompare(b.data) || a.tipo.localeCompare(b.tipo) || a.nome.localeCompare(b.nome));
  }, [collects, deliveries, from, status, tipo, to]);

  function updatePeriod(next: ReportPeriod) {
    setPeriod(next);
    if (next !== "intervalo") {
      const range = defaultRange(next, month);
      setFrom(range.from);
      setTo(range.to);
    }
  }

  function updateMonth(next: string) {
    setMonth(next);
    if (period === "mes") {
      const range = defaultRange("mes", next);
      setFrom(range.from);
      setTo(range.to);
    }
  }

  const [busy, setBusy] = useState<null | "pdf" | "xlsx" | "print">(null);

  function fileStamp() { return new Date().toISOString().slice(0, 10); }

  async function exportPdf() {
    if (!rows.length) { toast.error("Nenhum registro encontrado para o filtro selecionado"); return; }
    setBusy("pdf");
    try {
      const { jsPDF, autoTable } = await loadJsPdf();
      const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const typeLabel: Record<ReportTipo, string> = { entregas: "Entregas", coletas: "Coletas", ambos: "Entregas e Coletas" };
      const statusLabel: Record<ReportStatus, string> = { todos: "Todos", pendente: "Pendente", em_rota: "Em rota", finalizado: "Entregue / Coletado", cancelado: "Cancelado" };

      // Header band
      doc.setFillColor(255, 176, 0);
      doc.rect(0, 0, pageW, 22, "F");
      try { doc.addImage(logo, "PNG", 8, 4, 14, 14); } catch { /* ignore */ }
      doc.setTextColor(20, 20, 20);
      doc.setFont("helvetica", "bold"); doc.setFontSize(15);
      doc.text(`Relatório de ${typeLabel[tipo]}`, 26, 11);
      doc.setFont("helvetica", "normal"); doc.setFontSize(9);
      doc.text("Embala Rápido Embalagens — controle logístico operacional", 26, 17);
      doc.setFontSize(9);
      doc.text(`Período: ${formatBr(from)} a ${formatBr(to)}`, pageW - 8, 9, { align: "right" });
      doc.text(`Filtro: ${statusLabel[status]}`, pageW - 8, 14, { align: "right" });
      doc.text(`Gerado em: ${new Date().toLocaleString("pt-BR")}`, pageW - 8, 19, { align: "right" });

      // KPIs
      const totalValor = rows.reduce((s, r) => s + r.valor, 0);
      const kpis = [
        ["Total", String(rows.length)],
        ["Entregas", String(rows.filter(r => r.tipo === "Entrega").length)],
        ["Coletas", String(rows.filter(r => r.tipo === "Coleta").length)],
        ["Cidades", String(new Set(rows.map(r => r.cidade).filter(Boolean)).size)],
        ["Valor", brl(totalValor)],
      ];
      const kpiW = (pageW - 16) / kpis.length;
      let kx = 8; const ky = 26;
      doc.setDrawColor(231, 220, 200);
      kpis.forEach(([label, val]) => {
        doc.setFillColor(255, 250, 242); doc.rect(kx, ky, kpiW - 2, 14, "FD");
        doc.setFillColor(255, 176, 0); doc.rect(kx, ky, 2, 14, "F");
        doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(110, 100, 85);
        doc.text(label.toUpperCase(), kx + 4, ky + 5);
        doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(20, 20, 20);
        doc.text(val, kx + 4, ky + 11);
        kx += kpiW;
      });

      autoTable(doc, {
        startY: 44,
        head: [["#", "Data", "Tipo", "Cliente / Fornecedor", "Pedido", "Cidade", "Veículo", "Responsável", "Status", "Valor", "Observações"]],
        body: rows.map((r, i) => [String(i + 1), formatBr(r.data), r.tipo, r.nome, r.pedido || "—", r.cidade || "—", r.veiculo || "—", r.responsavel || "—", r.status, r.valor ? brl(r.valor) : "—", r.observacoes || ""]),
        styles: { font: "helvetica", fontSize: 8, cellPadding: 1.8, lineColor: [215, 209, 197], lineWidth: 0.1, textColor: [32, 32, 32] },
        headStyles: { fillColor: [255, 176, 0], textColor: [22, 22, 22], fontStyle: "bold", halign: "left" },
        alternateRowStyles: { fillColor: [255, 250, 242] },
        margin: { left: 8, right: 8 },
        didDrawPage: () => {
          const page = doc.getCurrentPageInfo().pageNumber;
          doc.setFontSize(8); doc.setTextColor(120, 120, 120);
          doc.text(`Embala rapido — ${rows.length} registro(s)`, 8, pageH - 4);
          doc.text(`Página ${page}`, pageW - 8, pageH - 4, { align: "right" });
        },
      });
      doc.save(`relatorio_embalarapido_${fileStamp()}.pdf`);
      toast.success("PDF baixado");
    } catch (err) {
      console.error(err); toast.error("Falha ao gerar o PDF");
    } finally { setBusy(null); }
  }

  async function exportXlsx() {
    if (!rows.length) { toast.error("Nenhum registro encontrado para o filtro selecionado"); return; }
    setBusy("xlsx");
    try {
      const XLSX = await loadXlsx();
      const typeLabel: Record<ReportTipo, string> = { entregas: "Entregas", coletas: "Coletas", ambos: "Entregas e Coletas" };
      const statusLabel: Record<ReportStatus, string> = { todos: "Todos", pendente: "Pendente", em_rota: "Em rota", finalizado: "Entregue / Coletado", cancelado: "Cancelado" };

      const totalValor = rows.reduce((s, r) => s + r.valor, 0);
      const entregasCount = rows.filter(r => r.tipo === "Entrega").length;
      const coletasCount = rows.filter(r => r.tipo === "Coleta").length;
      const cidadesSet = new Set(rows.map(r => r.cidade).filter(Boolean));

      const statusCounts = rows.reduce<Record<string, number>>((acc, r) => { acc[r.status] = (acc[r.status] || 0) + 1; return acc; }, {});
      const statusText = Object.entries(statusCounts).map(([k, v]) => `${k}: ${v}`).join("   •   ") || "—";

      const cityCounts = rows.reduce<Record<string, number>>((acc, r) => { if (r.cidade) acc[r.cidade] = (acc[r.cidade] || 0) + 1; return acc; }, {});
      const topCities = Object.entries(cityCounts).sort((a, b) => b[1] - a[1]).slice(0, 10);
      const citiesText = topCities.map(([c, n]) => `${c}: ${n}`).join("   •   ") || "—";

      const headers = ["#", "Data", "Tipo", "Cliente / Fornecedor", "Pedido", "Cidade", "Veículo", "Responsável", "Status", "Valor", "Observações"];
      const COLS = 11;
      const blank = (n: number) => Array.from({ length: n }, () => "");

      // Build rows
      const aoa: any[][] = [];
      // 0: Title
      aoa.push([`RELATÓRIO DE ${typeLabel[tipo].toUpperCase()}`, ...blank(COLS - 1)]);
      // 1: Subtitle + info Período
      aoa.push(["Embala Rápido Embalagens — controle logístico operacional", ...blank(6), `Período`, `${formatBr(from)} a ${formatBr(to)}`, "", ""]);
      // 2: info Filtro
      aoa.push([...blank(7), `Filtro`, `${statusLabel[status]}`, "", ""]);
      // 3: info Gerado em
      aoa.push([...blank(7), `Gerado em`, `${new Date().toLocaleString("pt-BR")}`, "", ""]);
      // 4: orange divider
      aoa.push(blank(COLS));
      // 5: KPI labels
      aoa.push(["TOTAL", "", "ENTREGAS", "", "COLETAS", "", "CIDADES", "", "VALOR", "", ""]);
      // 6: KPI values
      aoa.push([rows.length, "", entregasCount, "", coletasCount, "", cidadesSet.size, "", totalValor, "", ""]);
      // 7: spacer
      aoa.push(blank(COLS));
      // 8: section headers
      aoa.push(["STATUS", "", "", "", "", "CIDADES COM MAIOR MOVIMENTO", "", "", "", "", ""]);
      // 9: section content
      aoa.push([statusText, "", "", "", "", citiesText, "", "", "", "", ""]);
      // 10: spacer
      aoa.push(blank(COLS));
      // 11: table headers
      aoa.push(headers);
      // 12..: data
      rows.forEach((r, i) => aoa.push([i + 1, formatBr(r.data), r.tipo, r.nome, r.pedido || "", r.cidade || "", r.veiculo || "", r.responsavel || "", r.status, r.valor || 0, r.observacoes || ""]));
      const dataStart = 12;
      const dataEnd = dataStart + rows.length - 1;
      // total row
      aoa.push(blank(COLS));
      aoa.push(["", "", "", "", "", "", "", "", "TOTAL", totalValor, ""]);
      const totalRowIdx = aoa.length - 1;

      const ws = XLSX.utils.aoa_to_sheet(aoa);

      ws["!cols"] = [{ wch: 5 }, { wch: 11 }, { wch: 9 }, { wch: 28 }, { wch: 12 }, { wch: 16 }, { wch: 18 }, { wch: 20 }, { wch: 14 }, { wch: 14 }, { wch: 34 }];
      ws["!rows"] = [];
      ws["!rows"]![0] = { hpx: 34 };
      ws["!rows"]![1] = { hpx: 20 };
      ws["!rows"]![4] = { hpx: 6 };
      ws["!rows"]![5] = { hpx: 18 };
      ws["!rows"]![6] = { hpx: 30 };
      ws["!rows"]![7] = { hpx: 8 };
      ws["!rows"]![8] = { hpx: 20 };
      ws["!rows"]![9] = { hpx: 22 };
      ws["!rows"]![10] = { hpx: 8 };
      ws["!rows"]![11] = { hpx: 22 };

      ws["!merges"] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: COLS - 1 } },          // title
        { s: { r: 1, c: 0 }, e: { r: 1, c: 6 } },                  // subtitle
        { s: { r: 1, c: 8 }, e: { r: 1, c: 10 } },                 // periodo value
        { s: { r: 2, c: 8 }, e: { r: 2, c: 10 } },                 // filtro value
        { s: { r: 3, c: 8 }, e: { r: 3, c: 10 } },                 // gerado value
        { s: { r: 4, c: 0 }, e: { r: 4, c: COLS - 1 } },           // orange bar
        // KPI label cells (each across 2 cols, last across 3)
        { s: { r: 5, c: 0 }, e: { r: 5, c: 1 } },
        { s: { r: 5, c: 2 }, e: { r: 5, c: 3 } },
        { s: { r: 5, c: 4 }, e: { r: 5, c: 5 } },
        { s: { r: 5, c: 6 }, e: { r: 5, c: 7 } },
        { s: { r: 5, c: 8 }, e: { r: 5, c: 10 } },
        { s: { r: 6, c: 0 }, e: { r: 6, c: 1 } },
        { s: { r: 6, c: 2 }, e: { r: 6, c: 3 } },
        { s: { r: 6, c: 4 }, e: { r: 6, c: 5 } },
        { s: { r: 6, c: 6 }, e: { r: 6, c: 7 } },
        { s: { r: 6, c: 8 }, e: { r: 6, c: 10 } },
        // status / cities sections
        { s: { r: 8, c: 0 }, e: { r: 8, c: 4 } },
        { s: { r: 8, c: 5 }, e: { r: 8, c: 10 } },
        { s: { r: 9, c: 0 }, e: { r: 9, c: 4 } },
        { s: { r: 9, c: 5 }, e: { r: 9, c: 10 } },
      ];

      const ORANGE = "FFFFB000";
      const ORANGE_SOFT = "FFFFF1D6";
      const CREAM = "FFFFFAF2";
      const DARK = "FF1A1A1A";
      const MUTED = "FF6B6B6B";
      const BORDER = "FFE6DFD2";
      const BORDER_DARK = "FFD7B36B";

      const setStyle = (r: number, c: number, s: any) => {
        const ref = XLSX.utils.encode_cell({ r, c });
        if (!ws[ref]) ws[ref] = { t: "s", v: "" } as any;
        ws[ref].s = s;
      };
      const thinBorder = (color = BORDER) => ({
        top: { style: "thin", color: { rgb: color } },
        bottom: { style: "thin", color: { rgb: color } },
        left: { style: "thin", color: { rgb: color } },
        right: { style: "thin", color: { rgb: color } },
      });

      // Title (row 0)
      for (let c = 0; c < COLS; c++) {
        setStyle(0, c, {
          fill: { fgColor: { rgb: ORANGE } },
          font: { bold: true, sz: 18, color: { rgb: DARK } },
          alignment: { horizontal: "center", vertical: "center" },
        });
      }
      // Subtitle (row 1)
      setStyle(1, 0, { font: { italic: true, sz: 11, color: { rgb: MUTED } }, alignment: { vertical: "center" } });

      // Info box (rows 1-3, cols 7..10): label col 7, value cols 8-10
      const infoLabels: [number, string][] = [[1, "Período"], [2, "Filtro"], [3, "Gerado em"]];
      for (const [r] of infoLabels) {
        setStyle(r, 7, {
          fill: { fgColor: { rgb: CREAM } },
          font: { bold: true, sz: 10, color: { rgb: DARK } },
          alignment: { horizontal: "left", vertical: "center", indent: 1 },
          border: thinBorder(BORDER_DARK),
        });
        for (let c = 8; c <= 10; c++) {
          setStyle(r, c, {
            fill: { fgColor: { rgb: "FFFFFFFF" } },
            font: { sz: 10, color: { rgb: DARK } },
            alignment: { horizontal: "right", vertical: "center", indent: 1 },
            border: thinBorder(BORDER_DARK),
          });
        }
      }

      // Orange divider (row 4)
      for (let c = 0; c < COLS; c++) {
        setStyle(4, c, { fill: { fgColor: { rgb: ORANGE } } });
      }

      // KPI cards (rows 5-6) — col groups: 0-1, 2-3, 4-5, 6-7, 8-10
      const kpiGroups: [number, number][] = [[0, 1], [2, 3], [4, 5], [6, 7], [8, 10]];
      for (const [start, end] of kpiGroups) {
        for (let c = start; c <= end; c++) {
          setStyle(5, c, {
            fill: { fgColor: { rgb: CREAM } },
            font: { bold: true, sz: 9, color: { rgb: MUTED } },
            alignment: { horizontal: "left", vertical: "center", indent: 1 },
            border: { top: thinBorder(BORDER_DARK).top, left: thinBorder(BORDER_DARK).left, right: thinBorder(BORDER_DARK).right, bottom: { style: "none" } },
          });
          setStyle(6, c, {
            fill: { fgColor: { rgb: CREAM } },
            font: { bold: true, sz: 18, color: { rgb: DARK } },
            alignment: { horizontal: "left", vertical: "center", indent: 1 },
            border: { bottom: thinBorder(BORDER_DARK).bottom, left: thinBorder(BORDER_DARK).left, right: thinBorder(BORDER_DARK).right, top: { style: "none" } },
          });
        }
      }
      // Format VALOR KPI as currency
      const valorKpi = ws[XLSX.utils.encode_cell({ r: 6, c: 8 })];
      if (valorKpi) valorKpi.z = 'R$ #,##0.00';

      // Section headers (row 8) and content (row 9)
      for (const [hr, contentR] of [[8, 9]] as [number, number][]) {
        for (let c = 0; c <= 4; c++) {
          setStyle(hr, c, {
            fill: { fgColor: { rgb: ORANGE_SOFT } },
            font: { bold: true, sz: 10, color: { rgb: DARK } },
            alignment: { horizontal: "left", vertical: "center", indent: 1 },
            border: { top: thinBorder(BORDER_DARK).top, left: thinBorder(BORDER_DARK).left, right: thinBorder(BORDER_DARK).right, bottom: { style: "none" } },
          });
          setStyle(contentR, c, {
            fill: { fgColor: { rgb: "FFFFFFFF" } },
            font: { sz: 10, color: { rgb: DARK } },
            alignment: { horizontal: "left", vertical: "center", indent: 1, wrapText: true },
            border: { bottom: thinBorder(BORDER_DARK).bottom, left: thinBorder(BORDER_DARK).left, right: thinBorder(BORDER_DARK).right, top: { style: "none" } },
          });
        }
        for (let c = 5; c <= 10; c++) {
          setStyle(hr, c, {
            fill: { fgColor: { rgb: ORANGE_SOFT } },
            font: { bold: true, sz: 10, color: { rgb: DARK } },
            alignment: { horizontal: "left", vertical: "center", indent: 1 },
            border: { top: thinBorder(BORDER_DARK).top, left: thinBorder(BORDER_DARK).left, right: thinBorder(BORDER_DARK).right, bottom: { style: "none" } },
          });
          setStyle(contentR, c, {
            fill: { fgColor: { rgb: "FFFFFFFF" } },
            font: { sz: 10, color: { rgb: DARK } },
            alignment: { horizontal: "left", vertical: "center", indent: 1, wrapText: true },
            border: { bottom: thinBorder(BORDER_DARK).bottom, left: thinBorder(BORDER_DARK).left, right: thinBorder(BORDER_DARK).right, top: { style: "none" } },
          });
        }
      }

      // Table header (row 11)
      for (let c = 0; c < COLS; c++) {
        setStyle(11, c, {
          fill: { fgColor: { rgb: ORANGE } },
          font: { bold: true, sz: 10, color: { rgb: DARK } },
          alignment: { horizontal: "left", vertical: "center", indent: 1, wrapText: true },
          border: thinBorder("FFB5841F"),
        });
      }

      // Body
      for (let r = dataStart; r <= dataEnd; r++) {
        const isAlt = (r - dataStart) % 2 === 1;
        for (let c = 0; c < COLS; c++) {
          const align: any = { vertical: "top", wrapText: true, indent: 1 };
          if (c === 0) align.horizontal = "center";
          else if (c === 9) align.horizontal = "right";
          else align.horizontal = "left";
          setStyle(r, c, {
            fill: { fgColor: { rgb: isAlt ? CREAM : "FFFFFFFF" } },
            font: { sz: 10, color: { rgb: DARK } },
            alignment: align,
            border: thinBorder(BORDER),
          });
        }
        const valCell = ws[XLSX.utils.encode_cell({ r, c: 9 })];
        if (valCell && typeof valCell.v === "number") valCell.z = 'R$ #,##0.00;[Red](R$ #,##0.00);"-"';
      }

      // Total row
      for (let c = 0; c < COLS; c++) {
        setStyle(totalRowIdx, c, {
          fill: { fgColor: { rgb: ORANGE_SOFT } },
          font: { bold: true, sz: 11, color: { rgb: DARK } },
          alignment: { horizontal: c === 9 ? "right" : (c === 8 ? "right" : "left"), vertical: "center", indent: 1 },
          border: thinBorder(BORDER_DARK),
        });
      }
      const valTotalCell = ws[XLSX.utils.encode_cell({ r: totalRowIdx, c: 9 })];
      if (valTotalCell) valTotalCell.z = 'R$ #,##0.00';

      ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 11, c: 0 }, e: { r: dataEnd, c: COLS - 1 } }) };
      ws["!freeze"] = { xSplit: 0, ySplit: 12 } as any;

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Relatório");
      XLSX.writeFile(wb, `relatorio_embalarapido_${fileStamp()}.xlsx`);
      toast.success("Excel baixado");
    } catch (err) {
      console.error(err); toast.error("Falha ao gerar o Excel");
    } finally { setBusy(null); }
  }


  function printReport() {
    if (!rows.length) { toast.error("Nenhum registro encontrado para o filtro selecionado"); return; }
    setBusy("print");
    try {
      const html = buildReportHtml({ rows, logo, tipo, from, to, status, generatedAt: new Date() });
      const reportWindow = window.open("", "_blank", "width=1100,height=800");
      if (!reportWindow) { toast.error("Não foi possível abrir a visualização do relatório"); return; }
      reportWindow.document.open();
      reportWindow.document.write(html);
      reportWindow.document.close();
      reportWindow.focus();
      reportWindow.addEventListener("load", () => setTimeout(() => reportWindow.print(), 250), { once: true });
    } finally { setBusy(null); }
  }

  const totalEntregas = rows.filter((row) => row.tipo === "Entrega").length;
  const totalColetas = rows.filter((row) => row.tipo === "Coleta").length;
  const totalValor = rows.reduce((sum, row) => sum + row.valor, 0);
  const periodoLabel = period === "mes" ? monthName(month) : `${formatBr(from)} a ${formatBr(to)}`;

  return (
    <Card className="bg-card border-border lg:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><FileText className="h-4 w-4" /> Exportar relatório PDF</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">Gere um relatório profissional de entregas, coletas ou ambos, pronto para imprimir ou salvar como PDF.</p>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase text-muted-foreground">Tipo</label>
            <select className={selectCls} value={tipo} onChange={(e) => setTipo(e.target.value as ReportTipo)}>
              <option value="entregas">Entregas</option>
              <option value="coletas">Coletas</option>
              <option value="ambos">Ambos</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase text-muted-foreground">Período</label>
            <select className={selectCls} value={period} onChange={(e) => updatePeriod(e.target.value as ReportPeriod)}>
              <option value="hoje">Hoje</option>
              <option value="semana">Esta semana</option>
              <option value="mes_atual">Este mês</option>
              <option value="mes">Mês</option>
              <option value="intervalo">Intervalo de datas</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase text-muted-foreground">Mês</label>
            <input className={selectCls} type="month" value={month} onChange={(e) => updateMonth(e.target.value)} disabled={period !== "mes"} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase text-muted-foreground">De</label>
            <input className={selectCls} type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPeriod("intervalo"); }} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase text-muted-foreground">Até</label>
            <input className={selectCls} type="date" value={to} onChange={(e) => { setTo(e.target.value); setPeriod("intervalo"); }} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-[240px_1fr] md:items-end">
          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase text-muted-foreground">Status</label>
            <select className={selectCls} value={status} onChange={(e) => setStatus(e.target.value as ReportStatus)}>
              <option value="todos">Todos</option>
              <option value="pendente">Pendente</option>
              <option value="em_rota">Em rota</option>
              <option value="finalizado">Entregue / Coletado</option>
              <option value="cancelado">Cancelado</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <div className="rounded-md border border-border bg-muted/30 p-3"><p className="text-xs text-muted-foreground">Registros</p><p className="text-lg font-semibold">{rows.length}</p></div>
            <div className="rounded-md border border-border bg-muted/30 p-3"><p className="text-xs text-muted-foreground">Entregas</p><p className="text-lg font-semibold">{totalEntregas}</p></div>
            <div className="rounded-md border border-border bg-muted/30 p-3"><p className="text-xs text-muted-foreground">Coletas</p><p className="text-lg font-semibold">{totalColetas}</p></div>
            <div className="rounded-md border border-border bg-muted/30 p-3"><p className="text-xs text-muted-foreground">Valor</p><p className="text-lg font-semibold">{brl(totalValor)}</p></div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted/20 p-3">
          <p className="text-sm text-muted-foreground">Prévia: <span className="font-medium text-foreground">{rows.length}</span> registro(s) em {periodoLabel}.</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={exportPdf} disabled={busy !== null} className="gap-2">{busy === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />} Exportar PDF</Button>
            <Button variant="secondary" onClick={exportXlsx} disabled={busy !== null} className="gap-2">{busy === "xlsx" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />} Exportar Excel</Button>
            <Button variant="outline" onClick={printReport} disabled={busy !== null} className="gap-2"><Printer className="h-4 w-4" /> Imprimir</Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function buildReportHtml({ rows, logo, tipo, from, to, status, generatedAt }: { rows: ReportRow[]; logo: string; tipo: ReportTipo; from: string; to: string; status: ReportStatus; generatedAt: Date }) {
  const deliveriesCount = rows.filter((row) => row.tipo === "Entrega").length;
  const collectsCount = rows.filter((row) => row.tipo === "Coleta").length;
  const valueTotal = rows.reduce((sum, row) => sum + row.valor, 0);
  const citiesCount = new Set(rows.map((row) => row.cidade).filter(Boolean)).size;
  const typeLabel: Record<ReportTipo, string> = { entregas: "Entregas", coletas: "Coletas", ambos: "Entregas e Coletas" };
  const statusLabel: Record<ReportStatus, string> = { todos: "Todos", pendente: "Pendente", em_rota: "Em rota", finalizado: "Entregue / Coletado", cancelado: "Cancelado" };
  const statusCounts = rows.reduce<Record<string, number>>((acc, row) => {
    acc[row.status] = (acc[row.status] || 0) + 1;
    return acc;
  }, {});
  const cityCounts = Array.from(rows.reduce<Map<string, number>>((acc, row) => {
    const city = row.cidade || "—";
    acc.set(city, (acc.get(city) || 0) + 1);
    return acc;
  }, new Map()).entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const rowHtml = rows.map((row, index) => `
    <tr>
      <td>${index + 1}</td>
      <td>${formatBr(row.data)}</td>
      <td><strong>${escapeHtml(row.tipo)}</strong></td>
      <td>${escapeHtml(row.nome)}</td>
      <td>${escapeHtml(row.pedido || "—")}</td>
      <td>${escapeHtml(row.cidade || "—")}</td>
      <td>${escapeHtml(row.veiculo || "—")}</td>
      <td>${escapeHtml(row.responsavel || "—")}</td>
      <td><span class="badge">${escapeHtml(row.status)}</span></td>
      <td>${row.valor ? brl(row.valor) : "—"}</td>
      <td>${escapeHtml(row.observacoes || "")}</td>
    </tr>
  `).join("");
  const statusHtml = Object.entries(statusCounts).map(([name, count]) => `<span>${escapeHtml(name)} <strong>${count}</strong></span>`).join("");
  const cityHtml = cityCounts.map(([name, count]) => `<span>${escapeHtml(name)} <strong>${count}</strong></span>`).join("");

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Relatório PDF — Embala rapido</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; background: #f4f1ea; color: #202124; font-family: Arial, Helvetica, sans-serif; }
    .sheet { width: 1120px; margin: 0 auto; padding: 24px; }
    .toolbar { position: sticky; top: 0; z-index: 10; display: flex; justify-content: flex-end; gap: 10px; padding: 12px 0; background: #f4f1ea; }
    .toolbar button { border: 0; border-radius: 6px; padding: 10px 14px; background: #ff9900; color: #fff; font-weight: 700; cursor: pointer; }
    .toolbar button.secondary { background: #343434; }
    .page { min-height: 780px; background: #fff; border: 1px solid #ded6c8; box-shadow: 0 14px 40px rgba(60, 45, 20, .16); padding: 26px; }
    header { display: grid; grid-template-columns: 1fr auto; gap: 20px; align-items: start; border-bottom: 4px solid #ffb000; padding-bottom: 16px; }
    .brand { display: flex; gap: 16px; align-items: center; }
    .brand img { width: 74px; height: 74px; object-fit: contain; border: 1px solid #eee; border-radius: 8px; padding: 6px; }
    h1 { margin: 0; font-size: 24px; letter-spacing: .02em; text-transform: uppercase; }
    .sub { margin: 5px 0 0; color: #666; font-size: 13px; }
    .meta { min-width: 260px; border: 1px solid #ded6c8; border-radius: 8px; overflow: hidden; font-size: 12px; }
    .meta div { display: flex; justify-content: space-between; gap: 16px; padding: 8px 10px; border-bottom: 1px solid #eee6d8; }
    .meta div:last-child { border-bottom: 0; }
    .meta b { color: #111; }
    .kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; margin: 18px 0; }
    .kpi { border: 1px solid #e7dcc8; border-left: 5px solid #ffb000; border-radius: 8px; padding: 10px; background: #fffaf2; }
    .kpi p { margin: 0 0 5px; color: #6b6258; font-size: 11px; text-transform: uppercase; }
    .kpi strong { font-size: 20px; }
    .summary { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 18px; }
    .summary-box { min-height: 68px; border: 1px solid #e6dfd3; border-radius: 8px; padding: 10px; }
    .summary-box h2 { margin: 0 0 8px; font-size: 12px; text-transform: uppercase; color: #5f5548; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chips span { border-radius: 999px; background: #f2eadc; padding: 5px 8px; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; font-size: 10.4px; }
    thead { display: table-header-group; }
    th { background: #ffb000; color: #161616; border: 1px solid #111; padding: 7px 5px; text-align: left; text-transform: uppercase; }
    td { border: 1px solid #d7d1c5; padding: 6px 5px; vertical-align: top; word-break: break-word; }
    tbody tr:nth-child(even) td { background: #fffaf2; }
    .badge { display: inline-block; min-width: 58px; text-align: center; border-radius: 999px; background: #f1eee8; padding: 3px 7px; font-weight: 700; }
    footer { margin-top: 14px; display: flex; justify-content: space-between; color: #777; font-size: 10px; }
    @page { size: A4 landscape; margin: 10mm; }
    @media print {
      body { background: #fff; }
      .sheet { width: auto; padding: 0; }
      .toolbar { display: none; }
      .page { border: 0; box-shadow: none; padding: 0; min-height: 0; }
      tr, .kpi, .summary-box { break-inside: avoid; page-break-inside: avoid; }
      header { break-after: avoid; }
    }
  </style>
</head>
<body>
  <main class="sheet">
    <div class="toolbar"><button class="secondary" onclick="window.close()">Fechar</button><button onclick="window.print()">Imprimir / salvar PDF</button></div>
    <section class="page">
      <header>
        <div class="brand">
          <img src="${escapeHtml(logo)}" alt="Logo Embala rapido" />
          <div><h1>Relatório de ${escapeHtml(typeLabel[tipo])}</h1><p class="sub">Embala Rápido Embalagens — controle logístico operacional</p></div>
        </div>
        <div class="meta">
          <div><span>Período</span><b>${formatBr(from)} a ${formatBr(to)}</b></div>
          <div><span>Filtro</span><b>${escapeHtml(statusLabel[status])}</b></div>
          <div><span>Gerado em</span><b>${generatedAt.toLocaleString("pt-BR")}</b></div>
        </div>
      </header>
      <div class="kpis">
        <div class="kpi"><p>Total</p><strong>${rows.length}</strong></div>
        <div class="kpi"><p>Entregas</p><strong>${deliveriesCount}</strong></div>
        <div class="kpi"><p>Coletas</p><strong>${collectsCount}</strong></div>
        <div class="kpi"><p>Cidades</p><strong>${citiesCount}</strong></div>
        <div class="kpi"><p>Valor</p><strong>${brl(valueTotal)}</strong></div>
      </div>
      <div class="summary">
        <div class="summary-box"><h2>Status</h2><div class="chips">${statusHtml || "<span>Nenhum</span>"}</div></div>
        <div class="summary-box"><h2>Cidades com maior movimento</h2><div class="chips">${cityHtml || "<span>Nenhuma</span>"}</div></div>
      </div>
      <table>
        <thead><tr><th>#</th><th>Data</th><th>Tipo</th><th>Cliente / Fornecedor</th><th>Pedido</th><th>Cidade</th><th>Veículo</th><th>Responsável</th><th>Status</th><th>Valor</th><th>Observações</th></tr></thead>
        <tbody>${rowHtml}</tbody>
      </table>
      <footer><span>Embala rapido — relatório gerado pelo sistema</span><span>${rows.length} registro(s)</span></footer>
    </section>
  </main>
</body>
</html>`;
}

function Page() {
  const fileRef = useRef<HTMLInputElement>(null);
  const xlsxRef = useRef<HTMLInputElement>(null);
  const logoRef = useRef<HTMLInputElement>(null);
  const [isExcelBusy, setIsExcelBusy] = useState(false);
  const { deliveries, collects } = useDB();
  const logo = useLogo();
  const isCustom = useIsCustomLogo();

  function handleLogoUpload(file: File) {
    if (!file.type.startsWith("image/")) { toast.error("Selecione uma imagem (PNG ou JPG)"); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 512;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        const ctx = c.getContext("2d");
        if (!ctx) { logoStore.set(String(reader.result)); toast.success("Logo atualizada"); return; }
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const isPng = file.type === "image/png";
        logoStore.set(c.toDataURL(isPng ? "image/png" : "image/jpeg", 0.92));
        toast.success("Logo atualizada em todo o sistema");
      };
      img.onerror = () => { logoStore.set(String(reader.result)); toast.success("Logo atualizada"); };
      img.src = String(reader.result);
    };
    reader.onerror = () => toast.error("Falha ao ler imagem");
    reader.readAsDataURL(file);
  }

  function exportData() {
    const blob = new Blob([db.exportJSON()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `embalarapido_backup_${new Date().toISOString().slice(0, 10)}.json`; a.click();
    URL.revokeObjectURL(url);
    toast.success("Backup exportado");
  }

  function importData(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      try { db.importJSON(String(reader.result)); toast.success("Backup importado"); }
      catch { toast.error("Arquivo inválido"); }
    };
    reader.readAsText(file);
  }

  async function downloadTemplate() {
    setIsExcelBusy(true);
    const XLSX = await loadXlsx();
    buildRomaneioXlsx(XLSX, [
      ["2026-05-18", "Andrea", "Bolhas", "Americana", "Caminhão", "Gabriel", "Ramos", "Entrega", ""],
      ["2026-05-18", "Loja", "Retirada", "Americana", "Caminhão", "Gabriel", "Ramos", "Coleta", ""],
    ], "modelo_romaneio_embalarapido.xlsx");
    setIsExcelBusy(false);
    toast.success("Modelo baixado");
  }

  async function exportRomaneio() {
    const rowsD = deliveries.map((d) => [d.data, d.cliente, d.pedido, d.cidade, d.veiculo, d.responsavel, d.motorista, "Entrega", d.observacoes]);
    const rowsC = collects.map((c) => [c.data, c.fornecedor, c.pedido, c.cidade, c.veiculo, c.responsavel, c.responsavel, "Coleta", c.observacoes]);
    const all = [...rowsD, ...rowsC].sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    if (!all.length) { toast.error("Nada para exportar"); return; }
    setIsExcelBusy(true);
    const XLSX = await loadXlsx();
    const today = new Date();
    const stamp = today.toISOString().slice(0, 10);
    buildRomaneioXlsx(XLSX, all, `romaneio_embalarapido_${stamp}.xlsx`);
    setIsExcelBusy(false);
    toast.success(`${all.length} movimentação(ões) exportada(s)`);
  }

  function buildRomaneioXlsx(XLSX: XlsxModule, rows: (string | number)[][], filename: string) {
    const headers = ["DIA", "CLIENTE", "PEDIDO", "CIDADE", "VEICULO", "EXPEDIÇÃO", "ENTREGADOR", "TIPO", "OBSERVAÇÕES"];
    const dates = rows.map((r) => String(r[0])).filter(Boolean).sort();
    const periodo = dates.length ? `${formatBr(dates[0])} a ${formatBr(dates[dates.length - 1])}` : "—";
    const aoa: any[][] = [
      ["EMBALA RÁPIDO EMBALAGENS", "", "", "", "", "ROMANEIO ENTREGAS", "", "", ""],
      ["", "", "", "", "", periodo, "", "", ""],
      headers,
      ...rows,
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [{ wch: 12 }, { wch: 22 }, { wch: 14 }, { wch: 16 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 10 }, { wch: 28 }];
    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
      { s: { r: 0, c: 5 }, e: { r: 0, c: 8 } },
      { s: { r: 1, c: 5 }, e: { r: 1, c: 8 } },
    ];
    // basic header styling (works with xlsx-js-style if present; benign otherwise)
    const headerRowIdx = 2;
    for (let c = 0; c < headers.length; c++) {
      const ref = XLSX.utils.encode_cell({ r: headerRowIdx, c });
      const cell = ws[ref];
      if (cell) cell.s = { fill: { fgColor: { rgb: "FFF1B500" } }, font: { bold: true, color: { rgb: "FF1A1A1A" } }, alignment: { horizontal: "center", vertical: "center" }, border: { top: { style: "thin", color: { rgb: "FF000000" } }, bottom: { style: "thin", color: { rgb: "FF000000" } }, left: { style: "thin", color: { rgb: "FF000000" } }, right: { style: "thin", color: { rgb: "FF000000" } } } };
    }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "ROMANEIO");
    XLSX.writeFile(wb, filename);
  }

  function importExcel(file: File) {
    const reader = new FileReader();
    reader.onload = async (ev) => {
      setIsExcelBusy(true);
      try {
        const XLSX = await loadXlsx();
        const data = new Uint8Array(ev.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: "array" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const matrix = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: "" });
        if (!matrix.length) { toast.error("Planilha vazia"); return; }

        // find header row: row that has the most known fields
        let headerIdx = 0;
        let bestScore = 0;
        for (let i = 0; i < Math.min(matrix.length, 10); i++) {
          const score = matrix[i].filter((c: unknown) => detectField(norm(c))).length;
          if (score > bestScore) { bestScore = score; headerIdx = i; }
        }
        if (bestScore < 2) { toast.error("Cabeçalho não reconhecido. Use o modelo fornecido."); return; }

        const headerRow = matrix[headerIdx] as unknown[];
        const fieldByCol: (string | null)[] = headerRow.map((h) => detectField(norm(h)));

        let importedD = 0, importedC = 0;
        for (let i = headerIdx + 1; i < matrix.length; i++) {
          const row = matrix[i];
          if (!row || !row.length) continue;
          const obj: Record<string, any> = {};
          fieldByCol.forEach((f, c) => { if (f) obj[f] = row[c]; });
          const cliente = String(obj.cliente ?? "").trim();
          if (!cliente) continue;

          const tipo = norm(obj.tipo);
          const isColeta = tipo === "coleta" || /retirada/i.test(String(obj.pedido ?? ""));

          const dataStr = parseExcelDate(obj.data);

          if (isColeta) {
            db.addCollect({
              data: dataStr,
              fornecedor: cliente,
              pedido: String(obj.pedido ?? "").trim(),
              cidade: String(obj.cidade ?? "").trim(),
              veiculo: String(obj.veiculo ?? "").trim(),
              responsavel: String(obj.motorista ?? "").trim(),
              horario: "",
              observacoes: String(obj.observacoes ?? "").trim(),
              status: "Pendente",
              attachments: [],
            });
            importedC++;
          } else {
            const delivery: Omit<Delivery, "id"> = {
              data: dataStr,
              cliente,
              pedido: String(obj.pedido ?? "").trim(),
              cidade: String(obj.cidade ?? "").trim(),
              veiculo: String(obj.veiculo ?? "").trim(),
              motorista: String(obj.motorista ?? "").trim(),
              responsavel: "",
              valorEntrega: 0,
              valorCidade: 0,
              status: "Pendente" as DeliveryStatus,
              observacoes: String(obj.observacoes ?? "").trim(),
              attachments: [],
            };
            db.addDelivery(delivery);
            importedD++;
          }
        }
        toast.success(`${importedD} entrega(s) e ${importedC} coleta(s) importadas`);
      } catch (err) {
        console.error(err);
        toast.error("Não foi possível ler a planilha.");
      } finally {
        setIsExcelBusy(false);
      }
    };
    reader.onerror = () => { setIsExcelBusy(false); toast.error("Não foi possível ler a planilha."); };
    reader.readAsArrayBuffer(file);
  }

  return (
    <div>
      <PageHeader title="Configurações" description="Backup, importação e exportação de planilhas no padrão Romaneio." />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="bg-card border-border">
          <CardHeader><CardTitle className="text-base">Planilhas e Romaneios</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              O sistema reconhece automaticamente colunas como <span className="font-mono">DIA, CLIENTE, PEDIDO, CIDADE, VEÍCULO, ENTREGADOR, TIPO</span> mesmo em planilhas com cabeçalhos diferentes.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={exportRomaneio} disabled={isExcelBusy} className="gap-2"><FileSpreadsheet className="h-4 w-4" /> Exportar Romaneio (.xlsx)</Button>
              <Button variant="outline" onClick={downloadTemplate} disabled={isExcelBusy} className="gap-2"><FileDown className="h-4 w-4" /> Baixar modelo</Button>
              <Button variant="secondary" onClick={() => xlsxRef.current?.click()} disabled={isExcelBusy} className="gap-2"><Upload className="h-4 w-4" /> Importar planilha</Button>
              <input ref={xlsxRef} type="file" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) importExcel(f); e.target.value = ""; }} />
            </div>
            {isExcelBusy && <p className="text-xs text-muted-foreground">Preparando planilha...</p>}
            <div className="border-t border-border pt-4 space-y-2">
              <p className="text-sm font-medium text-foreground">Backup completo (JSON)</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={exportData} className="gap-2"><Download className="h-4 w-4" /> Exportar JSON</Button>
                <Button variant="outline" onClick={() => fileRef.current?.click()} className="gap-2"><Upload className="h-4 w-4" /> Importar JSON</Button>
                <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) importData(f); e.target.value = ""; }} />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardHeader><CardTitle className="text-base">Logo do sistema</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">A logo aparece na tela inicial, menu lateral, cabeçalho e nos relatórios exportados.</p>
            <div className="flex items-center gap-4 rounded-lg border border-border bg-muted/30 p-4">
              <div className="flex h-20 w-20 items-center justify-center rounded-md bg-white">
                <img src={logo} alt="Logo atual" className="max-h-16 max-w-16 object-contain" />
              </div>
              <div className="flex-1 space-y-2">
                <p className="text-sm font-medium">{isCustom ? "Logo personalizada ativa" : "Logo padrão do sistema"}</p>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => logoRef.current?.click()} className="gap-2"><ImageIcon className="h-4 w-4" /> Trocar logo</Button>
                  {isCustom && <Button variant="outline" onClick={() => { logoStore.reset(); toast.success("Logo restaurada"); }} className="gap-2"><RotateCcw className="h-4 w-4" /> Restaurar padrão</Button>}
                  <input ref={logoRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleLogoUpload(f); e.target.value = ""; }} />
                </div>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">Recomendado: PNG ou JPG quadrado (até 512×512). A imagem é redimensionada automaticamente.</p>
          </CardContent>
        </Card>

        <PdfExportCard deliveries={deliveries} collects={collects} logo={logo} />

        <Card className="bg-card border-border lg:col-span-2">
          <CardHeader><CardTitle className="text-base">Sobre o Embala rapido</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground space-y-2">
            <p>Sistema operacional para controle de entregas, coletas e veículos.</p>
            <p>Funciona 100% offline. Os dados são salvos automaticamente no seu dispositivo.</p>
            <p className="text-xs">Versão 1.2 — Equipe TI Embala rapido.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function formatBr(iso: string) {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}
