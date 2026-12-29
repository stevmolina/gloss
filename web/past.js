// History: what the reader asked, made, reviewed and read, by day or by book, and the earlier versions of what was made again.
// Each entry is a row of its own next to the thoughts and tags (notes.js), with an id that starts with `h-`. So it syncs, two devices never overwrite each other, and an earlier app leaves it alone.
import * as notes from './notes.js'; import {esc} from './covers.js'; import {okLevels, levels, fromText, reset} from './levels.js'; import {tidy, draw, sketch, bind} from './viz.js';

const MOST = 1500, VERSIONS = 8, str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', num = v => Number.isSafeInteger(v) && v >= 0 ? v : 0, HEX = /^[0-9a-f]{16}$/;
const fromSpot = v => ({b: HEX.test(v?.b) ? v.b : '', s: num(v?.s), a: num(v?.a), z: num(v?.z)});
// Nothing is trusted: a row may come from a later version, or be damaged.
const READ = {
  q: v => { const lv = okLevels(v.lv); for (const p of lv?.points || []) { const r = v.lv.points.find(r => r && r.s === p.s && r.a === p.a && HEX.test(r.b)); if (r && p.q) p.b = r.b; } const txt = str(v.txt, 6e4).split(/\n---(?:\n|$)/)[0]; return str(v.q, 2000).trim() && (lv || txt.trim()) && {...fromSpot(v), from: ['lib', 'kept', 'pass', 'book'].includes(v.from) ? v.from : 'book', q: str(v.q, 2000), about: str(v.about, 600), lv, txt, found: (Array.isArray(v.found) ? v.found : []).slice(0, 14).map(fromSpot)}; },
  pic: v => { const p = tidy(v.v); return p && p.kind !== 'none' && {...fromSpot(v), v: p, about: str(v.about, 600)}; },
  guide: v => str(v.k, 40) && HEX.test(v.b) && {...fromSpot(v), k: str(v.k, 40), name: str(v.name, 200)},
  review: v => num(v.n) && {...fromSpot(v), n: num(v.n), right: Math.min(num(v.right), num(v.n)), l: (Array.isArray(v.l) ? v.l : []).slice(0, 30).map(x => ({q: str(x?.q, 400), ok: x?.ok ? 1 : 0})).filter(x => x.q)},
  read: v => HEX.test(v.b) && {...fromSpot(v), mins: num(v.mins), end: num(v.end), p0: Math.min(num(v.p0), 100), p1: Math.min(num(v.p1), 100)},
  was: v => { const o = v.v, lv = okLevels(o?.lv), g = OLD[v.part]?.(o, lv); return str(v.of, 300) && g && {of: str(v.of, 300), part: v.part, v: g}; }
};
const OLD = {ex: (o, lv) => (lv || str(o?.txt, 1)) && {txt: str(o.txt, 6e4), ...(lv ? {lv} : {})}, pic: o => tidy(o), ch: o => { const g = okLevels(o); return g && {...g, pic: tidy(o.pic)}; }};
const seen = new WeakMap(); function read(id, v) { if (!v || typeof v !== 'object') return null; if (seen.has(v)) return seen.get(v); let x = null; try { const y = Object.hasOwn(READ, v.y) && READ[v.y](v); if (y) x = {...y, id, y: v.y, t: str(v.t, 400), when: num(v.when)}; } catch {} seen.set(v, x); return x; }
export const entries = () => { const l = []; for (const [id, e] of notes.N) if (id.startsWith('h-')) { const x = read(id, e.v); if (x) l.push(x); } return l.sort((a, b) => b.when - a.when || (a.id < b.id ? 1 : -1)); };
export const listed = () => entries().filter(x => x.y !== 'was');
// The history never stands in the way of what it writes down.
export async function log(v, id = 'h-' + crypto.randomUUID()) { try { await notes.save(id, {when: Date.now(), ...v}); for (const x of entries().slice(MOST)) await notes.drop(x.id); } catch {} return id; }
// Before something is made again, what was there is put aside. The oldest go when there are many.
export const versions = (of, part) => entries().filter(x => x.y === 'was' && x.of === of && x.part === part).reverse();
export async function keep(of, part, v) { if (!v) return; await log({y: 'was', of, part, v: JSON.parse(JSON.stringify(v))}); for (const x of versions(of, part).slice(0, -VERSIONS)) await notes.drop(x.id); }

// “Version 2 of 3”, only when there is more than one. `at` counts from the oldest, and the newest is what is there now.
const arrow = d => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
export const verBar = (n, at, act = 'ver') => n < 2 ? '' : `<div class="ver"><button data-a="${act}" data-n="-1" aria-label="Earlier version"${at ? '' : ' disabled'}>${arrow('M15 5l-7 7 7 7')}</button><span aria-live="polite">Version ${at + 1} of ${n}</span><button data-a="${act}" data-n="1" aria-label="Later version"${at < n - 1 ? '' : ' disabled'}>${arrow('M9 5l7 7-7 7')}</button></div>`;

