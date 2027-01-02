// People: my profile and picture, someone else's profile, adding friends and the blocked list (docs/TOGETHER.md).
import {T, act, listen, person, face, words} from './together.js';
import {server} from './where.js';

const COLOURS = ['Blue', 'Orange', 'Green', 'Pink', 'Violet', 'Gold'];
const HANDLE = /^[a-z0-9][a-z0-9_.]{2,19}$/, HANDLE_RULE = '3 to 20 letters, numbers, dots';
const REASONS = ['Spam', 'Abuse or harassment', 'Pretending to be someone', 'Something else'];
// An invite code as it is pasted: inside a link, or alone. An alias is never this long.
const LINK = /[?&](?:join|invite)=([\w-]{8,64})/, CODE = /^[\w-]{22}$/;
const SIDE = 320, LIMIT = 300 * 1024;
const DOTS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>';

export function setup(X) {
  const {S, body, esc, I, IC, chev} = X;
  const CHECK = I('M5 12.5l4.5 4.5L19 7.5');
  let link; // My invite link, made once so that tapping again does not use up another.

  // The sheet keeps what was typed and said in its own argument, so that going back finds it again.
  const state = () => S.arg ||= {};
  const me = () => T.me;
  const name = p => p.name || '@' + p.handle;
  const first = p => name(p).split(/\s+/)[0];
  const at = p => p.handle ? '@' + esc(p.handle) : '';

  // ---------- drawing ----------
  // One wrapper stays in the sheet, so that a redraw neither moves the scroll nor fades everything in again.
  function render() {
    const page = PAGES[S.kind];
    if (!page) return;
    const arg = state(), key = S.kind + (arg.id || '');
    let e = body.querySelector('.pe');
    if (!e || e.dataset.key !== key) {
      X.put('', `<div class="pe" data-key="${esc(key)}"></div>`);
      e = body.querySelector('.pe');
    }
    const html = backRow(arg) + page(arg);
    if (e.h === html) return;
    const held = focused(e);
    e.h = html;
    e.innerHTML = html;
    if (held) e.querySelector(held)?.focus({preventScroll: true});
    paint();
    X.grow();
  }
  // The button that has the keyboard's attention, to give it back after a redraw.
  function focused(e) {
    const f = document.activeElement;
    if (!e.contains(f) || !f.dataset.a) return '';
    return `[data-a="${f.dataset.a}"]` + ['id', 'n'].map(k => f.dataset[k] ? `[data-${k}="${CSS.escape(f.dataset[k])}"]` : '').join('');
  }
  const typing = () => {
    const f = document.activeElement;
    return body.contains(f) && f.tagName === 'INPUT' && f.type === 'text';
  };
  const redraw = () => { if (!typing()) render(); };
  listen(redraw);

  const backRow = arg => arg.from ? `<button class="back" data-a="peBack">${I(IC.back)}${esc(arg.from.t)}</button>` : '';
  // Opens one of these screens from another, with a way back.
  const into = (kind, arg, t) => X.open(kind, 'half', {...arg, from: {kind: S.kind, arg: S.arg, t}});
  const error = a => a.err ? `<p class="pe-err" role="alert">${esc(a.err)}</p>` : '';
  const off = a => a.busy ? ' disabled' : '';

  // Something that needs the server. The button waits, and what went wrong is said on the screen.
  async function attempt(op) {
    const a = state();
    if (a.busy) return null;
    a.busy = true; a.err = '';
    render();
    try { return await act(op) || {}; }
    catch (e) { a.err = words(e); return null; }
    finally { a.busy = false; if (S.arg === a) redraw(); }
  }

  // ---------- my profile ----------
  function field(a, key, label, attrs, prefix = '') {
    const value = a.draft?.[key] ?? me()[key] ?? '', said = a.msg?.[key];
    return `<div class="pe-lab"><label class="lbl" for="pe-${key}">${label}</label><span class="pe-msg${said?.bad ? ' bad' : ''}" id="pe-msg-${key}" role="status">${esc(said?.t || '')}</span></div>
      <div class="pe-in">${prefix}<input class="fld pe-fld" type="text" id="pe-${key}" data-k="${key}" value="${esc(value)}" autocomplete="off" enterkeyhint="done" ${attrs}></div>`;
  }

  function tints(a) {
    const on = a.tint ?? me().tint;
    return `<p class="lbl pe-head" id="pe-tl">Your colour for lines and your ring</p>
      <div class="pe-tints" role="group" aria-labelledby="pe-tl">${COLOURS.map((n, i) =>
        `<button class="pe-tint t${i}" data-a="peTint" data-n="${i}" aria-label="${n}" aria-pressed="${on === i}"><i>${on === i ? CHECK : ''}</i></button>`).join('')}</div>`;
  }

  function idRow(a) {
    const prepared = a.link ? `<p class="muted pe-link">${esc(a.link)}</p>` : '';
    return `<div class="li pe-id"><span><small>Gloss ID</small><b>${esc(me().id)}</b></span>
      <span class="pe-pair"><button class="chip" data-a="peCopy" aria-label="Copy Gloss ID">Copy</button><button class="chip" data-a="peShare" aria-label="Share your Gloss ID"${off(a)}>Share</button></span></div>${prepared}`;
  }

  const waiting = () => `<h3>My profile</h3><p class="muted">${T.offline ? 'Your profile shows when you’re connected.' : 'One moment…'}</p>`;

  function you(a) {
    if (!me()) return waiting();
    const show = a.show ?? me().showPlace;
    return `<div class="pe-top">${face(me(), 'pe-big')}<button class="pe-text" data-a="pePic" aria-label="Change picture">Change</button></div>
      ${T.offline ? '<p class="muted pe-off">You’re offline. Changes need a connection.</p>' : ''}
      <form data-f="pedone">
        ${field(a, 'name', 'Name', 'maxlength="60"')}
        ${field(a, 'handle', 'Alias', 'maxlength="20" autocapitalize="none" autocorrect="off" spellcheck="false"', '<span class="pe-atsign" aria-hidden="true">@</span>')}
        ${field(a, 'bio', 'About you', 'maxlength="160"')}
        <button hidden></button>
      </form>
      ${tints(a)}
      ${error(a)}
      <div class="pe-rows">
        ${idRow(a)}
        <button class="li pe-switch" data-a="peShow" aria-pressed="${show}"><span><b>Show my place in new books</b></span><i class="pe-knob" aria-hidden="true"></i></button>
        ${T.blocked.length ? `<button class="li go" data-a="peBlocked"><span><b>Blocked people</b></span><i>${T.blocked.length}${chev}</i></button>` : ''}
      </div>`;
  }

  // What a field has to say, changed in place so that typing goes on undisturbed.
  function say(a, key, t, bad = false) {
    (a.msg ||= {})[key] = {t, bad};
    const e = S.arg === a && body.querySelector('#pe-msg-' + key);
    if (e) { e.textContent = t; e.classList.toggle('bad', bad); }
  }

  const cleaned = (key, v) => key === 'handle' ? v.trim().replace(/^@/, '').toLowerCase() : v.trim();

  function forgetCheck(a) {
    clearTimeout(a.timer);
    return a.asked = (a.asked || 0) + 1;
  }
  // Asks whether an alias is free, once the typing has rested. Only the last question counts.
  function check(a, value) {
    const ask = forgetCheck(a);
    say(a, 'handle', '');
    if (value === me().handle) return;
    a.timer = setTimeout(async () => {
      if (!HANDLE.test(value)) return say(a, 'handle', HANDLE_RULE, true);
      try {
        const r = await act({do: 'handle', handle: value});
        if (ask === a.asked) say(a, 'handle', !r.ok ? HANDLE_RULE : r.free ? 'Free' : 'Taken', !r.ok || !r.free);
      } catch (e) { if (ask === a.asked) say(a, 'handle', words(e), true); }
    }, 400);
  }

  async function save(a, key, raw) {
    if (!me()) return;
    const value = cleaned(key, raw);
    if (key === 'handle') forgetCheck(a);
    if (value === me()[key]) { delete a.draft?.[key]; return say(a, key, ''); }
    if (key === 'name' && !value) return say(a, key, 'Your name can’t be empty', true);
    if (key === 'handle' && !HANDLE.test(value)) return say(a, key, HANDLE_RULE, true);
    try {
      await act({do: 'profile', [key]: value});
      if (cleaned(key, a.draft?.[key] ?? raw) === value) delete a.draft?.[key];
      say(a, key, 'Saved');
    } catch (e) {
      say(a, key, e.code === 'taken' ? 'Taken' : e.code === 'handle' ? HANDLE_RULE : words(e), true);
    }
    if (S.arg === a) redraw();
  }

  // Colour and the switch show the choice at once and go back when the server says no.
  async function choose(key, field, value) {
    const a = state();
    a[key] = value; a.err = '';
    render();
    try { await act({do: 'profile', [field]: value}); } catch (e) { a.err = words(e); }
    if (a[key] === value) delete a[key];
    if (S.arg === a) redraw();
  }

  // ---------- my Gloss ID and links ----------
  async function copy(text, done = 'Copied') {
    try { await navigator.clipboard.writeText(text); X.toast(done); }
    catch { X.toast('Couldn’t copy. Select the text instead.'); }
  }
  async function invite() {
    if (!link || link.by !== me().id || link.until < Date.now() + 864e5) {
      const r = await attempt({do: 'invite'});
      if (!r) return null;
      link = {by: me().id, until: r.until, url: `${server() || location.origin}/?join=${r.code}`};
    }
    return link.url;
  }
  // Safari only shares right after a tap. When making the link took too long, it shows and the next tap shares it.
  async function share() {
    const a = state(), url = me() && await invite();
    if (!url) return;
    if (!navigator.share) return copy(url, 'Link copied. It works for 7 days.');
    try { await navigator.share({text: `Read with me on Gloss. My Gloss ID is ${me().id}.`, url}); }
    catch (e) {
      if (e.name === 'AbortError') return;
      a.link = url;
      if (S.arg === a) render();
      await copy(url, 'Link copied. It works for 7 days.');
    }
  }

  // ---------- my picture ----------
  function cropPage(a) {
    return `<h3>Move and zoom</h3>
      <canvas class="pe-stage" width="${SIDE * 2}" height="${SIDE * 2}" tabindex="0" role="img" aria-label="Your new picture. Drag or use the arrow keys to move it."></canvas>
      <input class="pe-zoom" type="range" min="1" max="4" step="0.01" value="${a.crop.start}" aria-label="Zoom">
      ${error(a)}
      <div class="actions"><button class="btn" data-a="peUse"${off(a)}>${a.busy ? 'Saving…' : 'Use this photo'}</button><button class="quiet wide" data-a="peDrop">Cancel</button></div>`;
  }
  function youpic(a) {
    if (!me()) return waiting();
    if (a.crop) return cropPage(a);
    const from = (n, label) => `<button class="quiet wide" data-a="peFrom" data-n="${n}"${off(a)}>${label}</button>`;
    return `<h3>Change picture</h3>
      <div class="pe-top">${face(me(), 'pe-preview')}</div>
      <input type="file" accept="image/*" data-c="pefile" hidden>
      ${error(a)}
      <div class="actions"><button class="btn" data-a="pePick"${off(a)}>Choose a photo</button>
        ${me().google && me().picFrom !== 'google' ? from('google', 'Use my Google picture') : ''}
        ${me().picFrom !== 'none' ? from('none', 'Use initials') : ''}</div>`;
  }

  // The square of the photo that is shown, kept inside the photo.
  const sideOf = c => Math.min(c.img.width, c.img.height) / c.z;
  function hold(c) {
    const half = sideOf(c) / 2;
    c.x = Math.min(c.img.width - half, Math.max(half, c.x));
    c.y = Math.min(c.img.height - half, Math.max(half, c.y));
  }
  function draw(c, canvas) {
    const x = canvas.getContext('2d'), side = sideOf(c), n = canvas.width;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, n, n);
    x.imageSmoothingQuality = 'high';
    x.drawImage(c.img, c.x - side / 2, c.y - side / 2, side, side, 0, 0, n, n);
  }
  function paint() {
    const canvas = body.querySelector('.pe-stage'), c = S.arg?.crop;
    if (canvas && c) draw(c, canvas);
  }
  function move(dx, dy) {
    const c = S.arg?.crop, canvas = body.querySelector('.pe-stage');
    if (!c || !canvas) return;
    const per = sideOf(c) / canvas.getBoundingClientRect().width;
    c.x -= dx * per; c.y -= dy * per;
    hold(c); paint();
  }

  async function picked(file) {
    const a = state();
    a.err = '';
    try {
      const img = await createImageBitmap(file, {imageOrientation: 'from-image'});
      a.crop = {img, z: 1, start: 1, x: img.width / 2, y: img.height / 2};
    } catch { a.err = 'That picture didn’t open.'; }
    if (S.arg === a) render();
  }

  // Square, 320 pixels, and small enough for the server whatever the photo was.
  function jpeg(c) {
    const canvas = Object.assign(document.createElement('canvas'), {width: SIDE, height: SIDE});
    draw(c, canvas);
    let data;
    for (const q of [.86, .75, .6, .45]) {
      data = canvas.toDataURL('image/jpeg', q).split(',')[1];
      if (data.length * .75 <= LIMIT) break;
    }
    return data;
  }
  async function picture(op) {
    const a = state();
    if (await attempt({do: 'pic', ...op}) && S.arg === a) { delete a.crop; back(); }
  }

  // ---------- a person ----------
  const found = new Map(); // People seen in a search, who may be nobody's friend yet.
  const relation = id => me()?.id === id ? 'me'
    : T.friends.some(p => p.id === id) ? 'friend'
    : T.blocked.some(p => p.id === id) ? 'blocked'
    : T.asks.in.some(p => p.id === id) ? 'asks'
    : T.asks.out.some(p => p.id === id) ? 'asked' : 'none';

  function placeOf(m) {
    if (m.state === 'asked') return 'Invited';
    if (m.hidden) return 'Place hidden';
    if (!m.pos) return 'Not started';
    return m.pos.f >= .98 ? 'Finished' : Math.round(m.pos.f * 100) + '%';
  }
  function together(p) {
    const rows = T.circles.flatMap(c => {
      const mine = c.members.find(m => m.id === me()?.id), theirs = c.members.find(m => m.id === p.id);
      if (mine?.state !== 'in' || !theirs) return [];
      const book = X.books()[c.book] || {id: c.book, t: c.t, a: c.a};
      return `<button class="li go pe-book" data-a="peCircle" data-id="${esc(c.id)}">${X.cover(book, 'width:40px;flex:none')}<span><b>${esc(c.t)}</b><small>${esc(first(p))}: ${placeOf(theirs)}</small></span><i>${chev}</i></button>`;
    });
    return rows.length ? `<h2 class="pe-h2">You read together</h2><div class="pe-rows">${rows.join('')}</div>` : '';
  }

  function mainButtons(a, p, rel) {
    const b = (act, label, cls = 'btn') => `<button class="${cls}" data-a="${act}" data-id="${esc(p.id)}"${off(a)}>${label}</button>`;
    if (rel === 'friend') return b('peRead', 'Read a book together');
    if (rel === 'asks') return b('peYes', 'Accept') + b('peNo', 'Not now', 'quiet wide');
    if (rel === 'asked') return '<button class="quiet wide" disabled>Asked</button>';
    if (rel === 'blocked') return b('peUnblock', 'Unblock', 'quiet wide');
    return rel === 'me' ? '' : b('peAdd', 'Add friend');
  }

  // Each of these says what it does before it does it.
  const confirm = (a, p, label, what, act) => `<p class="muted pe-what">${what}</p><button class="quiet wide pe-danger" data-a="${act}" data-id="${esc(p.id)}"${off(a)}>${label}</button>`;
  function reportForm(a) {
    return `<form data-f="pereport"><p class="muted pe-what">What’s wrong? Only the person who runs this server sees it.</p>
      <div class="chips">${REASONS.map((r, i) => `<button type="button" class="chip" data-a="peWhy" data-n="${i}" aria-pressed="${a.why === i}">${r}</button>`).join('')}</div>
      <input class="fld pe-note" type="text" name="q" maxlength="300" autocomplete="off" aria-label="Anything to add" placeholder="Anything to add (optional)" value="${esc(a.note || '')}">
      <button class="quiet wide"${a.why === undefined ? ' disabled' : off(a)}>Send report</button></form>`;
  }
  function more(a, p, rel) {
    if (rel === 'me') return '';
    const row = (key, label, inside) => `<button class="li" data-a="peStep" data-n="${key}" aria-expanded="${a.step === key}"><span><b>${label}</b></span></button>${a.step === key ? inside() : ''}`;
    const who = esc(first(p));
    const rows = [
      rel === 'friend' && row('remove', 'Remove friend', () => confirm(a, p, `Remove ${who}`, 'You stop being friends. Books you already share stay.', 'peRemove')),
      rel !== 'blocked' && row('block', 'Block', () => confirm(a, p, `Block ${who}`, 'You stop being friends, leave each other’s books and no longer see each other. They aren’t told.', 'peBlock')),
      row('report', 'Report', () => reportForm(a))
    ];
    return `<button class="pe-dots" data-a="peMore" aria-label="More about ${esc(name(p))}" aria-expanded="${!!a.open}">${DOTS}</button>
      ${a.open ? `<div class="pe-rows">${rows.filter(Boolean).join('')}</div>` : ''}`;
  }

  function personPage(a) {
    const p = a.who = person(a.id) || found.get(a.id) || T.blocked.find(x => x.id === a.id) || a.who;
    if (!p) return '<p class="muted">This person isn’t here any more.</p>';
    const rel = relation(p.id);
    return `<div class="pe-top">${face(p, 'pe-face')}<h3>${esc(name(p))}</h3><p class="muted">${at(p)}</p>${p.bio ? `<p class="pe-bio">${esc(p.bio)}</p>` : ''}</div>
      ${together(p)}
      <div class="pe-main">${mainButtons(a, p, rel)}${a.done ? `<p class="muted pe-done" role="status">${esc(a.done)}</p>` : ''}${error(a)}</div>
      ${more(a, p, rel)}`;
  }

  // ---------- adding a friend ----------
  function result(a) {
    const p = a.found;
    if (!p) return a.err ? `<p class="say sm" role="alert">${esc(a.err)}</p>` : '';
    const rel = relation(p.id);
    const button = rel === 'me' ? '<p class="muted">That’s you.</p>'
      : rel === 'friend' ? `<button class="quiet wide" data-a="peOpen" data-id="${esc(p.id)}">See profile</button>`
      : mainButtons(a, p, rel);
    return `<div class="pe-card"><button class="pe-person" data-a="peOpen" data-id="${esc(p.id)}">${face(p, 'pe-mid')}<span><b>${esc(name(p))}</b><small>${at(p)}</small></span></button>${button}${error(a)}</div>`;
  }
  function addfriend(a) {
    const mine = me(), primary = a.found && ['none', 'asks'].includes(relation(a.found.id));
    return `<h3>Add a friend</h3>
      <form class="pe-find" data-f="pefind"><input class="fld" type="text" name="q" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="search" aria-label="Alias or Gloss ID" placeholder="Alias or Gloss ID" value="${esc(a.q || '')}"><button class="${primary ? 'quiet' : 'btn'}"${off(a)}>Find</button></form>
      <div aria-live="polite">${result(a)}</div>
      <p class="lbl pe-head">Or send a link</p>
      <button class="quiet wide" data-a="peLink"${off(a)}>${navigator.share ? 'Share a link' : 'Copy a link'}</button>
      <p class="muted pe-small">Works for 7 days${T.invites ? '' : ', for people who already use Gloss'}.</p>
      ${a.link ? `<p class="muted pe-link">${esc(a.link)}</p>` : ''}
      ${mine ? `<p class="muted pe-mine">Yours to read out<br><b>${at(mine)}</b> · <b>${esc(mine.id)}</b></p>` : ''}`;
  }

  // An alias or a Gloss ID finds a person. A pasted link or code joins, where tapping a link can't open the app.
  async function find(a, q) {
    const code = LINK.exec(q)?.[1] || (CODE.test(q) ? q : '');
    a.q = q; a.found = null;
    const r = await attempt(code ? {do: 'join', code} : {do: 'find', q});
    if (!r) return;
    if (!code) {
      found.set(r.person.id, r.person);
      a.found = r.person;
    } else {
      a.q = '';
      if (r.c) return X.open('invited', 'half', {c: r.c});
      X.toast(`You and ${r.by.name} are friends now`);
    }
    if (S.arg === a) render();
  }

  // ---------- blocked ----------
  function blocked(a) {
    const rows = T.blocked.map(p => `<div class="li pe-blocked">${face(p, 'pe-mid')}<span><b>${esc(name(p))}</b><small>${at(p)}</small></span><button class="chip" data-a="peUnblock" data-id="${esc(p.id)}" aria-label="Unblock ${esc(name(p))}"${off(a)}>Unblock</button></div>`);
    return `<h3>Blocked people</h3>${error(a)}<div class="pe-rows">${rows.join('') || '<p class="muted">Nobody is blocked.</p>'}</div>`;
  }

  // ---------- rows for the Friends tab ----------
  const friendsHtml = () => T.friends.map(p =>
    `<button class="li go pe-row" data-a="peOpen" data-id="${esc(p.id)}">${face(p, 'pe-mid')}<span><b>${esc(name(p))}</b><small>${at(p)}</small></span><i>${chev}</i></button>`).join('');
  function asksHtml() {
    const asks = T.asks.in.map(p => `<div class="li pe-ask">
      <button class="pe-person" data-a="peOpen" data-id="${esc(p.id)}">${face(p, 'pe-mid')}<span><b>${esc(name(p))}</b><small>Wants to be friends</small></span></button>
      <span class="pe-pair"><button class="chip pe-yes" data-a="peAccept" data-id="${esc(p.id)}" aria-label="Accept ${esc(name(p))}">Accept</button><button class="chip" data-a="peNotNow" data-id="${esc(p.id)}" aria-label="Not now, ${esc(name(p))}">Not now</button></span></div>`);
    const sent = T.asks.out.map(p => `<button class="pe-sent" data-a="peOpen" data-id="${esc(p.id)}">Waiting for ${esc(name(p))} to answer</button>`);
    return asks.join('') + sent.join('');
  }
  // From a row, where there is no screen of its own to say what went wrong.
  async function answer(b, yes) {
    b.disabled = true;
    try { await act({do: 'answer', id: b.dataset.id, yes}); }
    catch (e) { b.disabled = false; X.toast(words(e)); }
  }

  // ---------- what the taps do ----------
  function back() {
    const f = S.arg?.from;
    if (f) X.open(f.kind, 'half', f.arg); else X.closeSheet();
  }
  // A change to how I am with someone, then the screen says how it went.
  async function relate(op, done) {
    const a = state();
    if (!await attempt(op)) return;
    a.done = done; a.step = ''; a.open = false;
    if (S.arg === a) render();
  }
  // A person opens from the Friends tab, or from another of these screens with the way back to it.
  function openPerson(b) {
    const arg = {id: b.dataset.id};
    if (!PAGES[S.kind]) return X.open('person', 'half', arg);
    into('person', arg, S.kind === 'addfriend' ? 'Add a friend' : 'Back');
  }
  // What just opened at the bottom comes into view.
  function reveal() {
    setTimeout(() => body.querySelector('.pe-dots+.pe-rows')?.scrollIntoView({block: 'nearest', behavior: X.calm ? 'auto' : 'smooth'}), 190);
  }

  const A = {
    peBack: back,
    peYou: () => into('you', {}, 'Profile'),
    pePic: () => into('youpic', {}, 'My profile'),
    peBlocked: () => into('blocked', {}, 'My profile'),
    peOpen: openPerson,
    peTint: b => choose('tint', 'tint', +b.dataset.n),
    peShow: b => choose('show', 'showPlace', b.getAttribute('aria-pressed') !== 'true'),
    peCopy: () => copy(me().id),
    peShare: share,
    peLink: share,
    pePick: () => body.querySelector('[data-c=pefile]').click(),
    peDrop: () => { delete state().crop; render(); },
    peUse: () => picture({data: jpeg(state().crop)}),
    peFrom: b => picture({from: b.dataset.n}),
    peCircle: b => X.open('circle', 'half', {id: b.dataset.id}),
    peRead: b => X.open('share', 'half', {with: b.dataset.id}),
    peAdd: b => relate({do: 'ask', id: b.dataset.id}, ''),
    peYes: b => relate({do: 'answer', id: b.dataset.id, yes: true}, 'You’re friends now.'),
    peNo: b => relate({do: 'answer', id: b.dataset.id, yes: false}, ''),
    peMore: () => { const a = state(); a.open = !a.open; a.step = ''; render(); reveal(); },
    peStep: b => { const a = state(); a.step = a.step === b.dataset.n ? '' : b.dataset.n; a.done = a.err = ''; render(); reveal(); },
    peRemove: b => relate({do: 'unfriend', id: b.dataset.id}, 'Removed from your friends.'),
    peBlock: b => relate({do: 'block', id: b.dataset.id}, 'Blocked.'),
    peUnblock: b => relate({do: 'unblock', id: b.dataset.id}, 'Unblocked.'),
    peWhy: b => { const a = state(); a.why = +b.dataset.n; render(); },
    peAccept: b => answer(b, true),
    peNotNow: b => answer(b, false)
  };

  const FORMS = {
    pedone: () => document.activeElement?.blur(),
    pefind(f) {
      const q = f.elements.q.value.trim();
      if (!q) return;
      document.activeElement?.blur();
      find(state(), q);
    },
    pereport() {
      const a = state();
      if (a.why === undefined) return;
      document.activeElement?.blur();
      const why = REASONS[a.why] + (a.note?.trim() ? ': ' + a.note.trim() : '');
      relate({do: 'report', id: a.id, why}, 'Report sent.');
    }
  };

  // ---------- typing, leaving a field, moving the photo ----------
  body.addEventListener('input', e => {
    const t = e.target;
    if (t.classList.contains('pe-fld')) {
      const a = state(), key = t.dataset.k;
      (a.draft ||= {})[key] = t.value;
      if (key === 'handle' && me()) check(a, cleaned(key, t.value));
      else say(a, key, '');
    } else if (t.classList.contains('pe-note')) {
      state().note = t.value;
    } else if (t.classList.contains('pe-zoom') && S.arg?.crop) {
      S.arg.crop.z = +t.value;
      hold(S.arg.crop); paint();
    }
  });
  // Each field saves by itself when it is left, also when the sheet closes under it.
  let last; // The argument of the sheet that held the field; on closing, the sheet has already moved on.
  body.addEventListener('focusin', e => { if (e.target.classList.contains('pe-fld')) last = S.arg; });
  body.addEventListener('focusout', e => {
    const t = e.target;
    if (t.classList.contains('pe-fld') && last?.draft?.[t.dataset.k] !== undefined) save(last, t.dataset.k, t.value);
  });

  let from = null;
  const stage = e => e.target.classList?.contains('pe-stage');
  // The sheet must not move with the finger that moves the photo.
  for (const type of ['touchstart', 'mousedown']) body.addEventListener(type, e => { if (stage(e)) e.stopPropagation(); }, {passive: true});
  body.addEventListener('pointerdown', e => {
    if (!stage(e)) return;
    from = [e.clientX, e.clientY];
    e.target.setPointerCapture(e.pointerId);
  });
  body.addEventListener('pointermove', e => {
    if (!from || !stage(e)) return;
    move(e.clientX - from[0], e.clientY - from[1]);
    from = [e.clientX, e.clientY];
  });
  for (const type of ['pointerup', 'pointercancel']) body.addEventListener(type, () => from = null);
  body.addEventListener('keydown', e => {
    const d = stage(e) && {ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8]}[e.key];
    if (d) { e.preventDefault(); move(...d); }
  });

  const PAGES = {you, youpic, person: personPage, addfriend, blocked};
  return {
    KINDS: Object.fromEntries(Object.keys(PAGES).map(k => [k, render])),
    A, FORMS,
    CH: {pefile(_, input) { const file = input.files[0]; input.value = ''; if (file) picked(file); }},
    NAMES: {you: 'My profile', youpic: 'Change picture', person: 'Person', addfriend: 'Add a friend', blocked: 'Blocked people'},
    EXP: [], friendsHtml, asksHtml
  };
}
