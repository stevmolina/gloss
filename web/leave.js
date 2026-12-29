// Deleting the account, in two screens that cannot be passed by tapping one place twice. sync.js does the work.
import {esc} from './covers.js';
import {Who} from './where.js';
import * as sync from './sync.js';
import {plan} from './plan.js';
import {plural} from './profile.js';

export const SHARED = 'This library is shared with other sign-ins, so it can’t be deleted from here.';
const TOLD = {
  keep: 'Your account is deleted. Your books and notes are still on this device.',
  remove: 'Your account is deleted, and your books are removed from this device.',
  lost: 'You’re signed out, most likely because your account is already deleted. Your books and notes are still on this device.',
  out: 'You’re signed out, so nothing was deleted from here. Sign in again to delete your account.'
};

export function leave({S, show, open, toast, closeSheet, flush, books}) {
  let keep = true, busy = false, message = '';
  const to = (p, t) => open('me', 'half', {p, from: {kind: 'me', arg: S.arg, t}});

  // Said once, after the app has started again.
  const told = sync.deleted();
  if (told) setTimeout(() => toast(TOLD[told] || TOLD.lost), 400);

  // The ChatGPT sign-in on an iPhone belongs to this account here. Left in place, no other account could use it.
  const forget = async () => {
    if (!__APP__) return;
    try {
      await plan.run('status');
      if (plan.connected) await plan.run('disconnect');
    } catch (e) { console.warn(e); }
  };

  function first() {
    const away = books().filter(b => b.away).length;
    const choose = (on, name) => `<button data-a="keepbooks" data-n="${on}" aria-pressed="${+keep === on}">${name}</button>`;
    return `<h3>Delete account</h3>
      <p class="muted what">This deletes your books and notes from your account and signs you out on every device. It can’t be undone.</p>
      <button class="quiet wide" data-a="takeout">Download my data first</button>
      <p class="lbl over">What about the books on this device?</p>
      <div class="seg">${choose(1, 'Keep them')}${choose(0, 'Remove them')}</div>
      <p class="muted what">${keep ? 'They stay here with your notes. If you sign in on this device again, they go to that account.' : 'Your books and notes are removed from this device too.'}</p>
      ${away ? `<p class="muted what">${plural(away, 'book')} ${away === 1 ? 'isn’t' : 'aren’t'} downloaded here, so ${away === 1 ? 'it goes' : 'they go'} with your account. Download your data first to keep a copy.</p>` : ''}
      <button class="btn" data-a="delnext">Delete account</button>`;
  }

  // The button that stays is last, where the last button of the screen before was.
  function second() {
    return `<h3>Delete for good?</h3>
      <p class="say">${esc(Who.user.email || Who.user.name)}</p>
      <p class="muted what">${keep ? 'The books on this device stay.' : 'The books on this device are removed too.'}</p>
      <p class="muted what" role="status">${esc(message)}</p>
      <button class="btn" data-a="delgo"${busy ? ' disabled' : ''}>Delete for good</button>
      <button class="quiet wide" data-a="delno">Keep my account</button>`;
  }

  async function erase() {
    if (busy) return;
    if (navigator.onLine === false) { message = 'You need a connection for this.'; return show(); }
    busy = true; message = 'One moment…'; show();
    try {
      await flush();
      if (await sync.erase(!keep, forget) === 'out') { closeSheet(); toast(TOLD.out); }
    } catch (e) {
      message = e.code === 'net' ? 'Couldn’t reach your account. Nothing changed on this device. Try again when you’re connected.' :
        e.code === 'shared' ? SHARED : 'That didn’t work. Nothing changed on this device. Try again in a moment.';
    }
    busy = false; show();
  }

  return {
    pages: {delete: first, delete2: second},
    actions: {
      delaccount: () => { keep = true; message = ''; to('delete', 'Profile'); },
      keepbooks: b => { keep = b.dataset.n === '1'; show(); },
      delnext: () => { message = ''; to('delete2', 'Back'); },
      delno: () => open('me', 'half'),
      delgo: erase
    }
  };
}