// ---------- reading sessions ----------
// A sitting: the pages of one book, one after the other, with no long break. It is written down once it was more than a minute.
const REST = 15 * 6e4, STILL = 3 * 6e4; let sit = null;
export function reading(b, p, t = Date.now()) {
  if (sit && (sit.b !== b.id || t - sit.end > REST)) stopped(); if (!sit) { sit = {id: 'h-' + crypto.randomUUID(), b: b.id, t: b.t, when: t, end: t, ms: 0, p0: p.f, saved: 0}; }
  sit.ms += Math.min(STILL, t - sit.end); sit.end = t; Object.assign(sit, {s: p.s, a: p.o, p1: p.f}); if (sit.ms - sit.saved > 5 * 6e4) return write();
}
async function write() { const s = sit; if (!s || s.ms < 6e4 || s.ms === s.saved) return; s.saved = s.ms; await log({y: 'read', b: s.b, t: s.t, when: s.when, end: s.end, s: s.s, a: s.a, p0: s.p0, p1: s.p1, mins: Math.max(1, Math.round(s.ms / 6e4))}, s.id); }
export function stopped(over = true) { const w = write(); if (over) sit = null; return w; }

// ---------- the screen ----------
const some = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`, short = (s, n) => s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s;
export function setup({S, $, IC, I, body, put, grow, open, toast, books, rich, lang, showAll, openGuide, openAt, again}) {
  Object.assign(IC, {past: 'M12 7.500V12l3 2|M4.500 9A8 8 0 1 1 4 12.500|M4 4.500V9h4.500', book: 'M12 6.500C9.500 4.800 6.500 4.500 4 5v13c2.500-.5 5.500-.2 8 1.500 2.500-1.700 5.500-2 8-1.500V5c-2.500-.5-5.500-.2-8 1.500z|M12 6.500v13', cards: 'M5 7h11v13H5z|M9 4h11v13', gpic: IC.visualize});
  const icon = {q: 'ask', pic: 'gpic', guide: 'explain', review: 'cards', read: 'book'}, name = x => books()[x.b]?.t || x.t;
  const LINE = {q: x => x.q, pic: x => x.v.title || x.v.caption || 'Picture', guide: x => x.name || 'Chapter guide', review: x => `${x.right} of ${x.n} remembered`, read: x => x.p1 > x.p0 ? `Read from ${x.p0}% to ${x.p1}%` : 'Read a little'};
  const WHERE = {lib: 'All your books', kept: 'Kept'}, time = t => new Date(t).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
  const place = x => WHERE[x.from] || name(x) || 'All your books', sub = (x, by) => [by === 'book' ? `${day(x.when)}, ${time(x.when)}` : time(x.when), x.y === 'read' && some(x.mins, 'minute'), by !== 'book' && place(x)].filter(Boolean).join(' · ');
  function day(t) { const d = new Date(t), n = new Date(), k = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), ago = Math.round((k(n) - k(d)) / 864e5); return ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : d.toLocaleDateString([], {weekday: ago < 7 ? 'long' : undefined, day: 'numeric', month: 'long', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric'}); }
  const fold = s => s.normalize('NFC').toLowerCase(), has = (x, q) => fold([LINE[x.y](x), place(x), x.about, x.lv?.glance, x.txt, x.v?.caption].filter(Boolean).join(' ')).includes(q); let st = {by: 'day', q: '', n: 40}, sure = '', now = '';
  // The same question, or another picture of the same passage, is one line, and its versions are one step apart inside.
  const same = x => x.y === 'q' ? ['q', x.from, x.b, x.s, x.a, x.z, fold(x.q).trim()].join('|') : x.y === 'pic' && x.z ? ['pic', x.b, x.s, x.a, x.z].join('|') : x.id, all = x => entries().filter(y => same(y) === same(x)).reverse();
  function rows() {
    const q = fold(st.q).trim(), every = listed(), times = new Map(), l = (q ? every.filter(x => has(x, q)) : every).filter(x => { const k = same(x), n = times.get(k) || 0; times.set(k, n + 1); return !n; }); if (!every.length) return '<p class="say">Nothing here yet.</p><p class="muted">What you ask, make, review and read shows up here by itself.</p>'; if (!l.length) return '<p class="say">Nothing found.</p>';
    const groups = new Map(); for (const x of l.slice(0, st.n)) { const g = st.by === 'day' ? day(x.when) : place(x); groups.has(g) ? groups.get(g).push(x) : groups.set(g, [x]); }
    return [...groups].map(([g, l]) => `<h2>${esc(g)}</h2><ul class="past">${l.map(x => `<li><button data-a="pastOpen" data-id="${x.id}"><i class="ci">${I(IC[icon[x.y]])}</i><span>${esc(short(LINE[x.y](x), 110))}</span><small>${esc(sub(x, st.by) + (times.get(same(x)) > 1 ? ` · ${times.get(same(x))} versions` : ''))}</small></button><button class="pdel" data-a="pastDel" data-id="${x.id}" aria-label="${sure === x.id ? 'Tap again to delete' : 'Delete'}">${sure === x.id ? 'Delete' : I(IC.x)}</button></li>`).join('')}</ul>`).join('') + (l.length > st.n ? '<button class="quiet" data-a="pastMore">Show more</button>' : '');
  }
  function show(el) {
    el.innerHTML = `<h1>History</h1><div class="gTools">${[['day', 'By day'], ['book', 'By book']].map(([k, n]) => `<button class="quiet" data-a="pastBy" data-k="${k}" aria-pressed="${st.by === k}">${n}</button>`).join('')}<button class="quiet pdone" data-a="pastShut">Done</button></div>${listed().length ? '<div class="focusTools"><input type="search" aria-label="Search history" placeholder="Search history"></div>' : ''}<div class="pastl">${rows()}</div>`;
    const f = $('.focusTools input', el); if (f) { f.value = st.q; f.oninput = () => { st.q = f.value; st.n = 40; paint(); }; }
  }
  const paint = () => { const e = $('#kept .pastl'); if (e) e.innerHTML = rows(); };
  // A question or a picture opens from what was saved, so it looks as it did, also without a connection and without the book.
  function sheet(id) {
    const x = entries().find(x => x.id === id); reset(); if (!x) { put('', '<p class="say">This entry was deleted.</p>'); return; } now = id; const vs = all(x), ver = verBar(vs.length, vs.indexOf(x), 'pastVer'), b = books()[x.b], src = (x.y === 'q' || x.y === 'pic') && b && x.z ? `<button class="next" data-a="pastSource" data-id="${x.id}">Open in the book</button>` : '';
    const about = x.about ? `<p class="serif pabout">${esc(short(x.about, 220))}</p>` : '', foot = `<p class="muted pfoot">${esc([place(x), day(x.when) + ', ' + time(x.when)].join(' · '))}</p>`;
    if (x.y === 'q') { const v = x.lv || fromText(x.txt, lang()), link = p => { const ok = p.q && books()[p.b || x.b]; return p.q ? `<${ok ? `button data-a="pastPoint" data-id="${x.id}" data-n="${v.points.indexOf(p)}"` : 'div'} class="qsrc serif"><span>${esc(p.q)}</span><small>${esc(books()[p.b || x.b]?.t || '')}</small></${ok ? 'button' : 'div'}>` : ''; }; put('', `${about}<div class="qa"><b>${esc(x.q)}</b>${levels('hq', v, x.lv ? {link} : {rich: s => rich(s, x.found).replaceAll('data-a="ref"', `data-a="pastRef" data-x="${x.id}"`)})}</div>${ver}${foot}${src}`); }
    else if (x.y === 'pic') { put('', `${about}<div class="pastpic">${levels('hp', {glance: x.v.caption || x.v.title || '', points: []}, {pic: sketch(x.v), full: draw(x.v)})}</div>${ver}${foot}${src}`); bind($('.pastpic', body), x.v); }
    else if (x.y === 'review') put('', `<h3>${LINE.review(x)}</h3><ul class="prev">${x.l.map(r => `<li><b>${r.ok ? 'Got it' : 'Again'}</b><span>${esc(r.q)}</span></li>`).join('')}</ul>${foot}`);
    grow();
  }
  const find = id => entries().find(x => x.id === id);
  return {show, KINDS: {past: sheet}, A: {
    pastOpen(e) { const x = find(e.dataset.id); if (!x) return; sure = ''; if (x.y === 'guide' || x.y === 'read') { if (!books()[x.b]) return toast('This book isn’t on this device any more.'); return x.y === 'guide' ? openGuide(x) : openAt(x); } open('past', 'half', x.id); },
    pastSource(e) { const x = find(e.dataset.id); if (x) openAt(x); }, pastPoint(e) { const x = find(e.dataset.id), p = x?.lv?.points[+e.dataset.n]; if (p) openAt({b: x.b, ...p}); }, pastRef(e) { const x = find(e.dataset.x), f = x?.found[+e.dataset.n]; if (f) openAt({...f, b: f.b || x.b}); },
    async pastDel(e) { const id = e.dataset.id; if (sure !== id) { sure = id; paint(); $(`#kept .pdel[data-id="${id}"]`)?.focus({preventScroll: true}); return; } sure = ''; const x = find(id); for (const v of x ? all(x) : []) await notes.drop(v.id); again(); }, pastVer(e) { const x = find(now), l = x ? all(x) : [], y = l[l.indexOf(x) + +e.dataset.n]; if (y) { S.arg = y.id; sheet(y.id); } }, pastMore() { st.n += 60; paint(); }, pastBy(e) { st.by = e.dataset.k; again(); }, pastShut() { st = {by: st.by, q: '', n: 40}; sure = ''; showAll(false); }, past: () => showAll(true)
  }};
}
