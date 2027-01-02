// Chapter guides, the book map and what an author means by a word: which text is used, and which part of an answer is believed. No screen and no network here.
import {tidy} from './viz.js'; import {readLevels, okLevels, fromText} from './levels.js';

const text = (v, max) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
const list = (v, max) => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object').slice(0, max);
const whole = v => Number.isSafeInteger(v) && v >= 0;
export const before = (a, b) => a.s - b.s || a.o - b.o;

// Quotes come back with small differences (curly marks, an ellipsis). Only a piece that is really in the text counts.
export const plain = s => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[—–]/g, '-').replace(/\s/g, ' ');
export function proofOf(q, passage, min = 19) {
  const t = plain(passage);
  const pieces = plain(q || '').split(/\s*(?:\.\.\.|…)\s*/).map(x => x.trim()).filter(x => x.length >= min).sort((a, b) => b.length - a.length);
  for (const f of pieces) { const o = t.indexOf(f); if (o >= 0) return [o, o + f.length]; }
  return null;
}
// Where a quote is, among pieces of the book that each know their section and first character. What is shown afterwards is the book's own text.
export function proven(quote, pieces, min) {
  for (const p of pieces) {
    const r = typeof quote === 'string' && proofOf(quote, p.text, min);
    if (r) return {q: p.text.slice(...r).replace(/\n/g, ' '), s: p.s, a: p.a + r[0], z: p.a + r[1]};
  }
  return null;
}

// ---------- chapters ----------
const SKIP = /^(table of )?contents$|^(cover|title page|copyright|colophon|index|imprint|dedication|footnotes|endnotes|notes|bibliography|about the author|also by|praise for)\b|project gutenberg|\blicen[cs]e\b|^transcriber/i;
const SHORT = 600, known = new WeakMap();
function cutAt(b, entries) {
  const size = (a, z) => { let n = 0; for (let s = a.s; s <= z.s; s++) n += (s === z.s ? z.o : b.lens[s]) - (s === a.s ? a.o : 0); return n; };
  const out = []; let lead = null;
  entries.forEach((c, i) => {
    if (i && !before(c, entries[i - 1])) return; // Two titles for one place: the first one has the text.
    const n = entries.slice(i).find(x => before(x, c) > 0), last = b.lens.length - 1;
    const end = !n ? {s: last, o: b.lens[last]} : n.o || !n.s ? {s: n.s, o: n.o} : {s: n.s - 1, o: b.lens[n.s - 1]};
    const len = size(c, end), at = lead || {s: c.s, o: c.o, i: c.i};
    if (SKIP.test(c.t.trim())) { lead = null; return; }
    // A bare heading ("The First Book") belongs to what follows it.
    if (len < SHORT) { lead = n && n.s === c.s ? {...at, t: lead ? `${lead.t} · ${c.t}` : c.t} : null; return; }
    out.push({t: lead ? `${lead.t} · ${c.t}` : c.t, s: at.s, o: at.o, i: at.i, k: `${at.s}.${at.o}`, end, len: size(at, end)}); lead = null;
  });
  return out;
}
// The parts of a book a guide can be made for. Parts and sub-headings are left out when the chapters between them are the better size.
export function chapters(b) {
  const had = known.get(b.toc); if (had?.lens === b.lens) return had.list;
  const toc = (b.toc || []).map((c, i) => ({...c, i})).filter(c => c.s < b.lens.length && c.o <= b.lens[c.s]).sort(before);
  let best = [];
  for (const d of [...new Set(toc.map(c => c.d || 0))].sort((x, y) => x - y)) {
    const l = cutAt(b, toc.filter(c => (c.d || 0) <= d)); if (l.length > best.length) best = l;
    if (l.length >= 4 && l.reduce((n, c) => n + c.len, 0) / l.length <= 6e4) { best = l; break; }
  }
  if (!best.length) best = b.lens.map((len, s) => ({t: '', s, o: 0, i: -1, k: s + '.0', end: {s, o: len}, len})).filter(c => c.len > 1500).map((c, n) => ({...c, t: 'Part ' + (n + 1)}));
  best.forEach((c, n) => c.n = n + 1); if (b.toc) known.set(b.toc, {lens: b.lens, list: best}); return best;
}
export const chapterAt = (b, p) => chapters(b).findLast(c => before(c, p) <= 0 && before(p, c.end) <= 0);

