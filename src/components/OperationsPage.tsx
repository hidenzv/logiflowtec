import { useEffect, useMemo, useState, type ReactNode } from "react";
import { db, emptyAddress, useDB, type Collect, type CollectStatus, type Delivery, type DeliveryStatus } from "@/lib/store";
import { AttachmentsManager } from "@/components/AttachmentsManager";
import { PageHeader } from "@/components/PageHeader";
import { SimpleModal, ConfirmModal } from "@/components/SimpleModal";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, Copy, FileText, PackagePlus, Paperclip, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { ProofCard } from "@/components/ProofCard";
import { toast } from "sonner";

const selectCls = "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

const DELIVERY_STATUSES: DeliveryStatus[] = ["Pendente", "Agendada", "Em preparação", "Em rota", "Entregue", "Cancelada", "Não realizada"];
const COLLECT_STATUSES: CollectStatus[] = ["Pendente", "Agendada", "Em preparação", "Em rota", "Coleta realizada", "Cancelada", "Não realizada"];

type Operation =
  | { kind: "Entrega"; id: string; data: string; nome: string; pedido: string; cidade: string; veiculo: string; responsavel: string; status: string; attachments: number; raw: Delivery }
  | { kind: "Coleta"; id: string; data: string; nome: string; pedido: string; cidade: string; veiculo: string; responsavel: string; status: string; attachments: number; raw: Collect };

function emptyDelivery(): Omit<Delivery, "id"> {
  return { data: db.today(), horario: "", cliente: "", pedido: "", cidade: "", veiculo: "", motorista: "", responsavel: "", telefone: "", endereco: emptyAddress(), material: "", quantidade: "", valorEntrega: 0, valorCidade: 0, status: "Pendente", observacoes: "", attachments: [] };
}

function emptyCollect(): Omit<Collect, "id"> {
  return { data: db.today(), fornecedor: "", cliente: "", pedido: "", cidade: "", veiculo: "", motorista: "", responsavel: "", telefone: "", endereco: emptyAddress(), material: "", quantidade: "", horario: "", observacoes: "", status: "Pendente", attachments: [] };
}

