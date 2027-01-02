import {thoughts} from './thread.js';
// Finding things inside the open book: the Contents sheet with its search, highlights and bookmarks, and the way back after a jump.
// The matching below can be tested without a browser. Everything else is handed in by setup().

// ---------- matching: ignore case, accents, the shape of quotes and the kind of space ----------
// Accents and vowel points only. Other combining marks (in Hindi or Japanese, say) change the word, so they stay.
const MARK = /[\u0300-\u036f\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u064b-\u065f\u0670\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]/;
const MARKS = new RegExp(MARK, 'g'), folded = new Map();
function one(ch) {
  if (/\s/.test(ch)) return ' ';
  if (/[‘’‚‛′`´ʼ]/.test(ch)) return '\'';
  if (/[“”„‟″«»]/.test(ch)) return '"';
  if (/[‐‑]/.test(ch)) return '-';
  if (/[\u00ad\u200b-\u200d\u2060\ufeff]/.test(ch)) return '';
  return ch.normalize('NFKD').toLowerCase().normalize('NFKD').replace(MARKS, '').replace(/ß/g, 'ss').replace(/ς/g, 'σ');
}
// `t` is what is searched. For each of its characters, `at` and `end` say which part of the original it came from.
export function fold(text) {
  let t = '', space = false; const at = [], end = [];
  for (let i = 0; i < text.length;) {
    const code = text.codePointAt(i), n = code > 0xffff ? 2 : 1;
    let f = folded.get(code);
    if (f === undefined) folded.set(code, f = one(String.fromCodePoint(code)));
    if (!(f === ' ' && space)) {
      for (let k = 0; k < f.length; k++) { at.push(i); end.push(i + n); }
      if (f) { t += f; space = f.endsWith(' '); }
    }
    i += n;
  }
  return {t, at: Int32Array.from(at), end: Int32Array.from(end)};
}
export const needleOf = q => fold(q).t.trim();
// Every place where `needle` (from needleOf) is, as offsets in the original text.
export function matches(text, needle, f = fold(text)) {
  const o = [];
  if (!needle) return o;
  for (let i = f.t.indexOf(needle); i >= 0; i = f.t.indexOf(needle, i + needle.length)) {
    const a = f.at[i]; let z = f.end[i + needle.length - 1];
    while (z < text.length && MARK.test(text[z])) z++; // An accent written after its letter belongs to it.
    if (!o.length || a >= o.at(-1)[1]) o.push([a, z]);
  }
  return o;
}
// One line around a match. Nothing from `upTo` on is shown after it.
export function around(text, a, z, upTo = text.length) {
  const tidy = s => s.replace(/\s+/g, ' ').replace(/^[\udc00-\udfff]|[\ud800-\udbff]$/g, '');
  let before = tidy(text.slice(Math.max(0, a - 60), a));
  if (before.length > 24 || a > 60) before = '…' + before.slice(-24).replace(/^\S*\s/, '');
  const stop = Math.max(z, Math.min(upTo, z + 90, text.length));
  let after = tidy(text.slice(z, stop));
  if (stop < text.length && stop < upTo && /\S/.test(text[stop])) after = after.replace(/\s\S*$/, '');
  return {before, hit: tidy(text.slice(a, z)), after};
}

const ROWS = 60, TURNS = 3, TABS = [
  ['ch', 'Guide', 'M4 6h16M4 12h16M4 18h10'], ['hl', 'Highlights', 'M4 20h16M7 15l9-9 3 3-9 9H7z'],
  ['bm', 'Bookmarks', 'M7 4h10v16l-5-4-5 4z'], ['st', 'Study', 'M3 9l9-4 9 4-9 4zM7 11v5c3 2 7 2 10 0v-5']
];
const TOOLS = [['recapnow', 'Catch me up', 'What you’ve read so far'], ['study', 'Quiz', 'Questions and flashcards'], ['overview', 'Overview', 'This chapter or the book in short'], ['map', 'Map', 'How the chapters connect'], ['places', 'Places', 'A map of where it happens']];

export function setup({S, $, chev, esc, db, open, put, grow, closeSheet, toast, jump, stop, light, dark, B, books, kept, place, frac, chapIx, bulb, seen, pageOf, guide, mates}) {
  const sheet = $('#sheet'), head = $('#head', sheet), body = $('#body', sheet);
  let F = null, token = 0, timer = 0;
  const fresh = id => ({book: id, tab: 'ch', q: '', res: null, shown: ROWS, open: new Set(), top: 0, cache: new Map(), part: 1, picked: false, ach: null, g: null, gerr: false, details: {}, greq: 0});
  const searching = () => [...F.q.trim()].length >= 2;
  const pct = (b, p) => Math.round(frac(b, p) * 100);
  const say = t => `<p class="muted fnone">${t}</p>`;

  // ---------- the sheet ----------
  function toc() {
    const b = B();
    if (F?.book !== b.id) F = fresh(b.id);
    else Object.assign(F, {g:null, gerr:false, details:{}, ach:null, picked:false});
    // The tools lead somewhere else, so the next opening starts at the guide again.
    if (F.tab === 'st') F.tab = 'ch';
    const top = F.top;
    put(`<div class="fhead"><div class="guideTop"><h3>${esc(b.t)}</h3><button data-a="gsearch" aria-label="Search book" aria-expanded="${!!F.q}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg></button></div>
      <form class="askf fsearch${F.q ? ' has' : ''}" data-f="find" role="search"><input type="text" name="q" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" maxlength="120" aria-label="Search this book" placeholder="Search this book" value="${esc(F.q)}"><button type="button" class="fx" data-a="fclear" aria-label="Clear search"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></form></div>`, `<div id="fbody"></div><div class="fbar" role="group" aria-label="In this book">${TABS.map(([k, n, d]) => `<button data-a="ftab" data-k="${k}" aria-pressed="${F.tab === k}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg><span>${n}</span></button>`).join('')}</div>`);
    paint();
    if (searching() && F.res?.q !== F.q) search();
    // Back where the list was for a search. Without one, the chapter being read is in view.
    setTimeout(() => {
      if (S.kind !== 'toc') return;
      if (searching()) { body.scrollTop = top; return; }
      // The book map leads. Opening Contents stays on the thesis instead of jumping to the chapter list.
      if ($('[data-atlas]', body)) { body.scrollTop = 0; return; }
      const e = $('.li.sel', body);
      if (!e) return;
      // Measured on screen: while the list fades in, offsetTop counts from the list and not from the sheet.
      const y = e.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
      // The sheet may still be growing or shrinking here, so go by how much of it is going to show.
      const room = S.vis - body.offsetTop;
      body.scrollTop = y + e.offsetHeight <= room ? 0 : Math.max(0, y - Math.round(room * .35));
    }, 60);
  }
  function paint() {
    const el = $('#fbody', body), bar = $('.fbar', body);
    if (!el || !bar || S.kind !== 'toc') return;
    bar.hidden = searching();
    // A search that is still running leaves the list as it is.
    if (searching()) { if (F.res) el.innerHTML = results(); return; }
    el.innerHTML = {ch: chapterList, hl: highlightList, bm: bookmarkList, st: toolList}[F.tab](B());
  }
  function chapterRows(b, cur) {
    return b.toc.map((c, i) => `<div class="lig"><button class="li${i === cur ? ' sel' : ''}" data-a="chap" data-n="${i}" style="padding-left:${Math.min(+c.d || 0, 3) * 16}px"><span><b>${esc(c.t)}</b>${i === cur ? '<small>You are here</small>' : ''}</span>${mates(i)}<i>${pct(b, c)}%</i></button>${bulb(b, i)}</div>`).join('') || say('This book has no list of chapters.');
  }
  const toolList = () => TOOLS.map(([a, n, d]) => `<button class="li ftool" data-a="${a}"><span><b>${n}</b><small>${d}</small></span>${chev}</button>`).join('');
  function chapterList(b) {
    const cur = chapIx(b, S.s, S.anchor);
    if (!b.toc?.length) return say('This book has no list of chapters.');
    // Without a guide, the plain list of chapters still gets the reader around.
    if (F.gerr || F.g?.view.flat?.length === 0) return chapterRows(b, cur);
    if (!F.g) loadGuide(b);
    return guideHtml(b);
  }
  // The study guide: a short thesis when one is saved, the parts of the book as a strip, and every title of the open part over the full width. Tapping a title reveals its explanation, example and reading link.
  function guideHtml(b) {
    if (!F.g) return `<section class="atlas" data-atlas><p class="athe muted">Getting the guide…</p></section>`;
    const v = F.g.view, thesis = v.thesis ? `<p class="athe" data-atlas-thesis>${esc(v.thesis)}</p>` : '', rows = l => l.map(r => rowHtml(b, r)).join('');
    if (!v.parts) return `<section class="atlas" data-atlas>${thesis}${rows(v.flat)}</section>`;
    const p = v.parts.find(p => p.n === F.part) || v.parts[0];
    const strip = v.parts.map(q => `<button type="button" class="astop${q.here ? ' here' : ''}" data-a="apart" data-part="${q.n}" aria-pressed="${q === p}" aria-label="Part ${q.n} of ${v.parts.length}, ${esc(q.label)}${q.here ? ', you are here' : ''}"><span class="adot" aria-hidden="true">${q.n}</span></button>`).join('');
    return `<section class="atlas" data-atlas>${thesis}<div class="apath" role="group" aria-label="Parts of the book, from start to end">${strip}</div><div class="aopen" data-atlas-point data-part="${p.n}"><p class="akind">${esc(p.label)}</p>${p.span ? `<p class="aspan">${esc(p.span)}</p>` : ''}${rows(p.rows)}</div></section>`;
  }
  function rowHtml(b, r) {
    const open = F.ach === r.i, here = r.k === F.g.cur;
    return `<div class="ach" data-atlas-row><button type="button" data-a="achap" data-n="${r.i}" aria-expanded="${open}"><span><b>${esc(r.t)}</b>${here ? '<small class="here">You are here</small>' : ''}</span>${mates(r.i)}<i class="amark" aria-hidden="true"></i></button>${open ? detailHtml(b, r) : ''}</div>`;
  }
  function detailHtml(b, r) {
    const d = F.details[r.k], read = `<button type="button" class="aread" data-a="aread" data-n="${r.i}" data-atlas-read aria-label="Read ${esc(r.t)}">Read ↗</button>`;
    if (d?.explain) return `<div class="adet" data-atlas-detail><p data-atlas-explain>${esc(d.explain)}</p>${d.example ? `<p class="aex"><i>Example</i><span data-atlas-example>${esc(d.example)}</span></p>` : ''}${read}</div>`;
    if (!d) ensureAbout(b, r);
    const now = F.details[r.k], idea = now?.idea || r.idea;
    if (!idea && (now?.locked || (now?.error && !now.busy))) return `<div class="adet" data-atlas-detail>${now.locked ? guide.shut() : `<p class="muted">${esc(now.error || 'That didn’t work.')}</p>`}${read}</div>`;
    return `<div class="adet" data-atlas-detail>${idea ? `<p data-atlas-explain>${esc(idea)}</p>` : ''}${now?.error ? `<p class="muted">${esc(now.error)}</p>` : ''}${now?.busy || !now ? `<p class="muted">${idea ? 'Saying more…' : 'Writing the guide…'}</p>` : ''}${read}</div>`;
  }
  // What is already known arrives without a tap. A book or part change on the way drops the answer.
  function loadGuide(b) {
    const f = F, n = ++f.greq;
    guide.read(b).then(g => {
      if (F !== f || n !== f.greq) return;
      if (!g.view.parts?.some(p => p.n === f.part)) f.part = 1;
      f.g = g; f.gerr = false;
      if (!f.picked && g.cur) { const p = (g.view.parts || []).find(p => p.rows.some(r => r.k === g.cur)); if (p) f.part = p.n; }
      if (n !== f.greq || S.kind !== 'toc') return;
      repaint(); grow();
    }, () => {
      if (F !== f || f.book !== b.id) return;
      f.gerr = true; if (S.kind === 'toc') { repaint(); grow(); }
    });
  }
  // One chapter's explanation, written once on tap when nothing saved says it. The call never spoils what comes later.
  function ensureAbout(b, r) {
    const f = F, had = f?.details[r.k];
    if (!f || had?.busy || had?.explain) return;
    f.details[r.k] = {...had, busy: 1, locked: 0, error: ''};
    guide.about(b, r.k).then(d => {
      if (F !== f || f.book !== b.id) return;
      f.details[r.k] = {...f.details[r.k], ...d, busy: 0};
      if (S.kind === 'toc' && F.ach === r.i) { repaint(); grow(); }
    }, e => {
      if (F !== f || f.book !== b.id) return;
      f.details[r.k] = {...f.details[r.k], busy: 0, error: e?.message || 'That didn’t work.'};
      if (S.kind === 'toc' && F.ach === r.i) { repaint(); grow(); }
    });
  }
  const inOrder = (a, b) => a.s - b.s || a.o - b.o;
  function highlightList(b) {
    const l = kept().filter(k => k.b === b.id && Number.isInteger(k.s) && Number.isInteger(k.a) && k.z > k.a).sort((x, y) => x.s - y.s || x.a - y.a);
    return l.map(k => `<button class="li fh" data-a="fhl" data-id="${esc(k.id)}"><span><span class="fq serif">${esc(k.text)}</span><small>${esc(b.toc[chapIx(b, k.s, k.a)]?.t || k.ch || '')}</small>${thoughts(k)[0] ? `<small class="fnote">${esc(thoughts(k)[0].txt)}</small>` : ''}</span><i>${pct(b, {s: k.s, o: k.a})}%</i></button>`).join('')
      || say('Nothing highlighted in this book yet.');
  }
  function bookmarkList(b) {
    const l = (b.marks || []).map((m, i) => ({...m, i})).filter(m => Number.isInteger(m.s) && Number.isInteger(m.o)).sort(inOrder);
    return l.map(m => `<button class="li" data-a="bmark" data-n="${m.i}"><span><b>${esc(b.toc[chapIx(b, m.s, m.o)]?.t || 'Bookmark')}</b><small class="serif">${esc(m.t)}…</small></span><i>${pct(b, m)}%</i></button>`).join('')
      || say('No bookmarks in this book yet.');
  }

  // ---------- search ----------
  async function search() {
    clearTimeout(timer);
    const run = ++token, f = F, b = B();
    if (!f || f.book !== b?.id) return;
    if (!searching()) { f.res = null; paint(); return; }
    const q = f.q, needle = needleOf(q), hits = [];
    let missing = 0, t = performance.now();
    for (let s = 0; s < b.lens.length; s++) {
      let c = f.cache.get(s);
      if (!c) {
        const sec = await db.sec(b.id, s);
        if (run !== token) return;
        if (!sec) { missing++; continue; }
        f.cache.set(s, c = {text: sec.text, f: fold(sec.text)});
      }
      for (const [a, z] of matches(c.text, needle, c.f)) hits.push({s, a, z});
      // The page stays awake while a long book is gone through.
      if (performance.now() - t > 12) {
        await new Promise(r => setTimeout(r));
        if (run !== token) return;
        t = performance.now();
      }
    }
    const again = f.res?.q === q;
    f.res = {q, hits, missing, all: missing === b.lens.length};
    if (!again) { f.shown = ROWS; f.open = new Set(); }
    paint();
    if (!again && S.kind === 'toc') body.scrollTop = 0;
  }
  function results() {
    const {hits, missing, all} = F.res, b = B(), at = place(b);
    if (all) return say('The text of this book isn’t on this device, so it can’t be searched.');
    const gap = missing ? say('Part of this book isn’t on this device, so it wasn’t searched.') : '';
    if (!hits.length) return `<p class="muted fcount" role="status">Nothing found.</p>${gap}`;
    // A match that reaches past the reader’s place counts as further on.
    const ahead = h => !!at && (h.s > at.s || h.s === at.s && h.z > at.o);
    const order = [...hits.keys()].sort((i, j) => ahead(hits[i]) - ahead(hits[j]) || i - j);
    let html = `<p class="muted fcount" role="status">${hits.length} found</p>${gap}`, part = false, chapter = null;
    for (const i of order.slice(0, F.shown)) {
      const h = hits[i], far = ahead(h), c = chapIx(b, h.s, h.a), shown = !far || F.open.has(`${h.s}:${h.a}`);
      if (far && !part) { part = true; chapter = null; html += '<h4 class="ffar">Further on in the book</h4>'; }
      if (c !== chapter) { chapter = c; html += `<p class="fch">${esc(b.toc[c]?.t || 'Start of the book')}</p>`; }
      let line = '<span class="fhid">Hidden. Tap to show it</span>';
      // The words of a hidden match are not put on the page at all, not even out of sight.
      if (shown) {
        const x = around(F.cache.get(h.s).text, h.a, h.z, !far && at && h.s === at.s ? at.o : undefined);
        line = `<span class="fline serif">${esc(x.before)}<mark>${esc(x.hit)}</mark>${esc(x.after)}</span>`;
      }
      html += `<button class="li fr" data-a="fgo" data-n="${i}">${line}<i>${pct(b, {s: h.s, o: h.a})}%</i></button>`;
    }
    if (order.length > F.shown) html += '<button class="quiet wide" data-a="fmore">Show more</button>';
    return html;
  }

  head.addEventListener('input', e => {
    if (!e.target.closest('.fsearch') || !F) return;
    F.q = e.target.value;
    token++;
    clearTimeout(timer);
    // Below two letters the lists come back at once.
    if (!searching()) { F.res = null; paint(); } else timer = setTimeout(search, 180);
  });
  body.addEventListener('scroll', () => { if (S.kind === 'toc' && F) F.top = body.scrollTop; }, {passive: true});
  const repaint = () => { const y = body.scrollTop; paint(); body.scrollTop = y; };

  // ---------- going there ----------
  // A book whose text has left this device says so, and the page does not move.
  async function there(s) {
    const b = B();
    if (b.away || await db.sec(b.id, s)) return true;
    toast('The text of this book isn’t on this device, so that page can’t be opened.');
    return false;
  }
  // From the list of chapters or bookmarks: the reader’s place moves, so reading on from there counts.
  async function moveTo(s, o) {
    if (!await there(s)) return false;
    stop();
    await jump({b: S.book, s, o}, false);
    return true;
  }

  // ---------- the way back ----------
  const pill = document.createElement('button');
  pill.id = 'was'; pill.dataset.a = 'was'; pill.hidden = true; pill.textContent = 'Back to where you were';
  $('#reader').append(pill);
  const show = () => { pill.hidden = !(S.from && S.from.book === S.book && !S.ret); };
  const drop = () => { S.from = null; show(); };
  // Asked before a jump: the reader’s place as it is now.
  const origin = () => { const b = B(); return b && {book: b.id, ...(b.pos || {s: S.s, o: S.anchor})}; };
  // Told after it. A second jump keeps the first place, and there is nothing to offer while that place is on screen.
  function went(from) {
    if (!from || from.book !== S.book) return drop();
    const first = S.from?.book === S.book ? S.from : {book: from.book, s: from.s, o: from.o};
    S.from = {...first, n: 0};
    if (first.s === S.s && seen(pageOf(first.o))) return drop();
    show();
  }
  const turn = () => { if (S.from && !S.ret && ++S.from.n >= TURNS) drop(); };

  return {
    show, origin, went, turn, to: moveTo,
    // The book is closed, gone, or belongs to another account.
    forget() { token++; clearTimeout(timer); F = null; drop(); },
    KINDS: {toc},
    FORMS: {find(f) { f.elements.q.blur(); if (F && F.res?.q !== F.q) search(); }},
    A: {
      gsearch(e) {
        const show = e.getAttribute('aria-expanded') !== 'true';
        e.setAttribute('aria-expanded', String(show));
        if (show) head.querySelector('input').focus();
        else { token++; clearTimeout(timer); F.res = null; head.querySelector('input').parentNode.classList.remove('has'); F.q = ''; head.querySelector('input').value = ''; paint(); }
        grow(); // The header is another height now, and the list ends where the sheet does.
      },
      ftab(e) {
        F.tab = e.dataset.k;
        for (const t of body.querySelectorAll('[data-a=ftab]')) t.setAttribute('aria-pressed', t === e);
        paint(); body.scrollTop = 0; grow();
      },
      fclear() { const i = $('.fsearch input', head); i.value = F.q = ''; i.parentNode.classList.remove('has'); F.res = null; token++; clearTimeout(timer); paint(); i.focus(); },
      fmore() { F.shown += ROWS; repaint(); },
      async fgo(e) {
        document.activeElement?.blur?.();
        const h = F.res?.hits[+e.dataset.n], b = B(), at = place(b);
        if (!h) return;
        const key = `${h.s}:${h.a}`;
        // The first tap on a hidden match only shows it.
        if (at && (h.s > at.s || h.s === at.s && h.z > at.o) && !F.open.has(key)) { F.open.add(key); repaint(); return; }
        if (!await there(h.s)) return;
        stop();
        // Already on the page: light it, and there is nowhere to come back from.
        if (h.s === S.s && seen(pageOf(h.a))) { closeSheet(); light(h.a, h.z); setTimeout(() => S.kind || dark(), 2600); return; }
        await jump({b: b.id, s: h.s, o: h.a, z: h.z});
      },
      chap(e) { const c = B().toc[+e.dataset.n]; return moveTo(c.s, c.o); },
      apart(e) {
        F.part = +e.dataset.part; F.picked = true; F.ach = null;
        paint(); body.scrollTop = 0; grow();
      },
      achap(e) {
        const n = +e.dataset.n;
        if (F.ach === n) { F.ach = null; repaint(); grow(); return; }
        const row = F.g.view.flat || F.g.view.parts.find(p => p.n === F.part)?.rows;
        const key = row?.find(r => r.i === n)?.k;
        if (F.details[key]?.error || F.details[key]?.locked) delete F.details[key];
        F.ach = n; repaint(); grow();
        requestAnimationFrame(() => {
          const row = body.querySelector('[data-atlas-row]:has([data-atlas-detail])');
          row?.scrollIntoView({block: 'nearest'});
        });
      },
      aread(e) { const c = B().toc[+e.dataset.n]; return c && moveTo(c.s, c.o); },
      bmark(e) { const m = B().marks[+e.dataset.n]; return moveTo(m.s, m.o); },
      async fhl(e) {
        const k = kept().find(x => x.id === e.dataset.id && x.b === S.book);
        if (!k || !await moveTo(k.s, k.a)) return;
        light(k.a, k.z); S.tapw = null; S.lens = null; open('pass', 'compact');
      },
      async was() {
        const f = S.from;
        if (!f || !books()[f.book] || !await there(f.s)) return drop();
        stop();
        await jump({b: f.book, s: f.s, o: f.o}, false);
        drop();
      }
    }
  };
}
