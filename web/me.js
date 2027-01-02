// Signing in and out, the state of sync, and which server the app uses. profile.js draws Profile and the screens behind it.
import {planSheet} from './plan-sheet.js'; import {profile, plural, initial} from './profile.js'; import {leave} from './leave.js'; import {takeout} from './takeout.js';
import {joinLine, joinLater} from './shared.js';
import {esc} from './covers.js'; import * as TOG from './together.js'; import {Who, server, host, address, api} from './where.js'; import * as sync from './sync.js'; import {st} from './sync.js';
const G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
// What went wrong, in plain words. The keys are the server's short codes.
const SAY = {net: 'You need a connection for this.', password: 'That password isn’t right.', slow: 'Too many tries. Wait a few minutes and try again.', expired: 'That took too long. Try again.', cancelled: '', failed: 'That didn’t work. Try again in a moment.', unverified: 'Google hasn’t confirmed that email address yet. Confirm it with Google, then try again.', closed: 'This Gloss is private, and that Google account isn’t on its list. No account was made. You can still read here without one.', storage: 'Your account is full. Remove a book from all devices and the rest will follow.', space: 'There’s no room left to sync, so new changes wait on this device.'};
export const words = c => SAY[c] ?? SAY.failed, can = () => !!(st.info?.google || st.info?.password);
export function setup({S, $, N, I, IC, chev, prefs, open, toast, body, put, grow, closeSheet, view, books, flush}) {
  const tell = (id, m) => { const e = $('#' + id, body) || $('#welcomeMessage'); if (e) { e.textContent = m; grow(); } };
  const personal = planSheet(() => show());
  function signIn() {
    const i = st.info, own = st.acct?.user, who = own?.email || own?.name;
    return `<h3>Your books on every device</h3>${st.ended ? '<p class="say sm">You were signed out here. Your books and notes are still on this device.</p>' : ''}<p class="muted">Sign in, and your books, your place, highlights and notes are the same everywhere. You can also read without an account.</p>${!i ? `<button class="quiet wide" data-a="ask4">${navigator.onLine === false ? 'You’re offline. Try again' : 'Try again'}</button>` : !can() ? '<p class="muted note">Signing in isn’t available right now. Everything stays on this device.</p>' : `${i.google ? `<button class="goog" data-a="google"><span>${G}</span>Continue with Google</button>` : ''}`}<p class="muted" id="mm" role="status">${esc(S.meSay || '')}</p>${st.acct && who ? `<p class="muted note">The books here belong to ${esc(who)}. A different account gets a library of its own on this device.</p>` : i && can() && !i.open ? '<p class="muted note">Only invited accounts can sign in here.</p>' : ''}${others()}`;
  }
  // The password, and in the app another address, wait behind one quiet link.
  const others = () => N || st.info?.password ? '<button class="next other" data-a="other">Other ways to sign in</button>' : '';
  // What went wrong with sync, when something did. Waiting for a connection is not a failure.
  const offline = () => navigator.onLine === false || st.err === 'net';
  const reason = () => /storage|space/.test(st.err) ? SAY[st.err] : st.err && st.err !== 'net' ? 'Sync didn’t work. Your changes are safe on this device.' : sync.fileError() ? 'A book didn’t finish syncing. Your changes are safe on this device.' : '';
  function status() {
    if (!Who.user) return st.ended ? 'Sign in again' : 'Sign in';
    if (offline()) return 'Offline, will sync later';
    if (st.err || sync.fileError()) return 'Sync failed';
    const pending = books().filter(b => !b.off && (b.away || !b.file));
    if (navigator.connection?.saveData && !st.busy && !sync.waiting() && pending.length &&
        pending.every(b => b.away && b.file && !(b.id in st.down))) return 'Download on tap';
    if (pending.length) return 'Syncing · ' + plural(pending.length, 'book');
    return st.busy || sync.waiting() || !st.acct?.at ? 'Syncing' : 'Synced';
  }
  // The same state as a line in Profile, with a little more said.
  function line() {
    const q = sync.waiting(), s = status(), at = st.acct?.at;
    if (offline()) return q ? `Offline, ${plural(q, 'change')} to send` : s;
    if (st.up) return `Sending ${Math.round(st.up.p * 100)}%`;
    if (Object.keys(st.down).length) return 'Downloading';
    if (s === 'Sync failed' || st.busy) return s;
    if (q) return `${plural(q, 'change')} to send`;
    if (s !== 'Synced' || !at) return s;
    const m = Math.floor((Date.now() - at) / 6e4);
    return 'Synced ' + (m < 1 ? 'just now' : m < 60 ? plural(m, 'minute') + ' ago' : m < 1440 ? plural(Math.floor(m / 60), 'hour') + ' ago' : plural(Math.floor(m / 1440), 'day') + ' ago');
  }
  const gone = leave({S, show: () => show(), open, toast, closeSheet, flush, books}), data = takeout({S, show: () => show(), open, flush});
  const P = profile({S, I, IC, chev, prefs, personal, signIn, reason, line, more: {...gone.pages, ...data.pages}});
  // The avatar. A dot says something needs a look: sync failed, the server signed this device out, or changes wait for a connection.
  const face = () => ({label: 'Profile, ' + status(), dot: Who.user ? !!(reason() || offline() && sync.waiting()) : !!st.ended, html: TOG.T.on && TOG.T.me?.pic ? TOG.face(TOG.T.me) : initial(Who.user) ? `<span>${esc(initial(Who.user))}</span>` : I(IC.me)});
  const corner = () => { const f = face(); return `<div class="corner"><button class="ic" data-a="add" aria-label="Add a book">${I(IC.plus)}</button><button class="mee${f.dot ? ' dot' : ''}" data-a="me" aria-label="${f.label}">${f.html}</button></div>`; };
  const KINDS = {
    me() { if (!$('#me', body)) seen = ''; put('', `<div id="me">${P.html()}</div>`); $('#me').h = P.html(); P.measure().then(more => more && show()); if (st.info === null) sync.refresh().then(show); else show(); },
    other() {
      const password = st.info?.password;
      put('', `${P.back()}<h3>Other ways to sign in</h3>${password ? `<p class="muted what">Sign in with a password</p><form data-f="pass" class="pw"><input type="text" name="u" autocomplete="username" value="${esc(host() || location.host)}" hidden><input class="fld" type="password" name="q" autocomplete="current-password" aria-label="Password" placeholder="Password"><button class="btn">Sign in</button></form><p class="muted" id="mm" role="status">${esc(S.meSay || '')}</p>` : ''}${N ? '<button class="next other" data-a="server">Use another address</button>' : ''}`);
    },
    server() { put('', `${P.back()}<h3>Use another address</h3><p class="muted" style="margin-bottom:14px">If you have your own copy of Gloss on the web, enter its address. Your books and notes are then kept there. ${Who.user ? 'Changing it signs you out here. ' : ''}The books on this device stay.</p><form data-f="server"><input class="fld" name="q" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Web address" placeholder="https://gloss.example.com" value="${esc(server())}"><button class="btn" style="margin-top:12px">Use this address</button></form>${server() === address('') ? '' : `<button class="quiet wide" data-a="home">Go back to ${esc(host(address('')))}</button>`}<p class="muted" id="sm" role="status" style="margin-top:12px"></p>`); }
  };
  // While the sheet is open it follows what happens, but never under someone's typing.
  let seen = '', skipped = false;
  try { skipped = !!localStorage.getItem('readLocal'); } catch {}
  function show() {
    const f = face();
    for (const b of document.querySelectorAll('.mee')) {
      if (b.getAttribute('aria-label') !== f.label) b.setAttribute('aria-label', f.label);
      if (b.h !== f.html) b.innerHTML = b.h = f.html;
      b.classList.toggle('dot', f.dot);
    }
    const e = S.kind === 'me' && $('#me'), now = `${st.acct?.at} ${books().filter(b => b.file).length}`; if (e && Who.user && !st.busy && !st.up && seen !== now) { seen = now; sync.refresh(); } if (!e || /INPUT|SELECT/.test(document.activeElement?.tagName)) return; const h = P.html(); if (e.h !== h) { e.h = h; e.innerHTML = h; grow(); } }
  const attempt = async f => { S.meSay = ''; tell('mm', 'One moment…'); try { await f(); document.activeElement?.blur?.(); show(); if (Who.user) { closeSheet(); view('lib'); } } catch (e) { if (!e.code) console.warn(e); S.meSay = words(e.code || 'failed'); tell('mm', S.meSay); } };
  async function use(q) { const a = address(q); if (a === null) return tell('sm', 'That address doesn’t look right. It starts with https://'); tell('sm', 'Checking…'); let j; try { j = await (await fetch(a + '/api/me', {credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(10000)})).json(); } catch {} if (!j?.gloss) return tell('sm', 'There’s no Gloss at that address, or it can’t be reached right now.'); await flush(); await sync.move(a); S.meSay = ''; open('me', 'half'); }
  // Where a screen was opened from, so that its back row can return there.
  const from = t => ({kind: S.kind, arg: S.arg, t});
  TOG.listen(() => show()); // my name and picture can change here or on another device
  return {KINDS, show, corner, back: P.back, A: {
    ...personal.actions, ...gone.actions, ...data.actions,
    me: () => { S.meSay = ''; open('me', 'half'); },
    pd: b => open('me', 'half', {p: b.dataset.k, from: S.kind === 'type' ? from('Text') : {kind: 'me', t: 'Profile'}}),
    pback() { const f = S.arg.from, was = S.arg.p; open(f.kind, 'half', f.arg); $(`[data-k="${was}"]`, body)?.focus({preventScroll: true}); },
    look: () => open('look', 'half', {from: from(S.kind === 'type' ? 'Text' : 'Reading')}),
    myprompts: () => open('prompts', 'half', {from: {kind: 'me', arg: S.arg}}),
    other: () => { S.meSay = ''; open('other', 'half', S.kind === 'me' ? {from: from('Profile')} : undefined); },
    server: () => open('server', 'half', S.kind === 'other' ? {from: from('Back')} : undefined), home: () => use(''), ask4: async () => { tell('mm', 'One moment…'); if (!await sync.refresh()) tell('mm', words('net')); show(); }, google: () => attempt(async () => { await flush(); await sync.google(); }), syncnow: () => { sync.retrySync(); show(); }, nome: () => { joinLater(); skipped = true; try { localStorage.setItem('readLocal', '1'); } catch {} view('lib'); },
    async out2(b) { b.textContent = 'Signing out…'; await flush(); await Promise.race([sync.run(), new Promise(r => setTimeout(r, 4000))]); await sync.out(); closeSheet(); toast('Signed out. Your books and notes are still here.'); }
  }, FORMS: {pass(f) { const q = f.elements.q.value; if (q) attempt(() => sync.password(q)); }, server(f) { use(f.elements.q.value); }},
  welcome() {
    if (st.storageBlocked) return '<div role="alert">Gloss can’t open your library. Allow storage for this site and reload.</div>';
    const invited = joinLine(); // an invite link is worth showing even to someone who reads without an account
    if (Who.user || st.acct || skipped && !invited) return '';
    if (!st.ready && !st.info) return '<div role="status">Opening Gloss…</div>';
    if (st.info && !can() && !N) return '';
    const online = navigator.onLine && st.info;
    return `<div class="intro"><h1>Gloss</h1>
      <p>Read any book and understand it, one passage at a time.</p>
      <small>${online ? 'Sign in to sync your books, notes and reading place.' : 'You’re offline. You can sign in later.'}</small>
      ${invited ? `<p class="shwel">${esc(invited)}</p>` : ''}
      ${online && st.info.google ? `<button class="goog" data-a="google"><span>${G}</span>Continue with Google</button>` : ''}
      ${!online ? '<button class="quiet wide" data-a="ask4">Try again</button>' : ''}
      <button class="quiet wide" data-a="nome">Read without an account</button>
      <div role="status" id="welcomeMessage">${esc(S.meSay || '')}</div>
      ${others()}
    </div>`;
  }};
}
