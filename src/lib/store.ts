import { useEffect, useState, useSyncExternalStore } from "react";
import { idb, STORES, hasIDB, dataUrlToBlob, blobToDataUrl } from "@/lib/idb";

export type DeliveryStatus = "Pendente" | "Em rota" | "Entregue" | "Cancelado";
export type CollectStatus = "Pendente" | "Em rota" | "Coletado" | "Cancelado";
export type VehicleStatus = "Disponível" | "Em rota" | "Manutenção" | "Inativo";

/**
 * Attachment metadata. The binary (image/PDF) is NOT stored here — it lives in the
 * IndexedDB "blobs" store under `id`. Use `useAttachmentUrl(id)` or `getAttachmentDataUrl(id)`.
 * `dataUrl` only exists transiently on legacy (v1) records / JSON backups being imported.
 */
export interface Attachment {
  id: string;
  name: string;
  kind: "foto" | "romaneio" | "comprovante" | "assinatura" | "pdf" | "outro";
  mime: string;
  createdAt: string;
  size?: number;
  dataUrl?: string;
}

export interface Delivery {
  id: string;
  data: string;
  cliente: string;
  pedido: string;
  cidade: string;
  veiculo: string;
  motorista: string;
  responsavel: string;
  valorEntrega: number;
  valorCidade: number;
  status: DeliveryStatus;
  observacoes: string;
  attachments: Attachment[];
}

export interface Collect {
  id: string;
  data: string;
  fornecedor: string;
  pedido: string;
  cidade: string;
  veiculo: string;
  responsavel: string;
  horario: string;
  observacoes: string;
  status: CollectStatus;
  attachments: Attachment[];
}

export interface Vehicle {
  id: string;
  placa: string;
  modelo: string;
  tipo: "Caminhão" | "Van" | "Utilitário" | "Moto" | "Carro";
  motorista: string;
  status: VehicleStatus;
  observacoes: string;
}

interface DB {
  deliveries: Delivery[];
  collects: Collect[];
  vehicles: Vehicle[];
}

export type NewAttachment = { name: string; kind: Attachment["kind"]; mime: string; blob: Blob };

const LEGACY_KEY = "logistica_db_v1";
const REC_KEYS: (keyof DB)[] = ["deliveries", "collects", "vehicles"];

const seed = (): DB => ({
  deliveries: [
    { id: id(), data: today(), cliente: "Mercado Central", pedido: "PED-1042", cidade: "São Paulo", veiculo: "ABC-1D23", motorista: "Carlos Silva", responsavel: "Operação", valorEntrega: 180, valorCidade: 120, status: "Em rota", observacoes: "Entregar até 16h", attachments: [] },
    { id: id(), data: today(), cliente: "Padaria do João", pedido: "PED-1043", cidade: "Guarulhos", veiculo: "DEF-4E56", motorista: "Marcos Lima", responsavel: "Operação", valorEntrega: 95, valorCidade: 60, status: "Entregue", observacoes: "", attachments: [] },
    { id: id(), data: today(), cliente: "Restaurante Bella", pedido: "PED-1044", cidade: "Osasco", veiculo: "ABC-1D23", motorista: "Carlos Silva", responsavel: "Operação", valorEntrega: 140, valorCidade: 80, status: "Pendente", observacoes: "Cliente preferencial", attachments: [] },
  ],
  collects: [
    { id: id(), data: today(), fornecedor: "Distribuidora ABC", pedido: "COL-2001", cidade: "Campinas", veiculo: "DEF-4E56", responsavel: "Marcos Lima", horario: "09:00", observacoes: "Carga paletizada", status: "Coletado", attachments: [] },
    { id: id(), data: today(), fornecedor: "Indústria XPTO", pedido: "COL-2002", cidade: "Jundiaí", veiculo: "ABC-1D23", responsavel: "Carlos Silva", horario: "14:30", observacoes: "", status: "Em rota", attachments: [] },
  ],
  vehicles: [
    { id: id(), placa: "ABC-1D23", modelo: "Fiat Fiorino", tipo: "Utilitário", motorista: "Carlos Silva", status: "Em rota", observacoes: "" },
    { id: id(), placa: "DEF-4E56", modelo: "Mercedes Sprinter", tipo: "Van", motorista: "Marcos Lima", status: "Em rota", observacoes: "Revisão em 30 dias" },
    { id: id(), placa: "GHI-7F89", modelo: "VW Delivery", tipo: "Caminhão", motorista: "Ana Souza", status: "Disponível", observacoes: "" },
  ],
});