// A very long chapter is sent as its first three quarters and its end, so an answer comes in time. `part` is how much of it was used.
export const MOST = 60000; const LEGAL = /\*\*\* ?END OF TH(E|IS) PROJECT GUTENBERG/i;
export async function chapterText(c, section, most = MOST) {
  let pieces = [];
  for (let s = c.s; s <= c.end.s; s++) {
    const all = (await section(s)) || '', a = s === c.s ? c.o : 0; let t = all.slice(a, s === c.end.s ? c.end.o : undefined);
    const legal = t.search(LEGAL); if (legal >= 0) t = t.slice(0, legal);
    if (t.trim()) pieces.push({s, a, text: t}); if (legal >= 0) break;
  }
  const len = pieces.reduce((n, p) => n + p.text.length, 0);
  if (len > most) {
    const head = Math.round(most * .75), tail = len - (most - head), o = []; let at = 0;
    for (const p of pieces) {
      const h = head - at, t = tail - at, n = p.text.length;
      if (h > 0) o.push({...p, text: p.text.slice(0, h)});
      if (t < n) { const i = Math.max(0, t); o.push({s: p.s, a: p.a + i, text: p.text.slice(i), gap: !!i || at === tail}); }
      at += n;
    }
    pieces = o;
  }
  return {pieces, text: pieces.map(p => (p.gap ? '[Some of the chapter is left out here.]\n\n' : '') + p.text).join('\n\n'), part: len > most ? Math.max(1, Math.floor(most / len * 100)) : 100};
}

