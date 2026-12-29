// The sheet that brings highlights in from other apps: choose a file, see what is in it, then add it to Kept.
import * as db from './store.js'; import * as sync from './sync.js'; import {esc} from './covers.js'; import {levels, fold} from './levels.js';
import {decode, read, plan} from './clippings.js';

const MOST = 40e6; // Larger than any file of highlights.
const some = (n, one, many = one + 's') => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
const pause = () => new Promise(r => setTimeout(r));
const steps = l => `<ol class="steps">${l.map(t => `<li>${t}</li>`).join('')}</ol>`;
const HELP = [['im.kindle', 'From a Kindle', ['Connect your Kindle to a computer.', 'Open the documents folder on the Kindle.', 'Choose the file called My Clippings.']],
  ['im.readwise', 'From Readwise', ['Export your highlights in Readwise.', 'Choose that file here.']],
  ['im.other', 'From somewhere else', ['A table with one highlight on each line works.', 'So do notes with the book as a heading and its quotes below.']]];
const BOOK = 'That is a book. Add it with Add a book. Here, choose a file of highlights.';
const OTHER = 'Gloss can’t read highlights in that file. Choose My Clippings, a table or your notes.';
const EMPTY = 'There are no highlights in that file. Choose another one.';

// `books` and `kept` are what is on this device now, and `shown` sets Kept up to show what was added.
export function setup({S, $, dev, open, put, grow, closeSheet, toast, wait, books, kept, chapter, shown}) {
  const input = Object.assign(document.createElement('input'), {type: 'file', multiple: true, hidden: true, id: 'importFile'}); // No `accept`: iPhone greys out endings it doesn't know.
  dev.append(input);
  let found = null, run = 0;
  const here = n => n === run && S.kind === 'import';
  const show = html => { put('', `<h3>Bring in highlights</h3>${html}`); grow(); };

  function start(wrong) {
    found = null;
    show(`<p class="say">${wrong || 'Bring your highlights from another app.'}</p><div class="actions"><button class="btn" data-a="importPick">Choose a file</button></div><ul class="pts">${HELP.map(([id, label, l]) => fold(id, label, steps(l))).join('')}</ul>`);
  }

  // Reads every chosen file, then says what would be added. Nothing is saved yet.
  async function look(files) {
    const n = ++run;
    show(wait('Reading your highlights'));
    await pause();
    try {
      const items = [];
      let bad = '', unread = 0, lost = 0;
      for (const f of files) {
        const {text, why} = f.size > MOST ? {why: 'other'} : decode(await f.arrayBuffer());
        const got = text === undefined ? null : read(text, f.name);
        if (!got?.items.length) { bad = why === 'book' || /\.epub$/i.test(f.name) ? BOOK : got ? EMPTY : OTHER; unread++; continue; }
        for (const x of got.items) items.push(x);
        lost += got.lost;
      }
      if (!here(n)) return;
      if (!items.length) return start(bad || EMPTY);
      const p = await plan(items, {books: Object.values(books()), kept: kept(), chapter, pause,
        sections: async b => (await db.secsOf(b.id, b.lens.length)).map(s => s.text)});
      if (here(n)) preview(found = {...p, unread, lost});
    } catch (e) { console.warn(e); if (here(n)) start(OTHER); }
  }

  function preview({add, move, already, books: list, unread, lost}) {
    const glance = add.length ? `${some(add.length, 'new highlight')} from ${some(list.length, 'book')}.`
      : move.length ? `${some(move.length, 'highlight')} can now open in the book.` : 'Everything in this file is in Kept already.';
    const also = [add.length && already && `${some(already, 'is', 'are')} in Kept already.`, add.length && move.length && `${some(move.length, 'highlight')} can now open in the book.`,
      unread && `${some(unread, 'file')} could not be read.`, lost && `${some(lost, 'note has', 'notes have')} no highlight and ${lost === 1 ? 'stays' : 'stay'} behind.`].filter(Boolean);
    const rows = list.slice(0, 8).map((b, i) => fold('im.' + i, esc(b.title), b.first.map(t => `<p class="peek serif">${esc(t)}</p>`).join(''), `${some(b.count, 'highlight')} · ${b.shelf ? 'On your shelf' : 'Kept under this name'}`)).join('');
    const more = list.length > 8 ? `<li class="pt"><p>and ${some(list.length - 8, 'more book')}</p></li>` : '';
    const news = add.length + move.length;
    show(levels('im', {glance, points: []}, {pic: also.map(t => `<p class="muted gnote">${t}</p>`).join(''), full: rows ? `<ul class="pts">${rows}${more}</ul>` : ''}) +
      `<div class="actions"><button class="btn" data-a="${news ? 'importAdd' : 'close'}">${news ? 'Add to Kept' : 'Done'}</button></div>`);
  }

  // Everything is saved in one go, so a failure leaves Kept as it was.
  async function save() {
    const p = found;
    if (!p) return;
    found = null;
    const button = $('[data-a=importAdd]');
    if (button) { button.disabled = true; button.textContent = 'Adding…'; }
    await pause();
    // Something may have arrived from another device since the file was read.
    const list = kept(), ids = new Set(list.map(k => k.id));
    const add = p.add.filter(k => !ids.has(k.id)), move = p.move.filter(([old]) => list.includes(old) && old.z <= old.a);
    const before = move.map(([old]) => ({...old}));
    // Into Kept before the queue is written, because the queue reads each row from there.
    for (const k of add) list.push(k);
    for (const [old, row] of move) Object.assign(old, row);
    const rows = [...add, ...move.map(([old]) => old)];
    try {
      const lines = [];
      for (const k of rows) lines.push(['kept', k.id, k], ...sync.row('kept', k.id));
      await db.many(lines);
    } catch (e) {
      console.warn(e);
      for (const k of add) list.splice(list.indexOf(k), 1);
      move.forEach(([old], i) => { delete old.ch; Object.assign(old, before[i]); });
      if (S.kind === 'import') { found = p; show(`<p class="say">Nothing was added, because this device could not save. Free some space, then try again.</p><div class="actions"><button class="btn" data-a="importAdd">Try again</button></div>`); }
      return;
    }
    shown();
    closeSheet();
    toast(add.length ? `${some(add.length, 'highlight')} added` : move.length === 1 ? '1 highlight now opens in the book' : `${some(move.length, 'highlight')} now open in the book`);
  }

  input.onchange = () => { const files = [...input.files]; input.value = ''; if (files.length && S.kind === 'import') look(files); };
  return {
    KINDS: {import: () => { run++; start(); }},
    A: {importOpen() { open('import', 'full'); $('#scrim').classList.add('on'); }, importPick() { input.click(); }, importAdd: save}
  };
}
