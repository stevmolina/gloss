// Reading together on the page itself: lines, markers in the margin, comment threads and writing a comment.
import * as TOG from './together.js';
import * as db from './store.js';
import {split} from './text.js';

const EMOJI = ['❤️', '😂', '😮', '🤔', '👏', '💯'];
const BUBBLE = 'M7 1.5h8A5.5 5.5 0 0 1 20.500 7v3.500A5.500 5.500 0 0 1 15 16h-4.500L5.500 20.500V15.800A5.500 5.500 0 0 1 1.500 10.500V7A5.500 5.500 0 0 1 7 1.500z';
const REACH = 22; // a marker takes the taps this close to its centre, the page keeps the rest
const OFF = 'ma-off';

export function setup(X) {
  const {S, $, esc, I, IC} = X, T = TOG.T;
  IC.comment = 'M21 11.5a7.5 7.5 0 0 1-7.500 7.500H10l-5 3v-4.600A7.500 7.500 0 0 1 10.500 4h3A7.500 7.500 0 0 1 21 11.500z';

  // The comments that were there when the page was turned to. Others wait for the next turn.
  let frozen = {key: '', ids: new Set()};
  const highlights = new Map(); // id -> highlight, for the row in its card
  let waiting = false;

  // ---------- who and what ----------
  const off = () => localStorage.getItem(OFF) === '1';
  const circle = () => S.view === 'reader' && X.B() ? TOG.circleOf(S.book) : null;
  const note = id => T.notes.get(id);
  const mine = n => n.by === T.me?.id;
  const who = id => TOG.person(id) || {id, name: 'Someone', tint: 5};
  const tint = id => (who(id).tint | 0) % 6;
  const first = p => String(p.name || p.handle || 'Someone').trim().split(/\s+/)[0];
  const thread = n => [n, ...TOG.replies(n.id)];
  const words = n => thread(n).filter(x => !x.gone && x.y !== 'line').length;

  function names(people) {
    const n = people.map(first);
    if (n.length < 3) return n.join(' and ');
    return `${n[0]}, ${n[1]} and ${n.length - 2} more`;
  }

  // Where the quoted words are in the open section, or null when this copy reads differently.
  function spot(n) {
    const length = X.text().length;
    const r = n.gone ? [n.a, n.z] : TOG.find(n, X.text());
    return r && r[0] < length && r[1] > r[0] ? r : null;
  }

  const pageKey = c => `${c.id}:${S.book}:${S.s}:${S.page}`;

  // The threads of this section that may show now.
  function here(c) {
    if (!c || off()) return [];
    const b = X.B(), fresh = frozen.key !== pageKey(c);
    return TOG.roots(c.id, S.s).filter(n => (fresh || mine(n) || frozen.ids.has(n.id)) && !TOG.ahead(b, n));
  }

  // ---------- lines ----------
  function paint() {
    const by = [[], [], [], [], [], []];
    for (const n of here(circle())) {
      const r = !n.gone && spot(n);
      if (r) by[tint(n.by)].push(r);
    }
    by.forEach((list, i) => X.mark('f' + i, list));
  }

  // ---------- markers in the margin ----------
  const rim = () => $('#rim');

  // The paragraphs that have threads, each with the end of its first commented sentence.
  function paragraphs(threads) {
    const text = X.text(), found = new Map();
    for (const n of threads) {
      const r = spot(n);
      if (!r) continue;
      const start = text.lastIndexOf('\n', r[0] - 1) + 1;
      let p = found.get(start);
      if (!p) {
        const end = text.indexOf('\n', r[0]);
        const sentence = split(text.slice(start, end < 0 ? text.length : end), start, X.B().lang).find(([, z]) => r[0] < z);
        found.set(start, p = {threads: [], spots: [], a: sentence?.[0] ?? r[0], z: sentence?.[1] ?? r[1]});
      }
      p.threads.push(n);
      p.spots.push(r);
    }
    return [...found.values()];
  }

  // Where the pages on screen are, in the coordinates they will have once they stop sliding.
  function view() {
    const dev = X.dev.getBoundingClientRect().left, drift = X.drift(), P = X.P();
    const pages = X.wide() && !X.side() ? 2 : 1;
    const margin = parseFloat(getComputedStyle($('#flow')).paddingLeft) || 24;
    const x = r => r.left + drift - dev;
    return {dev, P, pages, margin, shows: r => x(r) >= -2 && x(r) < P * pages - 4, col: r => Math.floor((x(r) + 2) / P)};
  }

  function placeOf(p, v, box) {
    if (!p.spots.some(([a, z]) => X.rects(a, z).some(v.shows))) return null;
    const lines = X.rects(p.a, p.z).filter(v.shows);
    const last = lines.sort((a, b) => v.col(a) - v.col(b) || a.bottom - b.bottom).at(-1);
    if (!last) return null;
    // The outer margin: the left one for a left page, the right one otherwise.
    const col = v.col(last), left = X.side() || v.pages === 2 && col === 0, gap = Math.min(v.margin / 2, 22);
    const x = left ? col * v.P + v.margin - gap : (col + 1) * v.P - v.margin + gap;
    return {x: x + v.dev - box.left, y: (last.top + last.bottom) / 2 - box.top};
  }

  function marker(p, at) {
    const count = p.threads.reduce((n, t) => n + words(t), 0);
    const fresh = p.threads.flatMap(thread).filter(TOG.isNew).sort((a, b) => b.at - a.at)[0];
    const e = document.createElement('button');
    e.className = `ma-mk t${tint((fresh || p.threads[0]).by)}${fresh ? ' ma-new' : ''}`;
    e.dataset.a = 'maMark';
    e.dataset.ids = p.threads.map(n => n.id).join(' ');
    e.setAttribute('aria-label', `${count} ${count === 1 ? 'comment' : 'comments'}${fresh ? ', new' : ''}`);
    e.style.left = at.x + 'px';
    e.style.top = at.y + 'px';
    e.innerHTML = `<svg viewBox="0 0 22 22" aria-hidden="true"><path d="${BUBBLE}"/></svg><b>${Math.min(count, 99)}</b>`;
    return e;
  }

  function draw() {
    const layer = rim(), c = circle();
    const focused = layer.contains(document.activeElement) && document.activeElement.dataset.ids;
    for (const e of layer.querySelectorAll('.ma-mk')) e.remove();
    if (!c || off() || !X.text()) return;
    const v = view(), box = layer.getBoundingClientRect();
    for (const p of paragraphs(here(c))) {
      if (!p.threads.some(words)) continue;
      const at = placeOf(p, v, box);
      if (at) layer.append(marker(p, at));
    }
    if (focused) layer.querySelector(`[data-ids="${focused}"]`)?.focus({preventScroll: true});
  }

  // Markers stay away while the page slides, and take their places when it has stopped.
  const sliding = () => $('#flow').getAnimations().filter(a => [undefined, 'transform'].includes(a.transitionProperty) && a.playState !== 'finished');
  function settle() {
    const moving = sliding();
    rim().classList.toggle('ma-away', moving.length > 0);
    if (!moving.length || waiting) return;
    waiting = true;
    Promise.allSettled(moving.map(a => a.finished)).then(() => requestAnimationFrame(() => {
      waiting = false;
      draw();
      settle();
    }));
  }

  function place() {
    const c = circle();
    if (c && frozen.key !== pageKey(c)) frozen = {key: pageKey(c), ids: new Set(TOG.roots(c.id, S.s).map(n => n.id))};
    paint();
    draw();
    settle();
    requestAnimationFrame(settle); // an animation may start right after the page was placed
  }

  // ---------- taps on the page ----------
  // The pager takes touches for itself, so app.js asks here before it turns a page.
  function markerAt(p) {
    if (S.kind && !X.side() || rim().classList.contains('ma-away')) return false;
    let best = null, near = Infinity;
    for (const e of rim().querySelectorAll('.ma-mk')) {
      const r = e.getBoundingClientRect(), dx = p.clientX - (r.left + r.width / 2), dy = p.clientY - (r.top + r.height / 2);
      if (Math.abs(dx) <= REACH && Math.abs(dy) <= REACH && Math.hypot(dx, dy) < near) [best, near] = [e, Math.hypot(dx, dy)];
    }
    if (best) openThread(best.dataset.ids.split(' '));
    return !!best;
  }

  function tap(o) {
    const hits = here(circle()).filter(n => {
      const r = spot(n);
      return r && o >= r[0] && o < r[1];
    });
    if (!hits.length) return false;
    // A line of mine that nobody answered, over my own highlight: the highlight's card is the better answer.
    const quietLine = n => mine(n) && n.y === 'line' && !TOG.replies(n.id).length && !Object.keys(n.re || {}).length;
    if (hits.every(quietLine) && X.kept().some(k => o >= k.a && o < k.z)) return false;
    openThread(hits.map(n => n.id));
    return true;
  }

  // With one thread its words stay lit and in sight above the sheet.
  function openThread(ids, more = {}) {
    const r = ids.length === 1 && note(ids[0]) && spot(note(ids[0]));
    if (r) X.light(...r);
    else if (S.sel) X.dark();
    X.open('thread', 'half', {ids, ...more});
  }

  // ---------- the thread sheet ----------
  // Others open it with {id}; what is open inside it is kept in the same object.
  function threadArg() {
    const a = S.arg;
    a.ids ??= [note(a.id)?.up || a.id]; // the id of a reply opens its thread
    a.open ??= new Set(); // quotes shown whole
    return a;
  }
  const threadsOf = a => [...a.ids, ...a.lost || []].map(note).filter(n => n && (!n.gone || TOG.replies(n.id).length));

  function stamp(n) {
    if (n.wait && (T.offline || !navigator.onLine)) return 'Sends when you’re online';
    return TOG.when(n.at) + (n.ed ? ', edited' : '');
  }

  function body(n, a) {
    if (a.edit === n.id) return `<form class="ma-edit" data-f="maSave" data-id="${n.id}">
      <textarea name="q" rows="3" maxlength="4000" aria-label="Your comment">${esc(a.text ?? n.txt)}</textarea>
      <div class="row-a"><button type="button" class="quiet" data-a="maCancel">Cancel</button><button class="quiet">Save</button></div></form>`;
    if (n.y === 'line') return '<p class="ma-txt ma-soft">Shared this line</p>';
    return `<p class="ma-txt">${esc(n.txt)}</p>`;
  }

  const button = (n, name, label, more = '') => `<button class="ma-t" data-a="${name}" data-id="${n.id}"${more}>${label}</button>`;
  const reacted = (n, e) => !!n.re?.[e]?.includes(T.me?.id);

  function reactions(n) {
    return Object.entries(n.re || {}).filter(([, by]) => by.length).map(([e, by]) => {
      const from = esc(by.map(id => first(who(id))).join(', '));
      return button(n, 'maReact', `<span>${e} ${by.length}</span>`, ` data-e="${e}" aria-pressed="${reacted(n, e)}" aria-label="${e} from ${from}"`);
    }).join('');
  }

  const picker = n => `<div class="ma-pick" role="group" aria-label="Reactions">${EMOJI.map(e =>
    button(n, 'maReact', e, ` data-e="${e}" aria-pressed="${reacted(n, e)}"`)).join('')}</div>`;

  function menu(n, a) {
    if (!mine(n)) return button(n, 'maReport', 'Report');
    const edit = n.y === 'line' ? '' : button(n, 'maEdit', 'Edit');
    return edit + button(n, 'maDrop', a.sure === n.id ? 'Tap again to delete' : 'Delete');
  }

  function tools(n, a) {
    const react = button(n, 'maPick', 'React', ` aria-expanded="${a.react === n.id}"`);
    const more = button(n, 'maMore', '<b aria-hidden="true">•••</b>', ` aria-label="More" aria-expanded="${a.menu === n.id}"`);
    return `<div class="ma-acts">${reactions(n)}${react}${button(n, 'maTo', 'Reply')}${more}</div>
      ${a.react === n.id ? picker(n) : ''}${a.menu === n.id ? `<div class="ma-menu">${menu(n, a)}</div>` : ''}`;
  }

  function comment(n, a) {
    if (n.gone) return '<article class="ma-c"><p class="ma-txt ma-soft">Removed</p></article>';
    const p = who(n.by);
    return `<article class="ma-c" data-id="${n.id}">${TOG.face(p)}<div>
      <p class="ma-who"><b>${esc(mine(n) ? 'You' : p.name)}</b><small>${stamp(n)}</small></p>
      ${body(n, a)}${tools(n, a)}</div></article>`;
  }

  function quote(n, a) {
    if (!n.text) return '';
    return `<button class="ma-q serif t${tint(n.by)}" data-a="maQuote" data-id="${n.id}" aria-expanded="${a.open.has(n.id)}"><span>${esc(n.text)}</span></button>`;
  }

  function section(n, a) {
    const lost = a.lost?.includes(n.id) || a.missing === n.id;
    return `<section class="ma-th" data-id="${n.id}">
      ${lost ? '<p class="ma-lost">This copy of the book is a little different</p>' : ''}
      ${quote(n, a)}${comment(n, a)}
      <div class="ma-re">${TOG.replies(n.id).map(r => comment(r, a)).join('')}</div></section>`;
  }

  const list = a => threadsOf(a).map(n => section(n, a)).join('');
  // The thread that the reply field answers.
  const target = a => note(a.to) || threadsOf(a)[0];
  function replyTo(a) {
    const n = target(a);
    return !n || n.gone || mine(n) ? 'Reply' : `Reply to ${first(who(n.by))}`;
  }

  function drawThread() {
    const a = threadArg();
    if (!threadsOf(a).length) return X.closeSheet();
    const hint = esc(replyTo(a));
    X.put('', `<div class="ma-list">${list(a)}</div>
      <div class="ma-foot"><form class="askf" data-f="maReply">
        <input name="q" maxlength="4000" autocomplete="off" enterkeyhint="send" value="${esc(a.draft || '')}" aria-label="${hint}" placeholder="${hint}">
        <button class="send" aria-label="Send">${I(IC.up)}</button></form></div>`);
    $('.ma-foot .askf', X.body).classList.toggle('has', !!a.draft?.trim());
    seen(a);
    X.grow();
  }

  // After the drawing: saying that a thread was read draws again.
  const seen = a => queueMicrotask(() => a.ids.forEach(TOG.sawThread));

  // The button that had the focus, to find it again after drawing.
  function focusKey(box) {
    const e = document.activeElement;
    if (!box.contains(e) || !e.dataset.a) return '';
    return `[data-a="${e.dataset.a}"][data-id="${e.dataset.id}"]${e.dataset.e ? `[data-e="${e.dataset.e}"]` : ''}`;
  }

  // Draws the comments again where they are. The reply field is left alone, so nothing typed is lost.
  function refreshThread() {
    if (S.kind !== 'thread') return;
    const box = $('.ma-list', X.body);
    if (!box || document.activeElement?.closest('.ma-list textarea')) return;
    const a = threadArg();
    if (!threadsOf(a).length) return X.closeSheet();
    const focus = focusKey(box), y = X.body.scrollTop;
    box.innerHTML = list(a);
    X.body.scrollTop = y;
    if (focus) $(focus, box)?.focus({preventScroll: true});
    const input = $('.ma-foot input', X.body);
    input.placeholder = replyTo(a);
    input.setAttribute('aria-label', replyTo(a));
    seen(a);
    X.grow();
  }

  // Changes what is open in the sheet and shows it. One thing is open at a time.
  function set(changes) {
    Object.assign(threadArg(), {react: '', menu: '', sure: '', ...changes});
    refreshThread();
  }

  function reply(form) {
    const a = threadArg(), n = target(a), txt = form.elements.q.value.trim();
    if (!txt || !n) return;
    form.elements.q.value = a.draft = '';
    form.classList.remove('has');
    const id = TOG.queue({do: 'note', c: n.c, y: 'reply', up: n.id, s: n.s, a: n.a, z: n.z, text: '', pre: '', post: '', txt});
    $(`.ma-c[data-id="${id}"]`, X.body)?.scrollIntoView({block: 'nearest', behavior: X.calm ? 'auto' : 'smooth'});
  }

  // ---------- writing a comment ----------
  // The selected words, with what is around them to find them again in another copy.
  function selected() {
    const text = X.text().replace(/\n/g, ' '), [a, end] = S.sel, z = Math.min(end, a + 1000);
    return {s: S.s, a, z, text: text.slice(a, z), pre: text.slice(Math.max(0, a - 32), a), post: text.slice(z, z + 32)};
  }

  function writeSheet(arg) {
    const c = circle(), people = c ? TOG.others(c) : [];
    const see = people.length ? `${esc(names(people))} will see this` : 'Nobody else is reading this with you yet';
    const typed = !!arg.draft?.trim();
    X.put('', `<div class="ma-new">
      <p class="ma-q serif t${tint(T.me.id)}"><span>${esc(arg.note.text)}</span></p>
      <form data-f="maSend">
        <textarea name="q" rows="3" maxlength="4000" aria-label="Your comment" placeholder="What do you think?">${esc(arg.draft || '')}</textarea>
        <p class="ma-see">${TOG.faces(people)}<span>${see}</span></p>
        <div class="row-a"><button type="button" class="quiet" data-a="maLine"${typed ? ' hidden' : ''}>Share the line only</button><button class="btn">Comment</button></div>
      </form></div>`);
  }

  function shared(c) {
    const people = TOG.others(c);
    X.toast(people.length ? `Shared with ${names(people)}` : 'Shared');
  }

  function send(y, txt) {
    const c = circle(), a = S.arg;
    if (!c) return;
    X.closeSheet();
    TOG.queue({do: 'note', c: c.id, y, ...a.note, txt});
    shared(c);
  }

  // ---------- going to a comment from somewhere else ----------
  async function goTo(id) {
    const n = note(id), root = n?.up ? note(n.up) : n;
    const c = root && T.circles.find(x => x.id === root.c);
    if (!c || root.gone && !TOG.replies(root.id).length) return X.toast(TOG.words('gone'));
    if (!X.books()[c.book]) {
      if (!c.file) return X.toast('Add this book to your library to open it there.');
      if (!await TOG.copy(c)) return;
    }
    TOG.pick(c.id);
    TOG.reveal(root.id); // opening it is asking for it, also when it is ahead
    if (S.view !== 'reader' || S.book !== c.book) {
      X.closeSheet();
      await X.openBook(c.book, null, {f() {}});
    }
    if (S.view !== 'reader' || S.book !== c.book) return; // the book did not arrive
    const sections = X.B().lens.length, s = Math.min(root.s, sections - 1);
    await X.jump({b: c.book, s, o: root.a});
    const found = s === root.s && spot(root);
    // Comments whose words are not in this copy can only be read here.
    const lost = TOG.roots(c.id).filter(x => x.id !== root.id && !x.gone && (x.s >= sections || x.s === S.s && !spot(x)));
    openThread([root.id], {lost: lost.map(x => x.id), missing: found ? '' : root.id});
  }

  // ---------- sharing a line from a highlight's card ----------
  const sharedAlready = (c, k) => [...T.notes.values()].some(n =>
    n.c === c.id && mine(n) && n.y !== 'reply' && !n.gone && n.s === k.s && n.a === k.a && n.z === k.z);
  const done = c => `<p class="ma-done">Shared with ${esc(names(TOG.others(c)))}</p>`;

  function row(k) {
    const c = TOG.circleOf(k.b);
    if (!c || !(k.z > k.a) || !TOG.others(c).length) return '';
    highlights.set(k.id, k);
    if (sharedAlready(c, k)) return done(c);
    return `<button class="next ma-share" data-a="maShare" data-id="${esc(k.id)}">Share this line with ${esc(names(TOG.others(c)))}</button>`;
  }

  async function shareLine(e) {
    const k = highlights.get(e.dataset.id), c = k && TOG.circleOf(k.b);
    if (!c) return;
    e.disabled = true;
    const text = (await db.sec(k.b, k.s))?.text.replace(/\n/g, ' ') || '';
    const z = Math.min(k.z, k.a + 1000);
    TOG.queue({do: 'note', c: c.id, y: 'line', s: k.s, a: k.a, z, text: k.text.slice(0, 1000),
      pre: text.slice(Math.max(0, k.a - 32), k.a), post: text.slice(z, z + 32), txt: ''});
    e.outerHTML = done(c);
    shared(c);
  }

  // ---------- actions ----------
  const A = {
    maMark(b, e) { if (!e.detail) openThread(b.dataset.ids.split(' ')); }, // keyboard; pointers come through markerAt
    maNew() {
      if (!S.sel || !circle()) return;
      X.open('comment', 'half', {note: selected()});
      $('textarea', X.body)?.focus({preventScroll: true});
    },
    maLine: () => send('line', ''),
    maQuote(b) {
      const {open} = threadArg(), id = b.dataset.id;
      open.has(id) ? open.delete(id) : open.add(id);
      refreshThread();
    },
    maPick: b => set({react: S.arg.react === b.dataset.id ? '' : b.dataset.id}),
    maMore: b => set({menu: S.arg.menu === b.dataset.id ? '' : b.dataset.id}),
    maReact(b) {
      const {id, e} = b.dataset, on = !reacted(note(id) || {}, e);
      Object.assign(threadArg(), {react: '', menu: '', sure: ''});
      TOG.queue({do: 'react', id, e, on});
    },
    maTo(b) {
      const n = note(b.dataset.id);
      set({to: n.up || n.id});
      $('.ma-foot input', X.body).focus({preventScroll: true});
    },
    maEdit(b) {
      set({edit: b.dataset.id, text: undefined});
      $('.ma-edit textarea', X.body)?.focus({preventScroll: true});
    },
    maCancel() { document.activeElement?.blur(); set({edit: ''}); },
    maDrop(b) {
      const id = b.dataset.id;
      if (S.arg.sure !== id) return set({menu: id, sure: id});
      Object.assign(threadArg(), {menu: '', sure: ''});
      TOG.queue({do: 'drop', id});
    },
    async maReport(b) {
      set({});
      try {
        await TOG.act({do: 'report', note: b.dataset.id, why: 'Comment'});
        X.toast('Reported');
      } catch (e) { X.toast(TOG.words(e)); }
    },
    maOpen: b => goTo(b.dataset.id),
    maShare: shareLine,
    maHide() {
      off() ? localStorage.removeItem(OFF) : localStorage.setItem(OFF, '1');
      if (S.view === 'reader') place();
    }
  };

  const FORMS = {
    maSend(form) {
      const txt = form.elements.q.value.trim();
      txt ? send('note', txt) : form.elements.q.focus();
    },
    maReply: reply,
    maSave(form) {
      const txt = form.elements.q.value.trim(), id = form.dataset.id;
      if (!txt) return form.elements.q.focus();
      document.activeElement?.blur();
      threadArg().edit = '';
      if (txt !== note(id)?.txt) TOG.queue({do: 'edit', id, txt});
      refreshThread();
    }
  };

  // What is being typed is kept with the sheet, which may be drawn again.
  X.body.addEventListener('input', e => {
    if (S.kind === 'comment' && e.target.closest('.ma-new')) {
      S.arg.draft = e.target.value;
      $('[data-a=maLine]', X.body).hidden = !!e.target.value.trim();
    } else if (S.kind === 'thread' && e.target.name === 'q') {
      S.arg[e.target.closest('.ma-edit') ? 'text' : 'draft'] = e.target.value;
    }
  });

  TOG.listen(() => {
    if (S.view !== 'reader') return;
    place();
    refreshThread();
  });

  return {
    KINDS: {thread: drawThread, comment: writeSheet},
    A, FORMS, CH: {},
    NAMES: {thread: 'Comments', comment: 'Comment'},
    EXP: ['thread', 'comment'],
    paint, place, tap, markerAt, row,
    action: () => circle() ? `<button class="lens" data-a="maNew">${I(IC.comment)}Comment</button>` : '',
    // The page is about to slide away.
    turning: () => rim().classList.add('ma-away')
  };
}
