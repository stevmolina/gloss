// Everything the reader owns is in this browser's database. A second account on the same device gets a database of its own, so two libraries never mix.
let db; const NAMES = ['books','secs','imgs','kept','kv','ans'];
const start = n => new Promise((ok, no) => { const r = indexedDB.open(n, 1); r.onupgradeneeded = () => NAMES.forEach(n => r.result.createObjectStore(n)); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export const NAME = (() => { try { return localStorage.getItem('db') || 'gloss'; } catch { return 'gloss'; } })(); const opened = start(NAME).then(d => db = d);
// One small value in another library: which account it belongs to.
export async function other(name, k, v) { const d = await start(name); try { return await new Promise((ok, no) => { const t = d.transaction('kv', v ? 'readwrite' : 'readonly'), s = t.objectStore('kv'), r = v ? s.put(v, k) : s.get(k); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } }
// Safari can refuse to store Blobs (always in private browsing), so pictures are kept as bytes and turned back when read.
const packed = new WeakMap(), toBlob = v => { const b = new Blob([v.bytes], {type: v.type}); packed.set(b, v); return b; };
// A book on screen may carry the person's own title and cover over what it came with (see meta.js). What is saved is always what it came with.
export function unlay(b) { if (b?.orig) { for (const [k, v] of Object.entries(b.orig)) v === undefined ? delete b[k] : b[k] = v; delete b.orig; } return b; }
export const plain = b => b?.orig ? unlay({...b}) : b;
async function pack(v) { v = plain(v); if (v instanceof Blob) { if (!packed.has(v)) packed.set(v, {bytes: await v.arrayBuffer(), type: v.type}); return packed.get(v); } return v?.cover instanceof Blob ? {...v, cover: await pack(v.cover)} : v; }
const unpack = v => v?.bytes ? toBlob(v) : v?.cover?.bytes ? {...v, cover: toBlob(v.cover)} : v;
const fail = t => t.error || new Error('This browser didn’t let Gloss save. Check that you’re not in a private tab.');
const run = async (n, mode, f) => { await opened; return new Promise((ok, no) => { const t = db.transaction(n, mode), r = f(t.objectStore(n)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(fail(t)); }); };
export const get = async (n, k) => unpack(await run(n, 'readonly', s => s.get(k)));
export const all = async n => (await run(n, 'readonly', s => s.getAll())).map(unpack);
export const put = async (n, k, v) => { const x = await pack(v); return run(n, 'readwrite', s => { s.put(x, k); }); };
export const del = (n, k) => run(n, 'readwrite', s => { s.delete(k); });
// Several changes that must all be saved, or none of them. No value means delete.
export async function many(l) { if (!l.length) return; const w = await Promise.all(l.map(async ([n, k, v]) => [n, k, await pack(v)])); await opened; return new Promise((ok, no) => { const t = db.transaction([...new Set(w.map(x => x[0]))], 'readwrite'); for (const [n, k, v] of w) v === undefined ? t.objectStore(n).delete(k) : t.objectStore(n).put(v, k); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(fail(t)); }); }
// Everything in this library, when its account is deleted and the person asked for that.
export async function wipe() { await opened; return new Promise((ok, no) => { const t = db.transaction(NAMES, 'readwrite'); for (const n of NAMES) t.objectStore(n).clear(); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(fail(t)); }); }
// Everything whose key starts with p, as [the rest of the key, value]. Pictures come as bytes.
export async function under(n, p) { await opened; return new Promise((ok, no) => { const t = db.transaction(n), s = t.objectStore(n), k = s.getAllKeys(prefix(p)), v = s.getAll(prefix(p)); t.oncomplete = () => ok(k.result.map((x, i) => [x.slice(p.length), v.result[i]])); t.onerror = t.onabort = () => no(fail(t)); }); }
export const names = n => run(n, 'readonly', s => s.getAllKeys());
export const prefix = p => IDBKeyRange.bound(p, p + '\uffff');
export async function addBook(id, p, more = []) { await opened; const book = await pack(p.book), imgs = {}; for (const k in p.imgs) imgs[k] = await pack(p.imgs[k]); return new Promise((ok, no) => { const t = db.transaction(['books','secs','imgs','kv'], 'readwrite'); for (const [n, k, v] of more) v === undefined ? t.objectStore(n).delete(k) : t.objectStore(n).put(v, k); t.objectStore('books').put(book, id); p.secs.forEach((s, i) => t.objectStore('secs').put(s, id + '/' + String(i).padStart(5, '0'))); for (const k in imgs) t.objectStore('imgs').put(imgs[k], id + '/' + k); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(fail(t)); }); }
// `keep` is what stays when only the text and pictures leave this device: the book on the shelf, with its place and answers.
export async function dropBook(id, more = [], keep) { const b = keep && await pack(keep); await opened; return new Promise((ok, no) => { const t = db.transaction(['books','secs','imgs','ans','kv'], 'readwrite'); const kv = t.objectStore('kv'), audioPrefix = 'voice/' + id + '/';
  kv.delete(prefix(audioPrefix));
  if (!keep) kv.delete(prefix('scene/' + id + '/'));
  const index = kv.get('audioIndex');
  index.onsuccess = () => { if (index.result) kv.put(index.result.filter(e => !e.key.startsWith(audioPrefix)), 'audioIndex'); };
   b ? t.objectStore('books').put(b, id) : t.objectStore('books').delete(id); for (const [n, k, v] of more) v === undefined ? t.objectStore(n).delete(k) : t.objectStore(n).put(v, k); for (const n of keep ? ['secs','imgs'] : ['secs','imgs','ans']) t.objectStore(n).delete(prefix(id + '/')); t.oncomplete = () => ok(); t.onerror = () => no(fail(t)); }); }
export const sec = (id, n) => get('secs', id + '/' + String(n).padStart(5, '0'));
export const secsOf = (id, to) => run('secs', 'readonly', s => s.getAll(IDBKeyRange.bound(id + '/', id + '/' + String(to).padStart(5, '0'))));

// Keep only recent narration. Books and unsynced notes take priority over replay.
export async function cacheNarration(book, key, pcm) {
  const limit = 256 * 1024 * 1024;
  const estimate = await navigator.storage?.estimate?.();
  if (estimate && estimate.quota - estimate.usage < Math.max(64 * 1024 * 1024, estimate.quota * .1)) return;
  const value = await pack(pcm);
  await opened;
  await new Promise((ok, no) => {
    const t = db.transaction(['books','kv'], 'readwrite'), store = t.objectStore('kv');
    t.oncomplete = ok;
    t.onabort = () => no(fail(t));
    const exists = t.objectStore('books').getKey(book);
    const index = store.get('audioIndex');
    index.onsuccess = () => {
      if (!exists.result) return;
      const entries = (index.result || []).filter(e => e.key !== key);
      let bytes = entries.reduce((total, e) => total + e.size, pcm.size);
      while (entries.length && bytes > limit) {
        const first = entries.shift();
        store.delete(first.key);
        bytes -= first.size;
      }
      entries.push({key, size: pcm.size});
      store.put(entries, 'audioIndex');
      store.put(value, key);
    };
  });
}
