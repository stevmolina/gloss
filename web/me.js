import {planSheet} from './plan-sheet.js';
// The account sheet: signing in, what is in step, signing out, and which server the app uses.
import {esc} from './covers.js'; import {Who, server, host, address, api} from './where.js'; import * as sync from './sync.js'; import {st} from './sync.js';
const G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
// What went wrong, in plain words. The keys are the server's short codes.
const SAY = {net: 'You need a connection for this.', password: 'That password isn’t right.', slow: 'Too many tries. Wait a few minutes and try again.', expired: 'That took too long. Try again.', cancelled: '', failed: 'That didn’t work. Try again in a moment.', unverified: 'Google hasn’t confirmed that email address yet. Confirm it with Google, then try again.', closed: 'This Gloss is private, and that Google account isn’t on its list. No account was made. You can still read here without one.', storage: 'Your account is full. Remove a book from all devices and the rest will follow.', space: 'The server has no room left, so new changes wait on this device.'};
export const words = c => SAY[c] ?? SAY.failed, can = () => !!(st.info?.google || st.info?.password);
const size = n => n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? Math.round(n / 1e6) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB', plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function ago(t) { const m = Math.floor((Date.now() - t) / 6e4); return !t ? 'Not yet' : m < 1 ? 'Just now' : m < 60 ? plural(m, 'minute') + ' ago' : m < 1440 ? plural(Math.floor(m / 60), 'hour') + ' ago' : plural(Math.floor(m / 1440), 'day') + ' ago'; }

