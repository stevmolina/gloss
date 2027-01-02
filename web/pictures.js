// Pictures while reading: asks for them a chapter at a time, puts them in the page or marks them beside it, and opens them, with the book's own words for every part. The map of the places is here too.
// What may be drawn is decided in plates.js, how it looks in paint.js, and the map is drawn in world.js.
import {esc} from './covers.js';
import {pieces, readPictures, readPlaces, okRow, enough, nameKey, LEAST} from './plates.js';
import {draw, mini, worn} from './paint.js';
import {world, still, mount} from './world.js';

const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.500" width="18" height="15" rx="3.500"/><path d="M3.500 16l5-5 4.500 4.500 2.500-2.500 5 4.500M15.800 9.200h.1"/></svg>';
const PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4.500L3.500 7v12.500L9 17l6 2.500 5.500-2.500V4.500L15 7 9 4.500zM9 4.500V17M15 7v12.500"/></svg>';

export function setup({S, $, dev, flow, db, B, books, K, Who, call, putAns, answerLang, chapName, open, put, grow, closeSheet, jump, toast, chev, saveSet, page, offsets, relayout, calm}) {
  const body = $('#body');
  let book = '', rows = new Map(), drawn = [], cuts = [], late = new Set(), token = 0;
  // 0 in the page, 1 marks only, 2 off. Until someone chooses: on for the owner of the server, whose chapters are summed up already, and off for anyone else.
  const mode = () => S.pics >= 0 ? S.pics : Who.user?.owner ? 0 : 2, key = r => `${book}/pics/${r.s}-${r.a}`;
  const of = s => [...rows.values()].filter(r => r.s === s).sort((a, b) => a.a - b.a);
  // How far the reader is: the last word of the page that shows. No picture and no place from after it may be seen.
  const upto = () => ({s: S.s, o: page.end()});

  // ---------- what is kept ----------
  async function load(id) {
    if (book === id) return; const t = ++token, l = await db.under('ans', id + '/pics/'); if (t !== token) return;
    book = id; rows = new Map(); halted = ''; for (const [k, v] of l) { const r = okRow(v); if (r) rows.set(k, r); }
  }
  // An answer that came from another device.
  function took(id) { const [b, w] = id.split('/'); if (w !== 'pics' || b !== book) return; book = ''; load(b).then(() => { if (S.view === 'reader' && S.book === b && !S.kind) { hold(); relayout(); } }); }
  const keep = r => { rows.set(`${r.s}-${r.a}`, r); return putAns(key(r), r); };

  // ---------- asking ----------
  let busy = false, more = false, halted = '', timer = 0;
  const open4 = () => S.view === 'reader' && mode() !== 2 && K.on && navigator.onLine !== false && !halted && !document.hidden;
  async function askFor(n) {
    const b = B(), id = b.id, sc = await db.sec(id, n); if (!sc) return false;
    let text = null, later = '', came = false;
    for (const [a, z] of pieces(sc.text)) {
      if (rows.has(`${n}-${a}`) || book !== id) continue;
      if (text == null) { const l = await db.secsOf(id, b.lens.length); text = l.slice(0, n).map(s => s.text).join('\n'); later = l.slice(n + 1).map(s => s.text).join('\n'); }
      const known = [...new Set([...rows.values()].filter(r => r.s < n || r.s === n && r.a < a).flatMap(r => r.places.map(p => p.n)))];
      const lang = answerLang(), soFar = Object.entries(b.sums || {}).filter(([i]) => +i < n).slice(-6).map(([, t]) => t).join('\n');
      const raw = await call('illustrate', {title: b.t, author: b.a, chapter: chapName(b, n, a + 2), answerLang: lang, lang: b.lang, text: sc.text.slice(a, z), soFar, known});
      const p = {text: sc.text.slice(a, z), a, known, same: lang === 'English' && /^en/i.test(b.lang || 'en'), earlier: text + '\n' + sc.text.slice(0, a), later: sc.text.slice(z) + '\n' + later}, {pics} = readPictures(raw, p);
      if (!books()[id]) return false; if (book !== id) return false;
      await keep({qa: [], v: 1, s: n, a, z, when: Date.now(), pics, places: readPlaces(raw, p), hid: [], shown: []}); came = true;
    }
    return came;
  }
  // The chapter that is open, and then the next one, so that its pictures are there when the reader arrives. One question at a time.
  async function run() {
    if (busy) { more = true; return; } if (!open4()) return; busy = true; more = false;
    try {
      const b = B(), at = S.s; if (!b || b.away || book !== b.id) return;
      const next = b.lens.findIndex((l, i) => i > at && l >= LEAST), todo = [at, ...(next > at ? [next] : [])].filter(n => n >= (b.start || 0) && b.lens[n] >= LEAST);
      for (const n of todo) { if (!open4() || B() !== b || S.s !== at) break; if (await askFor(n) && n === S.s && B() === b && S.view === 'reader') arrive(); }
    } catch (e) { stopped(e); } finally { busy = false; if (more && S.view === 'reader') soon(); }
  }
  // A limit for today, or a server that doesn't know this yet, will not change while this book is open. Anything else is tried again at the next chapter.
  function stopped(e) { if (['daily', 'task', 'owner', 'key', 'out', 'limit', 'reconnect'].includes(e.code)) halted = e.code; else console.warn(e); }
  // A moment on a page first: someone who looks for a place in the book asks for nothing.
  function soon() { clearTimeout(timer); timer = setTimeout(run, 1600); }
  const wake = () => { if (S.view === 'reader') soon(); }; addEventListener('online', wake); document.addEventListener('visibilitychange', () => document.hidden || wake());
  // Nothing may move under someone who is reading. A picture that comes for this page or an earlier one is a mark until the chapter is opened again.
  function hold() { const end = page.end(); for (const r of of(S.s)) for (const x of r.pics) if (x.at <= end && !drawn.includes(x.id)) late.add(x.id); const m = mapSpot(); if (m && m.at <= end && !drawn.includes('map')) late.add('map'); }
  function arrive() { if (S.play || S.sel) { setTimeout(() => S.view === 'reader' && arrive(), 3000); return; } hold(); relayout(); }

  // ---------- in the page ----------
  const now = () => of(S.s).flatMap(r => r.pics.map(x => ({x, r}))).sort((a, b) => a.x.at - b.x.at);
  const find = id => id === 'map' ? null : now().find(o => o.x.id === id);
  const inPage = ({x, r}) => mode() === 0 && !r.hid.includes(x.id) && (!x.mark || r.shown.includes(x.id)) && !late.has(x.id);
  // The map stands once in the book: where the third place that can be put on it has been told.
  let mapAt = new WeakMap();
  function mapSpot() {
    const l = [...rows.values()], mine = of(S.s); if (!mine.some(r => r.places.length)) return null; const k = mine[0], hit = mapAt.get(k); if (hit && hit.n === l.length) return hit.v;
    let v = null; if (!enough(l, {s: S.s, o: -1})) for (const z of mine.flatMap(r => r.places.map(p => p.z)).sort((a, b) => a - b)) if (enough(l, {s: S.s, o: z})) { const r = mine.find(r => z <= r.z) || mine.at(-1); v = {at: offsets.lineEnd(z), r}; break; }
    mapAt.set(k, {n: l.length, v}); return v;
  }
  function figure(id, html, caption, label) { const f = document.createElement('figure'); f.className = 'plate'; f.dataset.p = id; f.tabIndex = 0; f.setAttribute('role', 'button'); f.setAttribute('aria-label', label); f.innerHTML = html + (caption ? `<figcaption>${esc(caption)}</figcaption>` : ''); return f; }
  const clear = () => { for (const e of flow.querySelectorAll('.plate,.pmark')) e.remove(); drawn = []; cuts = []; };
  // Puts everything in its place. It runs before the pages are counted, each time they are: a larger letter moves a picture to another paragraph.
  function plant() {
    clear(); if (!S.book || book !== S.book || mode() === 2 || S.view !== 'reader') return;
    const marks = [], todo = now().map(o => inPage(o) ? {id: o.x.id, at: o.x.at, make: () => figure(o.x.id, (/place|side|route/.test(o.x.kind) ? '' : `<b class="plt">${esc(o.x.title)}</b>`) + draw(o.x), o.x.caption, `Picture: ${o.x.title}`)} : (marks.push([o.x.id, o.x.at, `Picture: ${o.x.title}`]), null)).filter(Boolean), m = mapSpot();
    if (m) { const off = mode() === 1 || m.r.hid.includes('map') || late.has('map'); if (off) marks.push(['map', m.at, 'Map of the places']); else { const w = world([...rows.values()], {s: S.s, o: m.at}); if (w) todo.push({id: 'map', at: m.at, make: () => figure('map', still(w), 'Tap to open the map.', 'Map of the places')}); } }
    for (const t of todo.sort((a, b) => a.at - b.at)) { const at = settle(t.make(), t.at); if (at != null) { cuts.push(at); drawn.push(t.id); } } cuts.sort((a, b) => a - b);
    const f = flow.getBoundingClientRect(), {P} = page, side = parseFloat(getComputedStyle(flow).paddingLeft) || 24, used = new Set();
    for (const [id, at, label] of marks) { const r = offsets.rectBefore(at); if (!r) continue; const col = Math.floor((r.left - f.left + 2) / P()), y = Math.round((r.top + r.bottom) / 2 - f.top), k = `${col}:${Math.round(y / 30)}`; if (used.has(k)) continue; used.add(k); const e = document.createElement('button'); e.className = 'pmark'; e.dataset.p = id; e.setAttribute('aria-label', label); e.innerHTML = id === 'map' ? PIN : ICON; const mid = Math.max(12, side / 2 + (side > 40 ? side / 4 : 0)); e.style.left = col * P() + Math.max(0, mid - 22) + 'px'; e.style.paddingLeft = mid - Math.max(0, mid - 22) - 8.5 + 'px'; e.style.top = y + 'px'; flow.prepend(e); }
  }
  // After its paragraph when there is room left on that page. Otherwise a little further on, where a page begins anyway, so that no page is left half empty.
  function settle(el, at) {
    const spots = offsets.after(at); if (!spots.length) return null;
    const first = spots[0]; flow.insertBefore(el, first.el); const need = el.getBoundingClientRect().height + parseFloat(getComputedStyle(el).marginTop) + 2; el.remove();
    const f = flow.getBoundingClientRect(), tall = flow.clientHeight; let best = null;
    for (const s of spots) { if ([s.el, s.el ? s.el.previousElementSibling : flow.lastElementChild].some(e => e?.classList.contains('plate'))) continue; /* two pictures need text between them */ const r = [...s.before.getClientRects()].at(-1); if (!r) continue; const left = tall - (r.bottom - f.top); if (left >= need) { best = {s, gap: 0}; break; } if (!best || left < best.gap - 30) best = {s, gap: left}; }
    if (!best) best = {s: first}; flow.insertBefore(el, best.s.el); return best.s.at;
  }
  // A tap in the page. True when it was for a picture.
  function tap(x, y) { const t = document.elementFromPoint(x, y), e = t?.closest?.('.plate,.pmark'); if (!e || !flow.contains(e)) return false; show(e.dataset.p, t.closest('.pt')?.dataset.i); return true; }
  flow.addEventListener('keydown', e => { const t = e.target.closest?.('.plate,.pmark'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); show(t.dataset.p); } });
  flow.addEventListener('click', e => { const t = e.target.closest?.('.plate,.pmark'); if (t && !e.detail) show(t.dataset.p); }); // VoiceOver
  const show = (id, i) => id === 'map' ? places() : open('plate', 'half', {id, i: i == null ? -1 : +i});

  // ---------- one picture, opened ----------
  const say = s => `“${esc(s.replace(/^[“"]|[”"]$/g, ''))}”`;
  function plate(arg) {
    const o = find(arg.id); if (!o) return closeSheet(); const {x, r} = o, inside = inPage(o) || late.has(x.id) && !x.mark && !r.hid.includes(x.id), guess = x.items.some(i => i.guess) && /place|side/.test(x.kind);
    const line = (i, n) => `<div class="pqs"><button class="pq" data-a="ppart" data-n="${n}" aria-pressed="${arg.i === n}"><span class="pmn">${i.shape ? mini(i.shape, worn(i, n), 44) : /place|side|route/.test(x.kind) ? '' : `<u>${n + 1}</u>`}</span><b>${esc(i.name)}</b><q>${say(i.q)}</q>${i.guess && guess ? '<small>The book doesn’t say exactly where.</small>' : ''}</button>${arg.i === n ? `<button class="quiet pgo" data-a="pgo" data-n="${n}">Go to this sentence</button>` : ''}</div>`;
    put('', `<h3 class="ptt">${esc(x.title)}</h3><div class="pv">${draw(x, {labels: 8})}</div>${x.caption ? `<p class="pcap">${esc(x.caption)}</p>` : ''}<p class="lbl">From the book</p>${x.items.map(line).join('')}<div class="actions"><button class="quiet wide" data-a="pmove">${inside ? 'Hide this picture' : 'Show it in the page'}</button></div><p class="muted pfine">Gloss draws only what it finds in the text. Clothes, colours and sizes the book doesn’t give are made up.</p>`);
    light(arg.i); body.querySelector('.pv').addEventListener('click', e => { const t = e.target.closest('.pt'); A.ppart({dataset: {n: t ? t.dataset.i : -1}}); });
  }
  function light(i) { const v = body.querySelector('.pv>*'); if (!v) return; v.classList.toggle('one', i >= 0); for (const e of v.querySelectorAll('.pt')) e.classList.toggle('on', +e.dataset.i === i); }
  const part = (b, x) => { const o = find(S.arg?.id); return o && o.x.items[+b.dataset.n]; };
  const A = {
    ppart(b) { const n = +b.dataset.n, y = body.scrollTop; S.arg.i = S.arg.i === n ? -1 : n; plate(S.arg); body.scrollTop = y; if (S.arg.i >= 0) { const e = body.querySelector(`.pq[data-n="${n}"]`); e?.focus?.({preventScroll: true}); e?.parentNode.scrollIntoView({block: 'nearest', behavior: calm ? 'auto' : 'smooth'}); } grow(); },
    pgo(b) { const i = part(b); if (i) jump({b: S.book, s: S.s, o: i.a, z: i.z}); },
    async pmove() {
      const o = find(S.arg.id), {x, r} = o, inside = inPage(o) || late.has(x.id) && !x.mark && !r.hid.includes(x.id), not = l => l.filter(k => k !== x.id); late.delete(x.id);
      if (inside) { r.hid = [...not(r.hid), x.id]; r.shown = not(r.shown); } else { r.hid = not(r.hid); r.shown = [...not(r.shown), x.id]; if (mode() === 1) { S.pics = 0; saveSet(); } }
      await keep(r); closeSheet(); relayout(); toast(inside ? 'Hidden. The mark beside the text brings it back.' : 'It’s in the page now.');
    },
    places: () => places(), pictures: () => { $('#toast').hidden = true; open('pictures', 'half'); },
    pon() { S.pics = 0; saveSet(); closeSheet(); relayout(); soon(); toast('Pictures are on. They come with the next pages.'); }, poff() { S.pics = 2; saveSet(); closeSheet(); },
    async mback(b) { const t = b.textContent; if (b.dataset.on) { back = 0; return; } back = ++trip; b.dataset.on = 1; await earlier(b, back); if (b.isConnected) { delete b.dataset.on; b.textContent = t; } }
  };

  // ---------- the map ----------
  let chart = null, sheet = null, back = 0, trip = 0;
  const missing = () => { const b = B(); return b.lens.map((l, i) => i).filter(i => i < S.s && i >= (b.start || 0) && b.lens[i] >= LEAST && !rows.has(`${i}-0`)); };
  function shut() { if (!sheet) return; back = 0; chart?.end(); chart = null; const e = sheet; sheet = null; removeEventListener('keydown', esc4, true); e.classList.remove('on'); setTimeout(() => e.remove(), calm ? 0 : 260); $('#pager').focus({preventScroll: true}); }
  const esc4 = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (chart?.state().on != null) chart.close(true); else shut(); } else if (/Arrow|Page/.test(e.key) && !sheet.contains(e.target)) e.stopImmediatePropagation(); };
  function places() {
    const b = B(); if (!b) return; closeSheet(); shut(); sheet = document.createElement('section'); sheet.id = 'world'; sheet.tabIndex = -1; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', `Map of ${b.t}`);
    sheet.innerHTML = `<div class="wm"></div><div class="wt"><button class="wx" aria-label="Close the map"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/></svg></button><b>${esc(b.t)}</b></div><div class="wl"></div>`; dev.append(sheet); sheet.querySelector('.wx').onclick = shut; addEventListener('keydown', esc4, true);
    requestAnimationFrame(() => sheet?.classList.add('on')); chartIt(); sheet.focus({preventScroll: true});
  }
  function chartIt() {
    if (!sheet) return; const b = B(), w = world([...rows.values()], upto()), m = sheet.querySelector('.wm'), l = sheet.querySelector('.wl'), gone = missing().length; chart?.end(); chart = null; m.innerHTML = ''; m.className = 'wm';
    const more = gone && K.on && mode() !== 2 ? `<button class="wb" data-a="mback">Add places from ${gone === 1 ? 'an earlier chapter' : `${gone} earlier chapters`}</button>` : '';
    sheet.classList.toggle('none', !w); l.innerHTML = w ? more : `<div class="we">${mini('signpost', '', 96)}<h3>No map yet</h3><p>${mode() === 2 ? 'Pictures are off. Turn them on and Gloss looks for places as you read.' : !K.on ? 'The map is made with AI answers, and they aren’t on for this account.' : 'The map starts when the book has told where three places lie. New places come as you read.'}</p>${mode() === 2 && K.on ? '<button class="btn" data-a="pictures">Turn on pictures</button>' : more}</div>`;
    l.onclick = e => { if (e.target.closest('[data-a=pictures]')) shut(); };
    if (w) chart = mount(m, w, {calm, where: s => chapName(b, s.s, s.a), read: s => { shut(); jump({b: b.id, s: s.s, o: s.a, z: s.z}); }, pic: k => { const end = upto(), x = [...rows.values()].filter(r => r.s < end.s || r.s === end.s).flatMap(r => r.pics.filter(x => r.s < end.s || x.at <= end.o)).find(x => /place|side|route/.test(x.kind) && [x.title, ...x.items.slice(0, 1).map(i => i.name)].some(t => nameKey(t) === k || k.length > 4 && nameKey(x.title).includes(k))); return x ? draw(x) : ''; }});
  }
  // The chapters read before pictures were on, one after the other. It can be stopped, and what came stays.
  async function earlier(b, mine) { const l = missing(), n = l.length; let i = 0; for (const s of l) { if (back !== mine || !sheet) break; b.textContent = `Chapter ${++i} of ${n}. Tap to stop`; try { await askFor(s); } catch (e) { toast(e.message || 'That didn’t work.'); break; } } if (sheet) chartIt(); }

  // ---------- the setting ----------
  const NAMES = ['In the page', 'Marks only', 'Off'];
  const setting = () => `<p class="lbl">Pictures</p><div class="seg">${NAMES.map((n, i) => `<button data-a="set" data-k="pics" data-n="${i}" aria-pressed="${mode() === i}">${n}</button>`).join('')}</div>`;
  const SHOW = {kind: 'place', id: '1p5', title: 'A room', caption: '', setting: 'room', light: 'fire', rise: 'flat', items: [['fireplace', 0, 5], ['armchair', 2.5, 1.5], ['seated', 8.3, 7.5], ['roundtable', 5.5, 5.5], ['shelf', 6, 0], ['rug', 4, 5]].map(([shape, x, y]) => ({name: shape, shape, x, y, level: 'ground', spread: 'one', count: 1, size: 'normal', turn: 0, q: '', a: 0, z: 1}))};
  const sheetOn = () => put('', `<h3 class="ptt">See what the book describes</h3><div class="pv small">${draw(SHOW, {labels: 0})}</div><p class="say">When a passage describes a place or a way, Gloss draws it there. Tap a part to see its sentence.</p><p class="muted">Each chapter you open, and the next one, is sent once to your AI service. You can turn this off in the reading settings.</p><div class="actions"><button class="btn" data-a="pon">Show pictures</button><button class="quiet wide" data-a="poff">Not now</button></div>`);
  let asked = null; // Someone who never chose is asked once, in the middle of reading, without covering the page.
  async function offer() { if (S.pics >= 0 || Who.user?.owner || !K.on) return; asked ??= await db.get('kv', 'picsAsked') || 0; if (asked || S.kind || S.play) return; asked = 1; db.put('kv', 'picsAsked', 1); toast('Gloss can draw what the book describes.', '<button data-a="pictures">See how</button>'); }

  return {
    KINDS: {plate, pictures: sheetOn}, A, setting, mode, plant, tap, took, places, shut,
    cuts: () => cuts, has: () => !!sheet,
    // A chapter has been put on the page.
    async entered(id) { late = new Set(); if (mode() === 2) { if (book !== id) await load(id); return; } await load(id); soon(); },
    changed() { late = new Set(); halted = ''; if (mode() !== 2) soon(); }, turned: offer,
    test: {rows: () => rows, run, askFor, state: () => ({busy, halted, late: [...late], drawn, cuts}), keep, chart: () => chart, load, P: () => page.P()}
  };
}
