import { useSyncExternalStore } from "react";
import defaultLogo from "@/assets/default-logo.png";
import { idb, STORES, hasIDB } from "@/lib/idb";

export interface BrandColors {
  primary: string;      // buttons, highlights
  secondary: string;    // soft backgrounds / tints
  accent: string;       // accent text (active menu text, headings)
  sidebarActive: string;// active item background in nav
  header: string;       // header bar background
}

export interface Branding {
  name: string;
  tagline: string;
  documentName: string; // used in reports / exports
  logo: string | null;      // data URL
  loginLogo: string | null; // data URL (reserved for a future login screen)
  favicon: string | null;   // data URL
  colors: BrandColors;
}

export const DEFAULT_BRANDING: Branding = {
  name: "Sistema Logístico",
  tagline: "Sistema operacional",
  documentName: "Sistema de gestão logística — controle operacional",
  logo: null,
  loginLogo: null,
  favicon: null,
  colors: {
    primary: "#ff9500",
    secondary: "#fff3db",
    accent: "#9c4f00",
    sidebarActive: "#ffecd6",
    header: "#ffffff",
  },
};

const IDB_KEY = "branding";
const CACHE_KEY = "branding_cache_v1"; // localStorage cache for instant paint (text + colors only)
const LEGACY_LOGO_SUFFIX = "_logo_v1";

function readLegacyLogo(): { key: string; value: string } | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.endsWith(LEGACY_LOGO_SUFFIX)) continue;
      const value = localStorage.getItem(key);
      if (value?.startsWith("data:image")) return { key, value };
    }
  } catch { /* ignore */ }
  return null;
}

function merge(partial: any): Branding {
  return {
    ...DEFAULT_BRANDING,
    ...(partial ?? {}),
    colors: { ...DEFAULT_BRANDING.colors, ...(partial?.colors ?? {}) },
  };
}

let current: Branding = DEFAULT_BRANDING;
let isCustom = false;
let loaded = false;
const listeners = new Set<() => void>();
function emit() { listeners.forEach((l) => l()); }

function readCache(): Branding | null {
  try { const raw = localStorage.getItem(CACHE_KEY); return raw ? merge(JSON.parse(raw)) : null; } catch { return null; }
}
function writeCache(b: Branding) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ...b, logo: null, loginLogo: null, favicon: null })); } catch { /* ignore */ }
}

async function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  const cached = readCache();
  if (cached) { current = cached; isCustom = true; apply(); emit(); }
  if (!hasIDB()) return;
  try {
    const stored = await idb.get<Partial<Branding>>(STORES.settings, IDB_KEY);
    if (stored) {
      current = merge(stored); isCustom = true;
    } else {
      // migrate legacy logo-only customization
      const legacyLogo = readLegacyLogo();
      if (legacyLogo) {
        current = merge({ logo: legacyLogo.value }); isCustom = true;
        await idb.set(STORES.settings, IDB_KEY, current);
        localStorage.removeItem(legacyLogo.key);
      }
    }
  } catch (e) { console.error("[branding] load", e); }
  apply(); emit();
}

export const brandingStore = {
  get(): Branding { return current; },
  isCustom(): boolean { return isCustom; },
  logo(): string { return current.logo || defaultLogo; },
  loginLogo(): string { return current.loginLogo || current.logo || defaultLogo; },
  async save(b: Branding) {
    current = merge(b); isCustom = true;
    writeCache(current); apply(); emit();
    if (hasIDB()) await idb.set(STORES.settings, IDB_KEY, current);
  },
  async reset() {
    current = DEFAULT_BRANDING; isCustom = false;
    try { localStorage.removeItem(CACHE_KEY); } catch { /* ignore */ }
    apply(); emit();
    if (hasIDB()) await idb.del(STORES.settings, IDB_KEY);
  },
};

function subscribe(l: () => void) { listeners.add(l); load(); return () => listeners.delete(l); }
const getSnap = () => current;
const getServerSnap = () => DEFAULT_BRANDING;

