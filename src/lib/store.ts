import { useEffect, useState, useSyncExternalStore } from "react";
import { idb, STORES, hasIDB, dataUrlToBlob, blobToDataUrl } from "@/lib/idb";

// ---------------------------------------------------------------------------
// Operation kinds & statuses
// ---------------------------------------------------------------------------
export type OperationKind = "Entrega" | "Retirada" | "Coleta";
export const OPERATION_KINDS: OperationKind[] = ["Entrega", "Retirada", "Coleta"];

type BaseStatus = "Pendente" | "Agendada" | "Em preparação" | "Em rota" | "Cancelada" | "Não realizada";
export type DeliveryStatus = BaseStatus | "Entregue";
export type PickupStatus = BaseStatus | "Retirada realizada";
export type CollectStatus = BaseStatus | "Coleta realizada";
export type AnyStatus = DeliveryStatus | PickupStatus | CollectStatus;
export type VehicleStatus = "Disponível" | "Em rota" | "Manutenção" | "Inativo";

export const DONE_STATUS: Record<OperationKind, AnyStatus> = { Entrega: "Entregue", Retirada: "Retirada realizada", Coleta: "Coleta realizada" };
export const STATUS_OPTIONS: Record<OperationKind, AnyStatus[]> = {
  Entrega: ["Pendente", "Agendada", "Em preparação", "Em rota", "Entregue", "Cancelada", "Não realizada"],
  Retirada: ["Pendente", "Agendada", "Em preparação", "Em rota", "Retirada realizada", "Cancelada", "Não realizada"],
  Coleta: ["Pendente", "Agendada", "Em preparação", "Em rota", "Coleta realizada", "Cancelada", "Não realizada"],
};
export const ALL_STATUSES: AnyStatus[] = ["Pendente", "Agendada", "Em preparação", "Em rota", "Entregue", "Retirada realizada", "Coleta realizada", "Cancelada", "Não realizada"];
export const isDone = (s: string) => s === "Entregue" || s === "Retirada realizada" || s === "Coleta realizada" || s === "Coletado";
export const isCancelled = (s: string) => s === "Cancelada" || s === "Cancelado" || s === "Não realizada";
export const isOpen = (s: string) => !isDone(s) && !isCancelled(s);

/** Maps legacy status names to the current vocabulary. */
export function normalizeStatus(s: any, kind: OperationKind): AnyStatus {
  const v = String(s ?? "Pendente");
  if (v === "Cancelado") return "Cancelada";
  if (v === "Coletado") return "Coleta realizada";
  if (v === "Retirado") return "Retirada realizada";
  if ((STATUS_OPTIONS[kind] as string[]).includes(v)) return v as AnyStatus;
  return "Pendente";
}

// ---------------------------------------------------------------------------
// Records
// ---------------------------------------------------------------------------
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

export interface Address {
  cep: string;
  endereco: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  estado: string;
}
export const emptyAddress = (): Address => ({ cep: "", endereco: "", numero: "", complemento: "", bairro: "", cidade: "", estado: "" });

/** Fields shared by Entrega, Retirada and Coleta. */
export interface OperationBase {
  id: string;
  pedido: string;          // Número / ID da operação
  data: string;            // yyyy-mm-dd
  horario: string;         // HH:mm previsto
  cliente: string;
  clienteId?: string;      // link to Customer
  responsavel: string;     // contato / responsável no cliente
  telefone: string;
  endereco: Address;
  cidade: string;          // kept in sync with endereco.cidade (legacy consumers)
  veiculo: string;
  motorista: string;
  material: string;
  quantidade: string;
  observacoes: string;
  attachments: Attachment[];
  createdAt?: string;
  finalizadoEm?: string;
}

export interface Delivery extends OperationBase {
  valorEntrega: number;
  valorCidade: number;
  status: DeliveryStatus;
}
export interface Pickup extends OperationBase {
  status: PickupStatus;
}
export interface Collect extends OperationBase {
  /** Legacy alias of `cliente` (kept in sync). */
  fornecedor: string;
  status: CollectStatus;
}
export type AnyOperation = Delivery | Pickup | Collect;

export interface Vehicle {
  id: string;
  placa: string;
  modelo: string;
  tipo: "Caminhão" | "Van" | "Utilitário" | "Moto" | "Carro";
  motorista: string;
  status: VehicleStatus;
  observacoes: string;
}

export interface Customer {
  id: string;
  nome: string;
  telefone: string;
  email: string;
  documento: string; // CPF/CNPJ
  responsavel: string;
  endereco: Address;
  observacoes: string;
  createdAt: string;
}

interface DB {
  deliveries: Delivery[];
  pickups: Pickup[];
  collects: Collect[];
  vehicles: Vehicle[];
  customers: Customer[];
}

export type NewAttachment = { name: string; kind: Attachment["kind"]; mime: string; blob: Blob };

