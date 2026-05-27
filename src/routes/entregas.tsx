import { createFileRoute } from "@tanstack/react-router";
import { OperationsPage } from "@/components/OperationsPage";

export const Route = createFileRoute("/entregas")({
  head: () => ({ meta: [{ title: "Entregas e Coletas — Embala rapido" }] }),
  component: OperationsPage,
});