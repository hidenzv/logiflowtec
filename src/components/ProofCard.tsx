import { useState } from "react";
import { SimpleModal } from "@/components/SimpleModal";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/StatusBadge";
import { useBranding, useLogo } from "@/lib/branding";
import { getAttachmentDataUrl, getAttachmentUrl, useAttachmentUrl, type Attachment, type Collect, type Delivery } from "@/lib/store";
import { Download, FileSpreadsheet, FileText, Printer, Share2, Copy, X } from "lucide-react";
import { toast } from "sonner";

type Kind = "Entrega" | "Coleta";
type Item = { kind: "Entrega"; data: Delivery } | { kind: "Coleta"; data: Collect };

interface Props {
  open: boolean;
  item: Item | null;
  onClose: () => void;
}

function brl(n: number) { return (n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }
function fmtDate(iso: string) { if (!iso) return "—"; const [y, m, d] = iso.split("-"); return `${d}/${m}/${y}`; }
function fmtDateTime(iso: string) { if (!iso) return "—"; try { return new Date(iso).toLocaleString("pt-BR"); } catch { return iso; } }

let jspdfPromise: Promise<{ jsPDF: any }> | null = null;
function loadJsPdf() {
  jspdfPromise ??= import("jspdf").then((j) => ({ jsPDF: j.jsPDF }));
  return jspdfPromise;
}

export function ProofCard({ open, item, onClose }: Props) {
  if (!item) return null;
  return <ProofCardInner open={open} item={item} onClose={onClose} />;
}

function ProofCardInner({ open, item, onClose }: { open: boolean; item: Item; onClose: () => void }) {
  const logo = useLogo();
  const brand = useBranding();
  const [lightbox, setLightbox] = useState<Attachment | null>(null);
  const lightboxUrl = useAttachmentUrl(lightbox?.id);
  const [busy, setBusy] = useState<string | null>(null);

  const info = buildInfo(item);
  const attachments = item.data.attachments;
  const photos = attachments.filter((a) => a.mime.startsWith("image/"));
  const files = attachments.filter((a) => !a.mime.startsWith("image/"));
  const nameLabel = item.kind === "Entrega" ? item.data.cliente : item.data.fornecedor;
  const title = item.kind === "Entrega" ? "Comprovante de Entrega" : "Comprovante de Coleta";

  async function exportPdf() {
    setBusy("pdf");
    try {
      const { jsPDF } = await loadJsPdf();
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const W = doc.internal.pageSize.getWidth();
      const M = 40;
      let y = M;

      // Header band
      doc.setFillColor(255, 176, 0);
      doc.rect(0, 0, W, 80, "F");
      try { doc.addImage(logo, "PNG", M, 18, 44, 44); } catch { /* ignore */ }
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold"); doc.setFontSize(18);
      doc.text(title, M + 56, 36);
      doc.setFont("helvetica", "normal"); doc.setFontSize(10);
      doc.text(brand.name, M + 56, 50);
      doc.text(`Emitido em ${new Date().toLocaleString("pt-BR")}`, M + 56, 63);
      y = 110;

      // Info sections
      doc.setTextColor(20, 20, 20);
      const drawSection = (heading: string, rows: [string, string][]) => {
        ensure(50 + rows.length * 18);
        doc.setFont("helvetica", "bold"); doc.setFontSize(11);
        doc.setFillColor(255, 247, 230);
        doc.rect(M, y, W - M * 2, 22, "F");
        doc.setTextColor(180, 95, 0);
        doc.text(heading, M + 10, y + 15);
        y += 28;
        doc.setTextColor(20, 20, 20); doc.setFontSize(10);
        rows.forEach(([k, v]) => {
          ensure(18);
          doc.setFont("helvetica", "bold"); doc.text(`${k}:`, M + 10, y);
          doc.setFont("helvetica", "normal");
          const wrapped = doc.splitTextToSize(v || "—", W - M * 2 - 140);
          doc.text(wrapped, M + 140, y);
          y += Math.max(16, wrapped.length * 14);
        });
        y += 6;
      };

      const ensure = (h: number) => {
        if (y + h > doc.internal.pageSize.getHeight() - M) { doc.addPage(); y = M; }
      };

      drawSection("Dados Gerais", info.gerais);
      if (info.comprovante.length) drawSection("Comprovante", info.comprovante);
      if (info.observacoes) {
        ensure(60);
        doc.setFont("helvetica", "bold"); doc.setFontSize(11);
        doc.setFillColor(255, 247, 230);
        doc.rect(M, y, W - M * 2, 22, "F");
        doc.setTextColor(180, 95, 0);
        doc.text("Observações", M + 10, y + 15);
        y += 28;
        doc.setTextColor(20, 20, 20); doc.setFont("helvetica", "normal"); doc.setFontSize(10);
        const lines = doc.splitTextToSize(info.observacoes, W - M * 2 - 20);
        ensure(lines.length * 14 + 10);
        doc.text(lines, M + 10, y);
        y += lines.length * 14 + 8;
      }

      // Photos grid
      if (photos.length) {
        ensure(40);
        doc.setFont("helvetica", "bold"); doc.setFontSize(11);
        doc.setFillColor(255, 247, 230);
        doc.rect(M, y, W - M * 2, 22, "F");
        doc.setTextColor(180, 95, 0);
        doc.text(`Anexos (${photos.length} foto${photos.length > 1 ? "s" : ""})`, M + 10, y + 15);
        y += 30;
        doc.setTextColor(20, 20, 20); doc.setFont("helvetica", "normal"); doc.setFontSize(9);
        const cols = 2;
        const gap = 10;
        const cellW = (W - M * 2 - gap * (cols - 1)) / cols;
        const cellH = 170;
        for (let i = 0; i < photos.length; i++) {
          const col = i % cols;
          if (col === 0) ensure(cellH + 20);
          const x = M + col * (cellW + gap);
          try {
            const dataUrl = await getAttachmentDataUrl(photos[i].id);
            if (dataUrl) doc.addImage(dataUrl, "JPEG", x, y, cellW, cellH - 20, undefined, "FAST");
          } catch { /* ignore */ }
          doc.text(photos[i].name.slice(0, 60), x, y + cellH - 5);
          if (col === cols - 1 || i === photos.length - 1) y += cellH + 10;
        }
      }

      if (files.length) {
        ensure(40 + files.length * 16);
        doc.setFont("helvetica", "bold"); doc.setFontSize(11);
        doc.setFillColor(255, 247, 230);
        doc.rect(M, y, W - M * 2, 22, "F");
        doc.setTextColor(180, 95, 0);
        doc.text("Outros arquivos", M + 10, y + 15);
        y += 28;
        doc.setTextColor(20, 20, 20); doc.setFont("helvetica", "normal"); doc.setFontSize(10);
        files.forEach((f) => { doc.text(`• ${f.name}`, M + 10, y); y += 14; });
      }

      doc.save(`Comprovante-${nameLabel || "registro"}-${item.data.pedido || item.data.id.slice(0, 6)}.pdf`);
      toast.success("PDF gerado");
    } catch (e: any) {
      toast.error("Falha ao gerar PDF: " + (e?.message || e));
    } finally { setBusy(null); }
  }

  async function printCard() {
    const node = document.getElementById("proof-card-print");
    if (!node) return;
    // Make sure every photo is loaded (lazy) before printing.
    await Promise.all(photos.map((p) => getAttachmentUrl(p.id)));
    await new Promise((r) => setTimeout(r, 100));
    const w = window.open("", "_blank", "width=900,height=900");
    if (!w) { toast.error("Pop-up bloqueado"); return; }
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>
      <style>
        body{font-family:system-ui,Arial,sans-serif;color:#222;margin:0;padding:24px;background:#fff}
        .head{background:#ffb000;color:#fff;padding:18px 20px;border-radius:10px;display:flex;align-items:center;gap:14px;margin-bottom:18px}
        .head img{width:46px;height:46px;border-radius:8px;background:#fff;padding:4px;object-fit:contain}
        h1{margin:0;font-size:20px}
        h2{font-size:13px;text-transform:uppercase;background:#fff7e6;color:#b85f00;padding:6px 10px;border-radius:6px;margin:18px 0 8px}
        .row{display:grid;grid-template-columns:160px 1fr;gap:6px;padding:4px 0;font-size:13px;border-bottom:1px dashed #eee}
        .row b{color:#555}
        .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
        .grid img{width:100%;border-radius:8px;border:1px solid #eee}
        .obs{background:#fafafa;border-left:4px solid #ffb000;padding:10px 12px;border-radius:6px;font-size:13px;white-space:pre-wrap}
        @media print{.no-print{display:none}}
      </style></head><body>${node.innerHTML}<p style="font-size:11px;color:#888;margin-top:16px">${brand.documentName}</p></body></html>`);
    w.document.close();
    w.onload = () => setTimeout(() => w.print(), 250);
  }

  async function share() {
    const text = `${title}\n${info.gerais.map(([k, v]) => `${k}: ${v}`).join("\n")}`;
    if (navigator.share) {
      try { await navigator.share({ title, text }); return; } catch { /* canceled */ }
    }
    try { await navigator.clipboard.writeText(text); toast.success("Resumo copiado"); } catch { toast.error("Não foi possível compartilhar"); }
  }

  async function copyLink() {
    const text = `${title} — Pedido ${item.data.pedido || item.data.id} — ${nameLabel}`;
    try { await navigator.clipboard.writeText(text); toast.success("Referência copiada"); } catch { toast.error("Falha ao copiar"); }
  }

  function exportXlsx() {
    setBusy("xlsx");
    import("xlsx-js-style").then((XLSX) => {
      const wb = XLSX.utils.book_new();
      const rows: any[][] = [];
      rows.push([title]);
      rows.push([]);
      rows.push(["Seção", "Campo", "Valor"]);
      info.gerais.forEach(([k, v]) => rows.push(["Dados Gerais", k, v]));
      info.comprovante.forEach(([k, v]) => rows.push(["Comprovante", k, v]));
      if (info.observacoes) rows.push(["Observações", "", info.observacoes]);
      attachments.forEach((a) => rows.push(["Anexo", a.kind, a.name]));
      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws["!cols"] = [{ wch: 16 }, { wch: 24 }, { wch: 60 }];
      ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }];
      const titleCell = ws["A1"]; if (titleCell) titleCell.s = { font: { bold: true, sz: 14, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "FFB000" } }, alignment: { horizontal: "center" } };
      ["A3","B3","C3"].forEach((c) => { if (ws[c]) ws[c].s = { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "B85F00" } } }; });
      XLSX.utils.book_append_sheet(wb, ws, "Comprovante");
      XLSX.writeFile(wb, `Comprovante-${item.data.pedido || item.data.id.slice(0, 6)}.xlsx`);
      toast.success("Excel gerado");
    }).catch((e) => toast.error("Falha Excel: " + e.message)).finally(() => setBusy(null));
  }

  return (
    <>
      <SimpleModal open={open} title={title} onClose={onClose} maxWidth="max-w-3xl"
        footer={
          <div className="flex flex-wrap gap-2 w-full sm:justify-end">
            <Button variant="outline" size="sm" disabled={!!busy} onClick={copyLink}><Copy className="h-4 w-4" /> Copiar</Button>
            <Button variant="outline" size="sm" disabled={!!busy} onClick={share}><Share2 className="h-4 w-4" /> Compartilhar</Button>
            <Button variant="outline" size="sm" disabled={!!busy} onClick={printCard}><Printer className="h-4 w-4" /> Imprimir</Button>
            <Button variant="secondary" size="sm" disabled={busy === "xlsx"} onClick={exportXlsx}><FileSpreadsheet className="h-4 w-4" /> Excel</Button>
            <Button size="sm" disabled={busy === "pdf"} onClick={exportPdf}><FileText className="h-4 w-4" /> {busy === "pdf" ? "Gerando..." : "Baixar PDF"}</Button>
          </div>
        }
      >
        <div id="proof-card-print">
          <div className="head flex items-center gap-3 rounded-lg p-4 mb-4" style={{ background: "linear-gradient(90deg,#ffb000,#ff8a00)", color: "#fff" }}>
            <img src={logo} alt="logo" className="h-12 w-12 rounded bg-white p-1 object-contain" />
            <div className="flex-1">
              <h1 className="text-lg font-bold leading-tight">{title}</h1>
              <p className="text-xs opacity-90">Pedido {item.data.pedido || "—"} · {fmtDate(item.data.data)}</p>
            </div>
            <div className="hidden sm:block"><StatusBadge status={item.data.status} /></div>
          </div>

          <h2 className="text-xs font-semibold uppercase tracking-wide text-primary bg-primary/10 px-3 py-1.5 rounded mt-1">Dados Gerais</h2>
          <dl className="mt-2 mb-4">
            {info.gerais.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[140px_1fr] gap-2 py-1.5 text-sm border-b border-dashed border-border/70">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-medium break-words">{v || "—"}</dd>
              </div>
            ))}
          </dl>

          {info.comprovante.length > 0 && (
            <>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-primary bg-primary/10 px-3 py-1.5 rounded">Comprovante</h2>
              <dl className="mt-2 mb-4">
                {info.comprovante.map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[140px_1fr] gap-2 py-1.5 text-sm border-b border-dashed border-border/70">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="font-medium break-words">{v || "—"}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}

          {info.observacoes && (
            <>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-primary bg-primary/10 px-3 py-1.5 rounded">Observações</h2>
              <p className="obs mt-2 mb-4 rounded border-l-4 border-primary bg-muted/40 px-3 py-2 text-sm whitespace-pre-wrap">{info.observacoes}</p>
            </>
          )}

          {photos.length > 0 && (
            <>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-primary bg-primary/10 px-3 py-1.5 rounded">Fotos ({photos.length})</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-2 mb-4">
                {photos.map((p) => <PhotoTile key={p.id} a={p} onOpen={() => setLightbox(p)} />)}
              </div>
            </>
          )}

          {files.length > 0 && (
            <>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-primary bg-primary/10 px-3 py-1.5 rounded">Outros arquivos ({files.length})</h2>
              <ul className="mt-2 mb-2 space-y-1.5 text-sm">
                {files.map((f) => <FileRow key={f.id} a={f} />)}
              </ul>
            </>
          )}
        </div>
      </SimpleModal>

      {lightbox && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4" onClick={() => setLightbox(null)}>
          <button onClick={() => setLightbox(null)} className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"><X className="h-5 w-5" /></button>
          {lightboxUrl ? <img src={lightboxUrl} alt={lightbox.name} className="max-h-full max-w-full rounded-lg shadow-2xl" /> : <span className="text-white text-sm">Carregando...</span>}
        </div>
      )}
    </>
  );
}

function PhotoTile({ a, onOpen }: { a: Attachment; onOpen: () => void }) {
  const url = useAttachmentUrl(a.id);
  return (
    <button type="button" onClick={onOpen} className="group relative overflow-hidden rounded-lg border border-border bg-muted/30">
      {url ? <img src={url} alt={a.name} loading="lazy" className="h-32 w-full object-cover transition group-hover:scale-105" /> : <div className="h-32 w-full animate-pulse bg-muted" />}
      <span className="absolute bottom-0 left-0 right-0 truncate bg-black/60 px-2 py-1 text-[10px] text-white">{a.name}</span>
    </button>
  );
}

function FileRow({ a }: { a: Attachment }) {
  const url = useAttachmentUrl(a.id);
  return (
    <li className="flex items-center justify-between rounded border border-border bg-muted/30 px-3 py-2">
      <span className="truncate">{a.name}</span>
      {url ? <a href={url} download={a.name} className="inline-flex items-center gap-1 text-xs text-primary hover:underline"><Download className="h-3 w-3" /> Baixar</a> : <span className="text-xs text-muted-foreground">Carregando...</span>}
    </li>
  );
}

function buildInfo(item: Item): { gerais: [string, string][]; comprovante: [string, string][]; observacoes: string } {
  if (item.kind === "Entrega") {
    const d = item.data;
    const finalizedAt = d.status === "Entregue"
      ? (d.attachments[0]?.createdAt ? fmtDateTime(d.attachments[0].createdAt) : "—")
      : "Em andamento";
    const sig = d.attachments.find((a) => a.kind === "assinatura");
    return {
      gerais: [
        ["Pedido", d.pedido],
        ["Cliente", d.cliente],
        ["Cidade", d.cidade],
        ["Endereço", (d as any).endereco || "—"],
        ["Data da entrega", fmtDate(d.data)],
        ["Finalização", finalizedAt],
        ["Motorista", d.motorista],
        ["Veículo", d.veiculo],
        ["Status", d.status],
        ["Valor", brl(d.valorEntrega + d.valorCidade)],
      ],
      comprovante: [
        ["Recebido por", d.responsavel || "—"],
        ["Assinatura", sig ? "Anexada" : "Não anexada"],
        ["Data/hora", sig ? fmtDateTime(sig.createdAt) : "—"],
      ],
      observacoes: d.observacoes || "",
    };
  }
  const c = item.data;
  return {
    gerais: [
      ["Pedido", c.pedido || "—"],
      ["Fornecedor", c.fornecedor],
      ["Cidade", c.cidade],
      ["Data", fmtDate(c.data)],
      ["Horário", c.horario || "—"],
      ["Responsável", c.responsavel || "—"],
      ["Veículo", c.veiculo],
      ["Status", c.status],
    ],
    comprovante: [],
    observacoes: c.observacoes || "",
  };
}

export type ProofCardKind = Kind;
