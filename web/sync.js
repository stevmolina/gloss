import {valid} from './review.js'; import {saved} from './guide.js'; import {okRow} from './plates.js';
// Keeps this device and the person's account the same. The device's own database stays the truth while reading: every change is saved there first, together with a
// line in a queue, and the queue is sent when there is a connection. The server gives every change a number, so a device only asks for what came after the last one it saw.
import * as meta from './meta.js'; import * as notes from './notes.js'; import * as db from './store.js'; import {plain, unlay} from './store.js'; import {api, server, useServer, useToken, Who} from './where.js'; import {pack, unpack, tocOf} from './pack.js'; import {freeCover} from './covers.js';

const Q = new Map(), R = new Map(); // What still has to be sent, and the number each thing had when this device last saw it. Both are also in the database.
export const st = {acct: null, info: null, busy: false, err: '', ended: false, up: null, down: {}}; let L, n = 0; // L is the open library: the books, the kept notes and the settings that are on screen.
const HEX = /^[0-9a-f]{16}$/, OWN = ['pos', 'mark', 'sum', 'ans', 'file', 'meta'], MOST = {book: 1.4e6}, nap = ms => new Promise(r => setTimeout(r, ms));
const num = (v, max = 1e9) => Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0, str = (v, max) => typeof v === 'string' ? v.slice(0, max) : '', obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : null, books = () => L.books(), cut = key => { const i = key.indexOf('/'); return [key.slice(0, i), key.slice(i + 1)]; };
const b64 = async b => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const cross = 'BroadcastChannel' in window ? new BroadcastChannel('gloss-' + db.NAME) : null, tell = m => { try { cross?.postMessage(m); } catch {} };
const alone = (name, f, wait) => navigator.locks ? navigator.locks.request(name + db.NAME, wait ? {} : {ifAvailable: true}, l => l && f()) : f();

// ---------- writing down what changed ----------
// `note` remembers a change and `rows` gives the lines that go into the same save as the change itself. Before the first sign-in there is nothing to remember: that sign-in sends everything.
// `by` is the window that made the change. Other open windows hear what it is now, so what they show, save and send is never older.
const TAB = Math.random().toString(36).slice(2), NOW = ['pos', 'mark', 'sum', 'kept', 'set'];
// Facts about a book (kind `meta`) are queued under a name of their own. An older version of the app throws away any queued line
// of a kind it does not know, so it must never come across these. For the same reason other windows get them apart.
const QK = key => (key.startsWith('meta/') ? 'qm:' : 'q:') + key;
// A server from before these facts would refuse them, so they wait until it says it knows them.
const held = key => key.startsWith('meta/') && !st.acct?.kinds?.includes('meta');
export function note(k, id, more = {}) { if (!st.acct) return; const key = k + '/' + id, old = Q.get(key), e = {t: Date.now(), base: old ? old.base : R.get(key) || 0, by: TAB, n: TAB + '.' + ++n, ...(old?.add && !more.del ? {add: old.add} : {}), ...more}; Q.set(key, e); if (st.acct.on && !first) L.changed({}); queueMicrotask(async () => { if (k === 'meta') return tell({mq: [[key, e]], meta: [[id, meta.get(id)]]}); const v = NOW.includes(k) && (e.del ? null : await OUT[k](id, HERE)); tell({q: [[key, e]], ...(v === undefined || v === false ? {} : {now: [{k, id, v}]})}); }); soon(); }
export const rows = keys => st.acct ? keys.map(k => ['kv', QK(k), Q.get(k)]) : [], row = (k, id, more) => { note(k, id, more); return rows([k + '/' + id]); };
const drop = key => { Q.delete(key); return ['kv', QK(key), undefined]; };
export const waiting = () => [...Q.keys()].filter(key => !held(key)).length;
// A fact that the person added to a book or took back (no value). It is saved here first, like everything else.
export function setMeta(id, value) {
  const v = value && meta.read(id, {...value, at: Date.now()}), b = books()[id.slice(0, 16)];
  if (!b || value && !v) return Promise.reject(new Error('That can’t be saved.'));
  meta.set(id, v); meta.show(b);
  const saved = db.many([['kv', 'meta:' + id, v || undefined], ...row('meta', id, v ? {} : {del: 1})]);
  L.changed({lib: 1, meta: 1});
  return saved;
}

