// The sheets that prepare and connect: a guide to a chapter, the book map, a word through the book, the whole library, and the reader's own instructions.
// Everything made here is saved like the other answers, so it opens again without a connection. Nothing is made without a tap.
import * as db from './store.js'; import * as sync from './sync.js'; import {esc} from './covers.js'; import {draw, bind, tidy, PICTURES} from './viz.js';
import {call, K, AiError, paras, rank, toks} from './ai.js'; import {hashOf} from './epub.js';
import {before, bare, chapters, chapterAt, chapterText, readGuide, readClaims, readMap, uses, promptsOf, newPrompt, okPrompt, saved} from './guide.js';

export function setup({S, $, $$, IC, I, chev, open, put, grow, closeSheet, snapTo, toast, jump, stop, wait, fail, rich, B, books, kept, place, ctx, quote, pageOf, seen, answerLang, putAns, run, scrollEnd, openBook, view, light, saveSettings, locked, calm}) {
  const lang = () => S.mine ? S.lang : 'en', again = f => { S.redo = f; }, on = el => el?.isConnected;
  const row = (a, label, small = '', data = '') => `<button class="next" data-a="${a}"${data}><span>${label}${small ? `<small>${small}</small>` : ''}</span>${chev}</button>`;
  const section = async (id, s) => (await db.sec(id, s))?.text || '';
  // A chapter counts as read when the reader is past its end, or saw its last page.
  const passed = (b, c, at) => { if (!at) return false; if (before(c.end, at) <= 0) return true; for (let s = c.s; s <= c.end.s; s++) if (!b.seen?.[s]) return false; return true; };
  // Quotes are checked again each time something is opened: only words that are in this book, at that place, get a link.
  const real = async (id, l) => { const had = new Map(); for (const x of l) if (x.q) { if (!had.has(x.s)) had.set(x.s, await section(id, x.s)); if (had.get(x.s).slice(x.a, x.z).replace(/\n/g, ' ') !== x.q) for (const k of ['q', 's', 'a', 'z']) delete x[k]; } return l; };
  let spots = []; const link = (x, id) => { spots.push({b: id, s: x.s, o: x.a, z: x.z}); return `<button class="qsrc serif" data-a="spot" data-n="${spots.length - 1}" aria-label="Open this in the book: ${esc(x.q)}"><span>${esc(x.q)}</span></button>`; };
  const kindPicker = (cur, label) => `<label class="lsel">${label} <select data-c="pic" aria-label="Kind of picture"><option value="">${cur ? 'Another kind' : 'Choose a kind'}</option>${Object.entries(PICTURES).filter(([k]) => k !== cur).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label>`;

  // ---------- a guide to one chapter ----------
  let G = null; const making = new Map();
  const guideKey = (id, c) => `${id}/guide/${c.k}/${lang()}`;
  // Short notes on the chapters already read, so the guide can say how this one follows from them.
  async function earlier(b, c, at) {
    const o = [];
    for (const x of chapters(b)) {
      if (before(x, c) >= 0) break; if (!passed(b, x, at)) continue;
      const g = b.sums?.[x.s] && at.s > x.s ? null : (await db.get('ans', guideKey(b.id, x)))?.guide, t = g ? g.about : at.s > x.s && b.sums?.[x.s]; if (t && !o.includes(t)) o.push(`${x.t}: ${t}`);
    }
    return o.slice(-12).join('\n');
  }
  async function material(b, c) {
    const at = place(b), x = await chapterText(c, s => section(b.id, s)); if (!x.text.trim()) throw new AiError('odd');
    return {pieces: x.pieces, part: x.part, p: {title: b.t, author: b.a, chapter: c.t, number: c.n, count: chapters(b).length, text: x.text, part: x.part, soFar: await earlier(b, c, at), ahead: !passed(b, c, at), answerLang: answerLang()}};
  }
  // It goes on when the sheet is closed, and the answer is there the next time.
  const once = (k, f) => { if (!making.has(k)) making.set(k, f().finally(() => making.delete(k))); return making.get(k); };
  const makeGuide = (b, c, k) => once(k, async () => { const m = await material(b, c), g = readGuide(await call('guide', m.p), m.pieces); if (!g) throw new AiError('odd'); const v = {qa: [], guide: {...g, part: m.part}}; if (books()[b.id]) await putAns(k, v); return v; });
  // Each finished result goes into what is saved now, one after the other, so a slow one never puts back an older guide. What is still being written is kept apart.
  const queue = new Map(), asking = new Map();
  function saveG(g, change) {
    const next = (queue.get(g.k) || Promise.resolve()).catch(() => {}).then(async () => {
      const v = saved('guide', await db.get('ans', g.k)) || structuredClone(g.v); change(v); for (const o of new Set([g, G])) if (o?.k === g.k) change(o.v); if (books()[g.b.id]) await putAns(g.k, v);
    }); queue.set(g.k, next); return next;
  }
  async function guide(a) {
    const b = B(), c = b && chapters(b).find(x => x.k === a?.k); if (!c) { put('', '<p class="say">There isn’t a guide for this part.</p>'); return; }
    put('', `<h3>${esc(c.t)}</h3><p class="muted gsub">Chapter ${c.n} of ${chapters(b).length}</p><div id="gd">${wait()}</div>`); const el = $('#gd'), k = guideKey(b.id, c); G = null;
    try {
      let v = saved('guide', await db.get('ans', k)); if (!on(el)) return;
      if (!v) { if (!K.on) { el.innerHTML = locked(); grow(); return; } el.innerHTML = wait('Reading the chapter first. This can take a minute.'); grow(); v = await makeGuide(b, c, k); }
      v.guide.ideas = await real(b.id, v.guide.ideas); if (!on(el)) return; G = {b, c, k, v, el}; paintGuide(); if (a.top) { grow(); setTimeout(() => { if (on(el)) $('#body').scrollTop = a.top; a.top = 0; }, 180); }
    } catch (e) { if (on(el)) { el.innerHTML = fail(e, 'redo'); again(() => guide(a)); grow(); } }
  }
  function paintGuide() {
    const {b, c, v, el} = G, g = v.guide, at = place(b), here = at && before(c, at) <= 0 && before(at, c.end) <= 0 && b.id === S.book; spots = [];
    const sec = (t, h, x = '') => h ? `<section class="gs ${x}"><h4>${t}</h4>${h}</section>` : '';
    el.innerHTML = sec('What it is about', `<p class="say">${esc(g.about)}</p>`) + sec('Why it is here', g.why && `<p class="say">${esc(g.why)}</p>`)
      + sec('Look for', `<ol class="gi">${g.ideas.map(x => `<li><p>${esc(x.t)}</p>${x.q ? link(x, b.id) : ''}</li>`).join('')}</ol>`)
      + sec('The chapter as a picture', '<div id="gp"></div>', 'gpic') + sec('Words to know', g.terms.length && `<dl class="gt">${g.terms.map(x => `<div><dt>${esc(x.t)}</dt><dd>${esc(x.m)}</dd></div>`).join('')}</dl>`)
      + sec('Keep in mind', g.question && `<p class="gq serif">${esc(g.question)}</p>`)
      + (g.part < 100 ? `<p class="muted gnote">This chapter is long. The guide uses about ${g.part}% of it: the beginning and the end.</p>` : '')
      + (here ? '<button class="btn" data-a="close">Start reading</button>' : '<button class="btn" data-a="goguide">Go to this chapter</button>')
      + `<div class="gmore"><div id="gdig">${K.on || v.digest ? row('digest', 'Show the whole chapter in short', g.fiction ? 'Contains spoilers' : '') : ''}</div>${K.on ? row('gprompts', 'Use a saved prompt') : ''}<div id="gown"></div>${row('map', 'Book map')}</div>`;
    paintPic(); paintOwn(); grow();
  }
  function paintPic(busy) {
    const box = $('#gp'), p = G?.v.guide.pic; if (!box) return; if (busy) { box.innerHTML = wait('Drawing it'); grow(); return; }
    box.innerHTML = (p && p.kind !== 'none' ? draw(p) : `<p class="muted">${esc(p?.caption || 'No picture yet.')}</p>`) + (K.on ? kindPicker(p?.kind !== 'none' && p?.kind, 'Draw it as') : ''); if (p) bind(box, p); grow();
  }
  async function chapterPic(kind) {
    const g = G, mine = () => G?.k === g.k, old = g.v.guide.pic; let p = g.v.pics?.[kind] || (old?.kind === kind ? old : null);
    if (!p) { paintPic(1); try { p = tidy(await call('chapterdraw', {...(await material(g.b, g.c)).p, want: kind})); if (!p) throw new AiError('odd'); if (p.kind === 'none' || !p.items.length) { toast(p.caption || 'This chapter can’t honestly be drawn that way.'); if (mine()) paintPic(); return; } } catch (e) { if (mine()) { paintPic(); toast(e.message); } return; } }
    await saveG(g, v => { v.pics = {...v.pics, ...(v.guide.pic && v.guide.pic.kind !== 'none' ? {[v.guide.pic.kind]: v.guide.pic} : {}), [p.kind]: p}; v.guide.pic = p; }); if (mine()) paintPic();
  }
  async function digest() {
    const g = G, box = $('#gdig'); if (!g || !box) return; const show = t => { if (on(box)) { box.innerHTML = `<section class="gs"><h4>The whole chapter in short</h4>${rich(t)}</section>`; grow(); } };
    if (g.v.digest) return show(g.v.digest); box.innerHTML = wait('Reading all of it'); grow();
    try { show(await once(g.k + '/digest', async () => { const t = (await call('digest', (await material(g.b, g.c)).p, s => s.trim() && show(s))).trim(); if (!t) throw new AiError('odd'); await saveG(g, v => { v.digest = t; }); return t; })); } catch (e) { if (on(box)) { box.innerHTML = fail(e, 'digest'); grow(); } }
  }
  const ownOf = g => { const l = asking.get(g.k) || []; return [...(g.v.own || []).filter(x => !l.some(y => y.n === x.n)), ...l]; };
  function paintOwn() { const box = $('#gown'); if (!box || !G) return; box.innerHTML = (S.asking ? promptChips('ownguide') : '') + ownOf(G).map((x, i) => `<div class="qa"><b>${esc(x.n)}</b>${x.err ? fail(x.err, `ownagain" data-n="${i}`) : x.x ? rich(x.x) : wait()}</div>`).join(''); grow(); }
  async function ownGuide(p) {
    const g = G, x = {n: p.n, p: p.t, x: ''}, rest = () => (asking.get(g.k) || []).filter(y => y !== x), again = () => { if (G?.k === g.k) paintOwn(); }; asking.set(g.k, [...rest().filter(y => y.n !== p.n), x]); S.asking = 0; paintOwn(); scrollEnd();
    try { x.x = (await call('customchapter', {...(await material(g.b, g.c)).p, name: p.n, instruction: p.t}, s => { x.x = s.trim(); again(); })).trim(); if (!x.x) throw new AiError('odd'); if ((asking.get(g.k) || []).includes(x)) await saveG(g, v => { v.own = [...(v.own || []).filter(y => y.n !== x.n), {n: x.n, p: x.p, x: x.x}].slice(-12); }); asking.set(g.k, rest()); }
    catch (e) { x.err = {message: e.message, code: e.code}; x.x = ''; } again();
  }

  // ---------- the book map ----------
  let M = null; const AT_ONCE = 24, mapKey = id => `${id}/map/${lang()}`;
  async function map(a) {
    const b = B(), k = mapKey(b.id); put('', `<h3>Book map</h3><div id="mp">${wait()}</div>`); const el = $('#mp'), v = saved('map', await db.get('ans', k)); if (!on(el)) return;
    M = {b, k, el, v: v || {qa: [], map: {open: 0, nodes: {}}}}; paintMap(); const me = $('.mn.here', el) || $('.mn.un', el);
    setTimeout(() => { if (on(el)) $('#body').scrollTop = a?.top || (me && me.offsetTop > 420 && !$('.mfill', el) ? me.offsetTop - 160 : 0); }, 180);
  }
  // Ahead of the reader there are only titles, until they ask for more.
  const missing = m => { const at = place(m.b); return chapters(m.b).filter(c => (m.v.map.open || passed(m.b, c, at)) && !m.v.map.nodes[c.k]); };
  function paintMap() {
    const {b, el, v} = M, {nodes, open: all} = v.map, l = chapters(b), at = place(b), cur = at && b.id === S.book ? chapterAt(b, at)?.k : '', todo = missing(M), read = l.filter(c => passed(b, c, at)).length, busy = making.has(M.k);
    const name = k => l.find(c => c.k === k)?.t || '';
    el.innerHTML = `<p class="muted">${read ? `${read} of ${l.length} chapters read.` : 'When you finish a chapter, its main idea can go here.'} Tap a chapter for its guide.</p>`
      + (busy ? wait('Finding the main ideas') : todo.length && K.on ? `<button class="btn mfill" data-a="mapfill">${todo.length === l.length ? 'Fill in the map' : `Add ${Math.min(todo.length, AT_ONCE)} ${todo.length === 1 ? 'chapter' : 'chapters'}`}</button>` : '')
      + `<div class="bmap"><svg aria-hidden="true"></svg><ol>${l.map(c => { const r = passed(b, c, at), n = (r || all) && nodes[c.k]; return `<li class="mn${r ? '' : ' un'}${c.k === cur ? ' here' : ''}" data-k="${c.k}"><button data-a="guide" data-k="${c.k}"><b>${esc(c.t)}</b>${c.k === cur ? '<small>You are here</small>' : ''}${n ? `<p>${esc(n.i)}</p>${n.on.length ? `<small class="mon">Builds on ${n.on.map(k => `“${esc(name(k))}”`).join(' and ')}${n.how ? ': ' + esc(n.how) : ''}</small>` : ''}` : ''}</button></li>`; }).join('')}</ol></div>`
      + (read < l.length ? `<button class="quiet wide" data-a="mapopen">${all ? 'Hide chapters ahead' : 'Reveal chapters ahead'}</button>${all ? '' : '<p class="muted gnote">This can give away what happens.</p>'}` : '');
    grow(); const box = $('.bmap', el), lines = () => arcs(box, l, k => { const c = l.find(x => x.k === k); return (all || passed(b, c, at)) && nodes[k]; }); if (box) new ResizeObserver(lines).observe(box);
  }
  // Lines on the left from each chapter back to the ones it builds on. The further back, the wider the curve.
  function arcs(box, l, node) {
    const svg = $('svg', box), y = new Map($$('.mn', box).map(e => [e.dataset.k, e.offsetTop + 23])); svg.setAttribute('viewBox', `0 0 44 ${box.offsetHeight}`); svg.style.height = box.offsetHeight + 'px'; let x = '';
    l.forEach((c, i) => { for (const k of node(c.k)?.on || []) { const j = l.findIndex(z => z.k === k), a = y.get(k), z = y.get(c.k), w = 34 - Math.min(32, 8 + (i - j) * 7); if (j >= 0) x += `<path d="M34 ${a}C${w} ${a + 18} ${w} ${z - 18} 34 ${z}"/>`; } }); svg.innerHTML = x;
  }
  // The map may have been closed and opened again meanwhile, so the new ideas go into the one that is on screen and into what is saved.
  async function saveM(m, got = {}) { const at = M?.k === m.k ? M : m, now = saved('map', await db.get('ans', m.k))?.map; at.v = {qa: [], map: {open: at.v.map.open, nodes: {...now?.nodes, ...at.v.map.nodes, ...got}}}; if (books()[m.b.id]) await putAns(m.k, at.v); }
  async function fillMap() {
    const m = M, {b} = m, l = chapters(b), todo = missing(m).slice(0, AT_ONCE), each = Math.min(6000, Math.floor(60000 / Math.max(1, todo.length))); if (!todo.length || making.has(m.k)) return;
    const work = once(m.k, async () => {
      const list = []; for (const c of todo) { const g = (await db.get('ans', guideKey(b.id, c)))?.guide, sum = !c.o && c.end.s === c.s && c.end.o === b.lens[c.s] && b.sums?.[c.s]; list.push({number: c.n, title: c.t, text: (g ? [g.about, g.why, ...g.ideas.map(x => x.t)].join(' ') : sum || (await chapterText(c, s => section(b.id, s), each)).text).slice(0, each)}); }
      const at = place(b), known = l.filter(c => m.v.map.nodes[c.k] && (m.v.map.open || passed(b, c, at)) && c.n < todo.at(-1).n).map(c => ({number: c.n, title: c.t, idea: m.v.map.nodes[c.k].i}));
      const got = readMap(await call('map', {title: b.t, author: b.a, chapters: list, known, answerLang: answerLang()}), todo.map(c => c.k), l); if (!Object.keys(got).length) throw new AiError('odd');
      await saveM(m, got);
    });
    paintMap(); try { await work; } catch (e) { if (M?.k === m.k) toast(e.message); } if (M?.k === m.k && on(M.el)) { const y = $('#body').scrollTop; paintMap(); $('#body').scrollTop = y; }
  }

  // ---------- one word through the book ----------
  const tooFew = n => n <= 3 ? `Only ${n} uses so far, so take this as a first impression.` : `From ${n} uses, up to where you are. Nothing ahead of you.`;
  async function term(a) {
    put('', `<h3>“${esc(a.w)}” so far</h3><div id="tm">${wait('Finding where it comes up')}</div>`); const el = $('#tm'), b = B(), at = place(b), held = S.sel ? quote() : ''; if (!at) return closeSheet();
    try {
      const {n, list} = uses((await db.secsOf(b.id, at.s)).map(x => x.text), a.w, at, {exact: a.exact}); if (!on(el)) return;
      if (n < 2) { el.innerHTML = `<p class="say">${n ? `“${esc(a.w)}” comes up only once in what you have read. That is too little to say what the author means by it.` : `“${esc(a.w)}” doesn’t come up in what you have read so far.`}</p>${K.on ? '<button class="quiet wide" data-a="word">Explain it in this sentence</button>' : ''}`; grow(); return; }
      const w = a.exact ? bare(a.w) : bare(a.w).toLowerCase(), id = `${b.id}/term/${await hashOf(new TextEncoder().encode((a.exact ? '=' : '') + w).buffer)}/${lang()}/`;
      // An answer from further on in the book would give things away, so only one from here or before is used.
      const had = (await db.under('ans', id)).map(([k, v]) => { const [s, o] = k.split('.').map(Number); return {p: {s, o}, v: saved('term', v)}; }).filter(x => x.v && before(x.p, at) <= 0).sort((x, y) => before(y.p, x.p))[0]?.v.term;
      let t = a.fresh ? null : had; if (!t) { if (!K.on) { el.innerHTML = locked(); grow(); return; } el.innerHTML = wait(`Reading ${n} uses`); const claims = readClaims(await call('term', {title: b.t, author: b.a, term: a.w, passage: held, passages: list.map(x => x.text), answerLang: answerLang()}), list); if (!claims.length) { if (on(el)) { el.innerHTML = '<p class="say">What you have read so far doesn’t show clearly what the author means by it.</p>'; grow(); } return; } t = {w, n, claims}; if (books()[b.id]) await putAns(`${id}${at.s}.${at.o}`, {qa: [], term: t}); }
      const claims = (await real(b.id, structuredClone(t.claims))).filter(x => x.q); if (!on(el)) return; spots = []; el.innerHTML = claims.map(x => `<div class="cl"><p class="say">${esc(x.c)}</p>${link(x, b.id)}</div>`).join('') + `<p class="muted">${tooFew(t.n)}</p>${K.on && n > t.n ? `<button class="quiet wide" data-a="termagain">Look again, with ${n - t.n} more ${n - t.n === 1 ? 'use' : 'uses'}</button>` : ''}`; grow(); if (a.top) setTimeout(() => { if (on(el)) $('#body').scrollTop = a.top; a.top = 0; }, 180);
    } catch (e) { if (on(el)) { el.innerHTML = fail(e, 'redo'); again(() => term(a)); grow(); } }
  }

  // ---------- the whole library ----------
  let L = null;
  // Everything the reader has read and kept here. A book that is not finished stops at their place.
  async function shelf() {
    const all = []; for (const b of Object.values(books())) { const at = place(b); if (!at) continue; if (!b.away) all.push(...await paras(b, at)); for (const k of kept()) if (k.b === b.id && before({s: k.s, o: k.z}, at) <= 0) { const q = toks(k.text + ' ' + (k.note || '')); all.push({b: k.b, s: k.s, a: k.a, z: k.z, text: k.text, q, set: new Set(q), kept: 1}); } }
    return all;
  }
  // Passages with two of the words come first, those with one only fill up. `first` are the ones that were found before.
  function find(all, words, first = []) {
    const per = {}, o = [];
    for (const x of [...first, ...(words.length > 1 ? rank(all, words, 60, 2) : []), ...rank(all, words, 60)]) { if ((per[x.b] || 0) >= 5 || o.some(y => y.b === x.b && y.s === x.s && x.a < y.z && y.a < x.z)) continue; per[x.b] = (per[x.b] || 0) + 1; o.push(x); if (o.length === 14) break; } return o;
  }
  // A long paragraph is cut down to the part with the words that were looked for.
  const around = (x, words) => { if (x.text.length <= 1100) return x; const hit = [...x.text.matchAll(/[\p{L}][\p{L}’']{2,}/gu)].find(m => words.includes(toks(m[0])[0]))?.index || 0, i = Math.max(0, Math.min(hit - 300, x.text.length - 1100)), a = i && x.text.indexOf(' ', i) + 1; return {...x, a: x.a + a, text: x.text.slice(a, a + 1100)}; };
  function library() {
    put('', `<h3>Ask your library</h3><p class="muted">Answers come only from what you have read so far and what you kept.</p><form class="askf" data-f="library"><input type="text" name="q" maxlength="400" enterkeyhint="send" autocomplete="off" aria-label="Your question" placeholder="What do my books say about…"><button class="send" aria-label="Ask">${I(IC.up)}</button></form><div id="lb" aria-live="polite"></div>`); if (L) paintLibrary();
  }
  function paintLibrary() {
    const el = $('#lb'); if (!el || !L) return; const name = x => esc(books()[x.b]?.t || '');
    el.innerHTML = `<div class="qa"><b>${esc(L.q)}</b>${L.err ? fail(L.err, 'libagain') : L.busy ? wait('Looking through your books') : L.none ? `<p class="say">${esc(L.none)}</p>` : L.rows.map((x, i) => `<div class="cl"><p class="say">${esc(x.c)}</p><button class="qsrc serif" data-a="libopen" data-n="${i}"><span>${esc(x.q)}</span><small>${name(x)}</small></button></div>`).join('')}</div>`; grow();
  }
  async function askLibrary(q) {
    q = q.trim(); if (!q) return; const me = L = {q, busy: 1, rows: []}; paintLibrary(); const none = 'Nothing you have read or kept so far answers this.';
    try {
      const all = await shelf(), words = [...new Set(toks(q))]; let hits = find(all, words); if (all.length && hits.length < 3 && words.length) { const {terms} = await call('terms', {passage: q, title: 'the reader’s library'}); const more = [...new Set([...words, ...(Array.isArray(terms) ? toks(terms.filter(t => typeof t === 'string').join(' ')) : [])])]; hits = find(all, more, hits); words.push(...more); }
      if (!hits.length) me.none = none;
      else { const list = hits.map(x => around(x, words)), r = await call('library', {q, passages: list.map(x => ({book: books()[x.b]?.t || '', text: x.text})), answerLang: answerLang()}); me.rows = readClaims(r, list).map(x => ({...x, b: list[x.n - 1].b})); if (!me.rows.length) me.none = none; }
    } catch (e) { me.err = {message: e.message, code: e.code}; } me.busy = 0; if (L === me && S.kind === 'library') paintLibrary();
  }
  async function openSource(x) {
    if (!books()[x.b]) return toast('This book isn’t on this device any more.'); const top = $('#body').scrollTop, from = S.view, y = $('#lib').scrollTop;
    S.ret = {restore() { view(from === 'reader' ? 'lib' : from); $('#lib').scrollTop = y; open('library', 'half'); setTimeout(() => { if (S.kind === 'library') $('#body').scrollTop = top; }, 180); }};
    await openBook(x.b, null, {at: {s: x.s, o: x.a}, f() { light(x.a, x.z); $('#pill').textContent = 'Back to answer'; }}); if (S.view !== 'reader') S.ret = null;
  }

  // ---------- saved prompts ----------
  const promptChips = act => `<div class="chips own">${promptsOf(S).map(p => `<button class="chip" data-a="${act}" data-k="${p.k}">${esc(p.n)}</button>`).join('')}<button class="chip edit" data-a="prompts">${promptsOf(S).length ? 'Edit' : 'Write one'}</button></div>`, byKey = k => promptsOf(S).find(p => p.k === k);
  function prompts(a = {}) {
    const p = a.edit && byKey(a.edit), form = a.edit !== undefined;
    put('', form ? `<h3>${p ? 'Edit prompt' : 'New prompt'}</h3><form data-f="prompt" class="pf"><input class="fld" name="n" maxlength="40" required aria-label="Name" placeholder="Name" value="${esc(p?.n || '')}"><textarea name="t" rows="4" maxlength="600" required aria-label="Instruction" placeholder="What should be done with a passage or a chapter?">${esc(p?.t || '')}</textarea><div class="row-a"><button type="button" class="quiet" data-a="promptlist">Cancel</button><button class="btn">Save</button></div></form>${p ? '<button class="quiet wide rm" data-a="promptrm">Remove</button>' : ''}`
      : `<h3>Saved prompts</h3><p class="muted">Use them on a passage or a chapter. They never reveal what comes later.</p>${promptsOf(S).map(p => `<button class="li" data-a="promptedit" data-k="${p.k}"><span><b>${esc(p.n)}</b><small>${esc(p.t)}</small></span>${chev}</button>`).join('')}<button class="quiet wide" data-a="promptedit" data-k="">New prompt</button>${a.from ? '<button class="btn" style="margin-top:10px" data-a="promptback">Done</button>' : ''}`); grow();
  }
  const setPrompt = async (k, v) => { S[k] = v; await saveSettings(k); }, listAgain = () => { const {from} = S.arg || {}; S.arg = {from}; prompts(S.arg); };

  return {
    promptChips, byKey,
    // On the page where a chapter begins there is a small button under the text. That is all: it never opens by itself.
    offer: b => { const c = K.on && !S.ret && !S.play && chapters(b).find(c => c.s === S.s && seen(pageOf(c.o))); return c ? `<button data-a="guide" data-k="${c.k}">About this chapter</button>` : ''; },
    bulb: (b, i) => { const c = chapters(b).find(x => x.i === i); return c ? `<button class="ic" data-a="guide" data-k="${c.k}" aria-label="About ${esc(c.t)}">${I(IC.explain)}</button>` : '<span class="ic"></span>'; },
    nextGuide: (b, s) => { const c = K.on && chapters(b).find(x => x.s > s); return c ? row('guide', 'What the next chapter is about', '', ` data-k="${c.k}"`) : ''; },
    askLibrary: () => K.on && Object.values(books()).some(b => b.pos) ? row('library', 'Ask your library') : '',
    picker: kindPicker, forget() { G = M = L = null; asking.clear(); },
    KINDS: {guide, map, term, library, prompts},
    A: {
      guide: b => open('guide', 'half', {k: b.dataset.k}), map: () => open('map', 'half'), library: () => open('library', 'half'), mapfill: fillMap, digest,
      goguide() { const {b, c} = G; stop(); jump({b: b.id, s: c.s, o: c.o}, false); },
      spot(e) { const x = spots[+e.dataset.n]; if (!x) return; stop(); S.arg = {...S.arg, fresh: 0, top: $('#body').scrollTop}; jump(x); },
      async mapopen() { const m = M; m.v.map.open = m.v.map.open ? 0 : 1; const y = $('#body').scrollTop; paintMap(); $('#body').scrollTop = y; await saveM(m); },
      termagain() { S.arg = {...S.arg, fresh: 1}; term(S.arg); }, libopen: e => openSource(L.rows[+e.dataset.n]), libagain: () => askLibrary(L.q),
      gprompts() { S.asking = !S.asking; paintOwn(); if (S.asking) setTimeout(() => $('#gown')?.scrollIntoView({block: 'nearest', behavior: calm ? 'auto' : 'smooth'}), 160); }, ownguide: e => { const p = byKey(e.dataset.k); if (p) ownGuide(p); }, ownagain: e => { const x = ownOf(G)[+e.dataset.n]; ownGuide({n: x.n, t: x.p}); },
      prompts() { const kind = S.kind; open('prompts', 'half', {from: ['pass', 'guide', 'type'].includes(kind) ? {kind, arg: S.arg} : null}); }, promptlist: listAgain, promptedit(e) { S.arg = {...S.arg, edit: e.dataset.k}; prompts(S.arg); },
      async promptrm() { await setPrompt(S.arg.edit, 0); listAgain(); },
      promptback() { const f = S.arg.from; if (f.kind === 'pass') { open('pass', 'compact'); S.lens = 'explain'; snapTo('half'); } else open(f.kind, 'half', f.arg); }
    },
    FORMS: {
      library(f) { const i = f.elements.q, q = i.value; i.value = ''; f.classList.remove('has'); i.blur(); askLibrary(q); },
      async prompt(f) { const v = {n: f.elements.n.value.trim(), t: f.elements.t.value.trim()}; if (!okPrompt(v)) return toast('Give it a name and an instruction.'); document.activeElement?.blur(); await setPrompt(S.arg.edit || newPrompt(), v); listAgain(); }
    },
    pic: v => { if (v && G && S.kind === 'guide') chapterPic(v); }
  };
}
