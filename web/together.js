// Reading together: the client state that the screens draw from (docs/TOGETHER.md). No screens here.
//
// `base` is what the server last said. What you see in T is `base` with the queued ops played over it, so a
// refresh can never overwrite something still waiting to be sent, and undoing a refused op is only taking it
// out of the queue.
import * as db from './store.js';
import {api, Who} from './where.js';
import {unpack} from './pack.js';
import {esc} from './covers.js';

const STATE = 'tog:state', QUEUE = 'tog:queue', SAW = 'tog:saw', FAR = 'tog:far:';
const LIVE = 2000, FAST = 8000, SLOW = 45000, LONGEST = 120000, PLACE_EVERY = 1500, BATCH = 50, DONE = .98;
const LATEST = new Set(['place', 'hide', 'seen']); // only the newest per circle is worth sending
const SILENT = new Set(['place', 'seen']); // sent by itself while reading, so a refusal says nothing
const LATER = new Set(['rate', 'slow', 'net', 'server', 'failed', 'out', 'origin']);
const ASKING = new Set(['find', 'handle']); // questions change nothing, so there is nothing to refresh

const empty = () => ({me: null, friends: [], asks: {in: [], out: []}, blocked: [], circles: [], notes: new Map(), log: [], seen: 0, invites: false});

export const T = {
  get on() { return !!Who.user?.together; },
  ready: false, offline: false,
  ...empty()
};

let ctx = {toast() {}, books: () => ({}), native: null, add: async () => {}};
let base = empty(), Q = [], saw = {}, used = {};
const shown = new Set(); // comments ahead that were opened on purpose
const far = new Map(); // bookId -> {s, o, f, done}
const jumps = new Map(); // bookId -> a jump forward that is not yet reading
const places = new Map(); // bookId -> {at, pos, timer}
const listeners = new Set(), pics = new Map(), copies = new Map();

let owner = null; // the account that memory belongs to
let epoch = 0; // raised on every clear, so that late answers are thrown away
let active = false; // the saved state is loading or loaded
let loaded = false, loading = Promise.resolve();
let speed = 'slow', timer = 0, fails = 0, lastRefresh = 0;
let going = null, again = false, sending = null, started = false;

const warn = e => console.warn(e);
const keep = (k, v) => db.put('kv', k, v).catch(warn);
const forgetSaved = k => db.del('kv', k).catch(warn);
const fail = code => Object.assign(new Error(code), {code});

// ---------- listeners ----------
export function listen(f) { listeners.add(f); return () => listeners.delete(f); }
function emit() { for (const f of [...listeners]) try { f(); } catch (e) { warn(e); } }

// ---------- what an op changes ----------
const memberOf = (c, id) => c?.members?.find(m => m.id === id);
const joined = (c, me = base.me) => memberOf(c, me?.id)?.state === 'in';

// Applies one op to {notes, circles, me, seen}. Notes are replaced, never edited, so `base` stays as it was.
function apply(op, to, waiting) {
  const me = to.me?.id || '', n = op.id && to.notes.get(op.id), c = op.c && to.circles.find(x => x.id === op.c);
  if (op.do === 'note') {
    if (n || !c) return;
    const {do: _, ...fields} = op;
    to.notes.set(op.id, {...fields, by: me, ed: 0, gone: 0, re: {}, rev: 0, ...(waiting ? {wait: 1} : {})});
  } else if (op.do === 'edit' && n && !n.gone) {
    to.notes.set(op.id, {...n, txt: op.txt, ed: op.at});
  } else if (op.do === 'drop' && n) {
    to.notes.set(op.id, {...n, gone: 1, text: '', pre: '', post: '', txt: '', re: {}});
  } else if (op.do === 'react' && n && !n.gone) {
    const re = {...n.re}, rest = (re[op.e] || []).filter(id => id !== me);
    re[op.e] = op.on ? [...rest, me] : rest;
    if (!re[op.e].length) delete re[op.e];
    to.notes.set(op.id, {...n, re});
  } else if (op.do === 'place') {
    const m = memberOf(c, me);
    if (m && !m.hidden) m.pos = {s: op.s, o: op.o, f: op.f, at: op.at};
  } else if (op.do === 'hide') {
    const m = memberOf(c, me);
    if (m) { m.hidden = !!op.on; if (op.on) m.pos = null; }
  } else if (op.do === 'quiet' && c) {
    c.quiet = !!op.on;
  } else if (op.do === 'seen') {
    to.seen = Math.max(to.seen, op.n);
  }
}