const LEGACY_KEY = "logistica_db_v1";
const REC_KEYS: (keyof DB)[] = ["deliveries", "pickups", "collects", "vehicles", "customers"];
export const KIND_KEY: Record<OperationKind, "deliveries" | "pickups" | "collects"> = { Entrega: "deliveries", Retirada: "pickups", Coleta: "collects" };

function id() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function today() { return new Date().toISOString().slice(0, 10); }

const seed = (): DB => normalizeDB({
  deliveries: [
    { id: id(), data: today(), cliente: "Mercado Central", pedido: "PED-1042", cidade: "São Paulo", veiculo: "ABC-1D23", motorista: "Carlos Silva", responsavel: "Operação", valorEntrega: 180, valorCidade: 120, status: "Em rota", observacoes: "Entregar até 16h", attachments: [] },
    { id: id(), data: today(), cliente: "Padaria do João", pedido: "PED-1043", cidade: "Guarulhos", veiculo: "DEF-4E56", motorista: "Marcos Lima", responsavel: "Operação", valorEntrega: 95, valorCidade: 60, status: "Entregue", observacoes: "", attachments: [] },
    { id: id(), data: today(), cliente: "Restaurante Bella", pedido: "PED-1044", cidade: "Osasco", veiculo: "ABC-1D23", motorista: "Carlos Silva", responsavel: "Operação", valorEntrega: 140, valorCidade: 80, status: "Pendente", observacoes: "Cliente preferencial", attachments: [] },
  ],
  collects: [
    { id: id(), data: today(), fornecedor: "Distribuidora ABC", pedido: "COL-2001", cidade: "Campinas", veiculo: "DEF-4E56", responsavel: "Marcos Lima", horario: "09:00", observacoes: "Carga paletizada", status: "Coleta realizada", attachments: [] },
    { id: id(), data: today(), fornecedor: "Indústria XPTO", pedido: "COL-2002", cidade: "Jundiaí", veiculo: "ABC-1D23", responsavel: "Carlos Silva", horario: "14:30", observacoes: "", status: "Em rota", attachments: [] },
  ],
  vehicles: [
    { id: id(), placa: "ABC-1D23", modelo: "Fiat Fiorino", tipo: "Utilitário", motorista: "Carlos Silva", status: "Em rota", observacoes: "" },
    { id: id(), placa: "DEF-4E56", modelo: "Mercedes Sprinter", tipo: "Van", motorista: "Marcos Lima", status: "Em rota", observacoes: "Revisão em 30 dias" },
    { id: id(), placa: "GHI-7F89", modelo: "VW Delivery", tipo: "Caminhão", motorista: "Ana Souza", status: "Disponível", observacoes: "" },
  ],
});

const emptyDB: DB = { deliveries: [], pickups: [], collects: [], vehicles: [], customers: [] };

function stripAtt(a: any): Attachment {
  const { dataUrl: _d, ...rest } = a ?? {};
  return { id: rest.id || id(), name: rest.name || "arquivo", kind: rest.kind || "outro", mime: rest.mime || "application/octet-stream", createdAt: rest.createdAt || new Date().toISOString(), size: rest.size };
}
const str = (v: any) => (v === undefined || v === null ? "" : String(v));

function normalizeAddress(x: any, fallbackCidade = ""): Address {
  const e = x && typeof x === "object" ? x : {};
  return {
    cep: str(e.cep), endereco: str(e.endereco ?? (typeof x === "string" ? x : "")), numero: str(e.numero), complemento: str(e.complemento),
    bairro: str(e.bairro), cidade: str(e.cidade) || fallbackCidade, estado: str(e.estado).toUpperCase().slice(0, 2),
  };
}