export function useBranding(): Branding { return useSyncExternalStore(subscribe, getSnap, getServerSnap); }
export function useBrandName(): string { return useBranding().name; }
export function useLogo(): string { useBranding(); return brandingStore.logo(); }
export function useIsCustomLogo(): boolean { return !!useBranding().logo; }
export function useIsCustomBranding(): boolean { useBranding(); return isCustom; }

/** Backwards-compatible logo API. */
export const logoStore = {
  get: () => brandingStore.logo(),
  isCustom: () => !!current.logo,
  set: (dataUrl: string) => brandingStore.save({ ...current, logo: dataUrl }),
  reset: () => brandingStore.save({ ...current, logo: null }),
};

// ---------------------------------------------------------------------------
// Color helpers + CSS variable application
// ---------------------------------------------------------------------------
export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  let c = hex.replace("#", "");
  if (c.length === 3) c = c.split("").map((x) => x + x).join("");
  const r = parseInt(c.slice(0, 2), 16) / 255, g = parseInt(c.slice(2, 4), 16) / 255, b = parseInt(c.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0; const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4;
    }
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}
const hslStr = (hex: string, dl = 0) => { const { h, s, l } = hexToHsl(hex); return `hsl(${h} ${s}% ${Math.max(0, Math.min(100, l + dl))}%)`; };
export function readableOn(hex: string): string {
  const { l } = hexToHsl(hex);
  return l > 62 ? "hsl(224 18% 18%)" : "hsl(0 0% 100%)";
}
export function hexToRgb(hex: string): [number, number, number] {
  let c = hex.replace("#", ""); if (c.length === 3) c = c.split("").map((x) => x + x).join("");
  return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
}

export function cssVarsFor(colors: BrandColors): Record<string, string> {
  const { primary, secondary, accent, sidebarActive, header } = colors;
  const { h } = hexToHsl(primary);
  return {
    "--primary": hslStr(primary),
    "--primary-foreground": readableOn(primary),
    "--ring": hslStr(primary),
    "--sidebar-primary": hslStr(primary),
    "--sidebar-primary-foreground": readableOn(primary),
    "--chart-1": hslStr(primary),
    "--secondary": hslStr(secondary),
    "--secondary-foreground": hslStr(accent, -10),
    "--muted": hslStr(secondary, 2),
    "--accent": hslStr(sidebarActive),
    "--accent-foreground": hslStr(accent),
    "--sidebar-accent": hslStr(sidebarActive),
    "--sidebar-accent-foreground": hslStr(accent),
    "--header": hslStr(header),
    "--header-foreground": readableOn(header),
    "--sidebar": hslStr(header),
    "--background": `hsl(${h} 100% 98%)`,
    "--border": hslStr(secondary, -8),
    "--input": hslStr(secondary, -8),
    "--gradient-primary": `linear-gradient(135deg, ${hslStr(primary, 4)}, ${hslStr(primary, -4)})`,
  };
}

const APPLIED_KEYS = Object.keys(cssVarsFor(DEFAULT_BRANDING.colors));

export function apply(b: Branding = current) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (isCustom) {
    for (const [k, v] of Object.entries(cssVarsFor(b.colors))) root.style.setProperty(k, v);
  } else {
    APPLIED_KEYS.forEach((k) => root.style.removeProperty(k));
  }
  // favicon
  let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
  if (b.favicon || b.logo) {
    if (!link) { link = document.createElement("link"); link.rel = "icon"; document.head.appendChild(link); }
    link.href = b.favicon || b.logo!;
  } else if (link && link.dataset.brand === "1") {
    link.remove();
  }
  if (link) link.dataset.brand = "1";
  // title suffix
  const t = document.title;
  const base = t.includes(" — ") ? t.split(" — ")[0] : t;
  document.title = `${base} — ${b.name}`;
}

/** Page title helper for route head(). */
export function brandTitle(page: string) { return `${page} — ${current.name}`; }
