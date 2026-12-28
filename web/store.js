// Everything the reader owns stays in this browser's database.
let db; const NAMES = ['books','secs','imgs','kept','kv','ans'];
const opened = new Promise((ok, no) => { const r = indexedDB.open('gloss', 1); r.onupgradeneeded = () => NAMES.forEach(n => r.result.createObjectStore(n)); r.onsuccess = () => ok(db = r.result); r.onerror = () => no(r.error); });
// Safari can refuse to store Blobs (always in private browsing), so pictures are kept as bytes and turned back when read.
const packed = new WeakMap(), toBlob = v => { const b = new Blob([v.bytes], {type: v.type}); packed.set(b, v); return b; };
async function pack(v) { if (v instanceof Blob) { if (!packed.has(v)) packed.set(v, {bytes: await v.arrayBuffer(), type: v.type}); return packed.get(v); } return v?.cover instanceof Blob ? {...v, cover: await pack(v.cover)} : v; }
const unpack = v => v?.bytes ? toBlob(v) : v?.cover?.bytes ? {...v, cover: toBlob(v.cover)} : v;
const fail = t => t.error || new Error('This browser didn’t let Gloss save. Check that you’re not in a private tab.');
const run = async (n, mode, f) => { await opened; return new Promise((ok, no) => { const t = db.transaction(n, mode), r = f(t.objectStore(n)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(fail(t)); }); };
export const get = async (n, k) => unpack(await run(n, 'readonly', s => s.get(k)));
export const all = async n => (await run(n, 'readonly', s => s.getAll())).map(unpack);
export const put = async (n, k, v) => { const x = await pack(v); return run(n, 'readwrite', s => { s.put(x, k); }); };
export const del = (n, k) => run(n, 'readwrite', s => { s.delete(k); });
export const prefix = p => IDBKeyRange.bound(p, p + '\uffff');
export async function addBook(id, p) { await opened; const book = await pack(p.book), imgs = {}; for (const k in p.imgs) imgs[k] = await pack(p.imgs[k]); return new Promise((ok, no) => { const t = db.transaction(['books','secs','imgs'], 'readwrite'); t.objectStore('books').put(book, id); p.secs.forEach((s, i) => t.objectStore('secs').put(s, id + '/' + String(i).padStart(5, '0'))); for (const k in imgs) t.objectStore('imgs').put(imgs[k], id + '/' + k); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(fail(t)); }); }
export async function dropBook(id) { await opened; return new Promise((ok, no) => { const t = db.transaction(['books','secs','imgs','ans'], 'readwrite'); t.objectStore('books').delete(id); for (const n of ['secs','imgs','ans']) t.objectStore(n).delete(prefix(id + '/')); t.oncomplete = () => ok(); t.onerror = () => no(fail(t)); }); }
export const sec = (id, n) => get('secs', id + '/' + String(n).padStart(5, '0'));
export const secsOf = (id, to) => run('secs', 'readonly', s => s.getAll(IDBKeyRange.bound(id + '/', id + '/' + String(to).padStart(5, '0'))));