function normalizeOp(x: any, kind: OperationKind): OperationBase & { status: AnyStatus } {
  const endereco = normalizeAddress(x?.endereco, str(x?.cidade));
  const cliente = str(x?.cliente) || str(x?.fornecedor);
  return {
    id: str(x?.id) || id(),
    pedido: str(x?.pedido),
    data: str(x?.data) || today(),
    horario: str(x?.horario),
    cliente,
    clienteId: x?.clienteId ? str(x.clienteId) : undefined,
    responsavel: str(x?.responsavel),
    telefone: str(x?.telefone),
    endereco,
    cidade: str(x?.cidade) || endereco.cidade,
    veiculo: str(x?.veiculo),
    motorista: str(x?.motorista) || (kind === "Coleta" ? str(x?.responsavel) : ""),
    material: str(x?.material),
    quantidade: str(x?.quantidade),
    observacoes: str(x?.observacoes),
    attachments: Array.isArray(x?.attachments) ? x.attachments.map(stripAtt) : [],
    createdAt: x?.createdAt ? str(x.createdAt) : undefined,
    finalizadoEm: x?.finalizadoEm ? str(x.finalizadoEm) : undefined,
    status: normalizeStatus(x?.status, kind),
  };
}
const normDelivery = (x: any): Delivery => ({ ...normalizeOp(x, "Entrega"), valorEntrega: Number(x?.valorEntrega) || 0, valorCidade: Number(x?.valorCidade) || 0, status: normalizeStatus(x?.status, "Entrega") as DeliveryStatus });
const normPickup = (x: any): Pickup => ({ ...normalizeOp(x, "Retirada"), status: normalizeStatus(x?.status, "Retirada") as PickupStatus });
const normCollect = (x: any): Collect => { const b = normalizeOp(x, "Coleta"); return { ...b, fornecedor: b.cliente, status: normalizeStatus(x?.status, "Coleta") as CollectStatus }; };
const normCustomer = (x: any): Customer => ({
  id: str(x?.id) || id(), nome: str(x?.nome), telefone: str(x?.telefone), email: str(x?.email), documento: str(x?.documento), responsavel: str(x?.responsavel),
  endereco: normalizeAddress(x?.endereco), observacoes: str(x?.observacoes), createdAt: str(x?.createdAt) || new Date().toISOString(),
});

function normalizeDB(data: any): DB {
  const arr = (k: string) => (Array.isArray(data?.[k]) ? data[k] : []);
  return {
    deliveries: arr("deliveries").map(normDelivery),
    pickups: arr("pickups").map(normPickup),
    collects: arr("collects").map(normCollect),
    vehicles: arr("vehicles"),
    customers: arr("customers").map(normCustomer),
  };
}

