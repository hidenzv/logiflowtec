import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { db, useDB, type Vehicle, type VehicleStatus } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, Trash2, Search } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { toast } from "sonner";

export const Route = createFileRoute("/veiculos")({
  head: () => ({ meta: [{ title: "Veículos — Embala rapido" }] }),
  component: Page,
});

const TIPOS: Vehicle["tipo"][] = ["Caminhão", "Van", "Utilitário", "Moto", "Carro"];
const STATUSES: VehicleStatus[] = ["Disponível", "Em rota", "Manutenção", "Inativo"];

function empty(): Omit<Vehicle, "id"> {
  return { placa: "", modelo: "", tipo: "Utilitário", motorista: "", status: "Disponível", observacoes: "" };
}

function Page() {
  const { vehicles } = useDB();
  const [q, setQ] = useState("");
  const [modal, setModal] = useState<{ open: boolean; editing?: Vehicle }>({ open: false });
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const ql = q.toLowerCase().trim();
    if (!ql) return vehicles;
    return vehicles.filter(v => [v.placa, v.modelo, v.motorista, v.tipo].some(x => x.toLowerCase().includes(ql)));
  }, [vehicles, q]);

  return (
    <div>
      <PageHeader
        title="Veículos"
        description="Cadastro de frota: caminhões, vans, utilitários, motos e carros."
        actions={<Button onClick={() => setModal({ open: true })} className="gap-2"><Plus className="h-4 w-4" /> Adicionar veículo</Button>}
      />

      <Card className="bg-card border-border">
        <CardContent className="p-4">
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar placa, modelo, motorista..." className="pl-9 bg-background" />
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/40">
                <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-3 px-3 font-medium">Placa</th>
                  <th className="py-3 px-3 font-medium">Modelo</th>
                  <th className="py-3 px-3 font-medium">Tipo</th>
                  <th className="py-3 px-3 font-medium">Motorista</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 px-3 font-medium">Observações</th>
                  <th className="py-3 px-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(v => (
                  <tr key={v.id} className="border-t border-border/60 hover:bg-muted/30 transition-colors">
                    <td className="py-3 px-3 font-medium">{v.placa}</td>
                    <td className="py-3 px-3">{v.modelo}</td>
                    <td className="py-3 px-3 text-muted-foreground">{v.tipo}</td>
                    <td className="py-3 px-3">{v.motorista}</td>
                    <td className="py-3 px-3"><StatusBadge status={v.status} /></td>
                    <td className="py-3 px-3 text-muted-foreground truncate max-w-xs">{v.observacoes}</td>
                    <td className="py-3 px-3">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" onClick={() => setModal({ open: true, editing: v })}><Pencil className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => setConfirmId(v.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && <tr><td colSpan={7} className="py-12 text-center text-muted-foreground">Nenhum veículo cadastrado.</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <VehicleModal open={modal.open} editing={modal.editing} onClose={() => setModal({ open: false })} />
      <AlertDialog open={!!confirmId} onOpenChange={(o) => !o && setConfirmId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Excluir veículo?</AlertDialogTitle><AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (confirmId) { db.removeVehicle(confirmId); toast.success("Veículo excluído"); } setConfirmId(null); }}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function VehicleModal({ open, editing, onClose }: { open: boolean; editing?: Vehicle; onClose: () => void }) {
  const [form, setForm] = useState<Omit<Vehicle, "id">>(empty());
  useEffect(() => { if (open) setForm(editing ? { ...editing } : empty()); }, [open, editing]);
  const set = <K extends keyof Omit<Vehicle, "id">>(k: K, v: Omit<Vehicle, "id">[K]) => setForm(s => ({ ...s, [k]: v }));

  function save() {
    if (!form.placa.trim()) { toast.error("Informe a placa"); return; }
    if (editing) { db.updateVehicle({ ...editing, ...form }); toast.success("Veículo atualizado"); }
    else { db.addVehicle(form); toast.success("Veículo adicionado"); }
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>{editing ? "Editar veículo" : "Novo veículo"}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <F label="Placa"><Input value={form.placa} onChange={e => set("placa", e.target.value.toUpperCase())} /></F>
          <F label="Modelo"><Input value={form.modelo} onChange={e => set("modelo", e.target.value)} /></F>
          <F label="Tipo">
            <Select value={form.tipo} onValueChange={(v) => set("tipo", v as Vehicle["tipo"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{TIPOS.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
          </F>
          <F label="Status">
            <Select value={form.status} onValueChange={(v) => set("status", v as VehicleStatus)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </F>
          <div className="md:col-span-2"><F label="Motorista"><Input value={form.motorista} onChange={e => set("motorista", e.target.value)} /></F></div>
          <div className="md:col-span-2"><F label="Observações"><Textarea rows={3} value={form.observacoes} onChange={e => set("observacoes", e.target.value)} /></F></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={save}>{editing ? "Salvar" : "Adicionar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function F({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-xs uppercase tracking-wide text-muted-foreground">{label}</Label>{children}</div>;
}