export function setup({S, $, N, open, toast, body, put, grow, closeSheet, view, books, flush}) {
  const li = (a, b, x = '') => `<div class="li"><span><b>${a}</b>${x}</span><i>${b}</i></div>`, place = () => N ? `<button class="li" data-a="server"><span><b>Server</b></span><i>${esc(host())}</i></button>` : '';
  // The server says which AI answers, and what steps in when it can't.
  const by = s => { const [who, more] = (s || 'On').split(' · '); return [esc(who), more ? `<small>${esc(more)}</small>` : '']; };
  const tell = (id, m) => { const e = $('#' + id, body) || $('#welcomeMessage'); if (e) { e.textContent = m; grow(); } };
  const personal = planSheet(show);
  function sheet() {
    const u = Who.user, i = st.info, away = books().filter(b => b.away && !b.off).length; if (!u) { const own = st.acct?.user, who = own?.email || own?.name;
      return `<h3>Your books on every device</h3>${st.ended ? '<p class="say sm">You were signed out here. Your books and notes are still on this device.</p>' : ''}<p class="muted">Sign in, and your books, your place, highlights and notes are the same everywhere. You can also read without an account.</p>${!i ? `<button class="quiet wide" data-a="ask4">${navigator.onLine === false ? 'You’re offline. Try again' : 'Try again'}</button>` : !can() ? '<p class="muted note">This server has no accounts, so everything stays on this device.</p>' : `${i.google ? `<button class="goog" data-a="google"><span>${G}</span>Continue with Google</button>` : ''}${i.google && i.password ? '<p class="or"><span>or</span></p>' : ''}${i.password ? `<form data-f="pass" class="pw"><input type="text" name="u" autocomplete="username" value="${esc(host() || location.host)}" hidden><input class="fld" type="password" name="q" autocomplete="current-password" aria-label="Password" placeholder="Password"><button class="btn">Sign in</button></form>` : ''}`}<p class="muted" id="mm" role="status">${esc(S.meSay || '')}</p>${st.acct && who ? `<p class="muted note">The books here belong to ${esc(who)}. A different account gets a library of its own on this device.</p>` : i && can() && !i.open ? '<p class="muted note">This Gloss is private. Only its owner can sign in.</p>' : ''}${personal.html()}${place()}`; }
    const q = sync.waiting(), up = st.up && books().find(b => b.id === st.up.id), n = Object.keys(st.down).length, now = st.err === 'net' || navigator.onLine === false ? 'Waiting for a connection' : up ? `Sending ${Math.round(st.up.p * 100)}%` : n ? 'Downloading' : st.busy ? 'Syncing' : st.err ? 'Stopped' : ago(st.acct?.at);
    const more = up ? `<small>${esc(up.t)}</small>` : n ? `<small>${esc(books().find(b => b.id in st.down)?.t || '')}</small>` : q && !st.busy ? `<small>${plural(q, 'change')} to send</small>` : away ? `<small>${plural(away, 'book')} still to download</small>` : '';
    return `<h3>${esc(u.name || (u.owner ? 'Your library' : 'Your account'))}</h3><p class="muted">${esc(u.email || 'Signed in with the server’s password')}</p>${/storage|space/.test(st.err) ? `<p class="say sm">${esc(SAY[st.err])}</p>` : ''}<div class="gap"></div>${li('Last synced', esc(now), more)}${u.owner ? li('Answers', ...by(u.answers)) : personal.html()}${li('Books and notes', u.owner ? `${size(u.stored)}, no limit` : `${size(u.stored)} of ${size(u.room)}`)}${place()}<div class="row-a"><button class="quiet" data-a="out2">Sign out</button><button class="btn" data-a="syncnow">Sync now</button></div><p class="muted note">If you sign out, your books and notes stay on this device.</p>`;
  }
  const KINDS = {
    me() { put('', `<div id="me">${sheet()}</div>`); $('#me').h = sheet(); seen = ''; if (st.info === null) sync.refresh().then(show); else show(); },
    server() { put('', `<h3>Your own server</h3><p class="muted" style="margin-bottom:14px">Gloss can run on a server of yours, and your books and notes are then kept there. ${Who.user ? 'Changing it signs you out here. ' : ''}The books on this device stay.</p><form data-f="server"><input class="fld" name="q" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Server address" placeholder="https://gloss.example.com" value="${esc(server())}"><button class="btn" style="margin-top:12px">Use this server</button></form>${server() === address('') ? '' : `<button class="quiet wide" data-a="home">Go back to ${esc(host(address('')))}</button>`}<p class="muted" id="sm" role="status" style="margin-top:12px"></p>`); }
  };
  // While the sheet is open it follows what happens, but never under someone's typing.
  let seen = '', skipped = false;
  try { skipped = !!localStorage.getItem('readLocal'); } catch {}
  function status() {
    if (!Who.user) return st.ended ? 'Sign in again' : 'Sign in';
    if (!navigator.onLine || st.err === 'net') return 'Offline, will sync later';
    if (st.err || sync.fileError()) return 'Sync failed · Retry';
    const pending = books().filter(b => !b.off && (b.away || !b.file));
    if (navigator.connection?.saveData && !st.busy && !sync.waiting() && pending.length &&
        pending.every(b => b.away && b.file && !(b.id in st.down))) return 'Download on tap';
    if (pending.length) return 'Syncing · ' + plural(pending.length, 'book');
    return st.busy || sync.waiting() || !st.acct?.at ? 'Syncing' : 'Synced';
  }
  function show() {
    const b = $('#tabs .mee'), label = status();
    if (b.textContent !== label) b.textContent = label;
    b.dataset.a = label.includes('Retry') ? 'syncnow' : 'me';
    b.classList.toggle('on', !Who.user || !!st.err);
    const e = S.kind === 'me' && $('#me'), now = `${st.acct?.at} ${books().filter(b => b.file).length}`; if (e && Who.user && !st.busy && !st.up && seen !== now) { seen = now; sync.refresh(); } if (!e || /INPUT/.test(document.activeElement?.tagName)) return; const h = sheet(); if (e.h !== h) { e.h = h; e.innerHTML = h; grow(); } }
  const attempt = async f => { S.meSay = ''; tell('mm', 'One moment…'); try { await f(); document.activeElement?.blur?.(); show(); if (Who.user) { closeSheet(); view('lib'); } } catch (e) { if (!e.code) console.warn(e); S.meSay = words(e.code || 'failed'); tell('mm', S.meSay); } };
  async function use(q) { const a = address(q); if (a === null) return tell('sm', 'That address doesn’t look right. It starts with https://'); tell('sm', 'Checking…'); let j; try { j = await (await fetch(a + '/api/me', {credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(10000)})).json(); } catch {} if (!j?.gloss) return tell('sm', 'There’s no Gloss at that address, or it can’t be reached right now.'); await flush(); await sync.move(a); S.meSay = ''; open('me', 'half'); }
  return {KINDS, show, A: {
    ...personal.actions,
    me: () => { S.meSay = ''; open('me', 'half'); }, server: () => open('server', 'half'), home: () => use(''), ask4: async () => { tell('mm', 'One moment…'); if (!await sync.refresh()) tell('mm', words('net')); show(); }, google: () => attempt(async () => { await flush(); await sync.google(); }), syncnow: () => { sync.retrySync(); show(); }, nome: () => { skipped = true; try { localStorage.setItem('readLocal', '1'); } catch {} view('lib'); },
    async out2(b) { b.textContent = 'Signing out…'; await flush(); await Promise.race([sync.run(), new Promise(r => setTimeout(r, 4000))]); await sync.out(); closeSheet(); toast('Signed out. Your books and notes are still here.'); }
  }, FORMS: {pass(f) { const q = f.elements.q.value; if (q) attempt(() => sync.password(q)); }, server(f) { use(f.elements.q.value); }},
  welcome() {
    if (st.storageBlocked) return '<div role="alert">Gloss can’t open your library. Allow storage for this site and reload.</div>';
    if (Who.user || st.acct || skipped) return '';
    if (!st.ready && !st.info) return '<div role="status">Opening Gloss…</div>';
    if (st.info && !can() && !N) return '';
    const online = navigator.onLine && st.info;
    return `<div class="intro"><h1>Gloss</h1>
      <p>Read any book and understand it, one passage at a time.</p>
      <small>${online ? 'Sign in to sync your books, notes and reading place.' : 'You’re offline. You can sign in later.'}</small>
      ${online && st.info.google ? `<button class="goog" data-a="google"><span>${G}</span>Continue with Google</button>` : ''}
      ${!online ? '<button class="quiet wide" data-a="ask4">Try again</button>' : st.info.password ? '<button class="quiet wide" data-a="me">Use server password</button>' : ''}
      <button class="quiet wide" data-a="nome">Read without an account</button>
      <div role="status" id="welcomeMessage">${esc(S.meSay || '')}</div>
      ${N ? '<button class="next" data-a="server">Use your own server</button>' : ''}
    </div>`;
  }};
}