// `at` is for this device's own picture of an op. In the contract only a note carries it.
function wire(op) {
  if (op.do === 'note') return op;
  const {at, ...rest} = op;
  return rest;
}

function rebuild() {
  if (!loaded) return;
  Object.assign(T, {me: base.me, friends: base.friends, asks: base.asks, blocked: base.blocked, log: base.log, invites: base.invites});
  T.circles = structuredClone(base.circles);
  T.notes.clear();
  for (const [id, n] of base.notes) T.notes.set(id, n);
  const view = {me: T.me, circles: T.circles, notes: T.notes, seen: base.seen};
  for (const {op} of Q) apply(op, view, true);
  T.seen = view.seen;
}

// ---------- saving, loading, the account ----------
function saveState() {
  if (loaded) keep(STATE, {
    acct: owner, me: base.me, friends: base.friends, asks: base.asks, blocked: base.blocked, circles: base.circles,
    notes: [...base.notes.values()], log: base.log, seen: base.seen, invites: base.invites, used, revealed: [...shown]
  });
}
// Waits for the load, so that a save can never write over ops that are still on disk.
function saveQueue() {
  const mine = epoch;
  return loading.then(() => mine === epoch && loaded ? keep(QUEUE, {acct: owner, ops: Q}) : null);
}

function clear() {
  epoch++; active = loaded = false; loading = Promise.resolve();
  fails = 0; lastRefresh = 0; going = sending = null; again = false;
  clearTimeout(timer);
  base = empty(); Q = []; saw = {}; used = {}; shown.clear(); jumps.clear();
  for (const p of places.values()) clearTimeout(p.timer);
  places.clear();
  for (const p of pics.values()) p.then(url => url && URL.revokeObjectURL(url));
  pics.clear();
  Object.assign(T, empty(), {ready: false, offline: false});
}

async function load(acct, mine) {
  const [state, queued, read] = await Promise.all([STATE, QUEUE, SAW].map(k => db.get('kv', k).catch(warn)));
  if (mine !== epoch) return;
  if (state?.acct === acct) {
    const {acct: _, used: u, revealed: r, notes, ...rest} = state;
    base = {...empty(), ...rest, notes: new Map(notes.map(n => [n.id, n]))};
    used = {...u, ...used};
    for (const id of r || []) shown.add(id);
  } else if (state) forgetSaved(STATE);
  if (queued?.acct === acct) Q = [...queued.ops, ...Q];
  else if (queued) forgetSaved(QUEUE);
  if (read?.acct === acct) saw = {...read.saw, ...saw};
  loaded = true; T.ready = true;
  rebuild(); emit();
}

export function who() {
  const acct = Who.user?.acct || '', on = !!acct && T.on;
  if (acct === owner && on === active) return;
  const another = owner && owner !== acct, had = active;
  if (another || !acct) {
    clear();
    for (const k of [STATE, QUEUE, SAW]) forgetSaved(k);
  } else if (!on) clear(); // an older server: keep what is saved, show nothing
  owner = acct;
  if (on) {
    const mine = epoch;
    active = true;
    loading = load(acct, mine);
    loading.then(() => { if (mine === epoch) { flush(); refresh(); } }).catch(warn);
  } else if (had) emit();
}

// ---------- talking to the server ----------
async function post(path, body) {
  let r, j;
  try {
    r = await api(path, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body), signal: AbortSignal.timeout(30000)});
  } catch { throw fail('net'); }
  try { j = await r.json(); } catch { j = null; }
  if (r.ok && j) return j;
  const code = r.status === 429 ? 'rate' : r.status >= 500 ? 'server' : r.status === 401 ? 'out' : j?.error || 'failed';
  throw Object.assign(fail(code), {status: r.status});
}
function reached(ok) {
  fails = ok ? 0 : fails + 1;
  schedule();
}
// Returns true when this changed what T says.
function offline(value) {
  if (T.offline === value) return false;
  T.offline = value;
  return true;
}

