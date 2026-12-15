// Local storage only: scripts and runs in IndexedDB, small settings in localStorage. Nothing leaves the machine.
const DB_NAME = 'stagefright';
const PREFIX = 'stagefright.';
const DEFAULTS = { consentAt: null, telemetry: false, showLivePulse: false, faceOnly: false };

let dbPromise = null;
function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => {
      const d = open.result;
      d.createObjectStore('scripts', { keyPath: 'id' });
      d.createObjectStore('runs', { keyPath: 'id' }).createIndex('scriptId', 'scriptId');
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  return dbPromise;
}

const done = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

// Runs fn inside one transaction and resolves after it commits.
async function inTx(stores, mode, fn) {
  const t = (await db()).transaction(stores, mode);
  const committed = new Promise((resolve, reject) => {
    t.oncomplete = resolve;
    t.onerror = t.onabort = () => reject(t.error);
  });
  committed.catch(() => {}); // a failed request already rejects below; avoid a second unhandled rejection
  const out = fn(t);
  const value = out instanceof IDBRequest ? await done(out) : out;
  await committed;
  return value;
}

export async function listScripts() {
  const all = await inTx(['scripts'], 'readonly', (t) => t.objectStore('scripts').getAll());
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getScript(id) {
  return inTx(['scripts'], 'readonly', (t) => t.objectStore('scripts').get(id));
}

export async function saveScript({ id, title, text }) {
  const now = Date.now();
  const prev = id ? await getScript(id) : null;
  const script = { id: id ?? crypto.randomUUID(), title: String(title), text: String(text), createdAt: prev?.createdAt ?? now, updatedAt: now };
  await inTx(['scripts'], 'readwrite', (t) => t.objectStore('scripts').put(script));
  return script;
}

export async function deleteScript(id) {
  await inTx(['scripts', 'runs'], 'readwrite', (t) => {
    t.objectStore('scripts').delete(id);
    const cursor = t.objectStore('runs').index('scriptId').openKeyCursor(IDBKeyRange.only(id));
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (!c) return;
      t.objectStore('runs').delete(c.primaryKey);
      c.continue();
    };
  });
}

export async function listRuns(scriptId) {
  const runs = await inTx(['runs'], 'readonly', (t) => t.objectStore('runs').index('scriptId').getAll(IDBKeyRange.only(scriptId)));
  return runs.sort((a, b) => b.createdAt - a.createdAt);
}

export async function countRuns() {
  return inTx(['runs'], 'readonly', (t) => t.objectStore('runs').count());
}

export async function getRun(id) {
  return inTx(['runs'], 'readonly', (t) => t.objectStore('runs').get(id));
}

// Only the fields of a run record are written; anything else on the object is dropped.
export async function saveRun(run) {
  const { id, scriptId, createdAt, sim, cues, visits, endT, phases, baseline, samples, result } = run;
  const rec = { id: id ?? crypto.randomUUID(), scriptId, createdAt: createdAt ?? Date.now(), sim: !!sim, cues, visits, endT, phases, baseline, samples, result };
  await inTx(['runs'], 'readwrite', (t) => t.objectStore('runs').put(rec));
  return rec;
}

export async function deleteRun(id) {
  await inTx(['runs'], 'readwrite', (t) => t.objectStore('runs').delete(id));
}

export async function deleteAll() {
  await inTx(['scripts', 'runs'], 'readwrite', (t) => {
    t.objectStore('scripts').clear();
    t.objectStore('runs').clear();
  });
  for (const k of Object.keys(DEFAULTS)) localStorage.removeItem(PREFIX + k);
}

export const settings = {
  get(key) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw == null ? DEFAULTS[key] : JSON.parse(raw);
    } catch {
      return DEFAULTS[key];
    }
  },
  set(key, value) {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  },
};