/** Extracts legacy inline dataUrls into the blob store. Returns [blobId, Blob][] and mutates nothing. */
async function extractInlineBlobs(data: any): Promise<[string, Blob][]> {
  const out: [string, Blob][] = [];
  const lists = ["deliveries", "pickups", "collects"].flatMap((k) => (Array.isArray(data?.[k]) ? data[k] : []));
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
    const parts = await Promise.all(REC_KEYS.map((k) => idb.get<any[]>(STORES.records, k)));
    if (parts.some(Boolean)) {
      const raw: any = {}; REC_KEYS.forEach((k, i) => { raw[k] = parts[i]; });
      state = normalizeDB(raw);
      // ensure any newly-added store keys exist on disk (schema upgrade, non-destructive)
      const missing = REC_KEYS.filter((_, i) => !parts[i]);
      if (missing.length) await idb.setMany(STORES.records, missing.map((k) => [k, state[k]]));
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

/** Re-normalizes a record before writing so legacy/alias fields stay in sync. */
function prepare<T extends AnyOperation>(kind: OperationKind, rec: any, prev?: T): T {
  const n = kind === "Entrega" ? normDelivery(rec) : kind === "Retirada" ? normPickup(rec) : normCollect(rec);
  if (!n.createdAt) n.createdAt = prev?.createdAt ?? new Date().toISOString();
  if (isDone(n.status) && !n.finalizadoEm) n.finalizadoEm = new Date().toISOString();
  if (!isDone(n.status)) n.finalizadoEm = undefined;
  return n as T;
}

type OpInput<T extends AnyOperation> = Partial<Omit<T, "id" | "attachments" | "status">> & { status: T["status"]; attachments?: Attachment[] };

export const db = {
  newId: id,
  today,

  // ----- Generic operations (Entrega / Retirada / Coleta) -----
  list(kind: OperationKind): AnyOperation[] { return state[KIND_KEY[kind]]; },
  addOperation<T extends AnyOperation>(kind: OperationKind, input: OpInput<T>): string {
    ensureLoaded();
    const key = KIND_KEY[kind];
    const rec = prepare<T>(kind, { ...input, id: id(), attachments: input.attachments ?? [] });
    state = { ...state, [key]: [rec, ...(state[key] as T[])] };
    persist(key);
    return rec.id;
  },
  updateOperation<T extends AnyOperation>(kind: OperationKind, rec: T) {
    ensureLoaded();
    const key = KIND_KEY[kind];
    const list = state[key] as T[];
    const prev = list.find((x) => x.id === rec.id);
    const next = prepare<T>(kind, rec, prev);
    state = { ...state, [key]: list.map((x) => (x.id === rec.id ? next : x)) };
    persist(key);
  },
  removeOperation(kind: OperationKind, id_: string) {
    ensureLoaded();
    const key = KIND_KEY[kind];
    const list = state[key] as AnyOperation[];
    const rec = list.find((x) => x.id === id_);
    state = { ...state, [key]: list.filter((x) => x.id !== id_) };
    persist(key);
    if (rec) deleteBlobs(attIdsOf([rec]));
  },
  duplicateOperation(kind: OperationKind, id_: string) {
    ensureLoaded();
    const key = KIND_KEY[kind];
    const list = state[key] as AnyOperation[];
    const d = list.find((x) => x.id === id_); if (!d) return;
    const copy = prepare(kind, { ...d, id: id(), pedido: d.pedido ? d.pedido + "-CÓPIA" : "", status: "Pendente", attachments: [], createdAt: undefined, finalizadoEm: undefined });
    state = { ...state, [key]: [copy, ...list] };
    persist(key);
  },
  setStatus(kind: OperationKind, id_: string, status: AnyStatus) {
    const rec = (state[KIND_KEY[kind]] as AnyOperation[]).find((x) => x.id === id_);
    if (rec) db.updateOperation(kind, { ...rec, status } as AnyOperation);
  },
  async addOperationAttachment(kind: OperationKind, opId: string, a: NewAttachment) {
    ensureLoaded();
    const key = KIND_KEY[kind];
    const att = await storeNew(a);
    state = { ...state, [key]: (state[key] as AnyOperation[]).map((x) => (x.id === opId ? { ...x, attachments: [att, ...x.attachments] } : x)) };
    persist(key);
  },
  removeOperationAttachment(kind: OperationKind, opId: string, attId: string) {
    ensureLoaded();
    const key = KIND_KEY[kind];
    state = { ...state, [key]: (state[key] as AnyOperation[]).map((x) => (x.id === opId ? { ...x, attachments: x.attachments.filter((a) => a.id !== attId) } : x)) };
    persist(key);
    deleteBlobs([attId]);
  },

  // ----- Backwards-compatible named API -----
  addDelivery(d: OpInput<Delivery>) { return db.addOperation<Delivery>("Entrega", d); },
  updateDelivery(d: Delivery) { db.updateOperation("Entrega", d); },
  removeDelivery(id_: string) { db.removeOperation("Entrega", id_); },
  duplicateDelivery(id_: string) { db.duplicateOperation("Entrega", id_); },
  addDeliveryAttachment(deliveryId: string, a: NewAttachment) { return db.addOperationAttachment("Entrega", deliveryId, a); },
  removeDeliveryAttachment(deliveryId: string, attId: string) { db.removeOperationAttachment("Entrega", deliveryId, attId); },
  addPickup(p: OpInput<Pickup>) { return db.addOperation<Pickup>("Retirada", p); },
  updatePickup(p: Pickup) { db.updateOperation("Retirada", p); },
  removePickup(id_: string) { db.removeOperation("Retirada", id_); },
  addCollect(c: OpInput<Collect>) { return db.addOperation<Collect>("Coleta", c); },
  updateCollect(c: Collect) { db.updateOperation("Coleta", c); },
  removeCollect(id_: string) { db.removeOperation("Coleta", id_); },
  addCollectAttachment(collectId: string, a: NewAttachment) { return db.addOperationAttachment("Coleta", collectId, a); },
  removeCollectAttachment(collectId: string, attId: string) { db.removeOperationAttachment("Coleta", collectId, attId); },

  // ----- Vehicles -----
  addVehicle(v: Omit<Vehicle, "id">) { ensureLoaded(); state = { ...state, vehicles: [{ ...v, id: id() }, ...state.vehicles] }; persist("vehicles"); },
  updateVehicle(v: Vehicle) { ensureLoaded(); state = { ...state, vehicles: state.vehicles.map(x => x.id === v.id ? v : x) }; persist("vehicles"); },
  removeVehicle(id_: string) { ensureLoaded(); state = { ...state, vehicles: state.vehicles.filter(x => x.id !== id_) }; persist("vehicles"); },

  // ----- Customers -----
  addCustomer(c: Omit<Customer, "id" | "createdAt">): string {
    ensureLoaded();
    const rec = normCustomer({ ...c, id: id(), createdAt: new Date().toISOString() });
    state = { ...state, customers: [rec, ...state.customers] };
    persist("customers");
    return rec.id;
  },
  updateCustomer(c: Customer) { ensureLoaded(); state = { ...state, customers: state.customers.map(x => x.id === c.id ? normCustomer(c) : x) }; persist("customers"); },
  removeCustomer(id_: string) { ensureLoaded(); state = { ...state, customers: state.customers.filter(x => x.id !== id_) }; persist("customers"); },
  findCustomer(id_: string | undefined) { return id_ ? state.customers.find((c) => c.id === id_) : undefined; },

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
    const out = {
      version: 3,
      deliveries: await withBlobs(state.deliveries),
      pickups: await withBlobs(state.pickups),
      collects: await withBlobs(state.collects),
      vehicles: state.vehicles,
      customers: state.customers,
    };
    return JSON.stringify(out);
  },
  /** Restores a backup (v1, v2 or v3). Replaces everything, including images. */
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
    const used = new Set(attIdsOf([...state.deliveries, ...state.pickups, ...state.collects]));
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
