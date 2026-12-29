// Finding a book in a library that has grown: search, sort and filter. Nothing shows until there are more than eight books,
// or the person has made a shelf. It works on the tiles that are already drawn, so typing never draws the library again.
// How it is sorted and filtered is remembered on this device only.
import {esc} from './covers.js';
import * as meta from './meta.js';

const MANY = 8;
const SORTS = {recent: 'Recent', title: 'Title', author: 'Author'};
const SHOWS = {all: 'All', read: 'Reading', done: 'Finished', want: 'Want to read'};
const fold = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// By surname: the last word of the name, or what stands before a comma in “Austen, Jane”. A book with no author goes last.
const surname = a => a ? `${a.includes(',') ? a.split(',')[0] : a.trim().split(/\s+/).at(-1)} ${a}` : '\uffff';

export function setup({S, $, $$, books, frac, open, put, grow, redraw}) {
  let choice = {sort: 'recent', show: 'all', shelf: ''}, query = '', front = '', missed = false, row;
  try { choice = {...choice, ...JSON.parse(localStorage.getItem('libview'))}; } catch {}
  const keep = () => { try { localStorage.setItem('libview', JSON.stringify(choice)); } catch {} };
  const offered = count => count > MANY || meta.shelves().length > 0;
  // What is chosen now. A choice that no longer means anything counts as not made.
  const now = () => ({sort: Object.hasOwn(SORTS, choice.sort) ? choice.sort : 'recent', show: Object.hasOwn(SHOWS, choice.show) ? choice.show : 'all', shelf: meta.shelves().includes(choice.shelf) ? choice.shelf : ''});
  const typing = () => document.activeElement?.classList.contains('findq');

  // The books for the shelf under the one in front. When there is something to find, the one in front is among them too.
  function shelf(list) { front = list[0]?.id; return offered(list.length) ? list : list.slice(1); }

  function apply(el) {
    const box = $('.grid,.names,.rows,.shelf', el); if (!box || !row?.isConnected) return;
    const {sort, show, shelf: on} = now(), words = fold(query).split(/\s+/).filter(Boolean), idle = !words.length && sort === 'recent' && show === 'all' && !on;
    const tiles = $$('[data-a=book]', box);
    tiles.forEach((t, i) => t.dataset.i ??= i);
    const key = t => { const b = books()[t.dataset.id]; return sort === 'title' ? b.t : sort === 'author' ? `${surname(b.a)}\n${b.t}` : ''; };
    tiles.sort((a, b) => key(a).localeCompare(key(b)) || a.dataset.i - b.dataset.i);
    let seen = 0;
    for (const t of tiles) {
      const b = books()[t.dataset.id], text = fold(b.t + ' ' + b.a);
      t.hidden = idle ? b.id === front : !(words.every(w => text.includes(w)) && (show === 'all' || meta.status(b, Math.round(frac(b) * 100)) === show) && (!on || meta.onShelves(b.id).includes(on)));
      if (!t.hidden) seen++;
      box.append(t);
    }
    // Free classics are not the person's books, so they are never found.
    for (const t of $$('[data-a=sample]', box)) { t.hidden = !idle; if (idle) { seen++; box.append(t); } }
    const head = row.nextElementSibling?.matches('h2') ? row.nextElementSibling : null;
    if (head) { head.dataset.own ??= head.textContent; head.textContent = on || (show !== 'all' ? SHOWS[show] : head.dataset.own); head.hidden = !seen; }
    box.hidden = !seen;
    $('.findnone', el).hidden = seen > 0 || idle;
    const button = $('[data-a=sorting]', row), chosen = sort !== 'recent' || show !== 'all' || !!on;
    button.classList.toggle('on', chosen); button.setAttribute('aria-label', chosen ? 'Sort and filter, changed' : 'Sort and filter');
    el.classList.toggle('finding', !!words.length);
  }

  // Puts the row above the shelf of a library that was just drawn.
  function arrange(el) {
    const box = $('.grid,.names,.rows,.shelf', el), count = Object.values(books()).length;
    el.classList.remove('finding');
    if (!box || !offered(count)) { query = ''; row = null; return; }
    row = document.createElement('div'); row.className = 'find';
    row.innerHTML = `<input class="fld findq" type="search" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" aria-label="Search your books" placeholder="Title or author" value="${esc(query)}"><button class="quiet" data-a="sorting">Sort and filter</button>`;
    (box.previousElementSibling?.matches('h2') ? box.previousElementSibling : box).before(row);
    box.insertAdjacentHTML('afterend', '<p class="muted findnone" role="status" hidden>No books match.</p>');
    const input = $('.findq', row);
    input.oninput = () => { query = input.value; apply(el); };
    input.onkeydown = e => { if (e.key === 'Enter') input.blur(); };
    // With the keyboard up, the row goes to the top so that what is found can be seen.
    input.onfocus = () => setTimeout(() => { if (typing()) el.scrollTop += row.getBoundingClientRect().top - el.getBoundingClientRect().top - 12 - parseFloat(getComputedStyle(row).getPropertyValue('--st') || 0); }, 250);
    input.onblur = () => { if (missed) { missed = false; setTimeout(() => S.view === 'lib' && redraw(), 0); } };
    apply(el);
  }

  // Something changed while the person is typing. The library is drawn again when they are done.
  const wait = () => typing() ? (missed = true) : false;

  const seg = (k, list, on) => `<div class="seg states">${Object.entries(list).map(([v, n]) => `<button data-a="sortby" data-k="${k}" data-v="${v}" aria-pressed="${on === v}">${n}</button>`).join('')}</div>`;
  function sheet() {
    const c = now(), shelves = meta.shelves();
    const pick = (v, name) => `<button class="li bks" data-a="sortby" data-k="shelf" data-v="${esc(v)}" aria-pressed="${c.shelf === v}"><span><b>${esc(name)}</b></span><i>${c.shelf === v ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ''}</i></button>`;
    put('', `<h3>Sort and filter</h3>
      <p class="lbl over">Sort by</p>${seg('sort', SORTS, c.sort)}
      <p class="lbl over">Show</p>${seg('show', SHOWS, c.show)}
      ${shelves.length ? `<p class="lbl over">Shelf</p>${pick('', 'All shelves')}${shelves.map(n => pick(n, n)).join('')}` : ''}
      <div class="actions"><button class="btn" data-a="close">Done</button></div>`);
  }

  return {
    shelf, arrange, wait,
    KINDS: {sorting: sheet},
    A: {
      sorting: () => open('sorting', 'half'),
      sortby(t) { choice[t.dataset.k] = t.dataset.v; keep(); redraw(); const y = $('#body').scrollTop; sheet(); $('#body').scrollTop = y; grow(); }
    }
  };
}
