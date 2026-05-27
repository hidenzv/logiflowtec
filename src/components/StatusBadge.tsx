interface Props { status: string }

const map: Record<string, string> = {
  "Pendente": "bg-warning text-warning-foreground border-warning/60",
  "Em rota": "bg-info text-info-foreground border-info/60",
  "Entregue": "bg-success text-success-foreground border-success/60",
  "Coletado": "bg-success text-success-foreground border-success/60",
  "Cancelado": "bg-destructive text-destructive-foreground border-destructive/60",
  "Disponível": "bg-success text-success-foreground border-success/60",
  "Manutenção": "bg-warning text-warning-foreground border-warning/60",
  "Inativo": "bg-muted text-muted-foreground border-border",
};

export function StatusBadge({ status }: Props) {
  const cls = map[status] ?? "bg-muted text-muted-foreground border-border";
  return (
    <span className={`inline-flex min-w-24 items-center justify-center rounded-full border px-3 py-1 text-xs font-semibold leading-none shadow-sm ${cls}`}>
      {status}
    </span>
  );
}
