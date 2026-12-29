// Which kept passages today's short review holds. Pure, so node can test it: the sheet in themes.js brings the data.
// A group is a theme (a #tag in the notes) or a book. A day has one group and never more than five passages.
import {day, valid} from './review.js';

export const MOST = 5;
// The calendar day of a moment, counted as review.js counts days.
export function dayOf(t) {
  const d = new Date(t);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
}
// The question a passage gets when the reader wrote none. The same one Practice asks, so the Library's review reads well.
export function cueOf(k) {
  const words = k.text.trim().split(/\s+/);
  return words.length > 3 ? 'Complete the passage: ' + words.slice(0, Math.min(10, Math.floor(words.length / 2))).join(' ') + '…' :
    'What did you highlight' + (k.ch ? ' in ' + k.ch : '') + '?';
}
// A saved schedule that belongs to this highlight, or nothing.
const own = (k, card) => valid(card) && card.kept === k.id ? card : null;
// A card that came due goes before a passage that was never reviewed. Not kept today, not retired, not seen today.
function waiting(k, card, now) {
  const c = own(k, card);
  if (dayOf(k.when) >= now || c && (c.retired || c.last >= now || c.due > now)) return null;
  return {k, fresh: c ? 0 : 1, at: c ? c.due : k.when};
}
// One from each book in turn, each book in the order it came.
function mixed(list) {
  const books = new Map();
  for (const x of list) books.set(x.k.b, [...(books.get(x.k.b) || []), x]);
  const out = [];
  for (let i = 0; out.length < list.length; i++) for (const b of books.values()) if (b[i]) out.push(b[i]);
  return out;
}
const first = (a, b) => a.fresh - b.fresh || a.at - b.at || a.k.when - b.k.when || a.k.id.localeCompare(b.k.id);
function group(id, kind, name, found, cap) {
  found.sort(first);
  const due = found.filter(x => !x.fresh), fresh = found.filter(x => x.fresh);
  const taken = [...mixed(due), ...mixed(fresh)].slice(0, cap), items = mixed(taken).map(x => x.k);
  return {id, kind, name, items, waiting: found.length, books: new Set(items.map(k => k.b)).size};
}
// The most due first. A theme that crosses books, with enough for a review, comes before everything.
const score = g => [g.kind === 'theme' && g.books > 1 && g.items.length >= 3, g.items.length, g.kind === 'theme', g.books, g.waiting].map(Number);
const better = (a, b) => { const x = score(a), y = score(b), i = x.findIndex((v, i) => v !== y[i]); return i < 0 ? a.id.localeCompare(b.id) : y[i] - x[i]; };

// kept: the highlights. card(k): its saved schedule. tags(k): its themes. title(k): its book's name.
// record: {day, group, name, ids}, what was last reviewed here. seen: ids of all cards graded today, from any review.
// Gives {pick, groups}: today's group, or null, and every group with something waiting, the best first.
export function choose({kept, card, tags, title, record, seen = [], now = day()}) {
  const today = record?.day === now ? record : null;
  const mine = new Set(today?.ids.map(id => 'kept-' + id));
  const graded = today ? today.ids.filter(id => seen.includes('kept-' + id)).length : 0;
  // One daily review, not two piles: what was reviewed elsewhere today counts, and three there is a day's review done.
  const outside = seen.filter(x => !mine.has(x)).length;
  const cap = !graded && outside >= 3 ? 0 : Math.max(0, MOST - graded - outside);
  const found = new Map(), ready = new Map();
  for (const k of kept) {
    const x = waiting(k, card(k), now);
    if (!x) continue;
    ready.set(k.id, x);
    const add = (id, kind, name) => (found.get(id) || found.set(id, {kind, name, list: []}).get(id)).list.push(x);
    for (const t of new Set(tags(k))) add('#' + t, 'theme', t);
    add(k.b, 'book', title(k));
  }
  const groups = cap ? [...found].map(([id, g]) => group(id, g.kind, g.name, g.list, cap)).sort(better) : [];
  if (graded) {
    // Started and not finished: only the rest of the same passages. All graded, and the day is done.
    const rest = today.ids.map(id => ready.get(id)).filter(Boolean);
    if (!rest.length || !cap) return {pick: null, groups: []};
    const pick = group(today.group, today.group[0] === '#' ? 'theme' : 'book', found.get(today.group)?.name ?? today.name, rest, cap);
    return {pick, groups: [pick, ...groups.filter(g => g.id !== pick.id)]};
  }
  const last = record && record.day < now ? record.group : null;
  return {pick: groups.find(g => g.id !== last) || groups[0] || null, groups};
}
