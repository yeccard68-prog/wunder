// The public content on this device (IndexedDB): it is shown at once at the next start, while the app asks the server
// for news in the background (lib/content-sync.ts). Until January 2027 it lay in localStorage, which is too small for
// it on some devices (Safari: about 2.5 million characters; 4,600 questions are 3.4 million).
// Nothing personal is kept here. Every failure simply means: no copy.
const DB = "wunder", STORE = "content";
/** Some browsers never answer the first request for a database – the app must not wait for one that hangs. */
const PATIENCE = 1500;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(new Error("blocked"));
  });
}
async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode), r = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(r.result as T);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
const patient = <T>(p: Promise<T>, otherwise: T): Promise<T> =>
  Promise.race([p, new Promise<T>((resolve) => setTimeout(() => resolve(otherwise), PATIENCE))]).catch(() => otherwise);

/** What was stored under this name, or null. Kept as text: one long text is read much faster than thousands of small records. */
export async function readCache<T>(key: string): Promise<T | null> {
  if (typeof indexedDB === "undefined") return null;
  const text = await patient(run<string | undefined>("readonly", (s) => s.get(key)), undefined);
  try {
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
}
export async function writeCache(key: string, value: unknown): Promise<boolean> {
  if (typeof indexedDB === "undefined") return false;
  return run("readwrite", (s) => s.put(JSON.stringify(value), key)).then(() => true, () => false);
}
