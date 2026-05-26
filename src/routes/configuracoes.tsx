import { createFileRoute } from "@tanstack/react-router";
import { db, type Delivery, type DeliveryStatus } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Upload, FileSpreadsheet, FileDown } from "lucide-react";
import { toast } from "sonner";
import { useRef } from "react";
import * as XLSX from "xlsx";

export const Route = createFileRoute("/configuracoes")({
  head: () => ({ meta: [{ title: "Configurações — Embala rapido" }] }),
  component: Page,
});

function Page() {
  const fileRef = useRef<HTMLInputElement>(null);
  const xlsxRef = useRef<HTMLInputElement>(null);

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

  function downloadTemplate() {
    const headers = ["DIA", "CLIENTE", "PEDIDO", "CIDADE", "VEICULO", "ASS EXPEDICAO", "ASS ENTREGADOR"];
    const example = [
      ["2026-01-15", "Mercado Central", "PED-1001", "São Paulo", "ABC-1D23", "", ""],
      ["2026-01-15", "Padaria do João", "PED-1002", "Guarulhos", "DEF-4E56", "", ""],
    ];
    const ws = XLSX.utils.aoa_to_sheet([headers, ...example]);
    ws["!cols"] = [{ wch: 12 }, { wch: 24 }, { wch: 14 }, { wch: 18 }, { wch: 14 }, { wch: 16 }, { wch: 16 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "ROMANEIO");
    XLSX.writeFile(wb, "modelo_romaneio_embalarapido.xlsx");
    toast.success("Modelo baixado");
  }

  function importExcel(file: File) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = new Uint8Array(ev.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: "array" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });
        if (!rows.length) { toast.error("Planilha vazia"); return; }

        // normalize keys (case-insensitive, strip accents/spaces)
        const norm = (s: string) => s.toString().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
        let imported = 0;
        for (const raw of rows) {
          const r: Record<string, unknown> = {};
          for (const k of Object.keys(raw)) r[norm(k)] = raw[k];
          const cliente = String(r["cliente"] ?? "").trim();
          if (!cliente) continue;
          const dia = r["dia"];
          let dataStr = "";
          if (dia instanceof Date) dataStr = dia.toISOString().slice(0, 10);
          else if (typeof dia === "number") {
            // Excel serial date
            const d = XLSX.SSF.parse_date_code(dia);
            if (d) dataStr = `${d.y.toString().padStart(4, "0")}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
          } else if (typeof dia === "string" && dia.trim()) {
            const parsed = new Date(dia);
            dataStr = isNaN(parsed.getTime()) ? db.today() : parsed.toISOString().slice(0, 10);
          } else {
            dataStr = db.today();
          }
          const delivery: Omit<Delivery, "id"> = {
            data: dataStr,
            cliente,
            pedido: String(r["pedido"] ?? "").trim(),
            cidade: String(r["cidade"] ?? "").trim(),
            veiculo: String(r["veiculo"] ?? "").trim(),
            motorista: "",
            responsavel: "",
            valorEntrega: 0,
            valorCidade: 0,
            status: "Pendente" as DeliveryStatus,
            observacoes: "",
            attachments: [],
          };
          db.addDelivery(delivery);
          imported++;
        }
        toast.success(`${imported} entrega(s) importada(s) da planilha`);
      } catch (err) {
        console.error(err);
        toast.error("Não foi possível ler a planilha. Use o modelo fornecido.");
      }
    };
    reader.readAsArrayBuffer(file);
  }

  return (
    <div>
      <PageHeader title="Configurações" description="Backup e importação de planilhas." />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="bg-card border-border">
          <CardHeader><CardTitle className="text-base">Backup local</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">Todos os dados ficam salvos no seu dispositivo. Exporte um backup periodicamente.</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={exportData} className="gap-2"><Download className="h-4 w-4" /> Exportar backup (JSON)</Button>
              <Button variant="outline" onClick={() => fileRef.current?.click()} className="gap-2"><Upload className="h-4 w-4" /> Importar backup (JSON)</Button>
              <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) importData(f); e.target.value = ""; }} />
            </div>

            <div className="border-t border-border pt-4 space-y-3">
              <div>
                <p className="text-sm font-medium text-foreground">Importar planilha Excel (Romaneio)</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Use o modelo de planilha com as colunas: <span className="font-mono">DIA, CLIENTE, PEDIDO, CIDADE, VEICULO, ASS EXPEDICAO, ASS ENTREGADOR</span>.
                  Cada linha vira uma nova entrega com status Pendente.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={downloadTemplate} className="gap-2"><FileDown className="h-4 w-4" /> Baixar modelo</Button>
                <Button onClick={() => xlsxRef.current?.click()} className="gap-2"><FileSpreadsheet className="h-4 w-4" /> Importar planilha (.xlsx)</Button>
                <input ref={xlsxRef} type="file" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) importExcel(f); e.target.value = ""; }} />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardHeader><CardTitle className="text-base">Sobre o Embala rapido</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground space-y-2">
            <p>Sistema operacional para controle de entregas, coletas, veículos e romaneios.</p>
            <p>Funciona 100% offline. Os dados são salvos automaticamente no seu navegador/dispositivo.</p>
            <p className="text-xs">Versão 1.0 (Equipe TI Embala rapido, todos direitos reservados)</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
