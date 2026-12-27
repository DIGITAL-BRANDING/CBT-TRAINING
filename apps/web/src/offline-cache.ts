/**
 * Keeps a copy of read-only study data so those pages still open without a connection.
 * Only the paths listed here are saved. Wallet, service orders (they carry PINs), identity checks,
 * sign-in and staff pages are deliberately left out: a cyber café computer is shared.
 */
const DB_NAME = 'kindness-offline-cache-v1';
const STORE = 'responses';

const PUBLIC = [/^\/exam-bodies$/, /^\/news(\?|$)/, /^\/library\/books$/, /^\/assist\/services$/, /^\/teachers(\?|$)/, /^\/pricing$/];
const PERSONAL = [/^\/library\/mine$/, /^\/library\/books\/[^/]+\/read$/, /^\/questions(\?|$)/, /^\/questions\/years(\?|$)/,
  /^\/assist\/requests$/, /^\/teachers\/lessons$/, /^\/notifications$/];

/** Where a response is kept, or null if it must not be saved. */
export function cacheKey(path: string, userId?: string): string | null {
  if (PUBLIC.some(pattern => pattern.test(path))) return 'public ' + path;
  if (userId && PERSONAL.some(pattern => pattern.test(path))) return 'user:' + userId + ' ' + path;
  return null;
}

let opening: Promise<IDBDatabase> | undefined;
function database(): Promise<IDBDatabase> {
  if (!opening) opening = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore(STORE); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { opening = undefined; reject(request.error); };
  });
  return opening;
}
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await database()).transaction(STORE, mode);
  return new Promise<T>((resolve, reject) => {
    const request = work(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
// Saving is a convenience: a full or blocked storage must never break an online request.
export async function saveResponse(key: string, data: unknown) {
  try { await run('readwrite', store => store.put(data, key)); } catch { /* Storage unavailable. */ }
}
export async function savedResponse<T>(key: string): Promise<T | undefined> {
  try { return await run('readonly', store => store.get(key)) as T | undefined; } catch { return undefined; }
}
/** Removes everything saved for signed-in users. Public data stays. */
export async function clearPersonalResponses() {
  try { await run('readwrite', store => store.delete(IDBKeyRange.bound('user:', 'user:\uffff'))); } catch { /* Storage unavailable. */ }
}
