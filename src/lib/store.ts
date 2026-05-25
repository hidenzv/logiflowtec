import { useSyncExternalStore } from "react";

export type DeliveryStatus = "Pendente" | "Em rota" | "Entregue" | "Cancelado";
export type CollectStatus = "Pendente" | "Em rota" | "Coletado" | "Cancelado";
export type VehicleStatus = "Disponível" | "Em rota" | "Manutenção" | "Inativo";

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
}

export interface RomaneioPhoto {
  id: string;
  groupBy: "cidade" | "motorista";
  groupKey: string;
  name: string;
  dataUrl: string;
  createdAt: string;
}

export interface Collect {
  id: string;
  data: string;
  fornecedor: string;
  cidade: string;
  veiculo: string;
  responsavel: string;
  horario: string;
  observacoes: string;
  status: CollectStatus;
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
  romaneioPhotos: RomaneioPhoto[];
}

const KEY = "logistica_db_v1";

const seed = (): DB => ({
  deliveries: [
    { id: id(), data: today(), cliente: "Mercado Central", pedido: "PED-1042", cidade: "São Paulo", veiculo: "ABC-1D23", motorista: "Carlos Silva", responsavel: "Operação", valorEntrega: 180, valorCidade: 120, status: "Em rota", observacoes: "Entregar até 16h" },
    { id: id(), data: today(), cliente: "Padaria do João", pedido: "PED-1043", cidade: "Guarulhos", veiculo: "DEF-4E56", motorista: "Marcos Lima", responsavel: "Operação", valorEntrega: 95, valorCidade: 60, status: "Entregue", observacoes: "" },
    { id: id(), data: today(), cliente: "Restaurante Bella", pedido: "PED-1044", cidade: "Osasco", veiculo: "ABC-1D23", motorista: "Carlos Silva", responsavel: "Operação", valorEntrega: 140, valorCidade: 80, status: "Pendente", observacoes: "Cliente preferencial" },
    { id: id(), data: today(), cliente: "Loja Top Moda", pedido: "PED-1045", cidade: "São Bernardo", veiculo: "GHI-7F89", motorista: "Ana Souza", responsavel: "Operação", valorEntrega: 220, valorCidade: 150, status: "Entregue", observacoes: "" },
    { id: id(), data: today(), cliente: "Atacado União", pedido: "PED-1046", cidade: "Santo André", veiculo: "GHI-7F89", motorista: "Ana Souza", responsavel: "Operação", valorEntrega: 310, valorCidade: 200, status: "Pendente", observacoes: "Carga frágil" },
  ],
  collects: [
    { id: id(), data: today(), fornecedor: "Distribuidora ABC", cidade: "Campinas", veiculo: "DEF-4E56", responsavel: "Marcos Lima", horario: "09:00", observacoes: "Carga paletizada", status: "Coletado" },
    { id: id(), data: today(), fornecedor: "Indústria XPTO", cidade: "Jundiaí", veiculo: "ABC-1D23", responsavel: "Carlos Silva", horario: "14:30", observacoes: "", status: "Em rota" },
  ],
  vehicles: [
    { id: id(), placa: "ABC-1D23", modelo: "Fiat Fiorino", tipo: "Utilitário", motorista: "Carlos Silva", status: "Em rota", observacoes: "" },
    { id: id(), placa: "DEF-4E56", modelo: "Mercedes Sprinter", tipo: "Van", motorista: "Marcos Lima", status: "Em rota", observacoes: "Revisão em 30 dias" },
    { id: id(), placa: "GHI-7F89", modelo: "VW Delivery", tipo: "Caminhão", motorista: "Ana Souza", status: "Disponível", observacoes: "" },
    { id: id(), placa: "JKL-0M12", modelo: "Honda CG 160", tipo: "Moto", motorista: "—", status: "Disponível", observacoes: "" },
  ],
  romaneioPhotos: [],
});

function id() { return Math.random().toString(36).slice(2, 10); }
function today() { return new Date().toISOString().slice(0, 10); }

function load(): DB {
  if (typeof window === "undefined") return { deliveries: [], collects: [], vehicles: [] };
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

const emptyDB: DB = { deliveries: [], collects: [], vehicles: [], romaneioPhotos: [] };

function normalizeDB(data: Partial<DB>): DB {
  return {
    deliveries: Array.isArray(data.deliveries) ? data.deliveries : [],
    collects: Array.isArray(data.collects) ? data.collects : [],
    vehicles: Array.isArray(data.vehicles) ? data.vehicles : [],
    romaneioPhotos: Array.isArray(data.romaneioPhotos) ? data.romaneioPhotos : [],
  };
}

let state: DB = typeof window !== "undefined" ? load() : emptyDB;
const listeners = new Set<() => void>();

function persist() {
  if (typeof window !== "undefined") localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) { listeners.add(l); return () => listeners.delete(l); }
function getSnapshot() { return state; }
function getServerSnapshot(): DB { return emptyDB; }

export function useDB() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export const db = {
  newId: id,
  today,
  // Deliveries
  addDelivery(d: Omit<Delivery, "id">) { state = { ...state, deliveries: [{ ...d, id: id() }, ...state.deliveries] }; persist(); },
  updateDelivery(d: Delivery) { state = { ...state, deliveries: state.deliveries.map(x => x.id === d.id ? d : x) }; persist(); },
  removeDelivery(id_: string) { state = { ...state, deliveries: state.deliveries.filter(x => x.id !== id_) }; persist(); },
  duplicateDelivery(id_: string) {
    const d = state.deliveries.find(x => x.id === id_); if (!d) return;
    state = { ...state, deliveries: [{ ...d, id: id(), pedido: d.pedido + "-CÓPIA", status: "Pendente" }, ...state.deliveries] }; persist();
  },
  // Collects
  addCollect(c: Omit<Collect, "id">) { state = { ...state, collects: [{ ...c, id: id() }, ...state.collects] }; persist(); },
  updateCollect(c: Collect) { state = { ...state, collects: state.collects.map(x => x.id === c.id ? c : x) }; persist(); },
  removeCollect(id_: string) { state = { ...state, collects: state.collects.filter(x => x.id !== id_) }; persist(); },
  // Vehicles
  addVehicle(v: Omit<Vehicle, "id">) { state = { ...state, vehicles: [{ ...v, id: id() }, ...state.vehicles] }; persist(); },
  updateVehicle(v: Vehicle) { state = { ...state, vehicles: state.vehicles.map(x => x.id === v.id ? v : x) }; persist(); },
  removeVehicle(id_: string) { state = { ...state, vehicles: state.vehicles.filter(x => x.id !== id_) }; persist(); },
  // Romaneio photos
  addRomaneioPhoto(photo: Omit<RomaneioPhoto, "id" | "createdAt">) { state = { ...state, romaneioPhotos: [{ ...photo, id: id(), createdAt: new Date().toISOString() }, ...state.romaneioPhotos] }; persist(); },
  removeRomaneioPhoto(id_: string) { state = { ...state, romaneioPhotos: state.romaneioPhotos.filter(x => x.id !== id_) }; persist(); },
  resetAll() { state = seed(); persist(); },
  clearAll() { state = { deliveries: [], collects: [], vehicles: [] }; persist(); },
  exportJSON() { return JSON.stringify(state, null, 2); },
  importJSON(json: string) { state = normalizeDB(JSON.parse(json)); persist(); },
};