// ---------- the timer ----------
const EVERY = {live: LIVE, fast: FAST, slow: SLOW};
const hidden = () => !!globalThis.document?.hidden;
function schedule() {
  clearTimeout(timer);
  if (!T.on || !loaded || hidden()) return;
  const every = EVERY[speed] || SLOW;
  timer = setTimeout(() => { flush(); refresh(); }, Math.min(LONGEST, every * 2 ** fails));
}
export function pace(next) {
  if (next === speed) return;
  speed = next;
  if (Date.now() - lastRefresh > (EVERY[next] || SLOW)) refresh();
  else schedule();
}

// ---------- refresh ----------
const snapshot = () => JSON.stringify([base.me, base.friends, base.asks, base.blocked, base.circles, base.log, base.seen, base.invites]);

export function refresh() {
  if (!T.on || !active || hidden()) return Promise.resolve();
  if (going) { again = true; return going; } // the answer on its way may be older than the question
  const mine = epoch;
  const round = (async () => {
    await loading;
    do { again = false; await pull(mine); } while (again && mine === epoch);
  })().catch(warn).finally(() => { if (going === round) going = null; });
  return going = round;
}

async function pull(mine) {
  if (mine !== epoch || !loaded) return;
  const have = {};
  for (const n of base.notes.values()) if (n.rev > (have[n.c] || 0)) have[n.c] = n.rev;
  let r;
  try { r = await post('/api/together', {have, log: base.log.reduce((m, e) => Math.max(m, e.n), 0)}); }
  catch (e) {
    if (mine !== epoch) return;
    if (offline(e.code === 'net')) emit();
    return reached(false);
  }
  if (mine !== epoch) return;
  lastRefresh = Date.now();
  const before = snapshot();
  base.me = r.me || null;
  base.friends = r.friends || [];
  base.asks = r.asks || {in: [], out: []};
  base.blocked = r.blocked || [];
  base.circles = r.circles || [];
  base.log = r.log || [];
  base.seen = r.seen || 0;
  base.invites = !!r.server?.invites;
  let changed = before !== snapshot();
  for (const n of r.notes || []) {
    const old = base.notes.get(n.id);
    if (!old || n.rev > old.rev) { base.notes.set(n.id, n); changed = true; }
  }
  const mineNow = new Set(base.circles.filter(c => joined(c)).map(c => c.id));
  for (const [id, n] of base.notes) if (!mineNow.has(n.c)) { base.notes.delete(id); changed = true; }
  if (offline(false)) changed = true;
  if (r.more) again = true; // a long list comes in parts
  reached(true);
  if (!changed) return;
  rebuild(); saveState(); emit();
}

// ---------- the queue ----------
export function queue(op) {
  if (!T.on) return;
  if (owner !== Who.user.acct || !active) who();
  op = {...op, at: op.at || Date.now()};
  if (op.do === 'note') op = {up: '', txt: '', ...op, id: op.id || crypto.randomUUID()};
  if (LATEST.has(op.do)) Q = Q.filter(x => x.op.do !== op.do || x.op.c !== op.c);
  Q.push({k: crypto.randomUUID(), op});
  rebuild();
  saveQueue();
  emit();
  flush();
  return op.id;
}

// Sends what is queued, oldest first. One at a time.
function flush() {
  if (sending) return sending;
  if (!T.on || !active || loaded && !Q.length) return Promise.resolve();
  const mine = epoch;
  const run = send(mine).catch(warn).finally(() => { if (sending === run) sending = null; });
  return sending = run;
}

