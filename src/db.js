/* ASL Hub storage: IndexedDB on this device only.
 *
 * Database "sign-dictionary". The original single-file app used version 2.
 * Version 3 changes no records: the upgrade only makes sure every store exists.
 * After opening, a one-time "schemaMeta" note is written to kv with the record
 * counts that were found, so a grown-up can see that everything carried over.
 * Running it again does nothing (idempotent).
 */
// The Dev Kit tester runs the app with ?sandbox=1 against its own made-up database,
// so on-device tests never touch real student work.
export const SANDBOX = typeof location !== 'undefined' && new URLSearchParams(location.search).has('sandbox');
export const SANDBOX_DB = 'asl-hub-sandbox';
export const DB_NAME = SANDBOX ? SANDBOX_DB : 'sign-dictionary';
export const DB_VERSION = 3;
export const STORES = ['words', 'media', 'projects', 'slt', 'kv', 'profiles', 'phrases', 'messages', 'attempts'];
export const META_KEY = 'schemaMeta';

let dbp = null;

export function openDB(idb = globalThis.indexedDB) {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (!idb) return rej(new Error('This browser cannot save data.'));
    let oldVersion = 0;
    const r = idb.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = (ev) => {
      oldVersion = ev.oldVersion || 0;
      const d = r.result;
      // Non-destructive: only create stores that are missing. Never delete or rewrite records.
      for (const s of STORES) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: s === 'kv' ? 'k' : 'id' });
    };
    r.onsuccess = async () => {
      const d = r.result;
      d.onversionchange = () => d.close();
      try { await writeMetaOnce(d, oldVersion); } catch (e) { /* the note is optional; data is untouched */ }
      res(d);
    };
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('Close other ASL Hub tabs, then reload.'));
  });
  dbp.catch(() => { dbp = null; });
  return dbp;
}

/** Test helper: forget the cached connection. */
export function resetDBCache() { dbp = null; }

function req2p(req) { return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); }); }

export async function countAll(d) {
  const t = d.transaction(STORES, 'readonly');
  const counts = {};
  await Promise.all(STORES.filter((s) => s !== 'kv').map(async (s) => { counts[s] = await req2p(t.objectStore(s).count()); }));
  return counts;
}

async function writeMetaOnce(d, oldVersion) {
  const existing = await req2p(d.transaction('kv', 'readonly').objectStore('kv').get(META_KEY));
  if (existing && existing.v && existing.v.version >= DB_VERSION) return existing.v;
  const counts = await countAll(d);
  const v = {
    version: DB_VERSION,
    // 0 = brand-new device; 1 or 2 = data from the original app
    migratedFrom: oldVersion || null,
    migratedAt: new Date().toISOString(),
    counts
  };
  const t = d.transaction('kv', 'readwrite');
  t.objectStore('kv').put({ k: META_KEY, v });
  await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  return v;
}

export async function getMeta() {
  const d = await openDB();
  const row = await req2p(d.transaction('kv', 'readonly').objectStore('kv').get(META_KEY));
  return row ? row.v : null;
}
