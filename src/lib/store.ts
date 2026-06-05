import { useSyncExternalStore } from "react";

export type DeliveryStatus = "Pendente" | "Em rota" | "Entregue" | "Cancelado";
export type CollectStatus = "Pendente" | "Em rota" | "Coletado" | "Cancelado";
export type VehicleStatus = "Disponível" | "Em rota" | "Manutenção" | "Inativo";

export interface Attachment {
  id: string;
  name: string;
  kind: "foto" | "romaneio" | "comprovante" | "assinatura" | "pdf" | "outro";
  mime: string;
  dataUrl: string;
  createdAt: string;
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

const KEY = "logistica_db_v1";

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

function id() { return Math.random().toString(36).slice(2, 10); }
function today() { return new Date().toISOString().slice(0, 10); }

const emptyDB: DB = { deliveries: [], collects: [], vehicles: [] };

function normalizeDB(data: any): DB {
  const ensureAtt = (x: any): Attachment[] => Array.isArray(x?.attachments) ? x.attachments : [];
  return {
    deliveries: Array.isArray(data?.deliveries) ? data.deliveries.map((d: any) => ({ ...d, attachments: ensureAtt(d) })) : [],
    collects: Array.isArray(data?.collects) ? data.collects.map((c: any) => ({ ...c, pedido: c.pedido ?? "", attachments: ensureAtt(c) })) : [],
    vehicles: Array.isArray(data?.vehicles) ? data.vehicles : [],
  };
}

function load(): DB {
  if (typeof window === "undefined") return emptyDB;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) {
      const s = seed();
      localStorage.setItem(KEY, JSON.stringify(s));
      return s;
    }
    return normalizeDB(JSON.parse(raw));
  } catch {
    return emptyDB;
  }
}

let state: DB = emptyDB;
let loaded = false;
const listeners = new Set<() => void>();

function ensureLoaded() {
  if (loaded || typeof window === "undefined") return false;
  state = load();
  loaded = true;
  return true;
}

function persist() {
  loaded = true;
  try {
    if (typeof window !== "undefined") localStorage.setItem(KEY, JSON.stringify(state));
  } catch (error) {
    console.error("Falha ao salvar dados locais", error);
    if (typeof window !== "undefined") {
      window.alert("Não foi possível salvar. Reduza fotos/anexos muito pesados e tente novamente.");
    }
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  if (ensureLoaded()) queueMicrotask(() => listeners.forEach((listener) => listener()));
  return () => listeners.delete(l);
}
function getSnapshot() { return state; }
function getServerSnapshot(): DB { return emptyDB; }

export function useDB() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

function makeAttachment(a: Omit<Attachment, "id" | "createdAt">): Attachment {
  return { ...a, id: id(), createdAt: new Date().toISOString() };
}

export const db = {
  newId: id,
  today,
  // Deliveries
  addDelivery(d: Omit<Delivery, "id" | "attachments"> & { attachments?: Attachment[] }) {
    ensureLoaded();
    state = { ...state, deliveries: [{ ...d, attachments: d.attachments ?? [], id: id() }, ...state.deliveries] };
    persist();
  },
  updateDelivery(d: Delivery) { ensureLoaded(); state = { ...state, deliveries: state.deliveries.map(x => x.id === d.id ? d : x) }; persist(); },
  removeDelivery(id_: string) { ensureLoaded(); state = { ...state, deliveries: state.deliveries.filter(x => x.id !== id_) }; persist(); },
  duplicateDelivery(id_: string) {
    ensureLoaded();
    const d = state.deliveries.find(x => x.id === id_); if (!d) return;
    state = { ...state, deliveries: [{ ...d, id: id(), pedido: d.pedido + "-CÓPIA", status: "Pendente", attachments: [] }, ...state.deliveries] }; persist();
  },
  addDeliveryAttachment(deliveryId: string, a: Omit<Attachment, "id" | "createdAt">) {
    ensureLoaded();
    const att = makeAttachment(a);
    state = { ...state, deliveries: state.deliveries.map(x => x.id === deliveryId ? { ...x, attachments: [att, ...x.attachments] } : x) };
    persist();
  },
  removeDeliveryAttachment(deliveryId: string, attId: string) {
    ensureLoaded();
    state = { ...state, deliveries: state.deliveries.map(x => x.id === deliveryId ? { ...x, attachments: x.attachments.filter(a => a.id !== attId) } : x) };
    persist();
  },
  // Collects
  addCollect(c: Omit<Collect, "id" | "attachments"> & { attachments?: Attachment[] }) {
    ensureLoaded();
    state = { ...state, collects: [{ ...c, attachments: c.attachments ?? [], id: id() }, ...state.collects] };
    persist();
  },
  updateCollect(c: Collect) { ensureLoaded(); state = { ...state, collects: state.collects.map(x => x.id === c.id ? c : x) }; persist(); },
  removeCollect(id_: string) { ensureLoaded(); state = { ...state, collects: state.collects.filter(x => x.id !== id_) }; persist(); },
  addCollectAttachment(collectId: string, a: Omit<Attachment, "id" | "createdAt">) {
    ensureLoaded();
    const att = makeAttachment(a);
    state = { ...state, collects: state.collects.map(x => x.id === collectId ? { ...x, attachments: [att, ...x.attachments] } : x) };
    persist();
  },
  removeCollectAttachment(collectId: string, attId: string) {
    ensureLoaded();
    state = { ...state, collects: state.collects.map(x => x.id === collectId ? { ...x, attachments: x.attachments.filter(a => a.id !== attId) } : x) };
    persist();
  },
  // Vehicles
  addVehicle(v: Omit<Vehicle, "id">) { ensureLoaded(); state = { ...state, vehicles: [{ ...v, id: id() }, ...state.vehicles] }; persist(); },
  updateVehicle(v: Vehicle) { ensureLoaded(); state = { ...state, vehicles: state.vehicles.map(x => x.id === v.id ? v : x) }; persist(); },
  removeVehicle(id_: string) { ensureLoaded(); state = { ...state, vehicles: state.vehicles.filter(x => x.id !== id_) }; persist(); },
  exportJSON() { ensureLoaded(); return JSON.stringify(state, null, 2); },
  importJSON(json: string) { state = normalizeDB(JSON.parse(json)); persist(); },
};

function resizeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(String(reader.result));
      img.onload = () => {
        const max = 1280;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) { resolve(String(reader.result)); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function fileToAttachment(file: File, kind: Attachment["kind"]): Promise<Omit<Attachment, "id" | "createdAt">> {
  return new Promise((resolve, reject) => {
    if (file.type.startsWith("image/")) {
      resizeImage(file)
        .then((dataUrl) => resolve({ name: file.name, kind, mime: "image/jpeg", dataUrl }))
        .catch(reject);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, kind, mime: file.type || "application/octet-stream", dataUrl: String(reader.result) });
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
