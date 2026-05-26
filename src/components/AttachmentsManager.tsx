import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Paperclip, Trash2, FileText, Image as ImageIcon, Download } from "lucide-react";
import { fileToAttachment, type Attachment } from "@/lib/store";
import { toast } from "sonner";

interface Props {
  attachments: Attachment[];
  onAdd: (a: Omit<Attachment, "id" | "createdAt">) => void;
  onRemove: (id: string) => void;
}

const KIND_LABELS: Record<Attachment["kind"], string> = {
  foto: "Foto",
  romaneio: "Romaneio",
  comprovante: "Comprovante",
  assinatura: "Assinatura",
  pdf: "PDF",
  outro: "Outro",
};

export function AttachmentsManager({ attachments, onAdd, onRemove }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const kindRef = useRef<Attachment["kind"]>("foto");

  function trigger(kind: Attachment["kind"], accept: string) {
    kindRef.current = kind;
    if (ref.current) {
      ref.current.accept = accept;
      ref.current.click();
    }
  }

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    let added = 0;
    for (const f of Array.from(files)) {
      try {
        const a = await fileToAttachment(f, kindRef.current);
        onAdd(a);
        added++;
      } catch {
        toast.error(`Falha ao anexar ${f.name}`);
      }
    }
    if (added) toast.success(`${added} anexo(s) adicionado(s)`);
  }

  function open(a: Attachment) {
    const w = window.open();
    if (!w) return;
    if (a.mime.startsWith("image/")) {
      w.document.write(`<img src="${a.dataUrl}" style="max-width:100%" />`);
    } else {
      w.location.href = a.dataUrl;
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => trigger("foto", "image/*")} className="gap-2">
          <ImageIcon className="h-4 w-4" /> Adicionar foto
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => trigger("romaneio", "image/*,application/pdf")} className="gap-2">
          <Paperclip className="h-4 w-4" /> Romaneio
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => trigger("comprovante", "image/*,application/pdf")} className="gap-2">
          <FileText className="h-4 w-4" /> Comprovante
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => trigger("assinatura", "image/*")} className="gap-2">
          <Paperclip className="h-4 w-4" /> Assinatura
        </Button>
        <input ref={ref} type="file" multiple className="hidden" onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} />
      </div>

      {attachments.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhum anexo.</p>
      ) : (
        <ul className="space-y-2">
          {attachments.map((a) => (
            <li key={a.id} className="flex items-center gap-3 rounded-md border border-border bg-muted/30 p-2">
              {a.mime.startsWith("image/") ? (
                <img src={a.dataUrl} alt={a.name} className="h-12 w-12 rounded object-cover" />
              ) : (
                <div className="h-12 w-12 rounded bg-muted flex items-center justify-center"><FileText className="h-5 w-5 text-muted-foreground" /></div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{a.name}</p>
                <p className="text-xs text-muted-foreground">{KIND_LABELS[a.kind]} · {new Date(a.createdAt).toLocaleString("pt-BR")}</p>
              </div>
              <Button type="button" size="icon" variant="ghost" onClick={() => open(a)} title="Abrir"><Download className="h-4 w-4" /></Button>
              <Button type="button" size="icon" variant="ghost" onClick={() => onRemove(a.id)} title="Remover"><Trash2 className="h-4 w-4 text-destructive" /></Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
