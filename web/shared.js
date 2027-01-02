// Reading together, the shared books (docs/TOGETHER.md): the Friends tab, sharing a book, one shared book,
// invitations, activity and invite links. The state is in together.js; profiles and adding friends are in people.js.
import * as TOG from './together.js';
import {api, server, Who} from './where.js';
import {hashOf} from './epub.js';

const T = TOG.T, CODE = /^[\w-]{16,64}$/, SEEN_AFTER = 1500, DONE = .98;

// ---------- invite links ----------
// The code waits on the device until it was used. `later` means: read without an account for now.
const box = {
  get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } },
  set(k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} }
};
let preview = null; // {by, book} for a stored code, or {expired: true}
let joinNow = async () => false, redraw = () => {};

const codeIn = text => {
  const s = String(text || '').trim(), found = s.match(/[?&](?:join|invite)=([\w-]+)/)?.[1] || s;
  return CODE.test(found) ? found : '';
};
const forgetCode = () => { box.set('join', ''); box.set('joinLater', ''); };

// A link or a code that was pasted in the app, where links don't open it.
export const join = textOrCode => joinNow(codeIn(textOrCode));

// The sentence on the welcome screen. Plain text: me.js escapes it.
export function joinLine() {
  if (!box.get('join') || box.get('joinLater') || !preview) return '';
  if (preview.expired) return TOG.SAY.expired;
  const {by, book} = preview;
  return book ? `${by.name} invited you to read ${book.t}` : `${by.name} invited you to Gloss`;
}
export const joinLater = () => box.set('joinLater', box.get('join') ? '1' : '');

async function look(code) {
  try {
    const r = await api('/api/invite/' + encodeURIComponent(code), {cache: 'no-store'});
    if (r.ok) preview = await r.json();
    else if (r.status === 404) preview = {expired: true};
    redraw();
  } catch {} // no connection: the welcome screen just says nothing about it
}

// ---------- words ----------
const first = p => String(p?.name || p?.handle || 'Someone').trim().split(/\s+/)[0];
const list = names => names.length < 2 ? names[0] || ''
  : names.length > 3 ? `${names[0]}, ${names[1]} and ${names.length - 2} others`
  : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const percent = f => Math.round((f || 0) * 100);
const after = (a, b) => a.s > b.s || a.s === b.s && a.o > b.o;
// "IV." and "4" are chapters; anything else is already a name.
const chapterName = t => { const n = String(t).match(/^(?:chapter\s+)?([ivxlc]+|\d+)(?:\.|:|\s|$)/i); return n ? `Chapter ${n[1].toUpperCase()}` : t; };

