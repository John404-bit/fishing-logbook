// The only module that knows where data is stored.
// To add a backend later, keep these function signatures and replace the bodies.

const DB_NAME = 'angel-logbuch';
let dbPromise;

function open() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('catches', { keyPath: 'id' });
      req.result.createObjectStore('photos'); // key: catch id, value: Blob
      req.result.createObjectStore('meta');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbPromise = undefined; reject(req.error); };
  });
  return dbPromise;
}

/** Runs work(tx) and resolves with the result of its request once the transaction is committed. */
async function run(stores, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const req = work(tx);
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export async function listCatches() {
  const all = await run('catches', 'readonly', (tx) => tx.objectStore('catches').getAll());
  return all.sort((a, b) => b.caughtAt.localeCompare(a.caughtAt));
}

export const getCatch = (id) => run('catches', 'readonly', (tx) => tx.objectStore('catches').get(id));
export const getPhoto = (id) => run('photos', 'readonly', (tx) => tx.objectStore('photos').get(id));

/** photo: Blob = replace, null = remove, undefined = leave as it is */
export function saveCatch(entry, photo) {
  return run(['catches', 'photos'], 'readwrite', (tx) => {
    tx.objectStore('catches').put(entry);
    if (photo) tx.objectStore('photos').put(photo, entry.id);
    if (photo === null) tx.objectStore('photos').delete(entry.id);
  });
}

/** Changes single fields in one transaction, so background updates never overwrite an edit. */
export function patchCatch(id, change) {
  return run('catches', 'readwrite', (tx) => {
    const store = tx.objectStore('catches');
    const req = store.get(id);
    req.onsuccess = () => {
      const patch = req.result && change(req.result);
      if (patch) store.put({ ...req.result, ...patch, updatedAt: new Date().toISOString() });
    };
  });
}

export function deleteCatch(id) {
  return run(['catches', 'photos'], 'readwrite', (tx) => {
    tx.objectStore('catches').delete(id);
    tx.objectStore('photos').delete(id);
  });
}

export const getMeta = (key) => run('meta', 'readonly', (tx) => tx.objectStore('meta').get(key));
export const setMeta = (key, value) => run('meta', 'readwrite', (tx) => tx.objectStore('meta').put(value, key));
