// Saves what is under a highlight. Each thought, tag, question, picture and connection is a small row of its own, so two devices that add something at the same time
// both keep it, and a version of the app that doesn't know these rows can't write over them. To the server they are rows of the kind `kept`.
import * as db from './store.js'; import * as sync from './sync.js'; import {N, stale, underOf} from './thread.js'; export * from './thread.js';

export const own = id => /^[th]-/.test(id); // `h-` is for a later version: it is kept whole here, and not shown.
const op = id => { const e = N.get(id); return ['kv', 'n:' + id, {v: e.v, r: e.r || 0, ...(e.d ? {d: 1} : {}), t: e.t || 0}]; };
const hash = s => { let h = 2166136261; for (const c of new TextEncoder().encode(s)) h = Math.imul(h ^ c, 16777619); return (h >>> 0).toString(36); };
const put = (id, v) => { const e = N.get(id); N.set(id, {v, r: e?.r || 0, d: 1, t: Date.now()}); stale(); return [op(id), ...sync.row('kept', id, v ? v.y === 'tag' ? {add: 1} : {} : {del: 1})]; };
// The same tag on two devices has one name, so it is one row.
export const newId = (y, on, tag) => y === 'tag' ? `t-${on}-${hash(tag)}` : 't-' + crypto.randomUUID();
// Where a connection leads is one level down in its row: earlier versions take any row with a book and a text for a highlight.
export async function add(on, y, {why, ...o}, id = newId(y, on, o.tag)) { if (y === 'link') o = {why, to: o}; const old = N.get(id)?.v; await db.many(put(id, {...(old || {when: Date.now()}), y, on, ...o, ...(old ? {up: Date.now()} : {})})); return id; }
export const save = (id, v) => db.many(put(id, v)); // A row of the history (past.js).
export async function drop(id) { if (N.get(id)?.v) await db.many(put(id, null)); }
export const dropAll = on => underOf(on).flatMap(x => put(x.id, null));

// ---------- for sync.js ----------
export const raw = id => N.get(id)?.v, ids = () => [...N].filter(([, e]) => e.v).map(([id, e]) => [id, e.t]);
export async function load() { for (const [id, e] of await db.under('kv', 'n:')) if (e && !N.has(id)) N.set(id, e); stale(); }
// A row from the server, or from another window of this app (then there is no number yet, and that window saves it).
export function took(id, v, r) { const e = N.get(id); N.set(id, r ? {v, r, t: v?.up || v?.when || 0} : {v, r: e?.r || 0, d: 1, t: Date.now()}); stale(); return op(id); }
// The server has it now. If it changed again on the way, the change still has to go.
export function sent(id, r, same) { const e = N.get(id); if (!e) return []; e.r = r; if (same) delete e.d; return [op(id)]; }
// An older version of the app, open in the same browser, passes over these rows: it takes them out of the queue unsent, and notes that it saw new ones that it could not keep.
export const unsent = R => [...N].filter(([id, e]) => e.d || e.v && !R.has('kept/' + id)).map(([id, e]) => [id, e.t, !e.v]);
export const missed = R => [...R].filter(([k, r]) => k.startsWith('kept/') && own(k.slice(5)) && r > (N.get(k.slice(5))?.r || 0)).map(([k]) => k);
