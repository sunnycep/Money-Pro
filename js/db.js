// db.js — IndexedDB wrapper for AZV Ledger
// Every record carries: id (uuid), updatedAt (ms epoch), deleted (bool, for tombstones)

const DB_NAME = 'azv-ledger';
const DB_VERSION = 1;
const STORES = ['accounts', 'categories', 'transactions', 'budgets', 'settings'];

let _db = null;

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function openDB() {
  return new Promise((resolve, reject) => {
    if (_db) return resolve(_db);
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      for (const store of STORES) {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, { keyPath: 'id' });
        }
      }
    };
    req.onsuccess = (e) => { _db = e.target.result; resolve(_db); };
    req.onerror = (e) => reject(e.target.error);
  });
}

function tx(storeName, mode = 'readonly') {
  return openDB().then(db => db.transaction(storeName, mode).objectStore(storeName));
}

const DB = {
  uuid,

  async getAll(store) {
    const os = await tx(store);
    return new Promise((resolve, reject) => {
      const req = os.getAll();
      req.onsuccess = () => resolve(req.result.filter(r => !r.deleted));
      req.onerror = () => reject(req.error);
    });
  },

  // includes tombstones — used by sync engine
  async getAllRaw(store) {
    const os = await tx(store);
    return new Promise((resolve, reject) => {
      const req = os.getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  async get(store, id) {
    const os = await tx(store);
    return new Promise((resolve, reject) => {
      const req = os.get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  },

  async put(store, record) {
    if (!record.id) record.id = uuid();
    record.updatedAt = Date.now();
    const os = await tx(store, 'readwrite');
    return new Promise((resolve, reject) => {
      const req = os.put(record);
      req.onsuccess = () => { resolve(record); window.dispatchEvent(new CustomEvent('data-changed', { detail: { store } })); };
      req.onerror = () => reject(req.error);
    });
  },

  // soft delete so sync can propagate removal to other devices
  async remove(store, id) {
    const existing = await this.get(store, id);
    if (!existing) return;
    existing.deleted = true;
    existing.updatedAt = Date.now();
    const os = await tx(store, 'readwrite');
    return new Promise((resolve, reject) => {
      const req = os.put(existing);
      req.onsuccess = () => { resolve(); window.dispatchEvent(new CustomEvent('data-changed', { detail: { store } })); };
      req.onerror = () => reject(req.error);
    });
  },

  // used by the sync engine to write a merged record set without bumping updatedAt
  async putRaw(store, record) {
    const os = await tx(store, 'readwrite');
    return new Promise((resolve, reject) => {
      const req = os.put(record);
      req.onsuccess = () => resolve(record);
      req.onerror = () => reject(req.error);
    });
  },

  async clearStore(store) {
    const os = await tx(store, 'readwrite');
    return new Promise((resolve, reject) => {
      const req = os.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },

  async getSetting(key, fallback = null) {
    const rec = await this.get('settings', key);
    return rec ? rec.value : fallback;
  },

  async setSetting(key, value) {
    return this.putRaw('settings', { id: key, value, updatedAt: Date.now() });
  },

  STORES,
};

window.DB = DB;