function id() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function today() { return new Date().toISOString().slice(0, 10); }

const emptyDB: DB = { deliveries: [], collects: [], vehicles: [] };

function stripAtt(a: any): Attachment {
  const { dataUrl: _d, ...rest } = a ?? {};
  return { id: rest.id || id(), name: rest.name || "arquivo", kind: rest.kind || "outro", mime: rest.mime || "application/octet-stream", createdAt: rest.createdAt || new Date().toISOString(), size: rest.size };
}

function normalizeDB(data: any): DB {
  const ensureAtt = (x: any): Attachment[] => Array.isArray(x?.attachments) ? x.attachments.map(stripAtt) : [];
  return {
    deliveries: Array.isArray(data?.deliveries) ? data.deliveries.map((d: any) => ({ ...d, attachments: ensureAtt(d) })) : [],
    collects: Array.isArray(data?.collects) ? data.collects.map((c: any) => ({ ...c, pedido: c.pedido ?? "", attachments: ensureAtt(c) })) : [],
    vehicles: Array.isArray(data?.vehicles) ? data.vehicles : [],
  };
}

/** Extracts legacy inline dataUrls into the blob store. Returns [blobId, Blob][] and mutates nothing. */
async function extractInlineBlobs(data: any): Promise<[string, Blob][]> {
  const out: [string, Blob][] = [];
  const lists = [...(Array.isArray(data?.deliveries) ? data.deliveries : []), ...(Array.isArray(data?.collects) ? data.collects : [])];
  for (const rec of lists) {
    if (!Array.isArray(rec?.attachments)) continue;
    for (const a of rec.attachments) {
      if (a && typeof a.dataUrl === "string" && a.dataUrl.startsWith("data:")) {
        if (!a.id) a.id = id();
        try { out.push([a.id, await dataUrlToBlob(a.dataUrl)]); } catch { /* skip broken */ }
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// State + persistence (IndexedDB). Metadata is kept in memory; blobs stay on disk.
// ---------------------------------------------------------------------------
let state: DB = emptyDB;
let loaded = false;
let loading: Promise<void> | null = null;
let ready = false;
const listeners = new Set<() => void>();
function notify() { listeners.forEach((l) => l()); }

async function loadFromDisk(): Promise<void> {
  if (!hasIDB()) { loaded = true; ready = true; return; }
  try {
    const [d, c, v] = await Promise.all(REC_KEYS.map((k) => idb.get<any[]>(STORES.records, k)));
    if (d || c || v) {
      state = normalizeDB({ deliveries: d, collects: c, vehicles: v });
    } else {
      // First run on v2: migrate legacy localStorage (v1) or seed.
      let legacy: any = null;
      try { const raw = localStorage.getItem(LEGACY_KEY); if (raw) legacy = JSON.parse(raw); } catch { legacy = null; }
      if (legacy) {
        const blobs = await extractInlineBlobs(legacy);
        await idb.setMany(STORES.blobs, blobs);
        state = normalizeDB(legacy);
        await writeAll();
        try { localStorage.removeItem(LEGACY_KEY); } catch { /* ignore */ }
        console.info(`[store] Migrado do localStorage: ${state.deliveries.length} entregas, ${state.collects.length} coletas, ${blobs.length} anexos.`);
      } else {
        state = seed();
        await writeAll();
      }
    }
  } catch (e) {
    console.error("[store] Falha ao carregar IndexedDB", e);
  } finally {
    loaded = true; ready = true;
    notify();
  }
}

function ensureLoaded() {
  if (loaded || loading || typeof window === "undefined") return;
  loading = loadFromDisk();
}

async function writeAll() {
  await idb.setMany(STORES.records, REC_KEYS.map((k) => [k, state[k]]));
}

let pending = new Set<keyof DB>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;
function persist(...keys: (keyof DB)[]) {
  keys.forEach((k) => pending.add(k));
  notify();
  if (typeof window === "undefined" || !hasIDB()) return;
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    const ks = Array.from(pending); pending = new Set();
    idb.setMany(STORES.records, ks.map((k) => [k, state[k]])).catch((e) => {
      console.error("Falha ao salvar dados locais", e);
      window.alert("Não foi possível salvar os dados no dispositivo.");
    });
  }, 50);
}

function subscribe(l: () => void) {
  listeners.add(l);
  ensureLoaded();
  return () => listeners.delete(l);
}
function getSnapshot() { return state; }
function getServerSnapshot(): DB { return emptyDB; }

export function useDB() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
export function useDBReady() {
  return useSyncExternalStore(subscribe, () => ready, () => false);
}

function attIdsOf(recs: { attachments: Attachment[] }[]) { return recs.flatMap((r) => r.attachments.map((a) => a.id)); }
function deleteBlobs(ids: string[]) { if (ids.length && hasIDB()) idb.delMany(STORES.blobs, ids).catch(console.error); }

async function storeNew(a: NewAttachment): Promise<Attachment> {
  const att: Attachment = { id: id(), name: a.name, kind: a.kind, mime: a.mime, createdAt: new Date().toISOString(), size: a.blob.size };
  await idb.set(STORES.blobs, att.id, a.blob);
  return att;
}

export const db = {
  newId: id,
  today,
  // Deliveries
  addDelivery(d: Omit<Delivery, "id" | "attachments"> & { attachments?: Attachment[] }) {
    ensureLoaded();
    const rec: Delivery = { ...d, attachments: d.attachments ?? [], id: id() };
    state = { ...state, deliveries: [rec, ...state.deliveries] };
    persist("deliveries");
    return rec.id;
  },
  updateDelivery(d: Delivery) { ensureLoaded(); state = { ...state, deliveries: state.deliveries.map(x => x.id === d.id ? d : x) }; persist("deliveries"); },
  removeDelivery(id_: string) {
    ensureLoaded();
    const rec = state.deliveries.find(x => x.id === id_);
    state = { ...state, deliveries: state.deliveries.filter(x => x.id !== id_) };
    persist("deliveries");
    if (rec) deleteBlobs(attIdsOf([rec]));
  },
  duplicateDelivery(id_: string) {
    ensureLoaded();
    const d = state.deliveries.find(x => x.id === id_); if (!d) return;
    state = { ...state, deliveries: [{ ...d, id: id(), pedido: d.pedido + "-CÓPIA", status: "Pendente", attachments: [] }, ...state.deliveries] }; persist("deliveries");
  },
  async addDeliveryAttachment(deliveryId: string, a: NewAttachment) {
    ensureLoaded();
    const att = await storeNew(a);
    state = { ...state, deliveries: state.deliveries.map(x => x.id === deliveryId ? { ...x, attachments: [att, ...x.attachments] } : x) };
    persist("deliveries");
  },
  removeDeliveryAttachment(deliveryId: string, attId: string) {
    ensureLoaded();
    state = { ...state, deliveries: state.deliveries.map(x => x.id === deliveryId ? { ...x, attachments: x.attachments.filter(a => a.id !== attId) } : x) };
    persist("deliveries");
    deleteBlobs([attId]);
  },
  // Collects
  addCollect(c: Omit<Collect, "id" | "attachments"> & { attachments?: Attachment[] }) {
    ensureLoaded();
    const rec: Collect = { ...c, attachments: c.attachments ?? [], id: id() };
    state = { ...state, collects: [rec, ...state.collects] };
    persist("collects");
    return rec.id;
  },
  updateCollect(c: Collect) { ensureLoaded(); state = { ...state, collects: state.collects.map(x => x.id === c.id ? c : x) }; persist("collects"); },
  removeCollect(id_: string) {
    ensureLoaded();
    const rec = state.collects.find(x => x.id === id_);
    state = { ...state, collects: state.collects.filter(x => x.id !== id_) };
    persist("collects");
    if (rec) deleteBlobs(attIdsOf([rec]));
  },
  async addCollectAttachment(collectId: string, a: NewAttachment) {
    ensureLoaded();
    const att = await storeNew(a);
    state = { ...state, collects: state.collects.map(x => x.id === collectId ? { ...x, attachments: [att, ...x.attachments] } : x) };
    persist("collects");
  },
  removeCollectAttachment(collectId: string, attId: string) {
    ensureLoaded();
    state = { ...state, collects: state.collects.map(x => x.id === collectId ? { ...x, attachments: x.attachments.filter(a => a.id !== attId) } : x) };
    persist("collects");
    deleteBlobs([attId]);
  },
  // Vehicles
  addVehicle(v: Omit<Vehicle, "id">) { ensureLoaded(); state = { ...state, vehicles: [{ ...v, id: id() }, ...state.vehicles] }; persist("vehicles"); },
  updateVehicle(v: Vehicle) { ensureLoaded(); state = { ...state, vehicles: state.vehicles.map(x => x.id === v.id ? v : x) }; persist("vehicles"); },
  removeVehicle(id_: string) { ensureLoaded(); state = { ...state, vehicles: state.vehicles.filter(x => x.id !== id_) }; persist("vehicles"); },

  /** Full backup including images (as data URLs). Async because blobs are read from disk. */
  async exportJSON(): Promise<string> {
    ensureLoaded();
    const withBlobs = async <T extends { attachments: Attachment[] }>(recs: T[]) => Promise.all(recs.map(async (r) => ({
      ...r,
      attachments: await Promise.all(r.attachments.map(async (a) => {
        const blob = await idb.get<Blob>(STORES.blobs, a.id).catch(() => undefined);
        return blob ? { ...a, dataUrl: await blobToDataUrl(blob) } : a;
      })),
    })));
    const out = { version: 2, deliveries: await withBlobs(state.deliveries), collects: await withBlobs(state.collects), vehicles: state.vehicles };
    return JSON.stringify(out);
  },
  /** Restores a backup (v1 or v2). Replaces everything, including images. */
  async importJSON(json: string) {
    const parsed = JSON.parse(json);
    const blobs = await extractInlineBlobs(parsed);
    await idb.clear(STORES.blobs);
    await idb.setMany(STORES.blobs, blobs);
    state = normalizeDB(parsed);
    loaded = true; ready = true;
    await writeAll();
    notify();
  },
  /** Removes blobs that no record references anymore. */
  async cleanupOrphanBlobs(): Promise<number> {
    if (!hasIDB()) return 0;
    const used = new Set(attIdsOf([...state.deliveries, ...state.collects]));
    const keys = (await idb.keys(STORES.blobs)).map(String).filter((k) => !used.has(k));
    await idb.delMany(STORES.blobs, keys);
    return keys.length;
  },
};

// ---------------------------------------------------------------------------
// Attachment binary access (lazy, cached object URLs)
// ---------------------------------------------------------------------------
const urlCache = new Map<string, string>();
const urlPending = new Map<string, Promise<string | null>>();
const URL_CACHE_MAX = 300;

export function getAttachmentBlob(attId: string): Promise<Blob | undefined> {
  if (!hasIDB()) return Promise.resolve(undefined);
  return idb.get<Blob>(STORES.blobs, attId);
}

export function getAttachmentUrl(attId: string): Promise<string | null> {
  const hit = urlCache.get(attId);
  if (hit) return Promise.resolve(hit);
  let p = urlPending.get(attId);
  if (!p) {
    p = getAttachmentBlob(attId).then((blob) => {
      urlPending.delete(attId);
      if (!blob) return null;
      if (urlCache.size >= URL_CACHE_MAX) {
        const first = urlCache.keys().next().value as string | undefined;
        if (first) { URL.revokeObjectURL(urlCache.get(first)!); urlCache.delete(first); }
      }
      const u = URL.createObjectURL(blob);
      urlCache.set(attId, u);
      return u;
    }).catch(() => null);
    urlPending.set(attId, p);
  }
  return p;
}

export async function getAttachmentDataUrl(attId: string): Promise<string | null> {
  const blob = await getAttachmentBlob(attId);
  return blob ? blobToDataUrl(blob) : null;
}

/** React hook: resolves an attachment id to a displayable URL, lazily. */
export function useAttachmentUrl(attId: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(() => (attId ? urlCache.get(attId) ?? null : null));
  useEffect(() => {
    let alive = true;
    if (!attId) { setUrl(null); return; }
    const cached = urlCache.get(attId);
    if (cached) { setUrl(cached); return; }
    getAttachmentUrl(attId).then((u) => { if (alive) setUrl(u); });
    return () => { alive = false; };
  }, [attId]);
  return url;
}

// ---------------------------------------------------------------------------
// File → attachment (compression / resizing for images)
// ---------------------------------------------------------------------------
function resizeImage(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => { URL.revokeObjectURL(objUrl); resolve(file); };
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      const max = 1600;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) { resolve(file); return; }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Falha ao comprimir imagem"))), "image/jpeg", 0.82);
    };
    img.src = objUrl;
  });
}

export async function fileToAttachment(file: File, kind: Attachment["kind"]): Promise<NewAttachment> {
  if (file.type.startsWith("image/")) {
    const blob = await resizeImage(file);
    return { name: file.name, kind, mime: "image/jpeg", blob };
  }
  return { name: file.name, kind, mime: file.type || "application/octet-stream", blob: file };
}