export function setup(X) {
  const {S, $, $$, I, chev, esc, put, open, grow, toast} = X;
  const icon = d => I(d, ' class="shico"');
  const ICON = {
    lock: 'M7.500 11V8a4.500 4.500 0 019 0v3|M5.500 11h13v9h-13z', check: 'M5 12.500l4.500 4.500L19 7.500',
    add: 'M10 12a4 4 0 100-8 4 4 0 000 8z|M3 20c.8-3.6 3.6-5.500 7-5.500s6.200 1.900 7 5.500|M19 7v6|M16 10h6',
    link: 'M10 14a4 4 0 005.700 0l3-3a4 4 0 00-5.700-5.700l-1 1|M14 10a4 4 0 00-5.700 0l-3 3a4 4 0 005.700 5.700l1-1',
    person: 'M12 12a4 4 0 100-8 4 4 0 000 8z|M5 20c1-4 4-5.500 7-5.500s6 1.500 7 5.500',
    write: 'M4 5h16v11H11l-5 4v-4H4z', pin: 'M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11z|M12 12.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z'
  };

  // ---------- who and what ----------
  const me = () => T.me?.id;
  const circle = id => T.circles.find(c => c.id === id);
  const mine = c => c?.members.find(m => m.id === me());
  const local = c => X.books()[c.book];
  // What `ahead` and `furthest` need, also for a book that isn't on this device: nothing of it counts as read.
  const stub = c => local(c) || {id: c.book, lens: []};
  const owner = c => c.members.find(m => m.id === c.by) || TOG.person(c.by);
  const invites = () => T.circles.filter(c => mine(c)?.state === 'asked');
  const joinedBooks = () => [...new Set(T.circles.filter(c => mine(c)?.state === 'in').map(c => c.book))].map(b => TOG.circleOf(b)).filter(Boolean);
  const people = () => X.people?.();
  const openPeople = (kind, arg) => { if (people()?.KINDS?.[kind]) open(kind, 'half', arg); };
  const coverOf = (c, style) => X.cover(local(c) || {id: c.book, t: c.t, a: c.a || ''}, style);

  // My place: what the server has for me, or this device when it is further.
  function myPlace(c) {
    const pos = mine(c)?.pos, b = local(c), here = b?.pos ? X.frac(b) : 0;
    return Math.max(pos?.f || 0, here);
  }

  // The chapter a place is in, but never the name of one that starts past what I have read.
  function chapterAt(c, pos) {
    const b = local(c), start = b?.toc?.findLast(t => t.s < pos.s || t.s === pos.s && t.o <= pos.o + 2);
    if (!start) return '';
    return after(start, TOG.furthest(b)) ? 'Further on' : chapterName(start.t);
  }

  function placeWords(c, m) {
    const own = m.id === me();
    if (m.state === 'asked') return 'Invited';
    if (m.hidden) return own ? 'Your place is hidden' : 'Place hidden';
    const f = own ? myPlace(c) : m.pos?.f;
    if (!f && !m.pos) return 'Not started';
    if (f >= DONE) return 'Finished';
    const chapter = m.pos ? chapterAt(c, m.pos) : '';
    return chapter ? `${chapter}, ${percent(f)}%` : `${percent(f)}%`;
  }

  // One short sentence about where the others are, from my point of view.
  function standing(c) {
    const others = TOG.others(c), seen = others.filter(m => m.pos), asked = c.members.filter(m => m.state === 'asked');
    if (!others.length) return asked.length ? `Waiting for ${list(asked.map(first))}` : 'Only you, for now';
    if (!seen.length) {
      if (others.every(m => m.hidden)) return 'Places are hidden';
      return `${list(others.map(first))} ${others.length > 1 ? 'haven’t' : 'hasn’t'} started`;
    }
    const my = percent(myPlace(c)), far = seen.reduce((a, b) => b.pos.f > a.pos.f ? b : a), lead = percent(far.pos.f) - my;
    if (far.pos.f >= DONE) return `${first(far)} has finished`;
    if (lead > 1) return `${first(far)} is ${lead}% ahead of you`;
    const level = seen.filter(m => Math.abs(percent(m.pos.f) - my) <= 1);
    if (level.length) return `You’re on the same page as ${list(level.map(first))}`;
    return `You’re ${-lead}% ahead of ${first(far)}`;
  }

  // ---------- the line from start to end ----------
  // Faces that would cover each other are fanned out around their common place. Widths are estimates, in pixels.
  function clusters(items, size, step, width) {
    const span = g => (size + (g.length - 1) * step) / width, at = g => g.reduce((s, x) => s + x.f, 0) / g.length;
    const out = [];
    for (const item of [...items].sort((a, b) => a.f - b.f)) {
      out.push([item]);
      while (out.length > 1) {
        const [a, b] = out.slice(-2);
        if (at(b) - at(a) >= (span(a) + span(b)) / 2) break;
        out.splice(-2, 2, [...a, ...b]);
      }
    }
    return out.map(g => ({at: at(g), items: g}));
  }
  function line(c, big = false) {
    const items = TOG.others(c).filter(m => m.pos).map(m => ({m, f: m.pos.f})), self = mine(c);
    if (self) items.push({m: self, f: myPlace(c), own: true});
    const dot = (x, k, g) => TOG.face(x.m, x.own ? 'shdot shme' : 'shdot').replace('<span ', `<span style="--x:${g.at.toFixed(3)};--k:${k};--n:${g.items.length}" `);
    const dots = clusters(items, big ? 28 : 20, big ? 17 : 13, big ? 320 : 250).map(g => g.items.map((x, k) => dot(x, k, g)).join('')).join('');
    const said = items.map(x => `${x.own ? 'You' : first(x.m)} ${percent(x.f)}%`).join(', ');
    return `<span class="shline${big ? ' big' : ''}" role="img" aria-label="${esc(said)}"><span class="shtrk"><i style="width:${percent(myPlace(c))}%"></i></span>${dots}</span>`;
  }

  // ---------- activity ----------
  // What happened, in one line, and where a tap on it goes.
  function event(e) {
    const who = TOG.person(e.by), c = e.c && circle(e.c), name = first(who), t = c?.t || 'a book';
    const note = e.note && T.notes.get(e.note), hidden = !!(note && c && TOG.ahead(stub(c), note));
    const chapter = note && c ? chapterAt(c, {s: note.s, o: note.a}) : '';
    const where = chapter && chapter !== 'Further on' ? `, ${chapter.replace(/^Chapter/, 'chapter')}` : '';
    let words = {
      asked: `${name} wants to be friends`,
      friend: `You and ${name} are friends now`,
      shared: `${name} shared ${t} with you`,
      joined: `${name} joined ${t}`,
      finished: `${name} finished ${t}`,
      note: `${name} commented on ${t}${where}`,
      line: `${name} shared a line from ${t}${where}`,
      reply: `${name} replied in ${t}${where}`,
      react: `${name} reacted to a comment in ${t}${where}`
    }[e.y];
    if (!words) return null;
    if (hidden) words = `${name} commented further on in ${t}`;
    let go = c ? `data-a="shCircle" data-id="${esc(c.id)}"` : `data-a="shPerson" data-id="${esc(e.by)}"`;
    if (c && mine(c)?.state === 'asked') go = `data-a="shInvited" data-id="${esc(c.id)}"`;
    else if (note && !note.gone && !hidden && local(c)) go = `data-a="maOpen" data-id="${esc(note.id)}"`;
    return {who, words, go, at: e.at};
  }
  const events = () => T.log.map(event).filter(Boolean);
  const eventRow = (x, time) => `<button class="shev" ${x.go}>${TOG.face(x.who)}<span><span>${esc(x.words)}</span><small>${esc(time)}</small></span></button>`;

  // Opening the tab or the list marks what is there as seen, after a moment.
  let seenTimer = 0, since = null;
  function markSeen() {
    clearTimeout(seenTimer);
    seenTimer = setTimeout(() => {
      const n = T.log.reduce((m, e) => Math.max(m, e.n), 0);
      if (n > T.seen && (S.view === 'pals' || S.kind === 'activity')) TOG.queue({do: 'seen', n});
    }, SEEN_AFTER);
  }
  // Counted from when the tab was opened, so that "2 new" doesn't vanish while it is being read.
  const fresh = book => T.log.filter(e => {
    const c = e.c && circle(e.c);
    return c && c.book === book && !c.quiet && e.n > (since ?? T.seen);
  }).length;

  // ---------- the Friends tab ----------
  const inviteCard = (c, i) => `<div class="shinv">
    ${coverOf(c, 'height:80px')}
    <div><p><b>${esc(first(owner(c)))}</b> wants to read <b>${esc(c.t)}</b> with you</p>
      <div class="shrow"><button class="${i ? 'quiet' : 'btn'}" data-a="shInvited" data-id="${esc(c.id)}">Join</button><button class="quiet" data-a="shNotNow" data-id="${esc(c.id)}">Not now</button></div></div>
  </div>`;

  function bookRow(c) {
    const all = c.members.filter(m => m.state === 'in'), n = fresh(c.book);
    return `<button class="shbook" data-a="shCircle" data-id="${esc(c.id)}">
      ${coverOf(c, 'height:64px')}
      <span class="shinfo"><b>${esc(c.t)}</b>${TOG.faces(all, 5)}${line(c)}<small>${esc(standing(c))}${n ? `<em>${n} new</em>` : ''}</small></span>
    </button>`;
  }

  const drawing = `<svg class="shdraw" viewBox="0 0 200 92" aria-hidden="true"><path d="M12 28c14-7 28-7 40 1v46c-12-8-26-8-40-1zM52 29c12-8 26-8 40-1v46c-14-7-28-7-40 1M108 28c14-7 28-7 40 1v46c-12-8-26-8-40-1zM148 29c12-8 26-8 40-1v46c-14-7-28-7-40 1"/><path d="M22 39q10-3 20 1M22 49q10-3 20 1M62 40q10-4 20-1M118 39q10-3 20 1M158 40q10-4 20-1M158 50q10-4 20-1"/></svg>`;

  function tabParts() {
    const books = joinedBooks(), asks = people()?.asksHtml?.() || '', friends = people()?.friendsHtml?.() || '', news = events().slice(0, 5);
    const nothing = '<p class="muted">Nothing yet. Open a book’s details and choose Read together.</p>';
    return {
      invites: invites().map(inviteCard).join(''),
      asks: asks && `<section class="shasks">${asks}</section>`,
      books: `<section><h2>Reading together</h2>${books.map(bookRow).join('') || nothing}</section>`,
      news: news.length ? `<section><h2>New</h2>${news.map(x => eventRow(x, TOG.when(x.at))).join('')}<button class="next" data-a="shActivity">See all${chev}</button></section>` : '',
      friends: friends && `<section><h2>Friends</h2>${friends}</section>`,
      empty: !books.length && !invites().length && !asks && !friends && !T.friends.length && !T.asks.in.length && !T.asks.out.length
    };
  }

  const heading = add => `${X.corner()}<header class="shh"><h1>Friends</h1>${add ? `<button class="quiet shadd" data-a="shAddFriend" aria-label="Add a friend">${icon(ICON.add)}Add</button>` : ''}</header>`;

  function tabHtml() {
    if (!Who.user) return `${heading()}<p class="muted shsay">Sign in to read books with friends.</p><button class="btn shmain" data-a="shSignIn">Sign in</button>`;
    if (!T.on) return `${heading()}<p class="muted shsay">This Gloss server doesn’t have Friends yet.</p>`;
    if (!T.ready || !T.me) return `${heading()}<p class="muted shsay" role="status">${T.offline ? 'You’re offline. Friends show up when you’re connected again.' : 'One moment…'}</p>`;
    const p = tabParts(), off = T.offline ? '<p class="muted shoff" role="status">You’re offline. This is how it was last time.</p>' : '';
    if (p.empty) return `${heading()}${off}<div class="shempty">${drawing}<h2>Read a book with a friend</h2><p class="muted">See where they are, and what they thought, right on the page.</p><button class="btn" data-a="shAddFriend">Add a friend</button></div>`;
    const body = X.room() ? `<div class="shcols"><div>${p.invites}${p.books}</div><div>${p.asks}${p.news}${p.friends}</div></div>`
      : p.invites + p.asks + p.books + p.news + p.friends;
    return heading(true) + off + body;
  }

  const pals = $('#pals');
  let drawn = '';
  function drawTab(force) {
    const html = tabHtml();
    if (!force && (html === drawn || pals.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) return;
    const y = pals.scrollTop;
    pals.innerHTML = drawn = html;
    pals.scrollTop = y;
  }
  function view() {
    since ??= T.seen;
    drawTab(true);
    markSeen();
    TOG.refresh();
  }
  new MutationObserver(() => { if (pals.hidden) since = null; }).observe(pals, {attributes: true, attributeFilter: ['hidden']});

  // ---------- sheets ----------
  // Each sheet is one box that is filled again in place, so that nothing jumps or fades when news arrives.
  const SHEETS = {share: shareHtml, circle: circleHtml, invited: invitedHtml, activity: activityHtml};
  let shown = '';
  function sheet() {
    shown = SHEETS[S.kind](S.arg);
    put('', `<div class="shs" data-sheet="${S.kind}">${shown}</div>`);
  }
  const keyOf = b => b?.dataset.a ? `[data-a="${b.dataset.a}"]${b.dataset.id ? `[data-id="${CSS.escape(b.dataset.id)}"]` : ''}` : '';
  function repaint() {
    const el = $('#body .shs'), on = document.activeElement;
    if (!el || el.dataset.sheet !== S.kind || /TEXTAREA/.test(on?.tagName) || on?.tagName === 'INPUT' && on.type !== 'file') return;
    const html = SHEETS[S.kind](S.arg);
    if (html === shown) return;
    const body = $('#body'), y = body.scrollTop, focus = el.contains(on) && keyOf(on);
    el.innerHTML = shown = html;
    body.scrollTop = y;
    if (focus) $(focus, el)?.focus({preventScroll: true});
    grow();
  }
  const gone = words => `<p class="muted shsay">${words}</p>`;

  // A second tap confirms. `arg.sure` holds which button is waiting for it.
  function sure(key) {
    if (S.arg.sure === key) { delete S.arg.sure; return true; }
    S.arg.sure = key; repaint(); return false;
  }

  // Something that needs a connection. A failure is said in the sheet, where it was asked.
  async function run(op) {
    const arg = S.kind && typeof S.arg === 'object' ? S.arg : null;
    if (arg?.busy) return null;
    if (arg) { arg.busy = true; delete arg.error; repaint(); }
    try { return await TOG.act(op); }
    catch (e) { if (arg && S.arg === arg) arg.error = TOG.words(e); else toast(TOG.words(e)); return null; }
    finally { if (arg) arg.busy = false; repaint(); }
  }
  const status = a => a.error ? `<p class="say sm sherr" role="alert">${esc(a.error)}</p>` : '';

  // ---------- share a book ----------
  const here = () => Object.values(X.books()).filter(b => !b.away && !b.off);

  function chooseBook(a) {
    const books = here().map(b => `<button class="li shpick" data-a="shPickBook" data-id="${b.id}">${X.cover(b, 'height:56px')}<span><b>${esc(b.t)}</b><small>${esc(b.a)}</small></span><i>${chev}</i></button>`).join('');
    return `<h3>Read together</h3><p class="muted shsay">Which book do you want to read with ${esc(first(TOG.person(a.with)))}?</p>
      ${books || '<p class="muted">There is no book on this device yet. Add one in Library first.</p>'}`;
  }

  function friendRow(p, on, inside) {
    if (inside) return `<div class="li shf">${TOG.face(p)}<span><b>${esc(p.name)}</b><small>Already in</small></span></div>`;
    return `<button class="li shf" data-a="shToggle" data-id="${esc(p.id)}" aria-pressed="${on}">${TOG.face(p)}<span><b>${esc(p.name)}</b><small>@${esc(p.handle)}</small></span><i class="shck">${on ? I(ICON.check) : ''}</i></button>`;
  }

  function linkRow(a) {
    return `<button class="li shf shlink" data-a="shLink"><span class="shround">${I(ICON.link)}</span><span><b>Invite by link</b><small>${a.link ? esc(a.link) : 'Works for 7 days'}</small></span></button>`;
  }

  function howToSend(file) {
    const choice = (v, words) => `<button data-a="shHow" data-v="${v ? 1 : ''}" aria-pressed="${file === v}">${words}</button>`;
    return `<div class="seg shhow" role="group" aria-label="How they get the book">${choice(true, 'Send the book')}${choice(false, 'They have their own copy')}</div>
      <p class="muted shwhy">${file ? 'They get this file. Share only books you may share.' : 'You share comments and your place. The file stays with you.'}</p>`;
  }

  // `arg` is {book}, {with: personId} (a book is chosen first) or {c: circleId} to add people to one.
  function shareHtml(a) {
    const c = a.c && circle(a.c), b = !c && X.books()[a.book];
    if (!T.on) return gone('Sign in to read with friends.');
    if (!c && !b) return a.with ? chooseBook(a) : gone('This book is not on this device any more.');
    const picked = a.picked ??= new Set(a.with ? [a.with] : []), inside = id => !!c?.members.some(m => m.id === id);
    const names = [...picked].map(id => first(TOG.person(id)));
    const call = !names.length ? 'Choose who to invite' : `Invite ${names.length > 2 ? `${names.length} friends` : list(names)}`;
    return `<h3>${c ? 'Add people' : 'Read together'}</h3><p class="muted shsay">${esc(c ? c.t : b.t)}</p>
      ${T.friends.map(p => friendRow(p, picked.has(p.id), inside(p.id))).join('') || '<p class="muted">You haven’t added a friend yet. Send a link to someone.</p>'}
      ${linkRow(a)}${c ? '' : howToSend(a.file ?? true)}${status(a)}
      <div class="actions"><button class="btn" data-a="shInvite"${names.length && !a.busy ? '' : ' disabled'}>${esc(a.busy ? 'One moment…' : call)}</button></div>`;
  }

  // The circle for what is being shared: made on the first invitation, by name or by link.
  async function shareWith(ids) {
    const a = S.arg;
    if (a.c) return ids.length && !await run({do: 'add', c: a.c, people: ids}) ? null : a.c;
    const b = X.books()[a.book];
    const done = await run({do: 'share', book: b.id, t: b.t, a: b.a || '', d: (b.d || '').slice(0, 4000), lang: b.lang || 'en', file: a.file ?? true, people: ids});
    if (done?.c) TOG.pick(done.c);
    return done?.c || null;
  }

  async function sendLink() {
    const a = S.arg, c = await shareWith([]);
    if (!c || S.arg !== a) return;
    const done = await run({do: 'invite', c});
    if (!done) return;
    const url = `${server() || location.origin}/?join=${done.code}`, title = circle(c)?.t || 'a book';
    try {
      if (navigator.share) return await navigator.share({text: `Read ${title} with me on Gloss`, url});
      await navigator.clipboard.writeText(url);
      toast('Link copied. It works for 7 days.');
    } catch (e) {
      if (e.name === 'AbortError') return;
      a.link = url; repaint(); // shown, so that it can be copied by hand
    }
  }

  // ---------- one shared book ----------
  function memberRow(c, m) {
    const own = m.id === me(), when = !own && m.pos ? ` · ${TOG.when(m.pos.at)}` : '';
    const go = !own && m.pos && local(c) ? `<button class="quiet shgo" data-a="alGo" data-c="${esc(c.id)}" data-id="${esc(m.id)}" aria-label="Go to where ${esc(first(m))} is">Go there</button>` : '';
    const inner = `${TOG.face(m)}<span><b>${own ? 'You' : esc(m.name)}</b><small>${esc(placeWords(c, m) + when)}</small></span>`;
    return `<div class="shm">${own ? inner : `<button class="shwho" data-a="shPerson" data-id="${esc(m.id)}">${inner}</button>`}${go}</div>`;
  }

  function mainButton(c, a) {
    const b = local(c);
    const btn = (act, words, off) => `<button class="btn shbig" data-a="${act}" data-id="${esc(c.id)}"${off ? ' disabled' : ''}>${words}</button>`;
    if (b && (!b.away || !c.file)) return btn('shRead', 'Open book');
    if (c.file) return btn('shGet', a.getting ? 'Getting the book…' : 'Get the book', a.getting);
    return `${btn('shCopy', 'Add your copy')}<input type="file" accept=".epub,.pdf,application/epub+zip,application/pdf" data-c="shFile" hidden>
      ${a.wrong ? '<p class="say sm sherr" role="alert">That file is a different copy of this book, so comments would not line up. Ask for the same file.</p>' : ''}`;
  }

  // A thread as one line: the comment, or the shared words in quotation marks.
  function threadRow(c, n) {
    const answers = TOG.replies(n.id), lead = n.gone ? answers[0] : n, who = TOG.person(lead.by);
    const words = lead.y === 'line' ? `“${lead.text}”` : lead.txt;
    const small = [first(who), chapterAt(c, {s: n.s, o: n.a}), answers.length ? count(answers.length, 'reply', 'replies') : ''].filter(Boolean).join(' · ');
    const go = local(c) ? `data-a="maOpen" data-id="${esc(n.id)}"` : 'data-a="shNeed"';
    return `<button class="shev shq" ${go}>${TOG.face(who)}<span><span>${esc(words)}</span><small>${esc(small)}${TOG.isNew(n) || answers.some(TOG.isNew) ? '<em>New</em>' : ''}</small></span></button>`;
  }

  // All of them in the order of the book, under their chapters; or the three with the newest words.
  function threadRows(c, roots, all) {
    const newest = n => Math.max(n.at, ...TOG.replies(n.id).map(r => r.at));
    if (!all) return [...roots].sort((x, y) => newest(y) - newest(x)).slice(0, 3).map(n => threadRow(c, n)).join('');
    let last = '';
    return roots.map(n => {
      const chapter = chapterAt(c, {s: n.s, o: n.a}), head = chapter && chapter !== last ? `<p class="shch">${esc(chapter)}</p>` : '';
      last = chapter;
      return head + threadRow(c, n);
    }).join('');
  }

  function comments(c, a) {
    const b = stub(c), roots = TOG.roots(c.id), open = roots.filter(n => !TOG.ahead(b, n)), shut = roots.filter(n => TOG.ahead(b, n));
    const hidden = shut.reduce((n, r) => n + (r.gone ? 0 : 1) + TOG.replies(r.id).filter(x => x.by !== me()).length, 0);
    const none = hidden ? '' : '<p class="muted">No comments yet. Hold a sentence while reading to write one.</p>';
    return `<section><h4>Comments</h4>${threadRows(c, open, a.all) || none}
      ${open.length > 3 ? `<button class="next" data-a="shAll" aria-expanded="${!!a.all}">${a.all ? 'Show less' : `See all ${open.length}`}${chev}</button>` : ''}
      ${hidden ? `<button class="shahead" data-a="shShow" data-id="${esc(c.id)}">${icon(ICON.lock)}<span>${count(hidden, 'comment')} ahead of you</span><b>${a.sure === 'show' ? 'Tap again to see' : 'Show anyway'}</b></button>` : ''}</section>`;
  }

  const toggle = (act, c, words, small, on) => `<button class="li shsw" data-a="${act}" data-id="${esc(c.id)}" aria-pressed="${on}"><span><b>${words}</b><small>${small}</small></span><i aria-hidden="true"></i></button>`;
  const row = (act, c, words, small = '', more = '') => `<button class="li go" data-a="${act}" data-id="${esc(c.id)}"${more}><span><b>${words}</b>${small ? `<small>${small}</small>` : ''}</span><i>${chev}</i></button>`;

  // Behind the dots: leaving for a member; removing and stopping for the one who shared.
  function moreRows(c, a) {
    if (c.by !== me()) {
      const choice = (v, words) => `<button class="quiet" data-a="shLeave" data-id="${esc(c.id)}" data-v="${v}">${words}</button>`;
      return row('shLeaveAsk', c, 'Leave', '', ` aria-expanded="${a.ask === 'leave'}"`)
        + (a.ask === 'leave' ? `<div class="shrow shchoice">${choice('keep', 'Keep my comments')}${choice('drop', 'Take them with me')}</div>` : '');
    }
    const others = c.members.filter(m => m.id !== me());
    const person = m => `<div class="shm shrm">${TOG.face(m)}<span><b>${esc(m.name)}</b></span><button class="quiet" data-a="shRemove" data-id="${esc(m.id)}" data-c="${esc(c.id)}">${a.sure === m.id ? 'Tap again' : 'Remove'}</button></div>`;
    return (others.length ? row('shRemoveAsk', c, 'Remove someone', '', ` aria-expanded="${a.ask === 'remove'}"`) : '')
      + (a.ask === 'remove' ? others.map(person).join('') : '')
      + row('shStop', c, a.sure === 'stop' ? 'Tap again to stop sharing' : 'Stop sharing', 'Ends it for everyone. Your book and notes stay.');
  }

  // A choice between circles, when the same book is read in more than one.
  function whichCircle(c) {
    const same = TOG.circlesOf(c.book);
    if (same.length < 2) return '';
    const choice = x => `<button data-a="shSwitch" data-id="${esc(x.id)}" aria-pressed="${x.id === c.id}">${esc(list(x.members.filter(m => m.id !== me()).map(first)) || 'Only you')}</button>`;
    return `<div class="seg shwhich" role="group" aria-label="Who you read it with">${same.map(choice).join('')}</div>`;
  }

  function circleHtml(a) {
    const c = circle(a.id), self = mine(c);
    if (self?.state !== 'in') return gone('This book is no longer shared with you.');
    return `<div class="shtop">${coverOf(c, 'width:56px')}<div><h3>${esc(c.t)}</h3><p class="muted">${esc(c.a)}</p></div></div>
      ${whichCircle(c)}${line(c, true)}
      <div class="shms">${[self, ...c.members.filter(m => m.id !== me())].map(m => memberRow(c, m)).join('')}</div>
      ${mainButton(c, a)}${status(a)}
      ${comments(c, a)}
      <section class="shrows">
        ${c.by === me() ? row('shAdd', c, 'Add people') : ''}
        ${toggle('shPlace', c, 'Show my place', self.hidden ? 'Others don’t see where you are' : 'Others see where you are', !self.hidden)}
        ${toggle('shQuiet', c, 'Quiet', 'No dot or “new” for this book', !!c.quiet)}
        <button class="shmore" data-a="shMore" aria-label="More" aria-expanded="${!!a.more}">•••</button>
        ${a.more ? moreRows(c, a) : ''}
      </section>`;
  }

  async function getBook(c) {
    const a = S.arg;
    a.getting = true; repaint();
    await TOG.copy(c); // says itself what happened
    a.getting = false; repaint();
  }
  async function ownCopy(input) {
    const a = S.arg, c = circle(a.id), file = input.files[0];
    input.value = '';
    if (!c || !file) return;
    a.wrong = await hashOf(await file.arrayBuffer()) !== c.book;
    if (!a.wrong) await X.addFiles([file]);
    if (S.arg === a) repaint();
  }

  // ---------- joining ----------
  function invitedHtml(a) {
    const c = circle(a.c);
    if (!c) return gone('This invitation is no longer available.');
    const by = owner(c), others = c.members.filter(m => m.id !== me() && m.state === 'in');
    a.show ??= T.me?.showPlace ?? true;
    const sees = (d, words) => `<li class="li">${icon(d)}<span><b>${words}</b></span></li>`;
    const report = a.reported ? 'Reported. Thank you.' : a.sure === 'report' ? 'Tap again to report this invitation' : 'Report';
    return `<div class="shjoin">${coverOf(c, 'height:132px')}<p class="muted">${esc(first(by))} invited you to read</p><h3>${esc(c.t)}</h3><p class="muted">${esc(c.a)}</p>
        <div class="shin">${TOG.faces(others, 5)}<span class="muted">${esc(list(others.map(first)))} ${others.length === 1 ? 'is' : 'are'} in it</span></div></div>
      <h4>What the others will see</h4>
      <ul class="shsees">${sees(ICON.person, 'Your name and picture')}${sees(ICON.write, 'What you write here')}
        <li><button class="li shsw" data-a="shShowPlace" aria-pressed="${a.show}">${icon(ICON.pin)}<span><b>Where you are in the book</b><small>${a.show ? 'Shown to them' : 'Hidden from them'}</small></span><i aria-hidden="true"></i></button></li>
      </ul>
      ${status(a)}
      <div class="actions"><button class="btn" data-a="shJoin" data-id="${esc(c.id)}">Join</button><button class="quiet" data-a="shNotNow" data-id="${esc(c.id)}">Not now</button>
        <button class="shreport" data-a="shReport" data-id="${esc(c.id)}">${report}</button></div>`;
  }

  // ---------- the whole activity ----------
  function day(t) {
    const d = new Date(t), days = Math.round((new Date(new Date().toDateString()) - new Date(d.toDateString())) / 864e5);
    return days < 1 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString('en-GB', {day: 'numeric', month: 'long'});
  }
  function activityHtml() {
    let last = '';
    const rows = events().map(x => {
      const d = day(x.at), head = d !== last ? `<p class="shch">${d}</p>` : '';
      last = d;
      return head + eventRow(x, new Date(x.at).toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'}));
    }).join('');
    return `<h3>Activity</h3>${rows || '<p class="muted">Nothing has happened yet.</p>'}`;
  }

  // ---------- the library ----------
  // Everyone else who reads this book with me.
  function together(id) {
    const all = new Map();
    for (const c of TOG.circlesOf(id)) for (const m of TOG.others(c)) all.set(m.id, m);
    return [...all.values()];
  }
  // The others' faces on the covers of the books I share.
  function dress(el) {
    $$('.shfc, .shsr', el).forEach(e => e.remove());
    if (!T.on) return;
    for (const tile of $$('[data-a=book], .hero', el)) {
      const cover = $('.cover', tile), others = cover ? together(tile.dataset.id) : [];
      if (!others.length) continue;
      cover.insertAdjacentHTML('beforeend', `<span class="shfc" aria-hidden="true">${TOG.faces(others, 2)}</span>`);
      tile.insertAdjacentHTML('beforeend', `<span class="shsr">Shared with ${esc(list(others.map(first)))}</span>`);
    }
  }
  function bookSheetRow(b) {
    if (!T.on || !T.me) return '';
    const names = together(b.id).map(first);
    const small = names.length ? `With ${list(names)}` : TOG.circleOf(b.id) ? 'Waiting for an answer' : 'Comments and places, with friends';
    return `<button class="li go" data-a="shBookRow" data-id="${b.id}"><span><b>Read together</b><small>${esc(small)}</small></span><i>${chev}</i></button>`;
  }

  // ---------- invite links ----------
  let joining = false;
  joinNow = async code => {
    if (!code) { toast('That isn’t an invitation link.'); return false; }
    if (code !== box.get('join')) { box.set('join', code); box.set('joinLater', ''); preview = null; }
    if (!T.on || joining) { if (!Who.user) look(code); return false; }
    joining = true;
    try {
      const done = await TOG.act({do: 'join', code});
      forgetCode();
      arrived(done);
      return true;
    } catch (e) {
      if (e.code !== 'net') forgetCode(); // without a connection it is tried again later
      toast(TOG.words(e));
      return false;
    } finally { joining = false; }
  };
  function arrived({c, by}) {
    const found = c && circle(c);
    if (!found) return toast(by.id === me() ? 'That’s your own invitation link.' : `You and ${first(by)} are friends now.`);
    if (S.view === 'reader') return toast(`${first(by)} invited you to read ${found.t}. It’s in Friends.`);
    if (mine(found)?.state === 'in') open('circle', 'half', {id: c});
    else open('invited', 'half', {c});
  }
  redraw = () => X.lib();

  // ---------- news ----------
  const dot = () => { $('#tabs [data-v=pals] .bdg').hidden = !T.on || !(TOG.unread() || invites().length || T.asks.in.length); };
  TOG.listen(() => {
    dot();
    if (S.view === 'pals') { drawTab(); markSeen(); }
    if (SHEETS[S.kind]) repaint();
    if (S.view === 'lib') dress($('#lib'));
    if (T.me && !T.offline && box.get('join') && !joining) joinNow(box.get('join'));
  });
  if (box.get('join')) look(box.get('join'));

  const byId = b => circle(b.dataset.id);
  const show = id => { TOG.pick(id); open('circle', 'half', {id}); };
  const ask = which => { S.arg.ask = S.arg.ask === which ? '' : which; delete S.arg.sure; repaint(); };

  return {
    view, dress, row: bookSheetRow,
    // The website was opened with /?join=CODE.
    arrive(text) {
      const code = codeIn(text);
      if (!code) return;
      box.set('join', code); box.set('joinLater', ''); preview = null;
      look(code);
    },
    KINDS: {
      share: sheet, circle: sheet, invited: sheet,
      activity() { sheet(); markSeen(); }
    },
    NAMES: {share: 'Read together', circle: 'Shared book', invited: 'Invitation', activity: 'Activity'},
    EXP: ['circle', 'activity'],
    FORMS: {},
    CH: {shFile: (_, input) => ownCopy(input)},
    A: {
      shSignIn: () => X.signIn(),
      shAddFriend: () => openPeople('addfriend'),
      shPerson: b => openPeople('person', {id: b.dataset.id}),
      shActivity: () => open('activity', 'half', {}),
      shCircle: b => show(b.dataset.id),
      shInvited: b => open('invited', 'half', {c: b.dataset.id}),
      async shNotNow(b) {
        const inSheet = S.kind === 'invited';
        if (await run({do: 'decline', c: b.dataset.id}) && inSheet) X.closeSheet();
      },
      shBookRow(b) { const c = TOG.circleOf(b.dataset.id); c ? show(c.id) : open('share', 'half', {book: b.dataset.id}); },
      shPickBook: b => { S.arg.book = b.dataset.id; $('#body').scrollTop = 0; repaint(); },
      shToggle: b => { const p = S.arg.picked; p.delete(b.dataset.id) || p.add(b.dataset.id); repaint(); },
      shHow: b => { S.arg.file = !!b.dataset.v; repaint(); },
      async shInvite() { const a = S.arg, c = await shareWith([...a.picked]); if (c && S.arg === a) show(c); },
      shLink: sendLink,
      shSwitch: b => { TOG.pick(b.dataset.id); S.arg = {id: b.dataset.id}; repaint(); },
      shRead: b => { const c = byId(b); TOG.pick(c.id); X.openBook(c.book); },
      shGet: b => getBook(byId(b)),
      shCopy: () => $('#body [data-c=shFile]').click(),
      shNeed: () => toast('Get the book first, then its comments open in it.'),
      shAll: () => { S.arg.all = !S.arg.all; repaint(); },
      shShow(b) {
        if (!sure('show')) return;
        const c = byId(b);
        for (const n of [...T.notes.values()]) if (n.c === c.id && TOG.ahead(stub(c), n)) TOG.reveal(n.id);
        repaint();
      },
      shAdd: b => open('share', 'half', {c: b.dataset.id}),
      shPlace: b => TOG.queue({do: 'hide', c: b.dataset.id, on: b.getAttribute('aria-pressed') === 'true'}),
      shQuiet: b => TOG.queue({do: 'quiet', c: b.dataset.id, on: b.getAttribute('aria-pressed') !== 'true'}),
      shMore: () => { S.arg.more = !S.arg.more; delete S.arg.ask; repaint(); },
      shLeaveAsk: () => ask('leave'),
      async shLeave(b) {
        if (await run({do: 'leave', c: b.dataset.id, notes: b.dataset.v})) { X.closeSheet(); toast('You left. The book stays in your library.'); }
      },
      shRemoveAsk: () => ask('remove'),
      shRemove: b => { if (sure(b.dataset.id)) run({do: 'remove', c: b.dataset.c, id: b.dataset.id}); },
      async shStop(b) {
        const c = b.dataset.id;
        if (sure('stop') && await run({do: 'stop', c})) { X.closeSheet(); toast('Sharing stopped.'); }
      },
      shShowPlace: () => { S.arg.show = !S.arg.show; repaint(); },
      async shJoin(b) {
        const c = b.dataset.id, a = S.arg;
        if (await run({do: 'accept', c, showPlace: a.show}) && S.arg === a) show(c);
      },
      async shReport(b) {
        const a = S.arg;
        if (a.reported || !sure('report')) return;
        if (await run({do: 'report', c: b.dataset.id, why: 'invitation'})) { a.reported = true; repaint(); }
      }
    }
  };
}