async function send(mine) {
  await loading;
  let size = BATCH;
  while (mine === epoch && loaded && T.on && Q.length) {
    const batch = Q.slice(0, size);
    await saveQueue(); // saved first, so that a reload loses nothing
    let done;
    try { done = (await post('/api/together/do', {ops: batch.map(x => wire(x.op))})).done || []; }
    catch (e) {
      if (mine !== epoch) return;
      if (e.status !== 400 && e.status !== 413) {
        if (offline(e.code === 'net')) emit();
        return reached(false);
      }
      if (batch.length > 1) { size = 1; continue; } // find the one the server can't take
      done = [{error: e.code}];
    }
    if (mine !== epoch) return;
    if (offline(false)) emit();
    if (!settle(batch, done)) return reached(false);
    if (going) again = true;
    reached(true);
  }
}

// Takes the answered ops out of the queue. Returns false when nothing could be taken out.
function settle(batch, done) {
  const out = new Set(), waits = new Set(), refused = [];
  batch.forEach((x, i) => {
    const d = done[i], {id, up} = x.op;
    if (out.has(x.k)) return;
    // An op that leans on one that has to wait, waits with it.
    if (!d || d.error && (LATER.has(d.error) || waits.has(id) || waits.has(up))) { if (id) waits.add(id); return; }
    out.add(x.k);
    if (!d.error) return apply(x.op, base, false);
    refused.push([x.op, d.error]);
    // A comment that was never taken has nothing to edit, react to or answer.
    if (x.op.do === 'note') for (const y of Q) if (y.op.id === id || y.op.up === id) out.add(y.k);
  });
  if (!out.size) return false;
  Q = Q.filter(x => !out.has(x.k));
  rebuild(); saveState(); saveQueue(); emit();
  for (const [op, code] of refused) if (!SILENT.has(op.do)) ctx.toast(`${REFUSED[op.do] || 'That wasn’t saved.'} ${words(code)}`);
  return true;
}
const REFUSED = {note: 'Your comment wasn’t sent.', edit: 'Your change wasn’t saved.', drop: 'That wasn’t removed.', react: 'Your reaction wasn’t sent.', hide: 'Your choice about your place wasn’t saved.', quiet: 'That setting wasn’t saved.'};

// ---------- things that need a connection ----------
export async function act(op) {
  if (!T.on) throw fail('out');
  await flush(); // what was done before goes first
  let result;
  try { result = (await post('/api/together/do', {ops: [op]})).done?.[0]; }
  catch (e) { if (offline(e.code === 'net')) emit(); throw e; }
  if (!result || result.error) throw fail(result?.error || 'failed');
  if (!ASKING.has(op.do)) await refresh();
  return result;
}

// ---------- words ----------
export const SAY = {
  handle: 'That alias can’t be used. Use 3 to 20 letters, numbers, dots or underscores, starting with a letter or number.',
  taken: 'Someone already has that alias.',
  name: 'Your name needs 1 to 60 characters.',
  nobody: 'Nobody was found. Check the alias or Gloss ID.',
  expired: 'This invitation has expired. Ask for a new one.',
  full: 'This is full. There is no room for more people.',
  rate: 'That was a lot at once. Try again in a minute.',
  slow: 'That was a lot at once. Try again in a minute.',
  net: 'You need a connection for that.',
  none: 'This is no longer available.',
  gone: 'This is no longer available.',
  friend: 'You can only share with friends.',
  me: 'That’s you.',
  bio: 'Keep it under 160 characters.',
  owner: 'Only the person who shared this book can do that.',
  pic: 'That picture can’t be used.',
  storage: 'This device is out of space.',
  out: 'Sign in again to do that.',
  origin: 'The server didn’t accept this request.',
  server: 'The server had a problem. Try again in a moment.',
  failed: 'That didn’t work. Try again in a moment.'
};
export const words = e => SAY[typeof e === 'string' ? e : e?.code] || SAY.failed;

export function when(t) {
  const s = Math.max(0, (Date.now() - t) / 1000), n = (v, unit) => `${v} ${unit}${v === 1 ? '' : 's'} ago`;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return n(Math.floor(s / 3600), 'hour');
  if (s < 172800) return 'yesterday';
  if (s < 604800) return n(Math.floor(s / 86400), 'day');
  const d = new Date(t), year = d.getFullYear() === new Date().getFullYear() ? {} : {year: 'numeric'};
  return d.toLocaleDateString('en', {day: 'numeric', month: 'short', ...year});
}

