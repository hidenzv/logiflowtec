import { useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brandingStore, DEFAULT_BRANDING, useBranding, useIsCustomBranding, cssVarsFor, readableOn, type Branding, type BrandColors } from "@/lib/branding";
import defaultLogo from "@/assets/embalarapido-logo.png";
import { Palette, Image as ImageIcon, RotateCcw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

const COLOR_FIELDS: { key: keyof BrandColors; label: string; hint: string }[] = [
  { key: "primary", label: "Cor primária", hint: "Botões, destaques e gráficos" },
  { key: "secondary", label: "Cor secundária", hint: "Fundos suaves e cartões" },
  { key: "accent", label: "Cor de destaque", hint: "Textos e títulos em realce" },
  { key: "sidebarActive", label: "Item ativo do menu", hint: "Fundo do menu selecionado" },
  { key: "header", label: "Cabeçalho", hint: "Barra superior do sistema" },
];

function readImage(file: File, max: number): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) { reject(new Error("Selecione uma imagem")); return; }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Falha ao ler imagem"));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        const ctx = c.getContext("2d");
        if (!ctx) { resolve(String(reader.result)); return; }
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL(file.type === "image/jpeg" ? "image/jpeg" : "image/png", 0.92));
      };
      img.onerror = () => resolve(String(reader.result));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function BrandingCard() {
  const saved = useBranding();
  const isCustom = useIsCustomBranding();
  const [draft, setDraft] = useState<Branding>(saved);
  const [dirty, setDirty] = useState(false);
  const logoRef = useRef<HTMLInputElement>(null);
  const loginRef = useRef<HTMLInputElement>(null);
  const favRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (!dirty) setDraft(saved); }, [saved, dirty]);

  const set = <K extends keyof Branding>(k: K, v: Branding[K]) => { setDraft((d) => ({ ...d, [k]: v })); setDirty(true); };
  const setColor = (k: keyof BrandColors, v: string) => { setDraft((d) => ({ ...d, colors: { ...d.colors, [k]: v } })); setDirty(true); };

  async function pick(kind: "logo" | "loginLogo" | "favicon", file?: File) {
    if (!file) return;
    try {
      const url = await readImage(file, kind === "favicon" ? 128 : 512);
      set(kind, url);
    } catch (e: any) { toast.error(e?.message || "Falha ao ler imagem"); }
  }

  async function save() {
    if (!draft.name.trim()) { toast.error("Informe o nome da empresa"); return; }
    await brandingStore.save({ ...draft, name: draft.name.trim() });
    setDirty(false);
    toast.success("Personalização salva e aplicada");
  }

  async function reset() {
    await brandingStore.reset();
    setDraft(DEFAULT_BRANDING); setDirty(false);
    toast.success("Padrão restaurado");
  }

  const vars = cssVarsFor(draft.colors);
  const logoSrc = draft.logo || defaultLogo;

  return (
    <Card className="bg-card border-border lg:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Palette className="h-4 w-4" /> Personalização da empresa</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="text-sm text-muted-foreground">Nome, logo, ícone e cores usados em todo o sistema, relatórios, comprovantes e exportações. As alterações valem para esta instalação.</p>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_360px]">
          <div className="space-y-5">
            {/* Identity */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="space-y-1.5 text-sm">
                <span className="text-xs font-medium uppercase text-muted-foreground">Nome da empresa / sistema</span>
                <Input value={draft.name} onChange={(e) => set("name", e.target.value)} placeholder="Minha Transportadora" />
              </label>
              <label className="space-y-1.5 text-sm">
                <span className="text-xs font-medium uppercase text-muted-foreground">Subtítulo do menu</span>
                <Input value={draft.tagline} onChange={(e) => set("tagline", e.target.value)} placeholder="Sistema operacional" />
              </label>
              <label className="space-y-1.5 text-sm md:col-span-2">
                <span className="text-xs font-medium uppercase text-muted-foreground">Nome em documentos e relatórios</span>
                <Input value={draft.documentName} onChange={(e) => set("documentName", e.target.value)} placeholder="Minha Empresa Ltda — controle logístico" />
              </label>
            </div>

            {/* Images */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <ImageSlot label="Logo principal" src={logoSrc} onPick={() => logoRef.current?.click()} onClear={draft.logo ? () => set("logo", null) : undefined} />
              <ImageSlot label="Logo de login" hint="Reservada para tela de acesso" src={draft.loginLogo || logoSrc} onPick={() => loginRef.current?.click()} onClear={draft.loginLogo ? () => set("loginLogo", null) : undefined} />
              <ImageSlot label="Favicon / ícone" src={draft.favicon || logoSrc} onPick={() => favRef.current?.click()} onClear={draft.favicon ? () => set("favicon", null) : undefined} small />
              <input ref={logoRef} type="file" accept="image/*" className="hidden" onChange={(e) => { pick("logo", e.target.files?.[0]); e.target.value = ""; }} />
              <input ref={loginRef} type="file" accept="image/*" className="hidden" onChange={(e) => { pick("loginLogo", e.target.files?.[0]); e.target.value = ""; }} />
              <input ref={favRef} type="file" accept="image/*" className="hidden" onChange={(e) => { pick("favicon", e.target.files?.[0]); e.target.value = ""; }} />
            </div>

            {/* Colors */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {COLOR_FIELDS.map((f) => (
                <label key={f.key} className="flex items-center gap-3 rounded-md border border-border bg-muted/20 p-2.5">
                  <input type="color" value={draft.colors[f.key]} onChange={(e) => setColor(f.key, e.target.value)} className="h-9 w-12 cursor-pointer rounded border border-border bg-transparent p-0.5" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{f.label}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">{f.hint} · {draft.colors[f.key].toUpperCase()}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* Preview */}
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase text-muted-foreground">Pré-visualização</p>
            <div className="overflow-hidden rounded-lg border border-border shadow-sm" style={{ background: vars["--background"], color: "hsl(224 18% 18%)" }}>
              <div className="flex items-center gap-2 border-b px-3 py-2" style={{ background: vars["--header"], color: vars["--header-foreground"], borderColor: vars["--border"] }}>
                <img src={logoSrc} alt="" className="h-7 w-7 rounded object-contain" />
                <div className="leading-tight">
                  <p className="text-sm font-semibold">{draft.name || "Nome da empresa"}</p>
                  <p className="text-[10px] opacity-70">{draft.tagline}</p>
                </div>
              </div>
              <div className="flex gap-2 p-3">
                <div className="w-24 space-y-1">
                  <div className="rounded px-2 py-1 text-[11px] font-medium" style={{ background: vars["--accent"], color: vars["--accent-foreground"] }}>Painel</div>
                  <div className="rounded px-2 py-1 text-[11px] opacity-70">Movimentações</div>
                  <div className="rounded px-2 py-1 text-[11px] opacity-70">Relatórios</div>
                </div>
                <div className="flex-1 space-y-2">
                  <div className="rounded-md border p-2" style={{ background: "#fff", borderColor: vars["--border"] }}>
                    <p className="text-[10px] uppercase opacity-60">Entregas hoje</p>
                    <p className="text-lg font-bold" style={{ color: vars["--accent-foreground"] }}>128</p>
                  </div>
                  <div className="h-2 rounded" style={{ background: vars["--secondary"] }}><div className="h-2 w-2/3 rounded" style={{ background: vars["--primary"] }} /></div>
                  <button type="button" className="w-full rounded px-2 py-1.5 text-xs font-semibold" style={{ background: vars["--primary"], color: readableOn(draft.colors.primary) }}>Nova entrega</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          <p className="text-xs text-muted-foreground">{isCustom ? "Personalização ativa nesta instalação." : "Usando a identidade padrão."}{dirty && " Alterações não salvas."}</p>
          <div className="flex gap-2">
            {(isCustom || dirty) && <Button variant="outline" onClick={reset} className="gap-2"><RotateCcw className="h-4 w-4" /> Restaurar padrão</Button>}
            <Button onClick={save} disabled={!dirty} className="gap-2"><Save className="h-4 w-4" /> Salvar alterações</Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function ImageSlot({ label, hint, src, onPick, onClear, small }: { label: string; hint?: string; src: string; onPick: () => void; onClear?: () => void; small?: boolean }) {
  return (
    <div className="rounded-md border border-border bg-muted/20 p-3">
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
      <div className="mt-2 flex items-center gap-3">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded bg-white border border-border">
          <img src={src} alt="" className={small ? "h-8 w-8 object-contain" : "max-h-12 max-w-12 object-contain"} />
        </div>
        <div className="flex flex-col gap-1">
          <Button type="button" size="sm" variant="outline" onClick={onPick} className="gap-1.5"><ImageIcon className="h-3.5 w-3.5" /> Trocar</Button>
          {onClear && <Button type="button" size="sm" variant="ghost" onClick={onClear} className="gap-1.5 text-muted-foreground"><Trash2 className="h-3.5 w-3.5" /> Remover</Button>}
        </div>
      </div>
    </div>
  );
}
