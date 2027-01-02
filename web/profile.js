// Profile and the screens behind its rows: Sync, Answers, Reading, Data and About. Signing in and the state of sync are in me.js.
import {esc} from './covers.js';
import {Who, server} from './where.js';
import * as sync from './sync.js';
import {st} from './sync.js';
import {signedIn} from './plan-sheet.js';
import {SHARED} from './leave.js';
import {T, face} from './together.js';

export const size = n => n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? Math.round(n / 1e6) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const initial = u => Array.from((u?.name || u?.email || '').trim())[0]?.toUpperCase() || '';

function ago(t) {
  const m = Math.floor((Date.now() - t) / 6e4);
  return !t ? 'Not yet' : m < 1 ? 'Just now' : m < 60 ? plural(m, 'minute') + ' ago' : m < 1440 ? plural(Math.floor(m / 60), 'hour') + ' ago' : plural(Math.floor(m / 1440), 'day') + ' ago';
}

export function profile({S, I, IC, chev, prefs, personal, signIn, reason, line, more}) {
  let used; // What Gloss takes up on this device, when the browser says.
  const measure = async () => { const e = await navigator.storage?.estimate?.(); if (e?.usage === undefined || e.usage === used) return false; used = e.usage; return true; };

  const row = (name, value = '', act = '', small = '') => {
    const inner = `<span><b>${name}</b>${small ? `<small>${small}</small>` : ''}</span>`;
    return act ? `<button class="li go" ${act}>${inner}<i>${value}${chev}</i></button>` : `<div class="li">${inner}<i>${value}</i></div>`;
  };
  const page = k => `data-a="pd" data-k="${k}"`;
  const seg = (k, list, on) => `<div class="seg">${list.map(([v, n]) => `<button data-a="set" data-k="${k}" data-n="${v}" aria-pressed="${on === v}">${n}</button>`).join('')}</div>`;
  const select = (label, c, options) => `<label class="li"><span><b>${label}</b></span><select data-c="${c}">${options}</select></label>`;
  const back = () => S.arg?.from ? `<button class="back" data-a="pback">${I(IC.back)}${S.arg.from.t}</button>` : '';

  const answersValue = u => signedIn() ? 'ChatGPT' : u?.owner ? 'On' : 'Sign in';

  function root() {
    const u = Who.user, why = u && reason();
    const mine = u && T.on && T.me; // Reading together gives a profile of its own, and Sync a row of its own.
    const account = () => `<small>${esc(u.email || 'Signed in with a password')}</small><small>${esc(line())}</small>`;
    const who = mine ? `
      <button class="li go who" data-a="peYou">
        ${face(mine)}
        <span><b>${esc(mine.name)}</b><small>@${esc(mine.handle)}</small>${account()}</span>
        <i>${chev}</i>
      </button>` : u && `
      <button class="li go who" ${page('sync')}>
        <span class="face" aria-hidden="true">${esc(initial(u)) || I(IC.me)}</span>
        <span><b>${esc(u.name || (u.owner ? 'Your library' : 'Your account'))}</b>${account()}</span>
        <i>${chev}</i>
      </button>`;
    const top = !u ? signIn() : `
      ${why ? `<p class="say sm" role="alert">${esc(why)}</p><button class="quiet wide" data-a="syncnow">Try again</button><div class="gap"></div>` : ''}
      ${who}`;
    return `${top}
      <div class="rows-me">
        ${mine ? row('Sync', '', page('sync')) : ''}
        ${row('Answers', answersValue(u), page('answers'))}
        ${row('Reading', prefs().look, page('reading'))}
        ${row('Data', u ? size(u.stored) : used === undefined ? '' : size(used), page('data'))}
        ${row('About', '', page('about'))}
      </div>
      ${u ? '<button class="quiet wide" data-a="out2">Sign out</button><p class="muted note">If you sign out, your books and notes stay on this device.</p>' : ''}
      ${!u ? '' : u.owner ? `<p class="muted note">${SHARED}</p>` : '<button class="next other" data-a="delaccount">Delete account</button>'}`;
  }

  function syncPage() {
    const q = sync.waiting(), books = prefs().books, up = st.up && books.find(b => b.id === st.up.id), down = books.find(b => b.id in st.down), away = books.filter(b => b.away && !b.off).length, why = reason();
    return `<h3>Sync</h3>
      ${why ? `<p class="say sm">${esc(why)}</p>` : ''}
      ${row('Last synced', ago(st.acct?.at))}
      ${up ? row('Sending', Math.round(st.up.p * 100) + '%', '', esc(up.t)) : down ? row('Downloading', '', '', esc(down.t)) : st.busy ? row('Now', 'Syncing') : ''}
      ${q ? row('Still to send', plural(q, 'change')) : ''}
      ${away ? row('Still to download', plural(away, 'book')) : ''}
      <div class="actions"><button class="btn" data-a="syncnow">Sync now</button></div>`;
  }

  function answersPage() {
    const {LANGS, wide} = prefs();
    return `<h3>Answers</h3>
      <div id="aistate">${personal.html()}</div>
      ${select('My language', 'lang', Object.entries(LANGS).map(([k, n]) => `<option value="${k}"${k === S.lang ? ' selected' : ''}>${n}</option>`).join(''))}
      ${S.lang !== 'en' ? `<p class="lbl over">Explain things in</p>${seg('mine', [[0, 'English'], [1, LANGS[S.lang]]], S.mine)}` : ''}
      ${row('Saved prompts', '', 'data-a="myprompts"')}
      <p class="lbl over">Open answers in</p>
      ${wide ? seg('openIn', [[0, 'Panel'], [2, 'Full screen']], S.openIn === 2 ? 2 : 0) : seg('openIn', [[0, 'Sheet'], [1, 'Tall sheet'], [2, 'Full screen']], S.openIn)}`;
  }

  // Automatic, the device's own, the offline one where it can speak the book's language, then each voice the device lists.
  function voiceRow() {
    const {voices, lang} = prefs(), kokoro = /^(en|es)(-|$)/i.test(lang);
    const option = (v, n) => `<option value="${esc(v)}"${v === S.voice ? ' selected' : ''}>${n}</option>`;
    const options = `<option value="">Automatic</option>` + option('device', 'Device voice') +
      (kokoro || S.voice === 'kokoro' ? option('kokoro', 'Offline voice (English and Spanish)') : '') +
      voices.map(v => option(v.voiceURI, esc(v.name.replace(/\s*\(.*/, '')))).join('');
    return select('Reading voice', 'voice', options);
  }

  function readingPage() {
    const {look, margins} = prefs();
    return `<h3>Reading</h3>
      ${row('Look', look, 'data-a="look"')}
      ${margins}
      ${voiceRow()}
      <p class="lbl over">Pause at the end of a chapter</p>
      ${seg('pauseEnd', [[0, 'No'], [1, 'Yes']], S.pauseEnd)}`;
  }

  function dataPage() {
    const u = Who.user;
    return `<h3>Data</h3>
      ${u ? row('Books and notes', u.owner ? `${size(u.stored)}, no limit` : `${size(u.stored)} of ${size(u.room)}`, '', 'In your account') : '<p class="muted what">Your books and notes are kept on this device.</p>'}
      ${used === undefined ? '' : row('This device', size(used), '', 'Used by Gloss')}
      ${row('Download my data', '', 'data-a="takeout"')}`;
  }

  // Pages of the Gloss this library is kept on. They open outside the app.
  const link = (name, path) => `<a class="li go" href="${esc(server())}${path}" target="_blank" rel="noopener"><span><b>${name}</b></span><i>${chev}</i></a>`;

  const aboutPage = () => `<h3>About</h3>
    <ul class="tk"><li>Hold a sentence to ask about it.</li><li>Tap the middle of a page for the controls.</li><li>Tap the left or right edge to turn the page.</li></ul>
    ${link('Help', '/support')}
    ${link('Privacy', '/privacy')}
    ${row('Version', esc(__VERSION__))}`;

  const PAGES = {sync: syncPage, answers: answersPage, reading: readingPage, data: dataPage, about: aboutPage, ...more};
  // These are about an account, so without one there is only Profile.
  const NEEDS = ['sync', 'delete', 'delete2'];
  return {back, measure, html() {
    const k = S.arg?.p, f = PAGES[k];
    return f && (Who.user && !(Who.user.owner && k.startsWith('delete')) || !NEEDS.includes(k)) ? back() + f() : root();
  }};
}