// ---------- people and pictures ----------
export function person(id) {
  if (T.me?.id === id) return T.me;
  for (const list of [T.friends, T.asks.in, T.asks.out]) { const p = list.find(x => x.id === id); if (p) return p; }
  for (const c of T.circles) { const p = memberOf(c, id); if (p) return p; }
  return null;
}

// Array.from keeps emoji and letters outside the basic plane whole.
function initials(name) {
  const w = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!w.length) return '?';
  const l = w.length > 1 ? [Array.from(w[0])[0], Array.from(w.at(-1))[0]] : Array.from(w[0]).slice(0, 2);
  return l.join('').toLocaleUpperCase();
}

// Hidden from screen readers because the name is always next to it.
export function face(p, cls = '') {
  const pic = p?.pic ? ` data-pic="${esc(p.id + '/' + p.pic)}"` : '';
  return `<span class="fc t${(p?.tint | 0) % 6}${cls ? ' ' + esc(cls) : ''}"${pic} aria-hidden="true">${esc(initials(p?.name || p?.handle))}</span>`;
}
export function faces(people, max = 3) {
  if (!people?.length) return '';
  const more = people.length - max;
  return `<span class="fcs">${people.slice(0, max).map(p => face(p)).join('')}${more > 0 ? `<span class="fc more" aria-hidden="true">+${more}</span>` : ''}</span>`;
}

// The app sends a bearer header, so a picture is fetched here and shown from a blob: address.
function picture(key) {
  if (!pics.has(key)) pics.set(key, (async () => {
    try {
      const r = await api('/api/pic/' + encodeURIComponent(key.slice(0, key.indexOf('/'))));
      return r.ok ? URL.createObjectURL(await r.blob()) : null;
    } catch { return null; }
  })());
  return pics.get(key);
}
function fill(root) {
  if (!T.on) return;
  const all = [...(root.matches?.('[data-pic]') ? [root] : []), ...(root.querySelectorAll?.('[data-pic]') || [])];
  for (const el of all) {
    if (el.querySelector('img')) continue;
    picture(el.getAttribute('data-pic')).then(url => {
      if (!url || el.querySelector('img')) return;
      const img = document.createElement('img');
      img.src = url; img.alt = '';
      el.replaceChildren(img);
    });
  }
}

// ---------- circles and comments ----------
export const circlesOf = bookId => T.circles.filter(c => c.book === bookId && joined(c, T.me))
  .sort((a, b) => (b.id === used[bookId]) - (a.id === used[bookId]) || (b.made || 0) - (a.made || 0));
export const circleOf = bookId => circlesOf(bookId)[0] || null;
export function pick(circleId) {
  const c = T.circles.find(x => x.id === circleId);
  if (!c || used[c.book] === circleId) return;
  used[c.book] = circleId;
  saveState(); emit();
}
export const others = circle => (circle?.members || []).filter(m => m.state === 'in' && m.id !== T.me?.id);

export const replies = noteId => [...T.notes.values()].filter(n => n.y === 'reply' && n.up === noteId && !n.gone).sort((a, b) => a.at - b.at);
export function roots(circleId, s) {
  const answered = new Set([...T.notes.values()].filter(n => n.y === 'reply' && !n.gone).map(n => n.up));
  return [...T.notes.values()]
    .filter(n => n.c === circleId && n.y !== 'reply' && (s === undefined || n.s === s) && (!n.gone || answered.has(n.id)))
    .sort((a, b) => a.s - b.s || a.a - b.a || a.at - b.at);
}

const quietly = id => T.circles.find(c => c.id === id)?.quiet;
const unreadEvents = () => T.log.filter(e => e.n > T.seen && !(e.c && quietly(e.c)));
export const unreadIn = circleId => unreadEvents().filter(e => e.c === circleId).length;
export const unread = () => unreadEvents().length;

export const isNew = note => !!note && !note.gone && !note.wait && note.by !== T.me?.id && note.at > (saw[note.up || note.id] || 0);
export function sawThread(id) {
  const thread = [...T.notes.values()].filter(n => n.id === id || n.up === id);
  if (!thread.some(isNew)) return;
  saw[id] = Math.max(Date.now(), ...thread.map(n => n.at)); // another clock may run ahead of this one
  keep(SAW, {acct: owner, saw});
  emit();
}

