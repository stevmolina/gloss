// The short daily review of kept passages, by theme or by book: one line at the top of Kept, and its sheet.
// theme-plan.js chooses, review.js schedules, and each grade is saved in the same row the Library's own review uses.
import {esc} from './covers.js';
import {day, schedule, valid} from './review.js';
import {choose, cueOf} from './theme-plan.js';
import {sourceHtml} from './drill.js';
import {tags as topics, thoughts} from './thread.js';
import {fold, shut} from './levels.js';
import * as db from './store.js';

const NUMBERS = ['two', 'three', 'four', 'five'];
const count = n => n + (n === 1 ? ' passage' : ' passages');
const minutes = n => n < 3 ? 'About a minute.' : 'About ' + NUMBERS[Math.round(n / 2) - 2] + ' minutes.';
const label = g => g.kind === 'theme' ? 'About ' + g.name.replace(/[_-]+/g, ' ') : g.name;
const words = g => g.kind === 'theme' ? 'about ' + g.name.replace(/[_-]+/g, ' ') : 'from ' + g.name;
const short = s => { const w = s.trim().split(/\s+/); return w.length > 9 ? w.slice(0, 9).join(' ') + '…' : s; };

// tags(k) gives the themes of a highlight.
export function setup({S, $, open, put, grow, closeSheet, toast, chev, books, kept, putAns, tags = topics}) {
  let plan = null, session = null, line = '', version = 0;
  const title = k => books()[k.b]?.t || k.t;
  // Schedules of passages whose book is not on the shelf stay on this device: sync would keep their rows waiting for the book for ever.
  const local = async () => await db.get('kv', 'themeCards') || {};

  // Every saved schedule, by highlight, and today's choice.
  async function read() {
    const ids = new Set([...Object.keys(books()), ...kept().map(k => k.b)]);
    const [rows, own, record] = await Promise.all([
      Promise.all([...ids].map(b => db.under('ans', b + '/review/'))),
      local(), db.get('kv', 'themeDay')]);
    const cards = new Map(rows.flat().filter(([, v]) => valid(v)));
    // The newer of the two, for a book that came to the shelf after it was reviewed.
    for (const [id, v] of Object.entries(own)) if (valid(v) && !(cards.get('kept-' + id)?.last >= v.last)) cards.set('kept-' + id, v);
    const seen = [...cards].filter(([, v]) => v.last === day() && v.seen).map(([key]) => key);
    const card = k => cards.get('kept-' + k.id);
    return {...choose({kept: kept(), card, tags, title, record, seen}), card, record};
  }

  const lineHtml = g => g ? `<button class="next today" data-a="today"><span>Today: ${count(g.items.length)} ${esc(words(g))}</span>${chev}</button>` : '';
  // Puts today's line under the toolbar. The last one known shows at once, so the list does not jump when Kept is drawn again.
  async function show(toolbar) {
    const slot = document.createElement('div'), mine = ++version;
    slot.id = 'todaySlot';
    slot.innerHTML = line;
    toolbar.after(slot);
    const next = await read();
    if (mine !== version || !slot.isConnected) return;
    line = lineHtml(next.pick);
    slot.innerHTML = line;
  }

  // ---------- the sheet ----------
  const sheetOpen = () => S.kind === 'today';
  const page = (content, actions) => { put('', `<div class="practice">${content}<div class="actions">${actions}</div></div>`); grow(); };

  function start() {
    const g = plan.pick, from = g.kind === 'theme' ? ', from ' + (g.books > 1 ? g.books + ' books' : esc(title(g.items[0]))) : '';
    const row = x => `<button class="li" data-a="todayPick" data-g="${esc(x.id)}"><span><b>${esc(label(x))}</b></span><i>${x.items.length}</i></button>`;
    const others = plan.groups.filter(x => x.id !== g.id), rest = others.slice(6);
    const more = rest.length ? `<ul class="pts">${fold('today.more', 'More', rest.map(row).join(''))}</ul>` : '';
    page(`<p class="say">${count(g.items.length)} ${esc(words(g))}${from}. ${minutes(g.items.length)}</p>` +
      (others.length ? `<ul class="pts">${fold('today.other', 'Choose another', others.slice(0, 6).map(row).join('') + more)}</ul>` : ''),
      '<button class="btn" data-a="todayStart">Start</button>');
  }

  // The passage as it is in the book now, checked at its place. Without that, the words the highlight kept.
  async function find(k) {
    const b = books()[k.b];
    if (!b || b.away || ![k.s, k.a, k.z].every(Number.isSafeInteger) || k.s < 0 || k.a < 0 || k.z <= k.a) return '';
    const text = (await db.sec(k.b, k.s))?.text;
    return text && k.z <= text.length && text.slice(k.a, k.z).replace(/\n/g, ' ') === k.text ? sourceHtml(b, text, k.a, k.z, 'Read in context') : '';
  }
  const where = k => esc(title(k)) + (k.ch ? ', ' + esc(k.ch) : '');
  // A question the reader wrote for this passage, if there is one.
  const question = (k, card) => card && card.kept === k.id && card.quote === k.text && card.q !== cueOf(k) ? card : null;

  async function card(revealed) {
    const now = session, k = now.items[now.at];
    const source = await find(k);
    if (session !== now || !sheetOpen() || now.items[now.at] !== k) return;
    const q = question(k, plan.card(k)), asked = cueOf(k), cue = asked.startsWith('Complete') ? '“' + asked.replace(/^Complete the passage: /, '').replace(/[\s,;:.—-]+…$/, '…') + '”' : 'A few words you kept. What were they?';
    const top = `<p class="muted">${now.at + 1} of ${now.items.length}</p><p class="muted">${where(k)}</p>`;
    const said = thoughts(k)[0]?.txt, note = said ? `<p class="card-why">${esc(said)}</p>` : '';
    if (!revealed) return page(top + (q ? `<h3 class="serif">${esc(q.q)}</h3>` : `<p class="say serif item-q">${esc(cue)}</p>`),
      `<button class="btn" data-a="todayShow">${q ? 'Show answer' : 'Show the passage'}</button>`);
    const answer = q ? q.options[q.answer] : '';
    page(top + (q ? `<h3 class="serif">${esc(q.q)}</h3><p class="say">${esc(answer)}</p>` : '') +
      (answer === k.text ? '' : `<blockquote class="serif">${esc(k.text)}</blockquote>`) + note + source,
      '<div class="row-a"><button class="quiet" data-a="todayGrade">Again tomorrow</button><button class="btn" data-a="todayGrade" data-got="1">Got it</button></div>');
  }

  function end() {
    // Everything seen today, also what was seen before the sheet was last closed.
    const seen = session.record.ids.map(id => kept().find(k => k.id === id)).filter(Boolean);
    page(`<p class="say">That’s all for today.</p><ul class="pts">${seen.map(k => fold('today.' + k.id, esc(short(k.text)),
      `<blockquote class="serif">${esc(k.text)}</blockquote><p class="muted">${where(k)}</p>`)).join('')}</ul>`,
      '<button class="btn" data-a="close">Done</button>');
  }

  async function save(k, got) {
    const old = plan.card(k), keep = old?.kept === k.id ? old : null;
    const q = keep?.quote === k.text ? keep : null;
    // The shape of a card from "Review this passage", which every version of the app reads. A question already there stays.
    const base = q || {q: cueOf(k).slice(0, 8000), kept: k.id, s: k.s, options: [k.text.slice(0, 8000)], answer: 0, quote: k.text.slice(0, 8000), why: ''};
    const next = {...schedule({...base, due: keep?.due || 0, last: keep?.last || 0, gap: keep?.gap || 0}, got), seen: true, retired: false};
    if (books()[k.b] && valid(next) && next.quote === k.text) await putAns(k.b + '/review/kept-' + k.id, next);
    else {
      const have = new Set(kept().map(x => x.id)), own = Object.entries(await local()).filter(([id]) => have.has(id));
      await db.put('kv', 'themeCards', {...Object.fromEntries(own), [k.id]: next});
    }
  }

  const KINDS = {
    today() {
      put('', '');
      read().then(next => {
        if (!sheetOpen()) return;
        plan = next;
        session = null;
        if (plan.pick) start();
        else closeSheet();
      }).catch(() => { if (sheetOpen()) { closeSheet(); toast('Couldn’t open the review. Try again.'); } });
    }
  };
  const A = {
    today() { open('today', 'full'); $('#scrim').classList.add('on'); },
    todayPick(b) { plan.pick = plan.groups.find(g => g.id === b.dataset.g); shut('today.other'); shut('today.more'); start(); },
    todayStart() {
      const g = plan.pick, before = plan.record?.day === day() ? plan.record.ids : [];
      // What was graded earlier today stays counted, also after another theme was chosen.
      const done = before.filter(id => plan.card({id})?.last === day());
      session = {items: g.items, at: 0, record: {day: day(), group: g.id, name: g.name, ids: [...new Set([...done, ...g.items.map(k => k.id)])]}};
      card();
    },
    todayShow(b) { b.disabled = true; card(true); },
    async todayGrade(b) {
      const now = session, k = now.items[now.at], buttons = b.parentNode.querySelectorAll('button');
      buttons.forEach(x => x.disabled = true);
      try {
        // A highlight removed in the meantime has nothing to schedule.
        if (kept().includes(k)) {
          await save(k, !!b.dataset.got);
          await db.put('kv', 'themeDay', now.record);
        }
      } catch {
        buttons.forEach(x => x.disabled = false);
        return toast('Couldn’t save. Try again.');
      }
      line = ''; // What Kept showed is out of date now.
      if (session !== now || !sheetOpen()) return;
      if (++now.at < now.items.length) card();
      else end();
    }
  };
  // Another day, or another device, may have changed what is due.
  document.addEventListener('visibilitychange', () => { const t = !document.hidden && S.view === 'kept' && $('#todaySlot'); if (t) { t.remove(); const bar = $('#kept .gTools'); if (bar) show(bar); } });
  return {KINDS, A, line: show, forget() { if (sheetOpen()) closeSheet(); line = ''; plan = session = null; }};
}
