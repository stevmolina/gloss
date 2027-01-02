// Where everyone is while reading a shared book (docs/TOGETHER.md): faces by the title, on the slider, in Contents
// and beside the page, going to a person, and reading along with them.
import * as TOG from './together.js';

const NOW = 120000, NEAR = 600000, STALE = 900000, FINISHED = .98;
const OWN_PAGE = 'You’re on your own page again';

export const setup = X => {
  const {S, $, esc} = X;
  let follow = null; // reading along: {c, id, book, key, since, at}
  let moving = false; // the page is being turned for the reader
  let timer = 0, drawn = '';

  const reader = $('#reader');
  const layer = (cls, html = '') => {
    reader.insertAdjacentHTML('beforeend', `<div class="${cls}" hidden>${html}</div>`);
    return reader.lastElementChild;
  };
  const ring = layer('al-ring'), mark = layer('al-mark');
  const bar = layer('al-bar', '<span class="al-who"></span><p role="status"></p><button data-a="alStop">Stop</button>');

  // ---------- who and where ----------
  const circle = () => S.view === 'reader' && X.B() ? TOG.circleOf(S.book) : null;
  const mates = () => { const c = circle(); return c ? TOG.others(c) : []; };
  const placed = () => mates().filter(p => p.pos);
  const circleBy = id => TOG.T.circles.find(c => c.id === id);
  const member = (c, id) => TOG.others(circleBy(c)).find(p => p.id === id);
  const first = p => String(p?.name || p?.handle || '').trim().split(/\s+/)[0];
  const list = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`;
  const names = people => list(people.length > 3 ? [...people.slice(0, 2).map(first), `${people.length - 2} others`] : people.map(first));
  const isNow = pos => !!pos && Date.now() - pos.at < NOW;
  const percent = f => Math.round(f * 100);
  const tint = p => 't' + (p.tint | 0) % 6;

  // The chapter's name is held back when it starts further on than I have read.
  function where(b, p) {
    const pos = p.pos;
    if (!pos) return p.hidden ? 'Place hidden' : 'Not started';
    if (pos.f >= FINISHED) return 'Finished';
    const c = b.toc[X.chapIx(b, pos.s, pos.o)];
    if (!c) return `${percent(pos.f)}%`;
    const unseen = p.id !== TOG.T.me?.id && TOG.ahead(b, {by: p.id, s: c.s, a: c.o});
    return `${esc(unseen ? 'Further on' : c.t)}, ${percent(pos.f)}%`;
  }

  // Where things would sit on a line `width` px wide so that none covers another.
  function spread(els, width, gap) {
    const sorted = [...els].sort((a, b) => a.dataset.f - b.dataset.f), w = width || 300;
    const x = sorted.map(e => e.dataset.f * w);
    for (let i = 1; i < x.length; i++) x[i] = Math.max(x[i], x[i - 1] + gap);
    for (let i = x.length - 1; i >= 0; i--) x[i] = Math.max(0, Math.min(x[i], i === x.length - 1 ? w : x[i + 1] - gap));
    sorted.forEach((e, i) => e.style.left = x[i] / w * 100 + '%');
  }

  // Writes only what differs, so that pictures don't blink and nothing is read out twice.
  function fill(el, html) {
    if (el.dataset.html === html) return false;
    el.innerHTML = el.dataset.html = html;
    return true;
  }

  // ---------- the top bar ----------
  function paintTop() {
    const bm = $('#bm'), people = mates();
    if (!bm) return;
    let b = $('#top .al-top');
    if (!people.length) return b?.remove();
    if (!b) {
      bm.insertAdjacentHTML('beforebegin', '<button class="al-top" data-a="alOpen"></button>');
      b = bm.previousElementSibling;
    }
    fill(b, `<span class="fcs">${people.slice(0, 3).map(p => TOG.face(p)).join('')}</span>`);
    b.setAttribute('aria-label', `Reading with ${names(people)}`);
  }

  // ---------- the page slider ----------
  function paintSlider() {
    const scrub = $('#scrub'), people = placed();
    let dots = $('.al-dots', scrub);
    if (!people.length) return dots?.remove();
    if (!dots) {
      scrub.insertAdjacentHTML('beforeend', '<span class="al-dots" aria-hidden="true"></span>');
      dots = scrub.lastElementChild;
    }
    fill(dots, people.map(p => `<span class="al-dot ${tint(p)}" data-f="${p.pos.f}">${esc(Array.from(first(p))[0]?.toUpperCase())}</span>`).join(''));
    spread(dots.children, scrub.clientWidth, 13);
  }

  // ---------- someone on this page ----------
  const onPage = p => p.pos.s === S.s && Date.now() - p.pos.at < NEAR && X.seen(X.pageOf(p.pos.o));
  function paintMark() {
    const p = follow ? null : placed().filter(onPage).sort((a, b) => b.pos.at - a.pos.at)[0];
    mark.hidden = !p;
    if (!p) return;
    // With two pages open, the left one has its outer margin on the left.
    mark.classList.toggle('left', X.lastOn() > S.page && X.pageOf(p.pos.o) === S.page);
    fill(mark, TOG.face(p));
    mark.setAttribute('role', 'img');
    mark.setAttribute('aria-label', `${first(p)} is on this page`);
  }

  // ---------- Contents ----------
  const chapterFaces = i => placed().filter(p => X.chapIx(X.B(), p.pos.s, p.pos.o) === i);
  const chapterHtml = people => people.length ? TOG.faces(people, 2) + `<span class="al-sr">${esc(names(people))} ${people.length > 1 ? 'are' : 'is'} here</span>` : '';
  const chapter = i => circle() ? `<span class="al-at" data-al-ch="${i}">${chapterHtml(chapterFaces(i))}</span>` : '';
  function paintContents() {
    if (S.kind !== 'toc') return;
    for (const el of X.body.querySelectorAll('[data-al-ch]')) fill(el, chapterHtml(chapterFaces(+el.dataset.alCh)));
  }

  // ---------- the end of a chapter ----------
  function endLine() {
    const c = circle();
    if (!c) return '';
    const notes = [...TOG.T.notes.values()].filter(n => n.c === c.id && n.s === S.s && !n.gone);
    const people = TOG.others(c).filter(p => p.pos?.s > S.s || notes.some(n => n.by === p.id));
    if (!people.length) return '';
    const said = notes.filter(n => n.y !== 'line').length, root = TOG.roots(c.id, S.s)[0];
    const count = said ? `. ${said} comment${said > 1 ? 's' : ''} in this chapter` : '';
    const inner = `${TOG.faces(people)}<span>${esc(`${names(people)} ${people.length > 1 ? 'have' : 'has'} been here${count}`)}</span>`;
    return said && root ? `<button class="al-end" data-a="maOpen" data-id="${esc(root.id)}">${inner}${X.chev}</button>` : `<div class="al-end">${inner}</div>`;
  }
  const ending = () => circle() ? `<div id="alEnd">${endLine()}</div>` : '';
  function paintEnd() {
    const el = S.kind === 'end' && $('#alEnd', X.body);
    if (el && fill(el, endLine())) X.grow();
  }

  // ---------- the sheet: who is where ----------
  const myPlace = b => b.pos || {s: b.start || 0, o: 0};

  function line(b, c) {
    const ticks = [...new Set(b.toc.map(t => percent(X.frac(b, t))))].filter(x => x > 0 && x < 100);
    const pin = (p, f, cls = '') => `<span class="al-pin${cls}" data-f="${f}" style="left:${f * 100}%">${TOG.face(p)}</span>`;
    const pins = TOG.others(c).filter(p => p.pos).map(p => pin(p, p.pos.f)).join('') + pin(TOG.T.me, X.frac(b, myPlace(b)), ' me');
    return `<div class="al-line" aria-hidden="true"><div class="al-track"><i style="width:${X.frac(b, TOG.furthest(b)) * 100}%"></i>${ticks.map(x => `<u style="left:${x}%"></u>`).join('')}${pins}</div></div>`;
  }

  function myRow(b, c) {
    const me = c.members.find(m => m.id === TOG.T.me.id) || TOG.T.me;
    const here = {...me, pos: {...myPlace(b), f: X.frac(b, myPlace(b))}};
    return `<li class="al-row">${TOG.face(here)}<div><b>You</b><span>${where(b, here)}</span></div>
      <button class="al-show" data-a="alShow" data-key="show" aria-pressed="${!me.hidden}"><span>Show my place</span><i aria-hidden="true"></i></button></li>`;
  }

  function row(b, c, p) {
    const button = (a, label) => `<button class="quiet sm" data-a="${a}" data-c="${esc(c.id)}" data-id="${esc(p.id)}" data-key="${a}-${esc(p.id)}">${label}</button>`;
    const time = !p.pos ? '' : isNow(p.pos) ? '<small class="al-live">Reading now</small>' : `<small>${TOG.when(p.pos.at)}</small>`;
    const act = !p.pos ? '' : `<p class="al-act">${button('alGo', 'Go there')}${isNow(p.pos) ? button('alWith', 'Read along') : ''}</p>`;
    return `<li class="al-row">${TOG.face(p)}<div><b>${esc(p.name || p.handle)}</b><span>${where(b, p)}</span>${time}</div>${act}</li>`;
  }

  function listHtml() {
    const b = X.B(), c = circle();
    if (!c) return '<p class="say">This book isn’t shared any more.</p>';
    const others = TOG.others(c), asked = c.members.filter(m => m.state === 'asked');
    const waiting = p => `<li class="al-row">${TOG.face(p)}<div><b>${esc(p.name || p.handle)}</b><small>Hasn’t joined yet</small></div></li>`;
    return `<h3>Where everyone is</h3>${TOG.T.offline ? '<p class="muted al-off">You’re offline. These places may be old.</p>' : ''}
      ${line(b, c)}<ul class="al-list">${myRow(b, c)}${others.map(p => row(b, c, p)).join('')}${asked.map(waiting).join('')}</ul>
      ${others.length || asked.length ? '' : '<p class="muted">Nobody else is reading this with you yet.</p>'}`;
  }

  const fanLine = () => {
    const track = $('.al-track', X.body);
    if (track) spread(track.querySelectorAll('.al-pin'), track.clientWidth, 18);
  };
  addEventListener('resize', () => setTimeout(() => S.kind === 'along' && fanLine(), 200));

  function askHtml({c, id, along}) {
    const p = member(c, id), b = p && X.books()[circleBy(c).book];
    if (!p?.pos || !b) return '<p class="say">Their place isn’t shown any more.</p>';
    const gap = percent(p.pos.f) - percent(X.frac(b, TOG.furthest(b)));
    return `<div class="al-ask">${TOG.face(p)}<p class="say">${esc(first(p))} is ${gap > 0 ? gap + '%' : 'a little'} further on. Going there may show what you haven’t read.</p></div>
      <div class="actions"><button class="btn" data-a="alStay">Stay here</button><button class="quiet" data-a="alSure" data-c="${esc(c)}" data-id="${esc(id)}" data-along="${along ? 1 : ''}">Go anyway</button></div>`;
  }

  function sheetAlong(arg) {
    drawn = arg?.ask ? askHtml(arg.ask) : listHtml();
    X.put('', drawn);
    fanLine();
  }

  // Redraws in place: the scroll and the focused button stay where they are.
  function paintSheet() {
    if (S.kind !== 'along' || S.arg?.ask) return;
    const html = listHtml();
    if (html === drawn) return;
    const y = X.body.scrollTop, key = document.activeElement?.dataset?.key;
    X.body.innerHTML = drawn = html;
    fanLine();
    X.body.scrollTop = y;
    if (key) $(`[data-key="${CSS.escape(key)}"]`, X.body)?.focus({preventScroll: true});
    X.grow();
  }

  // ---------- going to a person ----------
  // From a screen other than the book, the way back leads to that screen.
  async function lookIn(book, pos) {
    const from = S.view, label = from === 'pals' ? 'Back to Friends' : from === 'kept' ? 'Back to Kept' : 'Back to the library';
    S.ret = {restore: () => X.view(from)};
    await X.openBook(book.id, null, {at: {s: pos.s, o: pos.o}, f() { $('#pill').textContent = label; }});
  }

  async function goTo(c, id, {along = false, sure = false} = {}) {
    const shared = circleBy(c), pos = member(c, id)?.pos;
    if (!shared || !pos) return X.toast('Their place isn’t shown any more.');
    const book = X.books()[shared.book] || await TOG.copy(shared);
    if (!book) return;
    if (!sure && TOG.ahead(book, {by: id, s: pos.s, a: pos.o})) return X.open('along', 'half', {ask: {c, id, along}, from: 1});
    stop();
    TOG.pick(c);
    X.closeSheet();
    moving = true;
    try {
      if (S.view === 'reader') await X.jump({b: book.id, s: pos.s, o: pos.o});
      else await lookIn(book, pos);
    } finally { moving = false; }
    if (along && S.book === book.id && S.ret) start(c, id, pos);
    paintPage();
  }

  // ---------- reading along ----------
  const keyOf = pos => `${pos.s}:${pos.o}`;
  const here = () => ({s: S.s, o: S.anchor});

  function start(c, id, pos) {
    follow = {c, id, book: S.book, key: keyOf(pos), since: Date.now(), at: here()};
    const p = member(c, id);
    $('.al-who', bar).innerHTML = TOG.face(p);
    $('p', bar).textContent = `Reading along with ${first(p)}`;
    ring.className = 'al-ring ' + tint(p);
    bar.hidden = ring.hidden = false;
    pace();
  }

  function stop(say) {
    if (!follow) return;
    follow = null;
    bar.hidden = ring.hidden = true;
    pace();
    if (say) X.toast(say);
  }

  // The look that reading along is made of has ended: by "Back", or by going somewhere else.
  const left = () => !S.ret || S.view !== 'reader' || S.book !== follow.book;

  // Any page that did not come from the person being followed is the reader's own turn.
  function turnedAway() {
    if (!follow || moving) return;
    if (left()) return stop();
    if (S.s !== follow.at.s || S.anchor !== follow.at.o) stop(OWN_PAGE);
  }

  async function catchUp() {
    if (!follow || moving) return;
    if (left()) return stop();
    const p = member(follow.c, follow.id);
    if (!p || p.hidden) return stop(p ? `${first(p)} hid their place` : 'Reading along has ended');
    if (Date.now() - follow.since > STALE) return stop('Reading along ended after a long pause');
    const pos = p.pos;
    // A sheet or a marked sentence means the reader is busy, so the page waits.
    if (!pos || keyOf(pos) === follow.key || S.kind || S.sel) return;
    follow.key = keyOf(pos);
    follow.since = Date.now();
    await turnTo(pos);
  }

  async function turnTo(pos) {
    moving = true;
    try {
      if (pos.s !== S.s) await X.jump({b: S.book, s: pos.s, o: pos.o});
      else if (!X.seen(X.pageOf(pos.o))) X.go(X.pageOf(pos.o), true, pos.o);
    } finally { moving = false; }
    if (follow) follow.at = here();
  }

  // ---------- keeping it all current ----------
  function paintPage() {
    turnedAway();
    paintTop();
    paintSlider();
    paintMark();
  }
  const pace = () => TOG.pace(follow ? 'live' : circle() ? 'fast' : 'slow');
  TOG.listen(() => {
    if (S.view !== 'reader') return;
    pace();
    catchUp();
    paintPage();
    paintSheet();
    paintContents();
    paintEnd();
  });
  // "Reading now" and the face beside the page grow old by themselves.
  function tick() {
    catchUp();
    if (document.hidden) return;
    paintMark();
    paintSheet();
  }

  function moved() {
    const b = X.B();
    // A look at somebody else's page is never my place.
    if (S.view !== 'reader' || !b || S.ret) return;
    // A newer place from my other device: this page was not turned.
    if (S.far && S.at?.b === b.id && S.at.s === S.s && S.at.o === S.anchor) return;
    const pos = here(), last = X.lastOn();
    const end = last < S.pages - 1 ? X.firstOn(last + 1) - 1 : X.text().length - 1;
    TOG.moved(b, pos, X.frac(b, pos), end);
  }

  function show(on) {
    const c = circle();
    if (!c) return;
    TOG.queue({do: 'hide', c: c.id, on: !on});
    if (on) moved(); // or they would see nothing until the next page turn
  }

  return {
    KINDS: {along: sheetAlong},
    A: {
      alOpen: () => X.open('along', 'half'),
      alGo: b => goTo(b.dataset.c, b.dataset.id),
      alWith: b => goTo(b.dataset.c, b.dataset.id, {along: true}),
      alSure: b => goTo(b.dataset.c, b.dataset.id, {along: !!b.dataset.along, sure: true}),
      alStay: () => X.closeSheet(),
      alStop: () => stop(OWN_PAGE),
      alShow: b => show(b.getAttribute('aria-pressed') !== 'true')
    },
    FORMS: {}, CH: {}, EXP: [],
    NAMES: {along: 'Where everyone is'},
    place: paintPage,
    moved,
    chapter,
    ending,
    opened() {
      pace();
      clearInterval(timer);
      timer = setInterval(tick, 1000);
    },
    left() {
      stop();
      clearInterval(timer);
      TOG.pace('slow');
    }
  };
};
