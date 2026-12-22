// The copy of the data kept on this device, so every screen can open offline.
// One snapshot, replaced after each sync, deleted on sign-out.

const DB = 'aine-backoffice';
const STORE = 'snapshot';
const KEY = 'current';

function memoryCache() {
  let value = null;
  return {
    async read() { return value ? structuredClone(value) : null; },
    async write(snapshot) { value = structuredClone(snapshot); },
    async clear() { value = null; },
  };
}

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function run(mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(req?.result); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  }));
}

function indexedDbCache() {
  return {
    async read() { return (await run('readonly', (s) => s.get(KEY))) ?? null; },
    async write(snapshot) { await run('readwrite', (s) => s.put(snapshot, KEY)); },
    async clear() { await run('readwrite', (s) => s.delete(KEY)); },
  };
}

export function createCache(kind = 'indexeddb') {
  if (kind === 'memory' || typeof indexedDB === 'undefined') return memoryCache();
  return indexedDbCache();
}