// ---------- how far you have read ----------
const after = (a, b) => a.s > b.s || a.s === b.s && a.o > b.o;
function fracOf(book, p) {
  const lens = book.lens || [], total = lens.reduce((a, b) => a + b, 0);
  return total ? (lens.slice(0, p.s).reduce((a, b) => a + b, 0) + p.o) / total : 0;
}

// What is kept for a book, together with the place the server has for me (read on another device).
function record(book) {
  const p = book.pos || {s: book.start || 0, o: 0};
  let r = far.get(book.id) || {s: p.s, o: p.o, f: fracOf(book, p), done: false};
  for (const c of T.circles) {
    const m = c.book === book.id && memberOf(c, T.me?.id)?.pos;
    if (!m) continue;
    if (after(m, r)) r = {...r, s: m.s, o: m.o, f: m.f};
    if (m.f >= DONE) r = {...r, done: true};
  }
  return r;
}
export function furthest(book) { const {s, o} = record(book); return {s, o}; }

export function ahead(book, note) {
  if (!book || !note || note.by === T.me?.id || shown.has(note.id) || shown.has(note.up)) return false;
  const r = record(book), at = note.up && T.notes.get(note.up) || note;
  return !r.done && after({s: at.s, o: at.a}, r);
}
export const revealed = id => shown.has(id);
export function reveal(id) {
  if (shown.has(id)) return;
  shown.add(id); saveState(); emit();
}

// A jump further than this from the furthest place is looking, not reading.
const leap = (from, to) => to.s - from.s > 2 || to.f - from.f > .15;

// True when this page counts as reading. A jump ahead counts only after two more pages forward from there.
function reading(bookId, here, r) {
  if (!leap(r, here)) { jumps.delete(bookId); return true; }
  const j = jumps.get(bookId);
  if (!j || leap(j.top, here) || after(j.from, here)) { jumps.set(bookId, {from: here, top: here, turns: 0}); return false; }
  if (after(here, j.top)) { j.top = here; j.turns++; }
  if (j.turns < 2) return false;
  jumps.delete(bookId);
  return true;
}

// `end` is the last character on the page. Everything on a page that was turned to has been reached.
export function moved(book, pos, f, end = pos?.o) {
  if (!book || !pos) return;
  const here = {s: pos.s, o: Math.max(pos.o, end), f}, r = record(book);
  if (!reading(book.id, here, r)) {
    if (!far.has(book.id)) saveFar(book.id, r); // or the jumped-to place would become the starting point
    return;
  }
  saveFar(book.id, {...(after(here, r) ? here : r), done: r.done || f >= DONE});
  place(book.id, {s: pos.s, o: pos.o, f});
}
function saveFar(id, {s, o, f, done}) {
  const old = far.get(id);
  if (old && old.s === s && old.o === o && old.done === done) return;
  far.set(id, {s, o, f, done});
  keep(FAR + id, {s, o, f, done});
}

// Sends the place at most every 1.5 s; the last page turned always goes.
function place(bookId, pos) {
  if (!T.on) return;
  if (!places.has(bookId)) places.set(bookId, {at: 0, pos, timer: 0});
  const p = places.get(bookId);
  p.pos = pos;
  if (p.timer) return;
  const go = () => {
    p.timer = 0; p.at = Date.now();
    for (const c of circlesOf(bookId)) if (!memberOf(c, T.me.id).hidden) queue({do: 'place', c: c.id, ...p.pos});
  };
  const wait = p.at + PLACE_EVERY - Date.now();
  if (wait > 0) p.timer = setTimeout(go, wait); else go();
}

