// Everything the reader owns stays in this browser's database.
let db; const NAMES = ['books','secs','imgs','kept','kv','ans'];
const opened = new Promise((ok, no) => { const r = indexedDB.open('gloss', 1); r.onupgradeneeded = () => NAMES.forEach(n => r.result.createObjectStore(n)); r.onsuccess = () => ok(db = r.result); r.onerror = () => no(r.error); });
const run = async (n, mode, f) => { await opened; return new Promise((ok, no) => { const t = db.transaction(n, mode), r = f(t.objectStore(n)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
export const get = (n, k) => run(n, 'readonly', s => s.get(k));
export const all = n => run(n, 'readonly', s => s.getAll());
export const put = (n, k, v) => run(n, 'readwrite', s => { s.put(v, k); });
export const del = (n, k) => run(n, 'readwrite', s => { s.delete(k); });
export const prefix = p => IDBKeyRange.bound(p, p + '\uffff');
export async function addBook(id, p) { await opened; return new Promise((ok, no) => { const t = db.transaction(['books','secs','imgs'], 'readwrite'); t.objectStore('books').put(p.book, id); p.secs.forEach((s, i) => t.objectStore('secs').put(s, id + '/' + String(i).padStart(5, '0'))); for (const k in p.imgs) t.objectStore('imgs').put(p.imgs[k], id + '/' + k); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); }); }
export async function dropBook(id) { await opened; return new Promise((ok, no) => { const t = db.transaction(['books','secs','imgs','ans'], 'readwrite'); t.objectStore('books').delete(id); for (const n of ['secs','imgs','ans']) t.objectStore(n).delete(prefix(id + '/')); t.oncomplete = () => ok(); t.onerror = () => no(t.error); }); }
export const sec = (id, n) => get('secs', id + '/' + String(n).padStart(5, '0'));
export const secsOf = (id, to) => run('secs', 'readonly', s => s.getAll(IDBKeyRange.bound(id + '/', id + '/' + String(to).padStart(5, '0'))));
