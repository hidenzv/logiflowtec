import { createFileRoute } from "@tanstack/react-router";
import { db, useDB, type Collect, type Delivery, type DeliveryStatus } from "@/lib/store";
import { logoStore, useLogo, useIsCustomLogo } from "@/lib/logo";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Upload, FileSpreadsheet, FileDown, Image as ImageIcon, RotateCcw, FileText, Printer } from "lucide-react";
import { toast } from "sonner";
import { useMemo, useRef, useState } from "react";

type XlsxModule = typeof import("xlsx");

let xlsxModulePromise: Promise<XlsxModule> | null = null;

function loadXlsx() {
  xlsxModulePromise ??= import("xlsx");
  return xlsxModulePromise;
}

export const Route = createFileRoute("/configuracoes")({
  head: () => ({ meta: [{ title: "Configurações — Embala rapido" }] }),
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