// ---------- finding a quote again ----------
const flat = s => String(s || '').replace(/\n/g, ' ');
function occurrences(text, part) {
  const list = [];
  if (part) for (let i = text.indexOf(part); i >= 0; i = text.indexOf(part, i + 1)) list.push(i);
  return list;
}
// How many characters around a match are the ones that were around the original.
function agreement(text, i, length, pre, post) {
  let before = 0, behind = 0;
  while (before < pre.length && i - before > 0 && text[i - before - 1] === pre[pre.length - before - 1]) before++;
  while (behind < post.length && text[i + length + behind] === post[behind]) behind++;
  return before + behind;
}
export function find(note, text) {
  const t = flat(text), q = flat(note.text), pre = flat(note.pre), post = flat(note.post);
  if (!q) return null;
  if (t.slice(note.a, note.z) === q) return [note.a, note.z];
  const span = i => [i, i + q.length];
  const whole = occurrences(t, pre + q + post).map(i => i + pre.length);
  if (whole.length === 1) return span(whole[0]);
  const all = occurrences(t, q);
  if (all.length === 1) return span(all[0]);
  const enough = Math.min(8, pre.length + post.length);
  const fits = whole.length ? whole : all.filter(i => enough && agreement(t, i, q.length, pre, post) >= enough);
  return fits.length ? span(fits.sort((a, b) => Math.abs(a - note.a) - Math.abs(b - note.a))[0]) : null;
}

// ---------- getting a shared book ----------
export function copy(circle) {
  if (!copies.has(circle.id)) copies.set(circle.id, fetchCopy(circle).finally(() => copies.delete(circle.id)));
  return copies.get(circle.id);
}
// Says what happened itself, and resolves to the book or to null.
async function fetchCopy(circle) {
  const here = ctx.books()[circle.book];
  if (here && !here.away) return here;
  const say = p => ctx.toast(`Getting ${circle.t}${p ? `, ${p}%` : '…'}`);
  try {
    say();
    let r, data;
    try { r = await api('/api/together/book/' + encodeURIComponent(circle.id), {cache: 'no-store'}); } catch { throw fail('net'); }
    if (!r.ok) {
      let code;
      try { code = (await r.json()).error; } catch {}
      throw fail(r.status === 404 ? 'none' : code || 'failed');
    }
    try { data = await download(r, say); } catch { throw fail('net'); }
    const book = await ctx.add(circle, unpack(data));
    ctx.toast(`${circle.t} is in your library.`);
    return book || ctx.books()[circle.book] || null;
  } catch (e) {
    warn(e);
    ctx.toast(e.name === 'QuotaExceededError' || e.code === 'storage' ? 'This device is out of space for books.'
      : e.code === 'net' ? 'You need a connection to get this book.'
      : e.code === 'none' ? 'This book isn’t available to copy right now.'
      : 'This book didn’t arrive. Try again in a moment.');
    return null;
  }
}
async function download(r, say) {
  const size = +r.headers?.get('content-length') || 0, reader = r.body?.getReader?.();
  if (!reader) return new Uint8Array(await r.arrayBuffer());
  const parts = [];
  let have = 0, last = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    parts.push(value); have += value.length;
    const p = size ? Math.floor(have / size * 100) : 0;
    if (p >= last + 5) say(last = p);
  }
  if (size && have !== size) throw fail('net');
  const all = new Uint8Array(have);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}

// ---------- start ----------
export function start(options) {
  if (started) return;
  started = true;
  ctx = {...ctx, ...options};
  db.under('kv', FAR).then(list => {
    // A page may have been turned while this loaded. The further of the two stays.
    for (const [id, v] of list) {
      const now = far.get(id), best = !now || after(v, now) ? v : now;
      far.set(id, {...best, done: v.done || !!now?.done});
    }
  }).catch(warn);
  const back = () => {
    fails = 0;
    for (const [key, p] of pics) p.then(url => url || pics.delete(key)); // pictures that failed may work now
    flush(); refresh();
  };
  globalThis.addEventListener?.('online', back);
  globalThis.document?.addEventListener('visibilitychange', () => {
    if (!hidden()) return back();
    clearTimeout(timer); flush();
  });
  if (globalThis.MutationObserver && globalThis.document?.documentElement) {
    new MutationObserver(list => { for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1) fill(n); })
      .observe(document.documentElement, {childList: true, subtree: true});
  }
  // Without a user yet the saved state waits: who() says whose it is.
  if (Who.user) who();
}