export function OperationsPage() {
  const { deliveries, collects } = useDB();
  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState("Todos");
  const [statusFilter, setStatusFilter] = useState("Todos");
  const [deliveryModal, setDeliveryModal] = useState<{ open: boolean; editing?: Delivery }>({ open: false });
  const [collectModal, setCollectModal] = useState<{ open: boolean; editing?: Collect }>({ open: false });
  const [confirm, setConfirm] = useState<{ kind: "Entrega" | "Coleta"; id: string } | null>(null);
  const [proof, setProof] = useState<{ kind: "Entrega"; data: Delivery } | { kind: "Coleta"; data: Collect } | null>(null);

  const operations = useMemo<Operation[]>(() => {
    const ds: Operation[] = deliveries.map((d) => ({ kind: "Entrega", id: d.id, data: d.data, nome: d.cliente || "Entrega sem cliente", pedido: d.pedido, cidade: d.cidade, veiculo: d.veiculo, responsavel: d.motorista || d.responsavel, status: d.status, attachments: d.attachments.length, raw: d }));
    const cs: Operation[] = collects.map((c) => ({ kind: "Coleta", id: c.id, data: c.data, nome: c.fornecedor || "Coleta sem fornecedor", pedido: c.pedido || "", cidade: c.cidade, veiculo: c.veiculo, responsavel: c.responsavel, status: c.status, attachments: c.attachments.length, raw: c }));
    const ql = q.toLowerCase().trim();
    return [...ds, ...cs]
      .filter((op) => typeFilter === "Todos" || op.kind === typeFilter)
      .filter((op) => statusFilter === "Todos" || op.status === statusFilter)
      .filter((op) => !ql || [op.kind, op.nome, op.pedido, op.cidade, op.veiculo, op.responsavel, op.status].some((v) => v.toLowerCase().includes(ql)))
      .sort((a, b) => b.data.localeCompare(a.data));
  }, [deliveries, collects, q, typeFilter, statusFilter]);

  const finish = (op: Operation) => {
    if (op.kind === "Entrega") db.updateDelivery({ ...op.raw, status: "Entregue" });
    else db.updateCollect({ ...op.raw, status: "Coleta realizada" });
    toast.success(`${op.kind} finalizada`);
  };

  return (
    <div>
      <PageHeader
        title="Movimentações"
        description="Tela única para cadastrar, acompanhar e finalizar entregas e coletas, com anexos de romaneios e comprovantes."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setDeliveryModal({ open: true })} className="gap-2"><PackagePlus className="h-4 w-4" /> Nova entrega</Button>
            <Button variant="secondary" onClick={() => setCollectModal({ open: true })} className="gap-2"><Plus className="h-4 w-4" /> Nova coleta</Button>
          </div>
        }
      />

      <Card>
        <CardContent className="p-4">
          <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-[1fr_180px_180px]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar cliente, fornecedor, cidade, veículo..." className="pl-9" />
            </div>
            <select className={selectCls} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="Todos">Todos os tipos</option>
              <option value="Entrega">Entregas</option>
              <option value="Coleta">Coletas</option>
            </select>
            <select className={selectCls} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              {["Todos", "Pendente", "Agendada", "Em preparação", "Em rota", "Entregue", "Coleta realizada", "Cancelada", "Não realizada"].map((s) => <option key={s} value={s}>{s === "Todos" ? "Todos os status" : s}</option>)}
            </select>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full text-sm">
              <thead className="bg-muted/60">
                <tr className="text-left text-xs uppercase text-muted-foreground">
                  <th className="px-3 py-3 font-medium">Tipo</th><th className="px-3 py-3 font-medium">Data</th><th className="px-3 py-3 font-medium">Cliente / Fornecedor</th><th className="px-3 py-3 font-medium">Cidade</th><th className="px-3 py-3 font-medium">Veículo</th><th className="px-3 py-3 font-medium">Responsável</th><th className="px-3 py-3 font-medium">Status</th><th className="px-3 py-3 font-medium">Anexos</th><th className="px-3 py-3 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody>
                {operations.map((op) => (
                  <tr key={`${op.kind}-${op.id}`} className="border-t border-border/70 hover:bg-accent/35">
                    <td className="px-3 py-3"><span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground">{op.kind}</span></td>
                    <td className="px-3 py-3 text-muted-foreground">{op.data}</td>
                    <td className="px-3 py-3">
                      <div className="font-medium text-foreground">{op.nome}</div>
                      {op.pedido && <div className="text-xs text-muted-foreground">Pedido: <span className="font-mono font-semibold text-primary">{op.pedido}</span></div>}
                    </td>
                    <td className="px-3 py-3">{op.cidade}</td>
                    <td className="px-3 py-3">{op.veiculo}</td>
                    <td className="px-3 py-3">{op.responsavel || "—"}</td>
                    <td className="px-3 py-3"><StatusBadge status={op.status} /></td>
                    <td className="px-3 py-3"><button onClick={() => op.kind === "Entrega" ? setDeliveryModal({ open: true, editing: op.raw }) : setCollectModal({ open: true, editing: op.raw })} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><Paperclip className="h-3.5 w-3.5" />{op.attachments}</button></td>
                    <td className="px-3 py-3"><div className="flex justify-end gap-1">
                      <Button size="icon" variant="ghost" title="Visualizar comprovante" onClick={() => setProof(op.kind === "Entrega" ? { kind: "Entrega", data: op.raw } : { kind: "Coleta", data: op.raw })}><FileText className="h-4 w-4 text-primary" /></Button>
                      {op.status !== "Entregue" && op.status !== "Coleta realizada" && <Button size="icon" variant="ghost" title="Finalizar" onClick={() => finish(op)}><CheckCircle2 className="h-4 w-4 text-success" /></Button>}
                      {op.kind === "Entrega" && <Button size="icon" variant="ghost" title="Duplicar" onClick={() => { db.duplicateDelivery(op.id); toast.success("Entrega duplicada"); }}><Copy className="h-4 w-4" /></Button>}
                      <Button size="icon" variant="ghost" title="Editar" onClick={() => op.kind === "Entrega" ? setDeliveryModal({ open: true, editing: op.raw }) : setCollectModal({ open: true, editing: op.raw })}><Pencil className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" title="Excluir" onClick={() => setConfirm({ kind: op.kind, id: op.id })}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </div></td>
                  </tr>
                ))}
                {operations.length === 0 && <tr><td colSpan={9} className="py-12 text-center text-muted-foreground">Nenhum registro encontrado.</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <DeliveryModal open={deliveryModal.open} editing={deliveryModal.editing} onClose={() => setDeliveryModal({ open: false })} />
      <CollectModal open={collectModal.open} editing={collectModal.editing} onClose={() => setCollectModal({ open: false })} />
      <ConfirmModal open={!!confirm} title={`Excluir ${confirm?.kind.toLowerCase() ?? "registro"}?`} description="Esta ação não pode ser desfeita." onCancel={() => setConfirm(null)} onConfirm={() => { if (confirm?.kind === "Entrega") db.removeDelivery(confirm.id); if (confirm?.kind === "Coleta") db.removeCollect(confirm.id); toast.success("Registro excluído"); setConfirm(null); }} />
      <ProofCard open={!!proof} item={proof} onClose={() => setProof(null)} />
    </div>
  );
}

