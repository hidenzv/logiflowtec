import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { db, useDB, type Delivery, type DeliveryStatus } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, Trash2, Copy, CheckCircle2, Search, Paperclip, ChevronLeft, ChevronRight } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { AttachmentsManager } from "@/components/AttachmentsManager";
import { toast } from "sonner";

export const Route = createFileRoute("/entregas")({
  head: () => ({ meta: [{ title: "Entregas — Embala rapido" }] }),
  component: Page,
});

const STATUSES: DeliveryStatus[] = ["Pendente", "Em rota", "Entregue", "Cancelado"];
const PAGE_SIZE = 10;

function emptyDelivery(): Omit<Delivery, "id"> {
  return { data: db.today(), cliente: "", pedido: "", cidade: "", veiculo: "", motorista: "", responsavel: "", valorEntrega: 0, valorCidade: 0, status: "Pendente", observacoes: "", attachments: [] };
}

function Page() {
  const { deliveries } = useDB();
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("Todos");
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<{ open: boolean; editing?: Delivery }>({ open: false });
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const ql = q.toLowerCase().trim();
    return deliveries.filter(d => {
      if (statusFilter !== "Todos" && d.status !== statusFilter) return false;
      if (!ql) return true;
      return [d.cliente, d.pedido, d.cidade, d.veiculo, d.motorista].some(v => v.toLowerCase().includes(ql));
    });
  }, [deliveries, q, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div>
      <PageHeader
        title="Entregas"
        description="Cadastre entregas e anexe romaneio, fotos e comprovantes."
        actions={<Button onClick={() => setModal({ open: true })} className="gap-2"><Plus className="h-4 w-4" /> Adicionar entrega</Button>}
      />

      <Card className="bg-card border-border">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row gap-3 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input value={q} onChange={e => { setQ(e.target.value); setPage(1); }} placeholder="Buscar por cliente, pedido, cidade, motorista..." className="pl-9 bg-background" />
            </div>
            <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
              <SelectTrigger className="w-full md:w-48 bg-background"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Todos">Todos os status</SelectItem>
                {STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/40">
                <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-3 px-3 font-medium">Data</th>
                  <th className="py-3 px-3 font-medium">Pedido</th>
                  <th className="py-3 px-3 font-medium">Cliente</th>
                  <th className="py-3 px-3 font-medium">Cidade</th>
                  <th className="py-3 px-3 font-medium">Motorista</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 px-3 font-medium">Anexos</th>
                  <th className="py-3 px-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map(d => (
                  <tr key={d.id} className="border-t border-border/60 hover:bg-muted/30">
                    <td className="py-3 px-3 text-muted-foreground">{d.data}</td>
                    <td className="py-3 px-3">{d.pedido}</td>
                    <td className="py-3 px-3 font-medium">{d.cliente}</td>
                    <td className="py-3 px-3">{d.cidade}</td>
                    <td className="py-3 px-3">{d.motorista}</td>
                    <td className="py-3 px-3"><StatusBadge status={d.status} /></td>
                    <td className="py-3 px-3">
                      <button onClick={() => setModal({ open: true, editing: d })} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                        <Paperclip className="h-3.5 w-3.5" />{d.attachments.length}
                      </button>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-end gap-1">
                        {d.status !== "Entregue" && (
                          <Button size="icon" variant="ghost" title="Finalizar" onClick={() => { db.updateDelivery({ ...d, status: "Entregue" }); toast.success("Entrega finalizada"); }}>
                            <CheckCircle2 className="h-4 w-4 text-success" />
                          </Button>
                        )}
                        <Button size="icon" variant="ghost" title="Duplicar" onClick={() => { db.duplicateDelivery(d.id); toast.success("Entrega duplicada"); }}>
                          <Copy className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" title="Editar" onClick={() => setModal({ open: true, editing: d })}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" title="Excluir" onClick={() => setConfirmId(d.id)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {pageItems.length === 0 && (
                  <tr><td colSpan={8} className="py-12 text-center text-muted-foreground">Nenhuma entrega encontrada.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between mt-4 text-sm text-muted-foreground">
            <span>{filtered.length} resultado(s)</span>
            <div className="flex items-center gap-2">
              <Button size="icon" variant="outline" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button>
              <span>Página {page} de {totalPages}</span>
              <Button size="icon" variant="outline" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <DeliveryModal open={modal.open} editing={modal.editing} onClose={() => setModal({ open: false })} />

      <AlertDialog open={!!confirmId} onOpenChange={(o) => !o && setConfirmId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir entrega?</AlertDialogTitle>
            <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (confirmId) { db.removeDelivery(confirmId); toast.success("Entrega excluída"); } setConfirmId(null); }}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function DeliveryModal({ open, editing, onClose }: { open: boolean; editing?: Delivery; onClose: () => void }) {
  const [form, setForm] = useState<Omit<Delivery, "id">>(emptyDelivery());
  const { deliveries } = useDB();

  // When editing, reflect latest attachments from store
  const live = editing ? deliveries.find(d => d.id === editing.id) : undefined;

  useEffect(() => {
    if (open) setForm(editing ? { ...editing } : emptyDelivery());
  }, [open, editing]);

  const set = <K extends keyof Omit<Delivery, "id">>(k: K, v: Omit<Delivery, "id">[K]) => setForm(s => ({ ...s, [k]: v }));

  function save() {
    if (!form.cliente.trim()) { toast.error("Informe o cliente"); return; }
    if (editing) { db.updateDelivery({ ...editing, ...form, attachments: live?.attachments ?? form.attachments }); toast.success("Entrega atualizada"); }
    else { db.addDelivery(form); toast.success("Entrega adicionada"); }
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar entrega" : "Nova entrega"}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Data"><Input type="date" value={form.data} onChange={e => set("data", e.target.value)} /></Field>
          <Field label="Pedido"><Input value={form.pedido} onChange={e => set("pedido", e.target.value)} placeholder="PED-1234" /></Field>
          <Field label="Cliente"><Input value={form.cliente} onChange={e => set("cliente", e.target.value)} /></Field>
          <Field label="Cidade"><Input value={form.cidade} onChange={e => set("cidade", e.target.value)} /></Field>
          <Field label="Veículo"><Input value={form.veiculo} onChange={e => set("veiculo", e.target.value)} placeholder="Placa" /></Field>
          <Field label="Motorista"><Input value={form.motorista} onChange={e => set("motorista", e.target.value)} /></Field>
          <Field label="Status">
            <Select value={form.status} onValueChange={(v) => set("status", v as DeliveryStatus)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Valor (R$)"><Input type="number" min={0} step="0.01" value={form.valorEntrega} onChange={e => set("valorEntrega", Number(e.target.value))} /></Field>
          <div className="md:col-span-2">
            <Field label="Observações"><Textarea rows={3} value={form.observacoes} onChange={e => set("observacoes", e.target.value)} /></Field>
          </div>
        </div>

        {editing && live && (
          <div className="border-t border-border pt-4 mt-2">
            <h4 className="text-sm font-medium mb-3">Anexos (romaneio, fotos, comprovantes)</h4>
            <AttachmentsManager
              attachments={live.attachments}
              onAdd={(a) => db.addDeliveryAttachment(editing.id, a)}
              onRemove={(attId) => db.removeDeliveryAttachment(editing.id, attId)}
            />
          </div>
        )}
        {!editing && (
          <p className="text-xs text-muted-foreground border-t border-border pt-4">Salve a entrega para anexar fotos, romaneios e comprovantes.</p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Fechar</Button>
          <Button onClick={save}>{editing ? "Salvar alterações" : "Adicionar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs uppercase tracking-wide text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}
