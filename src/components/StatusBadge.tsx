interface Props { status: string }

const map: Record<string, string> = {
  "Pendente": "bg-warning/15 text-warning border-warning/30",
  "Em rota": "bg-info/15 text-info border-info/30",
  "Entregue": "bg-success/15 text-success border-success/30",
  "Coletado": "bg-success/15 text-success border-success/30",
  "Cancelado": "bg-destructive/15 text-destructive border-destructive/30",
  "Disponível": "bg-success/15 text-success border-success/30",
  "Manutenção": "bg-warning/15 text-warning border-warning/30",
  "Inativo": "bg-muted text-muted-foreground border-border",
};

export function StatusBadge({ status }: Props) {
  const cls = map[status] ?? "bg-muted text-muted-foreground border-border";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}