// ---------- what an answer may contain ----------
const spot = x => typeof x.q === 'string' && x.q && whole(x.s) && whole(x.a) && whole(x.z) && x.z > x.a ? {q: x.q.slice(0, 1200), s: x.s, a: x.a, z: x.z} : {};
// The model's answer for one chapter. An idea whose quote is not in the text loses the quote, and is then plain words without a link.
export function readGuide(r, pieces) {
  const about = text(r?.about, 900), ideas = list(r?.ideas, 5).map(x => ({t: text(x.idea, 400), ...proven(x.quote, pieces)})).filter(x => x.t); if (!about || !ideas.length) return null;
  const terms = list(r.terms, 8).map(x => ({t: text(x.term, 60), m: text(x.meaning, 260)})).filter(x => x.t && x.m);
  return {fiction: r.fiction === true, about, why: text(r.why, 900), ideas, terms, question: text(r.question, 400), pic: tidy(r.picture)};
}
export function readClaims(r, pieces, min = 12) {
  return list(r?.claims, 6).map(x => {
    const p = pieces[x.number - 1], c = text(x.claim, 500), at = p && c && proven(x.quote, [p], Math.min(min, p.text.trim().length)); return at && {c, n: x.number, ...at};
  }).filter(Boolean);
}
// The same guide in levels. While it is still being written only the first part is here.
export function readChapter(r, pieces, lang) {
  const v = readLevels(r, x => proven(x.quote, pieces), lang); if (!v) return null; const terms = list(r.terms, 6).map(x => ({t: text(x.term, 60), m: text(x.meaning, 260)})).filter(x => x.t && x.m);
  return {...v, fiction: r.fiction === true, why: text(r.why, 900), terms, question: text(r.question, 400), pic: r.points ? tidy(r.picture) : null};
}
// A guide from before there were levels, with everything it has.
export const fromGuide = (g, lang) => g && {...fromText(g.about, lang), points: g.ideas.map(({t, ...x}) => ({t, d: '', ...x})), fiction: g.fiction, why: g.why, terms: g.terms, question: g.question, pic: g.pic, part: g.part || 100};
// An older version of the app keeps writing into the older row, so both count: nothing made there is lost here.
export function joinGuide(now, old, lang) {
  if (!old) return now; const v = now || {qa: [], ch: fromGuide(old.guide, lang)}, own = [...(old.own || []).filter(x => !v.own?.some(y => y.n === x.n)), ...(v.own || [])].slice(-12), pics = {...old.pics, ...v.pics}, digest = v.digest || old.digest;
  return {...v, ...(own.length ? {own} : {}), ...(digest ? {digest} : {}), ...(Object.keys(pics).length ? {pics} : {})};
}
// Statements about numbered passages, in levels. A statement whose quote is not in its passage is left out, and an answer without any is no answer.
export function readProven(r, pieces, lang, min = 12) {
  const v = readLevels(r, x => { const p = pieces[x.number - 1], at = p && proven(x.quote, [p], Math.min(min, p.text.trim().length)); return at && {...at, ...(p.b ? {b: p.b} : {})}; }, lang);
  if (v) v.points = v.points.filter(x => x.q); return v?.points.length ? v : null;
}
// Older answers are a list of statements. The first sentence is the glance.
export function fromClaims(claims, lang) {
  if (!claims?.length) return null; const point = (c, first) => { const v = fromText(c.c, lang), {c: _, n: __, ...at} = c; return {t: first ? 'Where this comes from' : v.glance, d: v.rest || '', ...at}; };
  return {glance: fromText(claims[0].c, lang).glance, points: claims.map((c, i) => point(c, !i))};
}
// The ideas of some chapters. A chapter can only build on one that comes before it.
export function readMap(r, asked, all) {
  const o = {};
  for (const x of list(r?.chapters, 60)) {
    const c = all[x.number - 1], i = text(x.idea, 260); if (!c || !i || !asked.includes(c.k)) continue;
    const on = [...new Set(Array.isArray(x.from) ? x.from : [])].filter(n => whole(n) && n > 0 && n < c.n).slice(0, 2).map(n => all[n - 1].k); o[c.k] = {i, on, how: on.length ? text(x.how, 160) : ''};
  }
  return o;
}
// The whole book in one sentence, and the few big parts it falls into.
export function readOver(r, all) {
  const glance = text(r?.glance, 400); if (!glance || !all.length) return null; const parts = [];
  for (const x of list(r.parts, 6).filter(x => whole(x.from) && x.from > 0 && x.from <= all.length && text(x.title, 1)).sort((a, b) => a.from - b.from)) { const k = parts.length ? all[x.from - 1].k : all[0].k; if (!parts.some(p => p.k === k)) parts.push({t: text(x.title, 60), i: text(x.idea, 160), k}); }
  return {glance, parts: parts.slice(0, 5)};
}
// What a part is called before it has a name. It goes by the numbers the titles carry themselves, so an introduction doesn’t push them off by one.
// Titles without numbers, or with numbers that start again or skip, are counted instead.
const numberOf = c => +(/^(?:chapter\s+)?(\d{1,3})(?=[.:)\s]|$)/i.exec(c.t || '')?.[1] || 0);
export function rangeOf(part, all) {
  const book = all.map(numberOf).filter(Boolean), own = part.map(numberOf).filter(Boolean), steady = book.length > 1 && book.every((n, i) => !i || n === book[i - 1] + 1);
  const from = steady && own.length ? own[0] : part[0].n, to = steady && own.length ? own.at(-1) : part.at(-1).n;
  return from === to ? `Chapter ${from}` : `Chapters ${from} to ${to}`;
}
// The contents guide: up to five parts over the real chapters, with what is already known about each one. Pure: no reading, no network.
// `read` holds the keys of chapters the reader has finished, `cur` the key being read now. An idea for a chapter ahead stays hidden unless the reader revealed those chapters.
export function guideView(all, over, nodes, {read = new Set(), cur = null, open = false} = {}) {
  const thesis = text(over?.glance, 400);
  const row = c => ({k: c.k, n: c.n, i: c.i, t: text(c.t, 160), read: read.has(c.k), here: c.k === cur, idea: open || read.has(c.k) ? text(nodes?.[c.k]?.i, 260) : ''});
  const parts = partsOf(all, over);
  if (!parts) return {thesis, parts: null, flat: all.map(row)};
  return {
    thesis,
    parts: parts.map((p, n) => {
      const range = rangeOf(p.list, all);
      const known = !!thesis && !!p.t && (open || p.list.some(c => read.has(c.k) || c.k === cur));
      return {n: n + 1, name: text(p.t, 60), label: known ? text(p.t, 60) : range, range, known, span: known ? text(p.i, 160) : '', here: p.list.some(c => c.k === cur), rows: p.list.map(row)};
    }),
    flat: null
  };
}

