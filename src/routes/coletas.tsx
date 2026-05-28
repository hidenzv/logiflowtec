import { createFileRoute } from "@tanstack/react-router";
import { OperationsPage } from "@/components/OperationsPage";

export const Route = createFileRoute("/coletas")({
  head: () => ({ meta: [{ title: "Coletas — Embala rapido" }] }),
  component: OperationsPage,
});