function DeliveryModal({ open, editing, onClose }: { open: boolean; editing?: Delivery; onClose: () => void }) {
  const { deliveries } = useDB();
  const live = editing ? deliveries.find((d) => d.id === editing.id) : undefined;
  const [form, setForm] = useState<Omit<Delivery, "id">>(emptyDelivery());
  useEffect(() => { if (open) setForm(editing ? { ...editing } : emptyDelivery()); }, [open, editing?.id]);
  const set = <K extends keyof Omit<Delivery, "id">>(k: K, v: Omit<Delivery, "id">[K]) => setForm((s) => ({ ...s, [k]: v }));
  const save = () => { if (!form.cliente.trim()) { toast.error("Informe o cliente"); return; } editing ? db.updateDelivery({ ...editing, ...form, attachments: live?.attachments ?? form.attachments }) : db.addDelivery(form); toast.success(editing ? "Entrega atualizada" : "Entrega adicionada"); onClose(); };
  return <OperationModal open={open} title={editing ? "Editar entrega" : "Nova entrega"} onClose={onClose} onSave={save} saveLabel={editing ? "Salvar alterações" : "Adicionar"}>{/* fields */}<div className="grid grid-cols-1 gap-4 md:grid-cols-2"><Field label="Data"><Input type="date" value={form.data} onChange={(e) => set("data", e.target.value)} /></Field><Field label="Pedido"><Input value={form.pedido} onChange={(e) => set("pedido", e.target.value)} placeholder="PED-1234" /></Field><Field label="Cliente"><Input value={form.cliente} onChange={(e) => set("cliente", e.target.value)} /></Field><Field label="Cidade"><Input value={form.cidade} onChange={(e) => set("cidade", e.target.value)} /></Field><Field label="Veículo"><Input value={form.veiculo} onChange={(e) => set("veiculo", e.target.value)} /></Field><Field label="Motorista"><Input value={form.motorista} onChange={(e) => set("motorista", e.target.value)} /></Field><Field label="Status"><select className={selectCls} value={form.status} onChange={(e) => set("status", e.target.value as DeliveryStatus)}>{DELIVERY_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select></Field><Field label="Valor (R$)"><Input type="number" min={0} step="0.01" value={form.valorEntrega} onChange={(e) => set("valorEntrega", Number(e.target.value))} /></Field><div className="md:col-span-2"><Field label="Observações"><Textarea rows={3} value={form.observacoes} onChange={(e) => set("observacoes", e.target.value)} /></Field></div></div>{editing && live ? <AttachmentsBlock><AttachmentsManager attachments={live.attachments} onAdd={(a) => db.addDeliveryAttachment(editing.id, a)} onRemove={(id) => db.removeDeliveryAttachment(editing.id, id)} /></AttachmentsBlock> : <SaveHint />}</OperationModal>;
}

function CollectModal({ open, editing, onClose }: { open: boolean; editing?: Collect; onClose: () => void }) {
  const { collects } = useDB();
  const live = editing ? collects.find((c) => c.id === editing.id) : undefined;
  const [form, setForm] = useState<Omit<Collect, "id">>(emptyCollect());
  useEffect(() => { if (open) setForm(editing ? { ...editing } : emptyCollect()); }, [open, editing?.id]);
  const set = <K extends keyof Omit<Collect, "id">>(k: K, v: Omit<Collect, "id">[K]) => setForm((s) => ({ ...s, [k]: v }));
  const save = () => { if (!form.fornecedor.trim()) { toast.error("Informe o fornecedor"); return; } editing ? db.updateCollect({ ...editing, ...form, attachments: live?.attachments ?? form.attachments }) : db.addCollect(form); toast.success(editing ? "Coleta atualizada" : "Coleta adicionada"); onClose(); };
  return <OperationModal open={open} title={editing ? "Editar coleta" : "Nova coleta"} onClose={onClose} onSave={save} saveLabel={editing ? "Salvar alterações" : "Adicionar"}><div className="grid grid-cols-1 gap-4 md:grid-cols-2"><Field label="Data"><Input type="date" value={form.data} onChange={(e) => set("data", e.target.value)} /></Field><Field label="Horário"><Input type="time" value={form.horario} onChange={(e) => set("horario", e.target.value)} /></Field><Field label="Fornecedor"><Input value={form.fornecedor} onChange={(e) => set("fornecedor", e.target.value)} /></Field><Field label="Pedido"><Input value={form.pedido} onChange={(e) => set("pedido", e.target.value)} placeholder="COL-2001" /></Field><Field label="Cidade"><Input value={form.cidade} onChange={(e) => set("cidade", e.target.value)} /></Field><Field label="Veículo"><Input value={form.veiculo} onChange={(e) => set("veiculo", e.target.value)} /></Field><Field label="Responsável"><Input value={form.responsavel} onChange={(e) => set("responsavel", e.target.value)} /></Field><Field label="Status"><select className={selectCls} value={form.status} onChange={(e) => set("status", e.target.value as CollectStatus)}>{COLLECT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select></Field><div className="md:col-span-2"><Field label="Observações"><Textarea rows={3} value={form.observacoes} onChange={(e) => set("observacoes", e.target.value)} /></Field></div></div>{editing && live ? <AttachmentsBlock><AttachmentsManager attachments={live.attachments} onAdd={(a) => db.addCollectAttachment(editing.id, a)} onRemove={(id) => db.removeCollectAttachment(editing.id, id)} /></AttachmentsBlock> : <SaveHint />}</OperationModal>;
}

function OperationModal({ open, title, children, saveLabel, onClose, onSave }: { open: boolean; title: string; children: ReactNode; saveLabel: string; onClose: () => void; onSave: () => void }) {
  return <SimpleModal open={open} title={title} onClose={onClose} footer={<><Button variant="outline" onClick={onClose}>Fechar</Button><Button onClick={onSave}>{saveLabel}</Button></>}>{children}</SimpleModal>;
}

function Field({ label, children }: { label: string; children: ReactNode }) { return <div className="space-y-1.5"><Label className="text-xs uppercase text-muted-foreground">{label}</Label>{children}</div>; }
function AttachmentsBlock({ children }: { children: ReactNode }) { return <div className="mt-4 border-t border-border pt-4"><h4 className="mb-3 text-sm font-medium">Anexos (romaneio, fotos e comprovantes)</h4>{children}</div>; }
function SaveHint() { return <p className="mt-4 border-t border-border pt-4 text-xs text-muted-foreground">Salve o registro para anexar fotos, romaneios e comprovantes.</p>; }
