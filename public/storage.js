// On-device storage. Entries live in localStorage; voice clips and offline
// notes live in IndexedDB. Everything degrades to memory if storage is blocked.
(function (root) {
  "use strict";

  const KEY = "hisaab.entries.v1";
  const memory = { kv: {}, clips: new Map(), queue: new Map() };

  function getJSON(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) {
      return key in memory.kv ? memory.kv[key] : fallback;
    }
  }

  function setJSON(key, value) {
    memory.kv[key] = value;
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* memory only */ }
  }

  let dbPromise = null;
  function db() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open("hisaab", 1);
        req.onupgradeneeded = () => {
          req.result.createObjectStore("clips");
          req.result.createObjectStore("queue");
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  async function tx(store, mode, fn) {
    const d = await db();
    if (!d) return fn(null);
    return new Promise((resolve) => {
      try {
        const t = d.transaction(store, mode);
        const s = t.objectStore(store);
        const out = fn(s);
        t.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
        t.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }

  const api = {
    loadEntries: () => getJSON(KEY, []),
    saveEntries: (entries) => setJSON(KEY, entries),
    get: getJSON,
    set: setJSON,

    putClip: (id, blob) => tx("clips", "readwrite", (s) => (s ? s.put(blob, id) : memory.clips.set(id, blob))),
    getClip: (id) => tx("clips", "readonly", (s) => (s ? s.get(id) : { result: memory.clips.get(id) })),
    deleteClip: (id) => tx("clips", "readwrite", (s) => (s ? s.delete(id) : memory.clips.delete(id))),
    clearClips: () => tx("clips", "readwrite", (s) => (s ? s.clear() : memory.clips.clear())),

    queueAdd: (item) => tx("queue", "readwrite", (s) => (s ? s.put(item, item.id) : memory.queue.set(item.id, item))),
    queueList: () => tx("queue", "readonly", (s) => (s ? s.getAll() : { result: [...memory.queue.values()] })),
    queueRemove: (id) => tx("queue", "readwrite", (s) => (s ? s.delete(id) : memory.queue.delete(id))),
  };

  root.HisaabStore = api;
})(window);