// ---------- one thing at a time: out, and in ----------
const small = new WeakMap(); async function thumb(b) { if (!(b.cover instanceof Blob) || b.art) return null; if (small.has(b.cover)) return small.get(b.cover); let r = null; try { const m = await createImageBitmap(b.cover), z = Math.min(1, 480 / Math.max(m.width, m.height)), c = document.createElement('canvas'); c.width = Math.max(1, m.width * z); c.height = Math.max(1, m.height * z); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(m, 0, 0, c.width, c.height); r = {type: 'image/jpeg', data: await b64(await new Promise(ok => c.toBlob(ok, 'image/jpeg', .82)))}; } catch (e) { console.warn(e); } small.set(b.cover, r); return r; }
const markOf = (b, o) => (b?.marks || []).find(k => `${k.s}.${k.o}` === o);
// What is on screen here, and what is saved. A change from another window, or from before a restart, is read from what is saved.
const HERE = {meta: id => meta.get(id), book: id => books()[id], kept: id => notes.own(id) ? notes.raw(id) : L.kept().find(x => x.id === id), set: k => L.set.get(k)}, SAVED = {meta: id => db.get('kv', 'meta:' + id), book: id => db.get('books', id), kept: async id => notes.own(id) ? (await db.get('kv', 'n:' + id))?.v : db.get('kept', id), set: async k => (await db.get('kv', k.startsWith('prompt') ? 'prompts' : 'set'))?.[k]};
const OUT = {
  async meta(id, w) { const v = await w.meta(id); return v && {...v}; },
  async book(id, w) { const b = plain(await w.book(id)); return b && {t: b.t, a: b.a, d: b.d || '', lang: b.lang, art: b.art || '', ar: b.ar || 0, tint: b.tint || '', added: b.added, start: b.start || 0, lens: b.lens, toc: b.toc, cover: await thumb(b)}; },
  async pos(id, w) { const b = await w.book(id); return b?.pos && {s: b.pos.s, o: b.pos.o, opened: b.opened || b.added}; }, async mark(id, w) { const m = markOf(await w.book(id.slice(0, 16)), id.slice(17)); return m && {s: m.s, o: m.o, t: m.t}; }, async sum(id, w) { const v = (await w.book(id.slice(0, 16)))?.sums?.[id.slice(17)]; return v && {v}; },
  async ans(id) { const v = await db.get('ans', id); return v && {v}; }, async kept(id, w) { const k = await w.kept(id); return k && {...k}; }, async set(k, w) { const v = await w.set(k); return v !== undefined && {v}; }
};
// Nothing that arrives is trusted. Each kind is built again from the few fields it may have.
const LEAN = /^[a-z]{2,3}(-[a-z0-9]{1,8})*$/i, TINT = /^(#[0-9a-f]{6}|rgb\(\d{1,3},\d{1,3},\d{1,3}\))$/i;
const IN = {
  book(v) { const lens = Array.isArray(v.lens) ? v.lens.slice(0, 20000).map(x => num(x)) : []; if (!lens.length || !str(v.t, 1)) return null; const b = {t: str(v.t, 400), a: str(v.a, 300), d: str(v.d, 4000), lang: LEAN.test(v.lang) ? v.lang : 'en', added: num(v.added, Date.now()) || Date.now(), start: num(v.start, lens.length - 1), lens, toc: tocOf(v.toc).map(c => ({...c, s: Math.min(c.s, lens.length - 1)}))}; if (/^(time|med|frank)$/.test(v.art)) b.art = v.art; if (v.ar >= .5 && v.ar <= 1) b.ar = +v.ar; if (TINT.test(v.tint)) b.tint = v.tint; if (v.cover?.type === 'image/jpeg' && typeof v.cover.data === 'string') try { b.cover = new Blob([bytes(v.cover.data)], {type: 'image/jpeg'}); } catch {} return b; },
  kept(v) { if (!HEX.test(v.b) || !str(v.text, 1)) return null; const k = {b: v.b, t: str(v.t, 400), au: str(v.au, 300), ch: str(v.ch, 200), s: num(v.s), a: num(v.a), z: num(v.z), text: str(v.text, 2e5), when: num(v.when, Date.now())}, l = obj(v.link); if (str(v.note, 1)) k.note = str(v.note, 2e5); if (l && HEX.test(l.b)) k.link = {why: str(l.why, 4000), b: l.b, s: num(l.s), a: num(l.a), z: num(l.z), text: str(l.text, 1e5), t: str(l.t, 400)}; return k; },
  ans(id, v) { const w = id.split('/')[1]; if (w === 'review') return valid(v); if (w === 'pics') return okRow(v); if (/^(guide|map|term|ch|over|word|sofar|before)$/.test(w)) return saved(w, v); if (/^(intro|recap|tk)$/.test(w)) return typeof v === 'string' ? v : null; if (w === 'quiz') return Array.isArray(v) && v.every(q => obj(q) && Array.isArray(q.options) && q.options.length > 1 && q.options.every(o => typeof o === 'string') && num(q.answer, 99) < q.options.length) ? v.map(q => ({q: str(q.q, 4000), options: q.options, answer: num(q.answer), why: str(q.why, 8000), quote: str(q.quote, 4000)})) : null; return obj(v) && Array.isArray(v.qa) && v.qa.every(x => obj(x) && (x.txt == null || typeof x.txt === 'string')) && (!v.ex || obj(v.ex) && typeof (v.ex.txt ?? '') === 'string') && (!v.tr || obj(v.tr) && Object.values(v.tr).every(x => typeof x === 'string')) && (!v.con || HEX.test(v.con.b)) ? {...v, k: id, qa: v.qa.map(x => ({...x, q: str(x.q, 8000)}))} : null; }
};
const DO = {
  meta(id, v, x) {
    const b = books()[id.slice(0, 16)]; if (!b) return 'late';
    const c = v && meta.read(id, v); if (v && !c) return;
    meta.set(id, c); meta.show(b); x.ops.push(['kv', 'meta:' + id, c || undefined]); x.lib = x.meta = 1;
  },
  book(id, v, x) { const b = books()[id]; if (!v) { if (b) { x.gone.push(id); L.gone(id); freeCover(id); delete books()[id]; x.ops.push(...meta.forget(id)); } for (const key of [...Q.keys()]) if (OWN.some(o => key === `${o}/${id}` || key.startsWith(`${o}/${id}/`))) x.ops.push(drop(key)); return; } if (b && !b.away) return; const c = IN.book(v); if (!c) return; if (b?.cover) freeCover(id); books()[id] = Object.assign(unlay(b) || {id, away: 1}, c); delete books()[id].total; meta.show(books()[id]); x.dirty.add(id); x.lib = 1; },
  file(id, v, x) { const b = books()[id]; if (!b) return 'late'; b.file = v ? num(v.size, 1e10) || 1 : 0; x.dirty.add(id); x.lib = 1; },
  pos(id, v, x) { const b = books()[id]; if (!b) return 'late'; if (!v) return; const s = num(v.s, b.lens.length - 1), p = {s, o: num(v.o, b.lens[s])}; L.place(b, p); b.pos = p; b.opened = num(v.opened, Date.now()); x.dirty.add(id); x.lib = 1; },
  mark(id, v, x) { const b = books()[id.slice(0, 16)], at = id.slice(17); if (!b) return 'late'; b.marks = (b.marks || []).filter(k => `${k.s}.${k.o}` !== at); if (v) { const [s, o] = at.split('.').map(Number); if (s < b.lens.length) b.marks.push({s, o, t: str(v.t, 200)}); } x.dirty.add(b.id); x.page = 1; },
  sum(id, v, x) { const b = books()[id.slice(0, 16)], i = num(+id.slice(17)); if (!b) return 'late'; if (v && typeof v.v === 'string' && i < b.lens.length) (b.sums ??= {})[i] = str(v.v, 2e4); else if (b.sums) delete b.sums[i]; x.dirty.add(b.id); },
  ans(id, v, x) { const b = books()[id.slice(0, 16)]; if (!b) return 'late'; const c = v ? IN.ans(id, v.v) : undefined; if (c === null) return; x.ops.push(['ans', id, c]); L.answer(id); const m = id.match(/^.{16}\/(\d+)\/(\d+)-(\d+)\//); if (m && c) { const l = (b.asked ??= {})[+m[1]] ??= [], r = [+m[2], +m[3]]; if (r[1] > r[0] && !l.some(y => y[0] === r[0] && y[1] === r[1])) { l.push(r); x.dirty.add(b.id); x.page = 1; } } },
  kept(id, v, x) { if (notes.own(id)) { x.ops.push(notes.took(id, v, x.rev)); x.kept = x.page = 1; return; } const l = L.kept(), i = l.findIndex(k => k.id === id), c = v && IN.kept(v); if (v && !c) return; if (c) { if (i >= 0) { delete l[i].note; delete l[i].link; Object.assign(l[i], c); } else l.push({id, ...c}); x.ops.push(['kept', id, l.find(k => k.id === id)]); } else if (i >= 0) { l.splice(i, 1); x.ops.push(['kept', id, undefined]); } x.kept = x.page = 1; },
  set(k, v, x) { if (v && L.set.ok(k, v.v)) (x.set ??= {})[k] = v.v; }
};
// Takes in what came from the server. Anything changed here and not sent yet is left alone: the server decides about it when it is sent.
const ID = {meta: meta.ID, book: HEX, file: HEX, pos: HEX, mark: /^[0-9a-f]{16}\/\d{1,6}\.\d{1,9}$/, sum: /^[0-9a-f]{16}\/\d{1,6}$/, ans: /^[0-9a-f]{16}\/[\w./-]{1,120}$/, kept: /^[\w-]{8,64}$/, set: /^[a-zA-Z]{1,20}$/};
function take(items, late) { const x = {ops: [], gone: [], dirty: new Set(), seen: []};
  // A fact about a book can come before the book itself, so those go last.
  for (const i of [...items].sort((a, b) => (a.k === 'meta') - (b.k === 'meta'))) { const key = i.k + '/' + i.id; if (!Object.hasOwn(DO, i.k) || typeof i.id !== 'string' || !ID[i.k].test(i.id) || !Number.isSafeInteger(i.rev) || (R.get(key) || 0) >= i.rev || Q.has(key)) continue; let r; x.rev = i.rev; try { r = DO[i.k](i.id, obj(i.v), x); } catch (e) { console.warn(e); } if (r === 'late') { late?.push(i); continue; } x.seen.push([key, R.get(key)]); R.set(key, i.rev); x.ops.push(['kv', 'r:' + key, i.rev]); }
  for (const id of x.dirty) if (books()[id]) x.ops.push(['books', id, books()[id]]); if (x.set) x.ops.push(...L.set.put(x.set)); if (x.lib || x.kept || x.page || x.gone.length) L.changed(x); return x; }

// ---------- a round: send the queue, get what is new ----------
const post = async (p, body, o = {}) => { const s = JSON.stringify(body); let r; try { r = await api(p, {method: 'POST', headers: {'content-type': 'application/json'}, body: s, keepalive: !!o.last && s.length < 6e4, signal: AbortSignal.timeout(60000)}); } catch { throw Object.assign(new Error('net'), {code: 'net'}); } return answer(r); };
const answer = async r => { let j; try { j = await r.json(); } catch { j = {}; } if (!r.ok || !obj(j)) throw Object.assign(new Error(j.error || 'failed'), {code: r.status === 401 && !/^(password|expired)$/.test(j.error) ? 'out' : j.error || 'failed', at: j.at}); return j; };
const save = () => db.put('kv', 'acct', st.acct);
async function everything() { const a = st.acct, add = (k, id, t) => { const key = k + '/' + id; if (!Q.has(key)) Q.set(key, {t: t || 1, base: 0, add: 2, by: TAB, n: TAB + '.' + ++n}); };
  for (const b of Object.values(books())) { if (b.away) continue; const o = b.opened || b.added; b.file = 0; add('book', b.id, b.added); if (b.pos && (b.pos.o || b.pos.s !== (b.start || 0))) add('pos', b.id, o); for (const m of b.marks || []) add('mark', `${b.id}/${m.s}.${m.o}`, o); for (const i in b.sums || {}) add('sum', `${b.id}/${i}`); }
  for (const id of await db.names('ans')) if (books()[id.slice(0, 16)]) add('ans', id); for (const k of L.kept()) add('kept', k.id, k.when); for (const [id, t] of notes.ids()) add('kept', id, t); for (const k of L.set.own()) add('set', k); await facts(add); a.merged = 1; await db.many([...rows([...Q.keys()]), marker(), ['kv', 'acct', a]]); }
// Every saved fact about a book that is here, with the time it was made.
async function facts(add) { for (const [id, v] of await db.under('kv', 'meta:')) if (books()[id.slice(0, 16)] && meta.read(id, v)) add('meta', id, v.at); }
// An older version in another window can start this account over by itself (the server came back from an older copy), and it
// sends no facts. It does clear away this mark with the rest of what was seen, so a missing mark means: send the facts again.
const MARK = 'meta/!', marker = () => (R.set(MARK, 1), ['kv', 'r:' + MARK, 1]);
async function resend(a) { if (!a.merged || await db.get('kv', 'r:' + MARK)) return; await facts((k, id, t) => { const key = k + '/' + id; if (!Q.has(key)) Q.set(key, {t: t || 1, base: 0, add: 2, by: TAB, n: TAB + '.' + ++n}); }); await db.many([...rows([...Q.keys()].filter(k => k.startsWith('meta/'))), marker()]); }
let later = false; async function batch(skip) { const l = [], ops = []; let size = 0; for (const [key, e] of [...Q].sort((a, b) => b[0].startsWith('book/') - a[0].startsWith('book/'))) { if (l.length >= 200 || size > 1.2e6) break; if (skip.has(key) || held(key)) continue; const [k, id] = cut(key), mum = 'book/' + id.slice(0, 16); if (OWN.includes(k) && skip.has(mum)) continue; let v = null;
    if (e.by !== TAB && (await db.get('kv', QK(key)))?.n !== e.n) { later = true; continue; /* The other window is still saving it. */ }
    if (!e.del) { v = await OUT[k]?.(id, e.by === TAB ? HERE : SAVED); if (!v || Q.get(key) !== e) { if (!v && Q.get(key) === e) ops.push(drop(key)); continue; } } const s = v ? JSON.stringify(v).length : 0; if (s > (MOST[k] || 2.9e5)) { ops.push(drop(key)); console.warn('too large to sync', k); continue; } size += s; l.push({key, n: e.n, c: {k, id, base: e.base, t: e.t, add: e.add, v}}); } if (ops.length) await db.many(ops); return l; }
async function round(last) {
  let a = st.acct; if (!a?.on) return; const saved = await db.get('kv', 'acct'); if (!saved) return; /* Deleted in another window. */ if (saved.id === a.id) { if (saved.cursor > a.cursor) a.cursor = saved.cursor; a.dev = saved.dev; a.tick = saved.tick; a.all = saved.all; }
  // `all` is how far a version that knows every kind has read. An older one moves `cursor` on past what it can't use and leaves `all` behind, so that is asked for again.
  a.cursor = Math.min(a.cursor, a.all ?? 0); if (replay !== null) a.cursor = Math.min(a.cursor, replay); a.dev ||= crypto.randomUUID(); for (const [k, e] of [...await db.under('kv', 'q:'), ...await db.under('kv', 'qm:')]) if (!Q.has(k)) Q.set(k, e); await resend(a); if (!a.merged) await everything();
  const skip = new Set(); let late = [], since = a.cursor; st.err = ''; for (;;) {
    const sent = await batch(skip), r = await post('/api/sync', {since, dev: a.dev, tick: a.tick, now: Date.now(), changes: sent.map(x => x.c)}, {last}); if (a !== st.acct || !a.on) return;
    if (r.restored) { /* The server came back from an older copy. This device sends all it has, and nothing is lost. */ a.cursor = a.all = since = 0; a.merged = 0; a.tick = ''; const old = [...R.keys()].map(k => ['kv', 'r:' + k, undefined]); R.clear(); for (const e of Q.values()) e.base = 0; await db.many([...old, ['kv', 'acct', a]]); await everything(); continue; }
    const ops = [], lost = [], ok = [], off = [], was = []; r.done.forEach((d, i) => { const {key, n, c} = sent[i], e = Q.get(key), same = e?.n === n; if (d.full) { skip.add(key); st.err = 'storage'; return; } if (d.bad && c.k === 'meta') { skip.add(key); return; /* An older server answered. It waits. */ } if (d.rev !== undefined) { if (c.k === 'kept' && notes.own(c.id)) ops.push(...notes.sent(c.id, d.rev, same)); was.push([key, R.get(key)]); R.set(key, d.rev); ops.push(['kv', 'r:' + key, d.rev]); ok.push({k: c.k, id: c.id, rev: d.rev, v: c.v}); if (e && !same) { e.base = d.rev; ops.push(...rows([key])); } } else if (d.lost) lost.push(d.lost); if (same) { ops.push(drop(key)); off.push([key, null, n]); } });
    const all = [...late.splice(0), ...lost, ...r.items], x = take(all, late), end = r.items.at(-1)?.rev || since, more = r.more || waiting() > skip.size && sent.length > 0; since = Math.max(since, end); const cursor = late.length && more ? Math.min(...late.map(i => i.rev)) - 1 : since, next = {cursor, all: cursor, tick: r.tick, ...(more ? {} : {at: Date.now()})};
    // Only what is really saved counts as seen. If this device is full, the same things come again next time.
    try { await db.many([...ops, ...x.ops, ['kv', 'acct', {...a, ...next}]]); } catch (e) { for (const [k, v] of [...was, ...x.seen].reverse()) v === undefined ? R.delete(k) : R.set(k, v); throw e; } Object.assign(a, next); for (const id of x.gone) await db.dropBook(id); tell({q: off, items: [...ok, ...all.filter(i => 'v' in i)], at: a.at}); if (!more) { replay = null; flag('deleting', null); break; } L.changed({});
  }
}
let going = null, again = false, retry; export function run(last) {
  clearTimeout(timer); timer = first = 0; clearTimeout(retry); if (!st.acct?.on) return Promise.resolve(); if (going) { again = true; return going; } st.busy = true; L.changed({});
  return going = (async () => { try { do { again = false; await alone('gloss-sync-', () => round(last), true); } while (again); } catch (e) { if (e.code === 'out') await ended(); else { st.err = e.code || 'failed'; if (!e.code) console.warn(e); if (!document.hidden) retry = setTimeout(run, 30000); } } finally { going = null; st.busy = false; L.changed({}); } })().then(() => { if (later) { later = false; soon(); } files(); });
}
// A moment after the last change, and never long after the first one.
let timer = 0, first = 0; const soon = () => { if (!st.acct?.on) return; const now = Date.now(); first ||= now; clearTimeout(timer); timer = setTimeout(run, Math.max(0, Math.min(2500, first + 15000 - now))); };

// ---------- the books themselves ----------
const failed = new Set(), loading = new Map(), newest = f => Object.values(books()).filter(b => !failed.has(b.id) && f(b)).sort((a, b) => (b.opened || b.added) - (a.opened || a.added))[0]; let moving = false;
async function files() {
  if (moving || !st.acct?.on || navigator.onLine === false) return; moving = true; try { await alone('gloss-files-', async () => { for (;;) { if (!st.acct?.on) return; let b = newest(b => !b.away && !b.file && !Q.has('book/' + b.id) && R.has('book/' + b.id)); if (b) { await send(b); continue; } b = !navigator.connection?.saveData && newest(b => b.away && !b.off && b.file); if (!b) return; try { await fetchBook(b.id); } catch (e) { if (e.code === 'net') throw e; failed.add(b.id); st.err = e.code || "failed"; if (e.name === 'QuotaExceededError') return; } } }); }
  catch (e) { if (e.code === 'out') await ended(); else st.err = e.code || 'failed'; } finally { moving = false; st.up = null; L.changed({}); }
}
async function send(b) {
  const id = b.id, done = size => { b.file = size; return db.put('books', id, b); }; try {
    const o = plain(b), c = o.cover instanceof Blob ? {type: o.cover.type, bytes: await o.cover.arrayBuffer()} : null, buf = pack(o, await db.secsOf(id, b.lens.length), Object.fromEntries(await db.under('imgs', id + '/')), c), sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(x => x.toString(16).padStart(2, '0')).join('');
    let r = await post('/api/book/' + id, {sha, size: buf.length}), at = r.at || 0, tries = 0; const step = r.step; while (!r.have) { st.up = {id, p: at / buf.length}; L.changed({}); try { let x; try { x = await api(`/api/book/${id}?sha=${sha}&at=${at}`, {method: 'PUT', body: buf.subarray(at, at + step), signal: AbortSignal.timeout(180000)}); } catch { throw Object.assign(new Error('net'), {code: 'net'}); } r = await answer(x); at = r.at ?? at; tries = 0; } catch (e) { if (e.code === 'at' && tries++ < 5) { at = e.at; continue; } /* The server knows how much it has, so a cut line goes on from there. */ if (e.code === 'net' && navigator.onLine !== false && tries++ < 4) { await nap(1000 * tries); r = await post('/api/book/' + id, {sha, size: buf.length}); at = r.at || 0; continue; } throw e; } }
    if (books()[id] === b) await done(buf.length); L.changed({lib: 1});
  } catch (e) { if (e.code === 'net' || e.code === 'out') throw e; if (e.code === 'storage' || e.code === 'space') st.err = e.code; else if (e.code !== 'gone') st.err = 'failed'; failed.add(id); } finally { st.up = null; }
}
export function fetchBook(id) { if (!loading.has(id)) loading.set(id, get(id).finally(() => { loading.delete(id); delete st.down[id]; L.changed({lib: 1}); })); return loading.get(id); }
async function get(id) {
  const net = e => { throw Object.assign(new Error('net'), {code: 'net', cause: e}); }; st.down[id] = 0; L.changed({lib: 1}); const r = await api('/api/book/' + id, {cache: 'no-store'}).catch(net); if (!r.ok) { const b = books()[id]; if (r.status === 404 && b) { b.file = 0; db.put('books', id, b); } await answer(r); } const size = +r.headers.get('content-length') || 0, parts = []; let have = 0, shown = 0;
  const rd = r.body.getReader(); for (;;) { const {done, value} = await rd.read().catch(net); if (done) break; parts.push(value); have += value.length; if (size) { st.down[id] = have / size; if (st.down[id] - shown > .04) { shown = st.down[id]; L.changed({down: id}); } } } if (size && have !== size) net(); const buf = new Uint8Array(have); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
  const p = unpack(buf), b = books()[id]; if (!b) throw Object.assign(new Error('gone'), {code: 'gone'}); if (!b.away) return; await fill(b, p.book, p); }
// Puts the text and pictures behind a book that was only on the shelf.
export async function fill(b, x, p) { const c = {...plain(b), ...x, ...(p.cover ? {cover: p.cover} : {})}; delete c.away; delete c.off; delete c.total; await db.addBook(b.id, {book: c, secs: p.secs, imgs: p.imgs}); freeCover(b.id); unlay(b); delete b.away; delete b.off; delete b.total; Object.assign(b, c); meta.show(b); L.filled(b.id); tell({book: b.id}); }
export const added = id => tell({book: id});
// `all` takes the book away everywhere. Otherwise the shelf keeps it, and it can come back from the account.
export async function remove(id, all) { const b = books()[id]; if (!all && st.acct && b.file) { b.away = b.off = 1; await db.dropBook(id, [], b); tell({book: id}); return; } const ops = meta.forget(id); if (st.acct) { for (const key of [...Q.keys()]) if (OWN.some(o => key === `${o}/${id}` || key.startsWith(`${o}/${id}/`))) ops.push(drop(key)); ops.push(...row('book', id, {del: 1})); } delete books()[id]; await db.dropBook(id, ops); tell({gone: id}); }

// ---------- signing in and out ----------
const flag = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { return null; } };
async function ended() { if (erasing || !st.acct?.on || !await db.get('kv', 'acct') || !st.acct) return; if (flag('deleting') === st.acct.id) return detach(false, 'lost'); if (N()) token('').catch(() => {}); st.acct.on = 0; st.ended = true; Who.user = null; await save(); tell({who: 1}); L.who(); }
// Each library on this device belongs to one account. The first account takes the books that are here. Another account gets a library of its own, so nothing is mixed.
async function enter(u, kinds) {
  const a = st.acct, mine = x => x && (x.id === u.acct || x.where === server() && x.id.endsWith('.owner') && u.acct.endsWith('.owner'));
  // A library that was emptied with its account gives way to the first one, when that is this person's.
  if (a ? !mine(a) : db.NAME !== 'gloss' && !Object.keys(books()).length && !L.kept().length && mine(await db.other('gloss', 'acct'))) { let name = 'gloss-' + u.acct; if (db.NAME !== 'gloss' && mine(await db.other('gloss', 'acct'))) name = 'gloss'; flag('db', name === 'gloss' ? null : name); if ((flag('db') || 'gloss') !== name) throw Object.assign(new Error('storage'), {code: 'failed'}); flag('moved', '1'); location.reload(); return new Promise(() => {}); }
  // The same owner on a server that started again from nothing: everything here goes up again.
  if (a && a.id !== u.acct) { const old = [...R.keys()].map(k => ['kv', 'r:' + k, undefined]); R.clear(); for (const e of Q.values()) e.base = 0; Object.assign(a, {cursor: 0, all: 0, merged: 0, tick: ''}); await db.many(old); }
  const fresh = !a?.on || a.id !== u.acct, learnt = kinds.includes('meta') && !a?.kinds?.includes('meta'); st.acct = Object.assign(a || {cursor: 0, merged: 0}, {id: u.acct, where: server(), user: u, kinds, on: 1}); st.ended = false; Who.user = u; await save(); L.who(); if (fresh) { tell({who: 1}); run(); } else if (learnt) soon();
}
// Deleting the account. The server goes first: nothing here changes unless it says the account is gone. `deleting` stays noted while no
// answer has come, so that being signed out later lets go of the account and removes nothing.
let erasing = false;
export const deleted = () => { const how = flag('deleted'); if (how) flag('deleted', null); return how; };
export async function erase(remove, before) {
  const id = st.acct.id, again = flag('deleting') === id; erasing = true; flag('deleting', id);
  try {
    return await alone('gloss-sync-', async () => { // No round of sync runs meanwhile, here or in another window.
      try { await post('/api/account/delete', {confirm: id}); } catch (e) {
        if (e.code !== 'out') { if (['shared', 'confirm', 'origin'].includes(e.code)) flag('deleting', null); throw e; }
        if (again) return detach(false, 'lost');
        flag('deleting', null); erasing = false; await ended(); return 'out';
      }
      await before?.(); return detach(remove, remove ? 'remove' : 'keep');
    }, true);
  } finally { erasing = false; }
}
// This library stops being an account's. It stays as a plain one that the next sign-in takes in, or it is emptied. Then the app starts again.
async function detach(remove, how) {
  turn++; st.acct = null; Q.clear(); R.clear(); Who.user = null; useToken(''); if (N()) await N().token(server(), '').catch(() => {});
  if (remove) {
    for (const id in books()) delete books()[id]; L.kept().length = 0; await db.wipe();
    for (const k of ['readLocal', 'moved', 'leaving', 'libview', 'gloss-comfort']) flag(k, null); await globalThis.caches?.delete('shared').catch(() => {});
  } else {
    const ops = [['kv', 'acct']]; for (const p of ['q:', 'qm:', 'r:']) for (const [k] of await db.under('kv', p)) ops.push(['kv', p + k]);
    // A book that was only on the shelf keeps its place and answers. Opening its file again fills it.
    for (const b of Object.values(books())) { if (b.away) b.off = 1; b.file = 0; ops.push(['books', b.id, b]); }
    await db.many(ops); flag('readLocal', '1'); // The app opens on the books that stayed, not on the welcome screen.
  }
  flag('deleting', null); flag('deleted', how); tell({wiped: 1}); location.reload(); return new Promise(() => {});
}
let leaving = null; const N = () => L.native;
const here = () => server() || '/', left = () => flag('leaving') === here() ? finish() : void finish().catch(() => {}); // Only this server can hold up signing in to it. Another one hears of it when it can.
async function finish() { const s = flag('leaving'); if (!s) return; leaving ??= (async () => { const t = N() ? await N().token(s) : ''; const r = await fetch((N() ? s : '') + '/auth/out', {method: 'POST', headers: N() ? {authorization: 'Bearer ' + t} : {'x-gloss': '1'}, signal: AbortSignal.timeout(8000)}); if (!r.ok) throw new Error('out'); await N()?.token(s, ''); if (flag('leaving') === s) flag('leaving', null); })().finally(() => leaving = null); return leaving; }
// Asks the server who this is and which ways to sign in it has.
// An answer that was already on its way when somebody signed in or out is about the time before: ask again.
let turn = 0;
export async function refresh() { let j, now; try { await left(); now = turn; const r = await api('/api/me', {cache: 'no-store', signal: AbortSignal.timeout(10000)}); j = await r.json(); } catch { return now !== undefined && now !== turn ? refresh() : false; } if (now !== turn) return refresh(); if (!j?.gloss) { st.info = {}; return false; } st.info = {google: !!j.methods?.google, password: !!j.methods?.password, open: !!j.signups, invited: !!j.invited}; const u = obj(j.user); if (u && /^[\w-]{8,40}\.[\w-]{5,64}$/.test(u.acct)) await enter({acct: u.acct, name: str(u.name, 100), email: str(u.email, 200), answers: str(u.answers, 80), owner: u.owner === true, together: !!u.together, stored: num(u.stored, 1e13), room: num(u.room, 1e13)}, Array.isArray(j.kinds) ? j.kinds.filter(k => k === 'meta') : []); else if (st.acct?.on) await ended(); L.who(); return true; }
const token = async t => { turn++; useToken(t); await N().token(server(), t); };
export async function password(pw) { await left()?.catch(() => {}); const r = await post('/auth/password', {password: pw}); if (N()) { if (!r.token) throw Object.assign(new Error('failed'), {code: 'failed'}); await token(r.token); } turn++; stay(); if (!await refresh() || !Who.user) throw Object.assign(new Error('failed'), {code: 'failed'}); }
// On the web the whole page goes to Google and comes back. The app opens the system's own sign-in window, and only the app holds the word that makes the answer worth something.
export async function google() {
  // An invite code goes along, so that someone new is let in.
  let code = ''; try { code = encodeURIComponent(localStorage.getItem('join') || ''); } catch {}
  await left()?.catch(() => {}); if (!N()) { location.href = '/auth/google' + (code ? '?invite=' + code : ''); return new Promise(() => {}); } const url = a => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), v = url(crypto.getRandomValues(new Uint8Array(32))), c = url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  const back = await N().signIn(`${server()}/auth/google?app=1&c=${c}${code ? '&invite=' + code : ''}`), q = new URL(back).searchParams; if (q.get('error') || !q.get('code')) throw Object.assign(new Error('google'), {code: q.get('error') || 'failed'}); const r = await post('/auth/app', {code: q.get('code'), verifier: v}); await token(r.token); stay(); if (!await refresh() || !Who.user) throw Object.assign(new Error('failed'), {code: 'failed'});
}
export async function out() { turn++; const a = st.acct; if (a) a.on = 0; Who.user = null; flag('leaving', here()); useToken(''); st.ended = false; st.err = ''; if (a) await save(); tell({who: 1}); L.who(); await finish().catch(() => {}); }
export async function move(s) { if (s === server()) return; if (st.acct?.on || Who.user) await out(); turn++; useServer(s); st.info = null; useToken(await N()?.token(server()) || ''); L.who(); await refresh(); }

// An older version of the app passes over saved prompts, and still notes that it saw them. The first start of this version asks for those again.
// The note that it was seen stays until the prompt is really here, so a start that is cut short, or an older window that moves the place on, only means asking once more.
let replay = null;
async function unknown(a) {
  const own = a && await db.get('kv', 'prompts'), missed = a ? [...R].filter(([k]) => k.startsWith('set/prompt') && own?.[k.slice(4)] === undefined) : []; if (a) missed.push(...notes.missed(R).map(k => [k, R.get(k)])); if (!missed.length) return;
  replay = Math.min(...missed.map(([, rev]) => rev - 1)); for (const [k] of missed) R.delete(k);
}
// An older window of this app takes a row it doesn't know out of the queue. It goes back in.
async function requeue() { const keys = []; for (const [id, t, del] of notes.unsent(R)) { const key = 'kept/' + id; if (Q.has(key)) continue; Q.set(key, {t: t || 1, base: R.get(key) || 0, by: TAB, n: TAB + '.' + ++n, ...(del ? {del: 1} : {})}); keys.push(key); } if (keys.length) await db.many(rows(keys)); }
export async function start(lib) {
  L = lib; const [a, q, r, qm] = await Promise.all([db.get('kv', 'acct'), db.under('kv', 'q:'), db.under('kv', 'r:'), db.under('kv', 'qm:')]); st.acct = a || null; for (const [k, v] of [...q, ...qm]) if (!Q.has(k)) Q.set(k, v); for (const [k, v] of r) R.set(k, v); await notes.load(); if (a?.merged) await requeue(); await unknown(a); if (N() && flag('leaving') !== here()) useToken(await N().token(server()).catch(() => '')); if (a?.on) Who.user = a.user;
  cross?.addEventListener('message', async ({data: m}) => { if (m.wiped) return location.reload(); for (const [k, e, was] of [...m.q || [], ...m.mq || []]) if (e) Q.set(k, e); else if (Q.get(k)?.n === was) Q.delete(k); for (const id of [m.book, ...(m.items || []).map(i => i.k === 'book' && i.v && !books()[i.id] && i.id)]) if (id) { const b = await db.get('books', id); if (b) { freeCover(id); books()[id] = meta.show(b); L.filled(id); } } for (const [id, v] of m.meta || []) { meta.set(id, v && meta.read(id, v)); meta.show(books()[id.slice(0, 16)]); L.changed({lib: 1, meta: 1}); } if (m.gone && books()[m.gone]) { L.gone(m.gone); delete books()[m.gone]; meta.forget(m.gone); L.changed({lib: 1}); } if (m.now) { const x = {ops: [], gone: [], dirty: new Set()}; for (const i of m.now) DO[i.k](i.id, i.v, x); if (x.set) L.set.put(x.set); L.changed(x); } if (m.items) take(m.items); if (m.at && st.acct) st.acct.at = m.at; if (m.who) { st.acct = await db.get('kv', 'acct') || null; Who.user = st.acct?.on ? st.acct.user : null; L.who(); } L.changed({}); });
  const wake = async () => { failed.clear(); if (!st.info || flag('leaving') || [...Q.keys()].some(held)) await refresh(); if (st.acct?.on) run(); }; addEventListener('offline', () => L.changed({})); addEventListener('online', wake); document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); else if (Q.size && st.acct?.on) { L.flush(); run(true); } }); addEventListener('pageshow', e => e.persisted && wake()); setInterval(() => { if (!document.hidden && st.acct?.on) run(); }, 180000);
  if (a || navigator.onLine === false) { st.ready = true; L.who(); }
  if (!await refresh()) { st.ready = true; L.who(); }
  if (st.acct?.on && !going) run();
}
export const moved = () => { const m = flag('moved'); if (m) flag('moved', null); return !!m; }, stay = () => flag('leaving') === here() && flag('leaving', null);

export function retrySync() { failed.clear(); return run(); }
export const fileError = () => [...failed].some(id => books()[id] && !books()[id].off);
