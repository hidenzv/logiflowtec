import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { db, useDB, type Collect, type CollectStatus } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, Trash2, Search, Paperclip } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { AttachmentsManager } from "@/components/AttachmentsManager";
import { toast } from "sonner";

export const Route = createFileRoute("/coletas")({
  head: () => ({ meta: [{ title: "Coletas — Embala rapido" }] }),
  component: Page,
});

const STATUSES: CollectStatus[] = ["Pendente", "Em rota", "Coletado", "Cancelado"];

function empty(): Omit<Collect, "id"> {
  return { data: db.today(), fornecedor: "", cidade: "", veiculo: "", responsavel: "", horario: "", observacoes: "", status: "Pendente", attachments: [] };
}

function Page() {
  const { collects } = useDB();
  const [q, setQ] = useState("");
  const [modal, setModal] = useState<{ open: boolean; editing?: Collect }>({ open: false });
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const ql = q.toLowerCase().trim();
    if (!ql) return collects;
    return collects.filter(c => [c.fornecedor, c.cidade, c.veiculo, c.responsavel].some(v => v.toLowerCase().includes(ql)));
  }, [collects, q]);

  return (
    <div>
      <PageHeader
        title="Coletas"
        description="Coletas a realizar com anexos de romaneio e fotos."
        actions={<Button onClick={() => setModal({ open: true })} className="gap-2"><Plus className="h-4 w-4" /> Adicionar coleta</Button>}
      />

      <Card className="bg-card border-border">
        <CardContent className="p-4">
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar fornecedor, cidade, veículo..." className="pl-9 bg-background" />
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/40">
                <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-3 px-3 font-medium">Data</th>
                  <th className="py-3 px-3 font-medium">Fornecedor</th>
                  <th className="py-3 px-3 font-medium">Cidade</th>
                  <th className="py-3 px-3 font-medium">Veículo</th>
                  <th className="py-3 px-3 font-medium">Responsável</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 px-3 font-medium">Anexos</th>
                  <th className="py-3 px-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(c => (
                  <tr key={c.id} className="border-t border-border/60 hover:bg-muted/30">
                    <td className="py-3 px-3 text-muted-foreground">{c.data}</td>
                    <td className="py-3 px-3 font-medium">{c.fornecedor}</td>
                    <td className="py-3 px-3">{c.cidade}</td>
                    <td className="py-3 px-3">{c.veiculo}</td>
                    <td className="py-3 px-3">{c.responsavel}</td>
                    <td className="py-3 px-3"><StatusBadge status={c.status} /></td>
                    <td className="py-3 px-3">
                      <button onClick={() => setModal({ open: true, editing: c })} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                        <Paperclip className="h-3.5 w-3.5" />{c.attachments.length}
                      </button>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" onClick={() => setModal({ open: true, editing: c })}><Pencil className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => setConfirmId(c.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && <tr><td colSpan={8} className="py-12 text-center text-muted-foreground">Nenhuma coleta cadastrada.</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <CollectModal open={modal.open} editing={modal.editing} onClose={() => setModal({ open: false })} />
      <AlertDialog open={!!confirmId} onOpenChange={(o) => !o && setConfirmId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Excluir coleta?</AlertDialogTitle><AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (confirmId) { db.removeCollect(confirmId); toast.success("Coleta excluída"); } setConfirmId(null); }}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function CollectModal({ open, editing, onClose }: { open: boolean; editing?: Collect; onClose: () => void }) {
  const [form, setForm] = useState<Omit<Collect, "id">>(empty());
  const { collects } = useDB();
  const live = editing ? collects.find(c => c.id === editing.id) : undefined;

  useEffect(() => { if (open) setForm(editing ? { ...editing } : empty()); }, [open, editing]);
  const set = <K extends keyof Omit<Collect, "id">>(k: K, v: Omit<Collect, "id">[K]) => setForm(s => ({ ...s, [k]: v }));

  function save() {
    if (!form.fornecedor.trim()) { toast.error("Informe o fornecedor"); return; }
    if (editing) { db.updateCollect({ ...editing, ...form, attachments: live?.attachments ?? form.attachments }); toast.success("Coleta atualizada"); }
    else { db.addCollect(form); toast.success("Coleta adicionada"); }
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{editing ? "Editar coleta" : "Nova coleta"}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <F label="Data"><Input type="date" value={form.data} onChange={e => set("data", e.target.value)} /></F>
          <F label="Horário"><Input type="time" value={form.horario} onChange={e => set("horario", e.target.value)} /></F>
          <F label="Fornecedor"><Input value={form.fornecedor} onChange={e => set("fornecedor", e.target.value)} /></F>
          <F label="Cidade"><Input value={form.cidade} onChange={e => set("cidade", e.target.value)} /></F>
          <F label="Veículo"><Input value={form.veiculo} onChange={e => set("veiculo", e.target.value)} /></F>
          <F label="Responsável"><Input value={form.responsavel} onChange={e => set("responsavel", e.target.value)} /></F>
          <F label="Status">
            <Select value={form.status} onValueChange={(v) => set("status", v as CollectStatus)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </F>
          <div className="md:col-span-2"><F label="Observações"><Textarea rows={3} value={form.observacoes} onChange={e => set("observacoes", e.target.value)} /></F></div>
        </div>

        {editing && live && (
          <div className="border-t border-border pt-4 mt-2">
            <h4 className="text-sm font-medium mb-3">Anexos (romaneio, fotos)</h4>
            <AttachmentsManager
              attachments={live.attachments}
              onAdd={(a) => db.addCollectAttachment(editing.id, a)}
              onRemove={(attId) => db.removeCollectAttachment(editing.id, attId)}
            />
          </div>
        )}
        {!editing && (
          <p className="text-xs text-muted-foreground border-t border-border pt-4">Salve a coleta para anexar fotos e romaneios.</p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Fechar</Button>
          <Button onClick={save}>{editing ? "Salvar" : "Adicionar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function F({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-xs uppercase tracking-wide text-muted-foreground">{label}</Label>{children}</div>;
}
