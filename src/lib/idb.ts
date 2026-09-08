// Minimal IndexedDB wrapper — local, unlimited (GBs) storage for records, image blobs and settings.
const DB_NAME = "logistica_v2";
const DB_VERSION = 1;
export const STORES = { records: "records", blobs: "blobs", settings: "settings" } as const;
type StoreName = (typeof STORES)[keyof typeof STORES];

let dbPromise: Promise<IDBDatabase> | null = null;

export function hasIDB() {
  return typeof window !== "undefined" && typeof indexedDB !== "undefined";
}

export function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      for (const name of Object.values(STORES)) {
        if (!d.objectStoreNames.contains(name)) d.createObjectStore(name);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("IndexedDB bloqueado"));
  });
  return dbPromise;
}

function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return openDB().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const t = d.transaction(store, mode);
        const s = t.objectStore(store);
        let result: T | undefined;
        const r = fn(s);
        if (r) r.onsuccess = () => { result = r.result; };
        t.oncomplete = () => resolve(result as T);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      }),
  );
}

export const idb = {
  get<T = unknown>(store: StoreName, key: string) { return tx<T | undefined>(store, "readonly", (s) => s.get(key) as IDBRequest<T | undefined>); },
  set(store: StoreName, key: string, value: unknown) { return tx<IDBValidKey>(store, "readwrite", (s) => s.put(value, key)); },
  del(store: StoreName, key: string) { return tx<undefined>(store, "readwrite", (s) => s.delete(key)); },
  delMany(store: StoreName, keys: string[]) {
    if (!keys.length) return Promise.resolve();
    return tx<void>(store, "readwrite", (s) => { keys.forEach((k) => s.delete(k)); });
  },
  setMany(store: StoreName, entries: [string, unknown][]) {
    if (!entries.length) return Promise.resolve();
    return tx<void>(store, "readwrite", (s) => { entries.forEach(([k, v]) => s.put(v, k)); });
  },
  keys(store: StoreName) { return tx<IDBValidKey[]>(store, "readonly", (s) => s.getAllKeys()); },
  clear(store: StoreName) { return tx<undefined>(store, "readwrite", (s) => s.clear()); },
};

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
