// The sheets that prepare and connect: a guide to a chapter, the book map, a word through the book, the whole library, and the reader's own instructions.
// Everything made here is saved like the other answers, so it opens again without a connection. Nothing is made without a tap.
import * as db from './store.js'; import * as sync from './sync.js'; import {esc} from './covers.js'; import {draw, sketch, bind, tidy, PICTURES} from './viz.js'; import {levels, fold, fromText, okLevels, state, hold, isOpen, openTo, shut} from './levels.js';
import {call, inLevels, K, AiError, paras, rank, toks} from './ai.js'; import {hashOf} from './epub.js';
import {before, bare, chapters, chapterAt, chapterText, readGuide, readChapter, fromGuide, joinGuide, readClaims, readProven, fromClaims, readMap, readOver, partsOf, guideView, uses, promptsOf, newPrompt, okPrompt, saved} from './guide.js';
import {words as wordsOf} from './thread.js';

export function setup({past, shownOf, S, $, $$, IC, I, chev, open, put, grow, closeSheet, snapTo, toast, jump, stop, wait, fail, rich, B, books, kept, place, ctx, quote, pageOf, seen, answerLang, putAns, run, scrollEnd, openBook, view, light, saveSettings, locked, calm}) {
  const lang = () => S.mine ? S.lang : 'en', again = f => { S.redo = f; }, on = el => el?.isConnected;
  const row = (a, label, small = '', data = '') => `<button class="next" data-a="${a}"${data}><span>${label}${small ? `<small>${small}</small>` : ''}</span>${chev}</button>`;
  const section = async (id, s) => (await db.sec(id, s))?.text || '';
  // A chapter counts as read when the reader is past its end, or saw its last page.
  const passed = (b, c, at) => { if (!at) return false; if (before(c.end, at) <= 0) return true; for (let s = c.s; s <= c.end.s; s++) if (!b.seen?.[s]) return false; return true; };
  // Quotes are checked again each time something is opened: only words that are in this book, at that place, get a link.
  const real = async (id, l) => { const had = new Map(); for (const x of l) if (x.q) { if (!had.has(x.s)) had.set(x.s, await section(id, x.s)); if (had.get(x.s).slice(x.a, x.z).replace(/\n/g, ' ') !== x.q) for (const k of ['q', 's', 'a', 'z']) delete x[k]; } return l; };
  let spots = []; const link = (x, id) => { spots.push({b: id, s: x.s, o: x.a, z: x.z}); return `<button class="qsrc serif" data-a="spot" data-n="${spots.length - 1}" aria-label="Open this in the book: ${esc(x.q)}"><span>${esc(x.q)}</span></button>`; };
  // Longer answers in plain text have the same first two levels: the first sentence, and the rest below it.
  const told = (id, t, o) => levels(id, fromText(t, lang()), {rich, ...o}), show = (el, top) => { grow(); if (top) setTimeout(() => { if (on(el)) $('#body').scrollTop = top; }, 180); };
  const kindPicker = (cur, label) => `<label class="lsel">${label} <select data-c="pic" aria-label="Kind of picture"><option value="">${cur ? 'Another kind' : 'Choose a kind'}</option>${Object.entries(PICTURES).filter(([k]) => k !== cur).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label>`;

  // ---------- a guide to one chapter ----------
  let G = null; const making = new Map(), half = new Map();
  const guideKey = (id, c) => `${id}/guide/${c.k}/${lang()}`, key = (id, c) => `${id}/ch/${c.k}/${lang()}`;
  const stored = async (id, c) => joinGuide(saved('ch', await db.get('ans', key(id, c))), saved('guide', await db.get('ans', guideKey(id, c))), lang());
  // Short notes on the chapters already read, so the guide can say how this one follows from them.
  async function earlier(b, c, at) {
    const o = [];
    for (const x of chapters(b)) {
      if (before(x, c) >= 0) break; if (!passed(b, x, at)) continue;
      const g = b.sums?.[x.s] && at.s > x.s ? null : (await stored(b.id, x))?.ch, t = g ? [g.glance, g.rest].filter(Boolean).join(' ') : at.s > x.s && b.sums?.[x.s]; if (t && !o.includes(t)) o.push(`${x.t}: ${t}`);
    }
    return o.slice(-12).join('\n');
  }
  async function material(b, c) {
    const at = place(b), x = await chapterText(c, s => section(b.id, s)); if (!x.text.trim()) throw new AiError('odd');
    return {pieces: x.pieces, part: x.part, p: {title: b.t, author: b.a, chapter: c.t, number: c.n, count: chapters(b).length, text: x.text, part: x.part, soFar: await earlier(b, c, at), ahead: !passed(b, c, at), answerLang: answerLang()}};
  }
  // It goes on when the sheet is closed, and the answer is there the next time.
  const once = (k, f) => { if (!making.has(k)) making.set(k, f().finally(() => { making.delete(k); half.delete(k); })); return making.get(k); };
  const makeGuide = (b, c, k) => once(k, async () => {
    const m = await material(b, c), l = lang(), g = await inLevels('chapter', m.p, {read: r => readChapter(r, m.pieces, l), on: v => { half.set(k, v); paintHalf(k); }, older: 'guide', old: r => fromGuide(readGuide(r, m.pieces), l)});
    if (!g?.points.length) throw new AiError('odd'); const v = {qa: [], ch: {...g, part: m.part}}; if (books()[b.id]) { await putAns(k, v); await past.log({y: 'guide', b: b.id, t: b.t, k: c.k, name: c.t}, `h-g-${b.id}-${c.k.replace(/\W/g, '_')}`); } return v;
  });
  const paintHalf = k => { const el = $('#gd'), v = half.get(k); if (!v || el?.dataset.k !== k) return; spots = []; el.innerHTML = levels('g', v, {pic: sketch(v.pic), busy: 1}); grow(); };
  // Each finished result goes into what is saved now, one after the other, so a slow one never puts back an older guide. What is still being written is kept apart.
  const queue = new Map(), asking = new Map();
  function saveG(g, change) {
    const next = (queue.get(g.k) || Promise.resolve()).catch(() => {}).then(async () => {
      const v = await stored(g.b.id, g.c) || structuredClone(g.v); change(v); for (const o of new Set([g, G])) if (o?.k === g.k) change(o.v); if (books()[g.b.id]) await putAns(g.k, v);
    }); queue.set(g.k, next); return next;
  }
  async function guide(a) {
    const b = B(), c = b && chapters(b).find(x => x.k === a?.k); if (!c) { put('', '<p class="say">There isn’t a guide for this part.</p>'); return; }
    const k = key(b.id, c), at = place(b), here = at && before(c, at) <= 0 && before(at, c.end) <= 0 && b.id === S.book; G = null;
    put('', `<h3>${esc(c.t)}</h3><button class="crumb" data-a="map">${I(IC.back)}Book map <span>Chapter ${c.n} of ${chapters(b).length}</span></button><div id="gd" data-k="${k}">${wait()}</div><div class="actions">${here ? '<button class="btn" data-a="close">Start reading</button>' : `<button class="btn" data-a="goguide" data-k="${c.k}">Go to this chapter</button>`}</div>`); const el = $('#gd');
    try {
      let v = await stored(b.id, c); if (!on(el)) return;
      if (!v) { if (!K.on) { el.innerHTML = locked(); grow(); return; } el.innerHTML = wait('Reading the chapter first. This can take a minute.'); grow(); paintHalf(k); v = await makeGuide(b, c, k); }
      v.ch.points = await real(b.id, v.ch.points); if (!on(el)) return; G = {b, c, k, v, el}; paintGuide(); show(el, a.top); a.top = 0;
    } catch (e) { if (on(el)) { el.innerHTML = fail(e, 'redo'); again(() => guide(a)); grow(); } }
  }
  function paintGuide() {
    const {b, v, el, k} = G, vers = shownOf(k, 'ch', v.ch), g = vers.v; spots = [];
    if (vers.old) { const l = okLevels(g); el.innerHTML = levels('g', {...l, points: l.points.map(({q, ...p}) => p)}, {pic: sketch(g.pic), full: g.pic && g.pic.kind !== 'none' ? draw(g.pic) : ''}) + vers.bar; if (g.pic) bind(el, g.pic); return grow(); }
    const more = [(g.why || g.question) && fold('g.why', 'Why it is here', `${g.why ? `<p class="say">${esc(g.why)}</p>` : ''}${g.question ? `<p class="say"><b>Keep in mind.</b> ${esc(g.question)}</p>` : ''}`),
      g.terms.length && fold('g.terms', 'Words to know', `<dl class="gt">${g.terms.map(x => `<div><dt>${esc(x.t)}</dt><dd>${esc(x.m)}</dd></div>`).join('')}</dl>`),
      fold('g.pic', 'The picture in full', '<div id="gp"></div>'),
      (K.on || v.digest) && fold('g.digest', 'The whole chapter in short', '<div id="gdig"></div>', g.fiction ? 'Contains spoilers' : ''),
      (K.on || v.own?.length) && fold('g.own', 'Saved prompts', '<div id="gown"></div>')].filter(Boolean).join('');
    el.innerHTML = levels('g', g, {link: x => link(x, b.id), pic: `<div id="gs">${sketch(g.pic)}</div>`, more: fold('g.more', 'More about this chapter', `<ul class="pts">${more}</ul>${g.part < 100 ? `<p class="muted gnote">This chapter is long. The guide uses about ${g.part}% of it: the beginning and the end.</p>` : ''}${K.on ? '<button class="next" data-a="guideagain">Make this guide again</button>' : ''}`)}) + vers.bar;
    paintPic(); paintOwn(); if (isOpen('g.digest')) digest(); grow();
  }
  // The guide that was there is put aside first. What was asked about the chapter stays.
  async function guideAgain() {
    const g = G, {ch, ...rest} = g.v; for (const x of state()) if (x.startsWith('g')) shut(x); S.ver = null; g.el.innerHTML = wait('Reading the chapter again. This can take a minute.'); grow(); $('#body').scrollTop = 0;
    try { const v = await makeGuide(g.b, g.c, g.k); await past.keep(g.k, 'ch', ch); const all = {...rest, ...v}; if (books()[g.b.id]) await putAns(g.k, all); if (!on(g.el)) return; all.ch.points = await real(g.b.id, all.ch.points); G = {...g, v: all}; paintGuide(); }
    catch (e) { if (on(g.el)) { paintGuide(); toast(e.message); } }
  }
  function paintPic(busy) {
    const box = $('#gp'), p = G?.v.ch.pic; if (!box) return; if (busy) { box.innerHTML = wait('Drawing it'); grow(); return; }
    box.innerHTML = (p && p.kind !== 'none' ? draw(p) : `<p class="muted">${esc(p?.caption || 'No picture yet.')}</p>`) + (K.on ? kindPicker(p?.kind !== 'none' && p?.kind, 'Draw it as') : ''); if (p) bind(box, p); $('#gs').innerHTML = sketch(p); grow();
  }
  async function chapterPic(kind) {
    const g = G, mine = () => G?.k === g.k, old = g.v.ch.pic; let p = g.v.pics?.[kind] || (old?.kind === kind ? old : null);
    if (!p) { paintPic(1); try { p = tidy(await call('chapterdraw', {...(await material(g.b, g.c)).p, want: kind})); if (!p) throw new AiError('odd'); if (p.kind === 'none' || !p.items.length) { toast(p.caption || 'This chapter can’t honestly be drawn that way.'); if (mine()) paintPic(); return; } } catch (e) { if (mine()) { paintPic(); toast(e.message); } return; } }
    await saveG(g, v => { v.pics = {...v.pics, ...(v.ch.pic && v.ch.pic.kind !== 'none' ? {[v.ch.pic.kind]: v.ch.pic} : {}), [p.kind]: p}; v.ch.pic = p; }); if (mine()) paintPic();
  }
  async function digest() {
    const g = G, box = $('#gdig'); if (!g || !box) return; const say = (t, busy) => { if (on(box)) { box.innerHTML = told('g.d', t, {busy}); grow(); } };
    if (g.v.digest) return say(g.v.digest); if (!K.on) return; box.innerHTML = wait('Reading all of it'); grow();
    try { say(await once(g.k + '/digest', async () => { const t = (await call('digest', (await material(g.b, g.c)).p, s => s.trim() && say(s, 1))).trim(); if (!t) throw new AiError('odd'); await saveG(g, v => { v.digest = t; }); return t; })); } catch (e) { if (on(box)) { box.innerHTML = fail(e, 'digest'); grow(); } }
  }
  const ownOf = g => { const l = asking.get(g.k) || []; return [...(g.v.own || []).filter(x => !l.some(y => y.n === x.n)), ...l]; };
  function paintOwn() { const box = $('#gown'); if (!box || !G) return; box.innerHTML = (K.on ? promptChips('ownguide') : '') + ownOf(G).map((x, i) => `<div class="qa"><b>${esc(x.n)}</b>${x.err ? fail(x.err, `ownagain" data-n="${i}`) : x.x ? told('g.o' + i, x.x) : wait()}</div>`).join(''); grow(); }
  async function ownGuide(p) {
    const g = G, x = {n: p.n, p: p.t, x: ''}, rest = () => (asking.get(g.k) || []).filter(y => y !== x), again = () => { if (G?.k === g.k) paintOwn(); }; asking.set(g.k, [...rest().filter(y => y.n !== p.n), x]); paintOwn(); scrollEnd();
    try { x.x = (await call('customchapter', {...(await material(g.b, g.c)).p, name: p.n, instruction: p.t}, s => { x.x = s.trim(); again(); })).trim(); if (!x.x) throw new AiError('odd'); if ((asking.get(g.k) || []).includes(x)) await saveG(g, v => { v.own = [...(v.own || []).filter(y => y.n !== x.n), {n: x.n, p: x.p, x: x.x}].slice(-12); }); asking.set(g.k, rest()); }
    catch (e) { x.err = {message: e.message, code: e.code}; x.x = ''; } again();
  }

  // ---------- the book map ----------
  // The whole book in one sentence and its few big parts. A part opens its chapters, and a chapter opens its guide.
  let M = null; const AT_ONCE = 24, mapKey = id => `${id}/map/${lang()}`, overKey = id => `${id}/over/${lang()}`;
  async function map(a) {
    const b = B(), k = mapKey(b.id); put('', `<h3>Book map</h3><div id="mp">${wait()}</div>`); const el = $('#mp'), v = saved('map', await db.get('ans', k)), over = saved('over', await db.get('ans', overKey(b.id)))?.over; if (!on(el)) return;
    M = {b, k, el, over, v: v || {qa: [], map: {open: 0, nodes: {}}}}; if (a?.k) { partsOf(chapters(b), over)?.forEach((p, i) => { if (p.list.some(c => c.k === a.k)) openTo('m.' + i); }); a.k = ''; }
    paintMap(); show(el, a?.top); if (a) a.top = 0;
  }
  // Ahead of the reader there are only titles, until they ask for more.
  const missing = m => { const at = place(m.b); return chapters(m.b).filter(c => (m.v.map.open || passed(m.b, c, at)) && !m.v.map.nodes[c.k]); };
  // What the map can say about the book as a whole. A sentence made with the chapters ahead in view is only shown with them.
  const overOf = m => m.over && (m.v.map.open || !m.over.open) ? m.over : null;
  function paintMap() {
    const {b, el, v} = M, {nodes, open: all} = v.map, l = chapters(b), at = place(b), cur = at && b.id === S.book ? chapterAt(b, at)?.k : '', todo = missing(M), read = l.filter(c => passed(b, c, at)).length, busy = making.has(M.k), over = overOf(M), more = todo.length || !over && !M.plain && Object.keys(nodes).length;
    const name = k => l.find(c => c.k === k)?.t || '', isRead = c => passed(b, c, at);
    const one = c => { const r = isRead(c), n = (r || all) && nodes[c.k]; return `<li class="mn${r ? '' : ' un'}${c.k === cur ? ' here' : ''}" data-k="${c.k}"><button data-a="guide" data-k="${c.k}"><b>${esc(c.t)}</b>${c.k === cur ? '<small>You are here</small>' : ''}${n ? `<p>${esc(n.i)}</p>${n.on.length ? `<small class="mon">Builds on ${n.on.map(k => `“${esc(name(k))}”`).join(' and ')}${n.how ? ': ' + esc(n.how) : ''}</small>` : ''}` : ''}</button></li>`; }, list = l => `<ol class="mns">${l.map(one).join('')}</ol>`;
    // The name of a part can already say too much, so a part nobody has started shows only which chapters it has.
    const part = (p, i) => { const from = p.list[0].n, to = p.list.at(-1).n, range = from === to ? `Chapter ${from}` : `Chapters ${from} to ${to}`, known = p.t && (all || p.list.some(c => isRead(c) || c.k === cur)), dots = `<span class="dots" aria-hidden="true">${p.list.length > 14 ? `<u style="--p:${p.list.filter(isRead).length / p.list.length * 100}%"></u>` : p.list.map(c => `<i class="${c.k === cur ? 'h' : isRead(c) ? 'r' : ''}"></i>`).join('')}</span>`;
      return fold('m.' + i, `<b>${known ? esc(p.t) : range}</b>`, (known && p.i && (all || p.list.some(isRead)) ? `<p class="say">${esc(p.i)}</p>` : '') + list(p.list), dots + (p.list.some(c => c.k === cur) ? 'You are here' : known ? range : '')); };
    const parts = partsOf(l, over);
    el.innerHTML = `<div class="gl"><p class="say">${esc(over?.glance || (read ? `You have read ${read} of the ${l.length} chapters.` : `This book has ${l.length} chapters. When you finish one, its main idea can go here.`))}</p></div>`
      + (parts ? `<ul class="pts bmap">${parts.map(part).join('')}</ul>` : `<div class="bmap">${list(l)}</div>`)
      + `<div class="actions">${busy ? wait('Finding the main ideas') : more && K.on ? `<button class="btn mfill" data-a="mapfill">${!over || todo.length === l.length ? 'Fill in the map' : `Add ${Math.min(todo.length, AT_ONCE)} ${todo.length === 1 ? 'chapter' : 'chapters'}`}</button>` : ''}`
      + (read < l.length ? `<button class="quiet wide" data-a="mapopen">${all ? 'Hide chapters ahead' : 'Reveal chapters ahead'}</button>${all ? '' : '<p class="muted gnote">This can give away what happens.</p>'}` : '') + '</div>';
    grow();
  }
  // The map may have been closed and opened again meanwhile, so the new ideas go into the one that is on screen and into what is saved.
  async function saveM(m, got = {}, over) {
    const at = M?.k === m.k ? M : m, now = saved('map', await db.get('ans', m.k))?.map; at.v = {qa: [], map: {open: at.v.map.open, nodes: {...now?.nodes, ...at.v.map.nodes, ...got}}}; if (over) at.over = over;
    if (books()[m.b.id]) { await putAns(m.k, at.v); if (over) await putAns(overKey(m.b.id), {qa: [], over}); }
  }
  async function fillMap() {
    const m = M, {b} = m, l = chapters(b), todo = missing(m).slice(0, AT_ONCE), each = Math.min(6000, Math.floor(60000 / Math.max(1, todo.length))), open = m.v.map.open; if (making.has(m.k)) return;
    const work = once(m.k, async () => {
      const list = []; for (const c of todo) { const g = (await stored(b.id, c))?.ch, sum = !c.o && c.end.s === c.s && c.end.o === b.lens[c.s] && b.sums?.[c.s]; list.push({number: c.n, title: c.t, text: (g ? [g.glance, g.rest, g.why, ...g.points.map(x => x.t)].filter(Boolean).join(' ') : sum || (await chapterText(c, s => section(b.id, s), each)).text).slice(0, each)}); }
      const at = place(b), known = l.filter(c => m.v.map.nodes[c.k] && (open || passed(b, c, at))).map(c => ({number: c.n, title: c.t, idea: m.v.map.nodes[c.k].i})); let over = null;
      const read = r => ({nodes: readMap(r, todo.map(c => c.k), l), over: readOver(r, l)}), got = await inLevels('bookmap', {title: b.t, author: b.a, desc: b.d, titles: l.map(c => c.t), chapters: list, known, answerLang: answerLang()}, {read, older: 'map', old: r => { m.plain = 1; return {nodes: readMap(r, todo.map(c => c.k), l)}; }});
      if (got.over) over = {...got.over, open: open ? 1 : 0}; if (!Object.keys(got.nodes).length && !over) throw new AiError('odd'); await saveM(m, got.nodes, over);
    });
    paintMap(); try { await work; } catch (e) { if (M?.k === m.k) toast(e.message); } if (M?.k === m.k && on(M.el)) { const y = $('#body').scrollTop; paintMap(); $('#body').scrollTop = y; }
  }

  // ---------- the contents guide ----------
  // What the contents list already knows about this book: the safe thesis, the parts over its real chapters, and which chapters are read. Nothing is written here.
  const pick = g => ({explain: [g.glance, g.rest].filter(Boolean).join(' '), example: g.points[0]?.d || g.points[0]?.q || ''});
  const contents = {
    async read(b) {
      const l = chapters(b), at = place(b), here = at && chapterAt(b, at);
      const read = new Set(l.filter(c => passed(b, c, at)).map(c => c.k)), cur = here?.k || null;
      const m = saved('map', await db.get('ans', mapKey(b.id)))?.map || {open: 0, nodes: {}};
      const o = saved('over', await db.get('ans', overKey(b.id)))?.over, open = !!m.open;
      // A sentence made with the chapters ahead in view is only shown with them.
      return {view: guideView(l.filter(c => c.i >= 0), o && (open || !o.open) ? o : null, m.nodes || {}, {read, cur, open}), read: [...read], cur, open, write: K.on};
    },
    // One chapter's explanation and example: from its saved guide, or written once on tap. The chapter prompts never spoil what comes later.
    async about(b, k) {
      const c = chapters(b).find(x => x.k === k); if (!c) throw new AiError('odd');
      const g = (await stored(b.id, c))?.ch;
      if (g) return pick(g);
      if (!K.on) return {locked: 1};
      return {...pick((await makeGuide(b, c, key(b.id, c))).ch), fresh: 1};
    },
    // The book's main idea: from its saved overview, or written once on tap from the titles alone. Nothing ahead is read for it.
    async thesis(b) {
      const k = overKey(b.id), l = chapters(b);
      const o = saved('over', await db.get('ans', k))?.over, open = saved('map', await db.get('ans', mapKey(b.id)))?.map?.open ? 1 : 0;
      if (o && (open || !o.open)) return {over: o};
      if (!K.on) return {locked: 1};
      const got = await inLevels('bookmap', {title: b.t, author: b.a, desc: b.d, titles: l.map(c => c.t), chapters: [], known: [], answerLang: answerLang()}, {read: r => ({over: readOver(r, l)}), older: 'map', old: () => ({over: null})});
      if (!got.over) throw new AiError('odd');
      const over = {...got.over, open: 0};
      if (books()[b.id]) await putAns(k, {qa: [], over});
      return {over};
    },
    shut: () => locked()
  };

  // ---------- one word through the book ----------
  const tooFew = n => n <= 3 ? `Only ${n} uses so far, so take this as a first impression.` : `From ${n} uses, up to where you are. Nothing ahead of you.`;
  async function term(a) {
    put('', `<h3>“${esc(a.w)}” so far</h3><div id="tm">${wait('Finding where it comes up')}</div>`); const el = $('#tm'), b = B(), at = place(b), held = S.sel ? quote() : '', l = lang(); if (!at) return closeSheet();
    try {
      const {n, list} = uses((await db.secsOf(b.id, at.s)).map(x => x.text), a.w, at, {exact: a.exact}); if (!on(el)) return;
      if (n < 2) { el.innerHTML = `<p class="say">${n ? `“${esc(a.w)}” comes up only once in what you have read. That is too little to say what the author means by it.` : `“${esc(a.w)}” doesn’t come up in what you have read so far.`}</p>${K.on ? '<button class="quiet wide" data-a="word">Explain it in this sentence</button>' : ''}`; grow(); return; }
      const w = a.exact ? bare(a.w) : bare(a.w).toLowerCase(), h = await hashOf(new TextEncoder().encode((a.exact ? '=' : '') + w).buffer), id = `${b.id}/word/${h}/${l}/`;
      // An answer from further on in the book would give things away, so only one from here or before is used. Those from before there were levels count too.
      const near = async (kind, id) => (await db.under('ans', id)).map(([k, v]) => { const [s, o] = k.split('.').map(Number); return {p: {s, o}, v: saved(kind, v)?.[kind]}; }).filter(x => x.v && before(x.p, at) <= 0).sort((x, y) => before(y.p, x.p))[0]?.v;
      let t = a.fresh ? null : await near('word', id); if (!t && !a.fresh) { const o = await near('term', `${b.id}/term/${h}/${l}/`); if (o) t = {...fromClaims(o.claims, l), w: o.w, n: o.n}; }
      if (!t) {
        if (!K.on) { el.innerHTML = locked(); grow(); return; } el.innerHTML = wait(`Reading ${n} uses`);
        const v = await inLevels('word', {title: b.t, author: b.a, term: a.w, passage: held, passages: list.map(x => x.text), answerLang: answerLang()}, {read: r => readProven(r, list, l), on: v => { if (on(el)) { el.innerHTML = levels('t', v, {busy: 1}); grow(); } }, older: 'term', old: r => fromClaims(readClaims(r, list), l)});
        if (!v) { if (on(el)) { el.innerHTML = '<p class="say">What you have read so far doesn’t show clearly what the author means by it.</p>'; grow(); } return; } t = {...v, w: a.w, n}; if (books()[b.id]) await putAns(`${id}${at.s}.${at.o}`, {qa: [], word: t}); a.fresh = 0;
      }
      const v = structuredClone(t); v.points = (await real(b.id, v.points)).filter(x => x.q); if (!on(el)) return; spots = [];
      el.innerHTML = levels('t', v, {link: x => link(x, b.id)}) + `<p class="muted gnote">${tooFew(t.n)}</p>${K.on && n > t.n ? `<button class="quiet wide" data-a="termagain">Look again, with ${n - t.n} more ${n - t.n === 1 ? 'use' : 'uses'}</button>` : ''}`; show(el, a.top); a.top = 0;
    } catch (e) { if (on(el)) { el.innerHTML = fail(e, 'redo'); again(() => term(a)); grow(); } }
  }

  // ---------- the whole library ----------
  let L = null;
  // Everything the reader has read and kept here. A book that is not finished stops at their place.
  async function shelf() {
    const all = []; for (const b of Object.values(books())) { const at = place(b); if (!at) continue; if (!b.away) all.push(...await paras(b, at)); for (const k of kept()) if (k.b === b.id && before({s: k.s, o: k.z}, at) <= 0) { const q = toks(wordsOf(k)); all.push({b: k.b, s: k.s, a: k.a, z: k.z, text: k.text, q, set: new Set(q), kept: 1}); } }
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
    put('', `<h3>Ask your library</h3><p class="muted">Only from what you have read and kept.</p><form class="askf" data-f="library"><input type="text" name="q" maxlength="400" enterkeyhint="send" autocomplete="off" aria-label="Your question" placeholder="What do my books say about…"><button class="send" aria-label="Ask">${I(IC.up)}</button></form><div id="lb" aria-live="polite"></div>`); if (L) return paintLibrary();
    const l = [...new Map(past.listed().filter(x => x.y === 'q' && x.from === 'lib').reverse().map(x => [x.q, x])).values()].reverse().slice(0, 3); if (l.length) $('#lb').innerHTML = `<p class="muted asked">Asked before</p>${l.map(x => row('libpast', esc(x.q), '', ` data-id="${x.id}"`)).join('')}`;
  }
  // The answers to the same question, the oldest first.
  const asked = q => past.listed().filter(x => x.y === 'q' && x.from === 'lib' && x.q === q).reverse();
  function paintLibrary() {
    const el = $('#lb'); if (!el || !L) return; const old = L.busy ? [] : asked(L.q), at0 = L.at ?? old.length - 1; if (old.length && L.v) L.v = old[Math.max(0, Math.min(at0, old.length - 1))].lv; const name = x => esc(books()[x.b]?.t || ''), at = x => `<button class="qsrc serif" data-a="libopen" data-n="${L.v.points.indexOf(x)}"><span>${esc(x.q)}</span><small>${name(x)}</small></button>`;
    el.innerHTML = `<div class="qa"><b>${esc(L.q)}</b>${L.err ? fail(L.err, 'libagain') : L.v ? levels('l', L.v, {link: at, busy: L.busy, beside: !L.busy && K.on ? '<button class="chip" data-a="libagain">Ask again</button>' : ''}) + past.verBar(old.length, at0, 'libver') : L.busy ? wait('Looking through your books') : `<p class="say">${esc(L.none)}</p>`}</div>`; grow();
  }
  async function askLibrary(q) {
    q = q.trim(); if (!q) return; const me = L = {q, busy: 1, v: null}, l = lang(); for (const x of state()) if (x[0] === 'l') shut(x); paintLibrary(); const none = 'Nothing you have read or kept so far answers this.';
    try {
      const all = await shelf(), words = [...new Set(toks(q))]; let hits = find(all, words); if (all.length && hits.length < 3 && words.length) { const {terms} = await call('terms', {passage: q, title: 'the reader’s library'}); const more = [...new Set([...words, ...(Array.isArray(terms) ? toks(terms.filter(t => typeof t === 'string').join(' ')) : [])])]; hits = find(all, more, hits); words.push(...more); }
      if (!hits.length) me.none = none;
      else { const list = hits.map(x => around(x, words)), old = r => { const c = readClaims(r, list).map(x => ({...x, b: list[x.n - 1].b})); return fromClaims(c, l); };
        me.v = await inLevels('shelf', {q, passages: list.map(x => ({book: books()[x.b]?.t || '', text: x.text})), answerLang: answerLang()}, {read: r => readProven(r, list, l), on: v => { me.v = v; if (L === me && S.kind === 'library') paintLibrary(); }, older: 'library', old}); if (!me.v) me.none = none; else await past.log({y: 'q', from: 'lib', q, lv: me.v}); }
    } catch (e) { me.v = null; me.err = {message: e.message, code: e.code}; } me.busy = 0; if (L === me && S.kind === 'library') paintLibrary();
  }
  async function openSource(x) {
    if (!books()[x.b]) return toast('This book isn’t on this device any more.'); const top = $('#body').scrollTop, from = S.view, was = state(), y = $('#lib').scrollTop;
    S.ret = {restore() { view(from === 'reader' ? 'lib' : from); $('#lib').scrollTop = y; hold(was); open('library', 'half'); setTimeout(() => { if (S.kind === 'library') $('#body').scrollTop = top; }, 180); }};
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
    promptChips, byKey, passed, contents,
    // On the page where a chapter begins there is a small button under the text. That is all: it never opens by itself.
    offer: b => { const c = K.on && !S.ret && !S.play && chapters(b).find(c => c.s === S.s && seen(pageOf(c.o))); return c ? `<button data-a="guide" data-k="${c.k}">About this chapter</button>` : ''; },
    bulb: (b, i) => { const c = chapters(b).find(x => x.i === i); return c ? `<button class="ic" data-a="guide" data-k="${c.k}" aria-label="About ${esc(c.t)}">${I(IC.explain)}</button>` : '<span class="ic"></span>'; },
    nextGuide: (b, s) => { const c = K.on && chapters(b).find(x => x.s > s); return c ? row('guide', 'What the next chapter is about', '', ` data-k="${c.k}"`) : ''; },
    askLibrary: () => K.on && Object.values(books()).some(b => b.pos) ? row('library', 'Ask your library') : '',
    repaint: () => { if (G) paintGuide(); }, picker: kindPicker, link, real, told, fresh() { spots = []; },
    // Some lines fetch what is behind them only when they are opened.
    opened(id) { if (id === 'g.digest') digest(); }, forget() { G = M = L = null; asking.clear(); half.clear(); },
    KINDS: {guide, map, term, library, prompts},
    A: {
      guide: b => open('guide', 'half', {k: b.dataset.k}), map: () => open('map', 'half', {k: S.kind === 'guide' ? S.arg.k : ''}), library: () => open('library', 'half'), mapfill: fillMap, digest,
      goguide(e) { const b = B(), c = chapters(b).find(x => x.k === e.dataset.k); stop(); jump({b: b.id, s: c.s, o: c.o}, false); },
      spot(e) { const x = spots[+e.dataset.n]; if (!x) return; stop(); S.arg = {...S.arg, fresh: 0, top: $('#body').scrollTop}; jump(x); },
      async mapopen() { const m = M; m.v.map.open = m.v.map.open ? 0 : 1; const y = $('#body').scrollTop; paintMap(); $('#body').scrollTop = y; await saveM(m); },
      termagain() { S.arg = {...S.arg, fresh: 1}; term(S.arg); }, libopen: e => openSource(L.v.points[+e.dataset.n]), libagain: () => askLibrary(L.q), libver(e) { const n = asked(L.q).length; L.at = (L.at ?? n - 1) + +e.dataset.n; paintLibrary(); }, libpast(e) { const x = past.listed().find(x => x.id === e.dataset.id); if (x) { L = {q: x.q, v: x.lv}; paintLibrary(); } }, guideagain: guideAgain,
      ownguide: e => { const p = byKey(e.dataset.k); if (p) ownGuide(p); }, ownagain: e => { const x = ownOf(G)[+e.dataset.n]; ownGuide({n: x.n, t: x.p}); },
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
