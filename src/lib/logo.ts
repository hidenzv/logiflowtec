import { useSyncExternalStore } from "react";
import defaultLogo from "@/assets/embalarapido-logo.png";

const KEY = "embalarapido_logo_v1";
let current: string | null = typeof window !== "undefined" ? localStorage.getItem(KEY) : null;
const listeners = new Set<() => void>();

function emit() { listeners.forEach((l) => l()); }

export const logoStore = {
  get(): string { return current || defaultLogo; },
  isCustom(): boolean { return !!current; },
  set(dataUrl: string) {
    current = dataUrl;
    try { localStorage.setItem(KEY, dataUrl); } catch { /* quota */ }
    emit();
  },
  reset() {
    current = null;
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    emit();
  },
};

function subscribe(l: () => void) { listeners.add(l); return () => listeners.delete(l); }
function getSnapshot() { return current; }

export function useLogo(): string {
  useSyncExternalStore(subscribe, getSnapshot, () => null);
  return logoStore.get();
}

export function useIsCustomLogo(): boolean {
  useSyncExternalStore(subscribe, getSnapshot, () => null);
  return logoStore.isCustom();
}
