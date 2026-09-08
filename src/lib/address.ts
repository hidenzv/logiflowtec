import type { Address } from "@/lib/store";

export const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];

export function onlyDigits(v: string) { return (v || "").replace(/\D/g, ""); }

export function formatCep(v: string) {
  const d = onlyDigits(v).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function formatPhone(v: string) {
  const d = onlyDigits(v).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function formatAddress(a: Address | undefined | null, fallbackCity = ""): string {
  if (!a) return fallbackCity;
  const line1 = [a.endereco, a.numero].filter(Boolean).join(", ");
  const parts = [line1, a.complemento, a.bairro, [a.cidade || fallbackCity, a.estado].filter(Boolean).join(" - "), a.cep ? `CEP ${formatCep(a.cep)}` : ""].filter(Boolean);
  return parts.join(" · ");
}

/** Short version for tables: "Rua X, 10 - Bairro" */
export function shortAddress(a: Address | undefined | null): string {
  if (!a) return "";
  return [[a.endereco, a.numero].filter(Boolean).join(", "), a.bairro].filter(Boolean).join(" - ");
}

export function hasAddress(a: Address | undefined | null) {
  return !!a && !!(a.endereco || a.cep || a.bairro);
}

export function mapsUrl(a: Address | undefined | null, fallbackCity = ""): string {
  const q = a ? [a.endereco, a.numero, a.bairro, a.cidade || fallbackCity, a.estado, a.cep].filter(Boolean).join(", ") : fallbackCity;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function openMaps(a: Address | undefined | null, fallbackCity = "") {
  window.open(mapsUrl(a, fallbackCity), "_blank", "noopener,noreferrer");
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* fall through */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch { return false; }
}

export interface CepResult { endereco: string; bairro: string; cidade: string; estado: string }

/** Looks up a CEP on ViaCEP (needs internet). Returns null when offline / not found. */
export async function fetchCep(cep: string, signal?: AbortSignal): Promise<CepResult | null> {
  const d = onlyDigits(cep);
  if (d.length !== 8) return null;
  try {
    const res = await fetch(`https://viacep.com.br/ws/${d}/json/`, { signal });
    if (!res.ok) return null;
    const j = await res.json();
    if (j?.erro) return null;
    return { endereco: j.logradouro || "", bairro: j.bairro || "", cidade: j.localidade || "", estado: (j.uf || "").toUpperCase() };
  } catch { return null; }
}