// At most five parts, each with its chapters. Without an answer to go by, the chapters are shared out evenly. A book of few chapters needs no parts.
export function partsOf(all, over) {
  if (all.length <= 5) return null; const at = (over?.parts || []).map(p => ({...p, n: all.findIndex(c => c.k === p.k)})).filter(p => p.n >= 0).sort((a, b) => a.n - b.n), n = Math.min(5, Math.ceil(all.length / 4));
  const l = at.length > 1 ? at.map((p, i) => ({...p, n: i ? p.n : 0})) : Array.from({length: n}, (_, i) => ({t: '', i: '', n: Math.round(i * all.length / n)}));
  return l.map((p, i) => ({t: p.t, i: p.i, list: all.slice(p.n, l[i + 1]?.n)}));
}

// ---------- the same, for what arrives from another device ----------
const KEY = /^\d{1,6}\.\d{1,9}$/;
export function saved(kind, v) {
  if (!v || typeof v !== 'object') return null;
  if (kind === 'sofar' || kind === 'before') { const l = okLevels(v.lv); return l && {qa: [], lv: l}; }
  if (kind === 'word') { const l = okLevels(v.word); if (l) l.points = l.points.filter(x => x.q); return l?.points.length ? {qa: [], word: {...l, w: text(v.word.w, 80), n: whole(v.word.n) ? v.word.n : l.points.length}} : null; }
  if (kind === 'over') { const o = v.over, glance = text(o?.glance, 400); return glance ? {qa: [], over: {glance, open: o.open ? 1 : 0, parts: list(o.parts, 5).filter(x => KEY.test(x.k) && text(x.t, 1)).map(x => ({t: text(x.t, 60), i: text(x.i, 160), k: x.k}))}} : null; }
  if (kind === 'guide' || kind === 'ch') {
    const g = v[kind], o = {qa: []}; if (!g || typeof g !== 'object') return null;
    const both = {why: text(g.why, 900), terms: list(g.terms, 8).map(x => ({t: text(x.t, 60), m: text(x.m, 260)})).filter(x => x.t && x.m), question: text(g.question, 400), pic: tidy(g.pic), part: whole(g.part) && g.part > 0 && g.part < 100 ? g.part : 100}, l = kind === 'ch' && okLevels(g);
    if (kind === 'ch') { if (!l?.points.length) return null; o.ch = {...l, fiction: g.fiction === true, ...both}; } else {
    const ideas = list(g.ideas, 5).map(x => ({t: text(x.t, 400), ...spot(x)})).filter(x => x.t); if (!text(g.about, 1) || !ideas.length) return null;
    o.guide = {fiction: g.fiction === true, about: text(g.about, 900), ideas, ...both}; }
    if (v.pics && typeof v.pics === 'object') { o.pics = {}; for (const p of Object.values(v.pics).slice(0, 12)) { const t = tidy(p); if (t && t.kind !== 'none') o.pics[t.kind] = t; } }
    if (typeof v.digest === 'string') o.digest = v.digest.slice(0, 8000);
    if (Array.isArray(v.own)) o.own = list(v.own, 12).map(x => ({n: text(x.n, 40), p: typeof x.p === 'string' ? x.p.slice(0, 600) : '', x: typeof x.x === 'string' ? x.x.slice(0, 8000) : ''})).filter(x => x.n && x.x);
    return o;
  }
  if (kind === 'map') {
    const m = v.map, nodes = {}; if (!m || typeof m !== 'object' || !m.nodes || typeof m.nodes !== 'object') return null;
    for (const [k, n] of Object.entries(m.nodes).slice(0, 20000)) if (KEY.test(k) && n && text(n.i, 1)) nodes[k] = {i: text(n.i, 260), on: (Array.isArray(n.on) ? n.on : []).filter(x => typeof x === 'string' && KEY.test(x)).slice(0, 2), how: text(n.how, 160)};
    return {qa: [], map: {open: m.open ? 1 : 0, nodes}};
  }
  const t = v.term, claims = list(t?.claims, 6).map(x => ({c: text(x.c, 500), ...spot(x)})).filter(x => x.c && x.q); return claims.length ? {qa: [], term: {w: text(t.w, 80), n: whole(t.n) ? t.n : claims.length, claims}} : null;
}

