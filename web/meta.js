// What a person adds about a book: where they are with it, their own title, author and cover, and their shelves.
// One small row per fact, so two devices never write over each other's different facts. The id is the book's id, a slash
// and the fact. What the book came with is never written over: these rows lie on top of it while it is on screen.
import {freeCover} from './covers.js';
import {unlay} from './store.js';

const HEX = '[0-9a-f]{16}';
export const ID = new RegExp(`^${HEX}/(state|title|author|cover|in\\.${HEX})$`);
export const COVER_MAX = 200 * 1024; // Bytes of the picture itself.

const rows = new Map(); // id -> value, as it is saved and sent
const blobs = new WeakMap(); // One picture per cover row, so what is on screen keeps its address.

export const get = id => rows.get(id);
export const ids = book => [...rows.keys()].filter(id => id.startsWith(book + '/'));

// ---------- what arrives ----------
// Nothing is trusted: each fact is built again from the few fields it may have.
const text = (v, max) => typeof v === 'string' ? v.slice(0, max) : '';
const when = v => Number.isSafeInteger(v) && v > 0 ? v : 0;
export const shelfName = s => text(String(s ?? '').replace(/\s+/g, ' ').trim(), 60).trim();
export function read(id, v) {
  if (!ID.test(id) || !v || typeof v !== 'object' || Array.isArray(v)) return null;
  const fact = id.slice(17), at = when(v.at);
  if (fact === 'state') return /^(want|done|new|read)$/.test(v.v) ? {v: v.v, ...(v.auto === true ? {auto: true} : {}), at} : null;
  if (fact === 'title') return text(v.v, 400).trim() ? {v: text(v.v, 400).trim(), at} : null;
  if (fact === 'author') return typeof v.v === 'string' ? {v: text(v.v, 300).trim(), at} : null;
  if (fact.startsWith('in.')) return typeof v.v === 'string' && shelfName(v.v) ? {v: shelfName(v.v), at} : null;
  if (v.type !== 'image/jpeg' || typeof v.data !== 'string' || !v.data || v.data.length > Math.ceil(COVER_MAX / 3) * 4 || v.data.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(v.data)) return null;
  return {type: 'image/jpeg', data: v.data, ...(v.ar >= .5 && v.ar <= 1 ? {ar: +v.ar} : {}), ...(/^(#[0-9a-f]{6}|rgb\(\d{1,3},\d{1,3},\d{1,3}\))$/i.test(v.tint) ? {tint: v.tint} : {}), at};
}

// ---------- on the book ----------
const picture = row => { let b = blobs.get(row); if (!b) { try { b = new Blob([Uint8Array.from(atob(row.data), c => c.charCodeAt(0))], {type: 'image/jpeg'}); } catch { return null; } blobs.set(row, b); } return b; };
// Puts the person's own title, author and cover on a book in memory. `b.orig` holds what the book came with.
export function show(b) {
  if (!b) return b;
  const before = b.cover, title = rows.get(b.id + '/title'), author = rows.get(b.id + '/author'), cover = rows.get(b.id + '/cover'), pic = cover && picture(cover);
  unlay(b);
  if (title || author || pic) {
    b.orig = {t: b.t, a: b.a, cover: b.cover, ar: b.ar, tint: b.tint, own: undefined};
    if (title) b.t = title.v;
    if (author) b.a = author.v;
    if (pic) { b.cover = pic; b.own = true; if (cover.ar) b.ar = cover.ar; else delete b.ar; if (cover.tint) b.tint = cover.tint; else delete b.tint; }
  }
  if (b.cover !== before) freeCover(b.id);
  return b;
}

export function set(id, v) { v ? rows.set(id, v) : rows.delete(id); }
// The saved rows, at the start. Rows of a book that is no longer here are returned, to be cleared away.
export function load(saved, books) {
  rows.clear();
  const stale = [];
  for (const [id, v] of saved) {
    const c = read(id, v);
    if (books[id.slice(0, 16)] && c) rows.set(id, c); else if (!books[id.slice(0, 16)]) stale.push(id);
  }
  Object.values(books).forEach(show);
  return stale;
}
// The book is gone: forget its facts, and give back the lines that clear them from the saved rows.
export const forget = book => ids(book).map(id => { rows.delete(id); return ['kv', 'meta:' + id, undefined]; });

// ---------- where a person is with a book ----------
// `f` is how far they have read, from 0 to 100. What they chose wins over it. A choice that ended because they read on
// leaves a `read` row marked `auto`, which says nothing: the pages decide again.
export function status(b, f) {
  const s = rows.get(b.id + '/state');
  if (s && !(s.v === 'read' && s.auto)) return s.v;
  return f >= 99 ? 'done' : f > 0 ? 'read' : 'new';
}
export const LABELS = {new: 'Not started', want: 'Want to read', read: 'Reading', done: 'Finished'};
export function said(b, f) {
  const s = status(b, f);
  return s !== 'read' ? LABELS[s] : f > 0 && f < 99 ? f + '% read' : 'Reading';
}
// The state to save after a turned page, or nothing. `was` and `now` are how far along the page was and is.
export function turned(b, was, now) {
  const s = rows.get(b.id + '/state');
  if (!s) return null;
  if (s.v === 'want' || s.v === 'new' || s.v === 'read' && !s.auto && was < 99 && now >= 99) return {v: 'read', auto: true};
  return null;
}

// ---------- shelves ----------
export const onShelves = book => [...new Set(ids(book).filter(id => id.slice(17).startsWith('in.')).map(id => rows.get(id).v))].sort((a, b) => a.localeCompare(b));
export const shelves = () => [...new Set([...rows].filter(([id]) => id.slice(17).startsWith('in.')).map(([, v]) => v.v))].sort((a, b) => a.localeCompare(b));
export async function shelfId(book, name) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(name));
  return `${book}/in.${[...new Uint8Array(hash)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16)}`;
}
