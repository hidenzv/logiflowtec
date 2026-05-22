import { createFileRoute } from "@tanstack/react-router";
import { db } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Upload, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useRef } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/configuracoes")({
  head: () => ({ meta: [{ title: "Configurações — Embala rapido" }] }),
  component: Page,
});

function Page() {
  const fileRef = useRef<HTMLInputElement>(null);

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

  return (
    <div>
      <PageHeader title="Configurações" description="Backup, dados e preferências." />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="bg-card border-border">
          <CardHeader><CardTitle className="text-base">Backup local</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">Todos os dados ficam salvos no seu dispositivo. Exporte um backup periodicamente.</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={exportData} className="gap-2"><Download className="h-4 w-4" /> Exportar backup</Button>
              <Button variant="outline" onClick={() => fileRef.current?.click()} className="gap-2"><Upload className="h-4 w-4" /> Importar backup</Button>
              <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) importData(f); e.target.value = ""; }} />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardHeader><CardTitle className="text-base">Dados</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">Restaure dados de exemplo ou limpe tudo. Estas ações não podem ser desfeitas.</p>
            <div className="flex flex-wrap gap-2">
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" className="gap-2"><RotateCcw className="h-4 w-4" /> Restaurar dados de exemplo</Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader><AlertDialogTitle>Restaurar dados de exemplo?</AlertDialogTitle><AlertDialogDescription>Os dados atuais serão substituídos.</AlertDialogDescription></AlertDialogHeader>
                  <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={() => { db.resetAll(); toast.success("Dados restaurados"); }}>Confirmar</AlertDialogAction></AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>

              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" className="gap-2"><Trash2 className="h-4 w-4" /> Limpar tudo</Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader><AlertDialogTitle>Limpar todos os dados?</AlertDialogTitle><AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription></AlertDialogHeader>
                  <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={() => { db.clearAll(); toast.success("Dados removidos"); }}>Limpar</AlertDialogAction></AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border lg:col-span-2">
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