// ---------- one word through the book ----------
const LETTER = '\\p{L}\\p{N}';
export const bare = w => plain(w).trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').replace(/'s$/i, '');
// `exact` is for a name: "Will" is not "will".
export function finder(w, exact) {
  let t = bare(w); if (!t) return null; if (/[^s]s$/i.test(t) && t.length > 4) t = t.slice(0, -1);
  return new RegExp(`(?<![${LETTER}])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[\\s-]+')}(?:es|s)?(?:'s|')?(?![${LETTER}])`, exact ? 'gu' : 'giu');
}
// Every use up to a place, as passages. Nothing after `upto` is read, not even the rest of its paragraph.
export function uses(sections, w, upto, {exact, most = 14} = {}) {
  const re = finder(w, exact), found = []; let n = 0; if (!re) return {n, list: []};
  sections.slice(0, upto.s + 1).forEach((full, s) => {
    const all = s === upto.s ? full.slice(0, upto.o) : full;
    for (const m of plain(all).matchAll(re)) {
      n++; const i = m.index, near = found.at(-1); if (near?.s === s && i < near.z) continue;
      const from = all.lastIndexOf('\n', i) + 1, to = all.indexOf('\n', i), end = to < 0 ? all.length : to; let a = Math.max(from, i - 420), z = Math.min(end, i + 420);
      if (a > from) { const g = all.slice(a, i).search(/[.!?]["”’']?\s+/); a += g < 0 ? Math.max(0, all.slice(a, i).indexOf(' ') + 1) : all.slice(a, i).slice(g).match(/^\S+\s+/)[0].length + g; }
      if (z < end) z = i + Math.max(all.slice(i, z).lastIndexOf(' '), m[0].length);
      found.push({s, a, z, text: all.slice(a, z)});
    }
  });
  if (found.length <= most) return {n, list: found};
  // The first ones say who or what it is, the last ones what it has become. The rest are spread over the book.
  const keep = new Set([0, 1, 2]); for (let i = found.length - 5; i < found.length; i++) keep.add(i); const left = most - keep.size, room = found.length - 8; for (let i = 0; i < left; i++) keep.add(3 + Math.floor((i + .5) * room / left));
  return {n, list: [...keep].sort((a, b) => a - b).map(i => found[i])};
}

// ---------- the reader's own instructions ----------
export const STARTERS = {
  promptA: {n: 'Counter-argument', t: 'Give me the strongest counter-argument to this, and say what the author could answer.'},
  promptB: {n: 'Hidden assumptions', t: 'What does the author take for granted here without arguing for it?'},
  promptC: {n: 'Use it this week', t: 'How could I use this idea this week? Give me one concrete thing to try.'},
  promptD: {n: 'Discussion questions', t: 'Give me three questions about this that two careful readers could honestly answer differently.'}
};
export const isPrompt = k => /^prompt[a-zA-Z]{1,14}$/.test(k);
// 0 is a removed one, so that a removed starter stays removed on the other devices too.
export const okPrompt = v => v === 0 || !!v && typeof v === 'object' && typeof v.n === 'string' && !!v.n.trim() && v.n.length <= 40 && typeof v.t === 'string' && !!v.t.trim() && v.t.length <= 600 && Object.keys(v).length === 2;
export const promptsOf = S => { const all = {...STARTERS}; for (const k in S) if (isPrompt(k) && okPrompt(S[k])) all[k] = S[k]; return Object.entries(all).filter(([, v]) => v).map(([k, v]) => ({k, ...v})); };
export const newPrompt = () => 'prompt' + [...crypto.getRandomValues(new Uint8Array(14))].map(x => String.fromCharCode(97 + x % 26)).join('');
