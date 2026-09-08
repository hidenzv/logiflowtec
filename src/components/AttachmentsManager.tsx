import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Paperclip, Trash2, FileText, Image as ImageIcon, Download, Loader2 } from "lucide-react";
import { fileToAttachment, getAttachmentUrl, useAttachmentUrl, type Attachment, type NewAttachment } from "@/lib/store";
import { toast } from "sonner";

interface Props {
  attachments: Attachment[];
  onAdd: (a: NewAttachment) => void | Promise<void>;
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

function fmtSize(n?: number) {
  if (!n) return "";
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function AttachmentsManager({ attachments, onAdd, onRemove }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const kindRef = useRef<Attachment["kind"]>("foto");
  const [busy, setBusy] = useState(false);

  function trigger(kind: Attachment["kind"], accept: string) {
    kindRef.current = kind;
    if (ref.current) {
      ref.current.accept = accept;
      ref.current.click();
    }
  }

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    let added = 0;
    for (const f of Array.from(files)) {
      try {
        const a = await fileToAttachment(f, kindRef.current);
        await onAdd(a);
        added++;
      } catch {
        toast.error(`Falha ao anexar ${f.name}`);
      }
    }
    setBusy(false);
    if (added) toast.success(`${added} anexo(s) adicionado(s)`);
  }

  async function open(a: Attachment) {
    const url = await getAttachmentUrl(a.id);
    if (!url) { toast.error("Arquivo não encontrado no dispositivo"); return; }
    const w = window.open(url, "_blank");
    if (!w) toast.error("Pop-up bloqueado");
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => trigger("foto", "image/*")} className="gap-2">
          <ImageIcon className="h-4 w-4" /> Adicionar foto
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => trigger("romaneio", "image/*,application/pdf")} className="gap-2">
          <Paperclip className="h-4 w-4" /> Romaneio
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => trigger("comprovante", "image/*,application/pdf")} className="gap-2">
          <FileText className="h-4 w-4" /> Comprovante
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => trigger("assinatura", "image/*")} className="gap-2">
          <Paperclip className="h-4 w-4" /> Assinatura
        </Button>
        {busy && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> Salvando...</span>}
        <input ref={ref} type="file" multiple className="hidden" onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} />
      </div>

      {attachments.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhum anexo.</p>
      ) : (
        <ul className="space-y-2">
          {attachments.map((a) => (
            <li key={a.id} className="flex items-center gap-3 rounded-md border border-border bg-muted/30 p-2">
              <Thumb a={a} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{a.name}</p>
                <p className="text-xs text-muted-foreground">{KIND_LABELS[a.kind]} · {new Date(a.createdAt).toLocaleString("pt-BR")}{a.size ? ` · ${fmtSize(a.size)}` : ""}</p>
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

/** Lazy thumbnail — the image is only read from disk when this row renders. */
export function Thumb({ a, className = "h-12 w-12 rounded object-cover" }: { a: Attachment; className?: string }) {
  const isImg = a.mime.startsWith("image/");
  const url = useAttachmentUrl(isImg ? a.id : null);
  if (!isImg) {
    return <div className="h-12 w-12 rounded bg-muted flex items-center justify-center"><FileText className="h-5 w-5 text-muted-foreground" /></div>;
  }
  if (!url) return <div className={`${className} bg-muted animate-pulse`} />;
  return <img src={url} alt={a.name} loading="lazy" className={className} />;
}
