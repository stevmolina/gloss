// Taking highlights, thoughts and saved answers out of the app: the sheet, and saving or sharing the files.
// The files are made when the sheet opens or the choice changes, never inside the tap: a phone only lets a tap share for a moment.
import {zipSync, strToU8} from 'fflate'; import {esc} from './covers.js'; import {fold} from './levels.js'; import * as db from './store.js';
import {saveFile} from './mac.js'; import {notesOut, threads} from './notes-out.js'; import * as notes from './thread.js';

// Everything under a highlight goes with it: thoughts, tags, questions with their answers, and connections.
const under = k => ({tags: notes.tags(k), asks: notes.thread(k).filter(x => x.y === 'ask'), links: notes.links(k), thoughts: notes.thoughts(k).map(x => x.txt)});

export function setup({S, $, open, put, grow, toast, body, kept, books}) {
  let made = null, run = 0;
  const phone = () => __APP__ && !__MAC__ || !__APP__ && matchMedia('(pointer:coarse)').matches && !!navigator.share && !!navigator.canShare;
  const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const file = (data, name, type) => new File([data], name, {type});

  // Saved answers, with the words of the book they are about where those are on this device.
  async function answers() {
    const list = threads(await db.under('ans', '')).filter(t => books()[t.b]), read = new Map();
    for (const t of list) {
      if (t.z <= t.a) continue;
      const at = t.b + '/' + t.s;
      if (!read.has(at)) read.set(at, (await db.sec(t.b, t.s))?.text || '');
      if (t.z <= read.get(at).length) t.quote = read.get(at).slice(t.a, t.z).replace(/\n/g, ' ');
    }
    return list;
  }

  function files(out) {
    const zip = zipSync(Object.fromEntries(Object.entries(out.files).map(([path, text]) => [path, strToU8(text)])));
    return {
      notes: file(zip, 'Gloss notes.zip', 'application/zip'),
      // For a browser that will not share a zip: the notes one by one, each name once.
      loose: () => { const used = new Set(); return Object.entries(out.files).map(([path, text]) => { const csv = path.endsWith('.csv'), base = path.split('/').pop(); let name = base; if (used.has(name.toLowerCase())) name = base.replace(/(\.\w+)$/, ' (theme)$1'); used.add(name.toLowerCase()); return file(text, name, csv ? 'text/csv' : 'text/markdown'); }); },
      long: file(out.long, 'Gloss notes.md', 'text/markdown'),
      table: file(out.table, 'Gloss highlights.csv', 'text/csv')
    };
  }

  const can = list => { try { return !!navigator.canShare?.({files: list}); } catch { return false; } };
  // Only says "Share" where the tap will share. In the iPhone app a download does nothing, so it always shares there.
  const way = (f, loose) => __APP__ && !__MAC__ || phone() && (can([f]) || !!loose && can(loose())) ? 'Share' : 'Save';
  function save(f) {
    // The Mac app asks where to save it. Closing that panel is not a failure.
    if (__MAC__) return saveFile(f, f.name).then(name => name && toast(`Saved “${name}”.`), () => toast('That didn’t save. Try again, or copy one long note.'));
    try {
      const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      toast(`Saved. Look for “${f.name}” in your downloads.`);
    } catch { toast('That didn’t save. Try again, or copy one long note.'); }
  }
  function hand(f, loose) {
    if (!phone()) return save(f);
    const each = can([f]) ? [f] : loose?.();
    const failed = () => __APP__ ? toast('That didn’t share. Try again, or copy one long note.') : save(f);
    if (!each || !can(each)) return failed();
    navigator.share({files: each}).then(() => toast('Shared.'), e => { if (e.name !== 'AbortError') failed(); }); // Closing the share panel is not a failure.
  }

  // ---------- the sheet ----------
  const sentence = out => {
    const n = out.highlights, what = n ? count(n, 'highlight') : 'your saved answers';
    return `Take ${what} from ${count(out.shelf.length, 'book')} with you, as linked notes.`;
  };
  const preview = s => !s ? '' : `<p class="muted">For example:</p><div class="outpeek serif"><b>${esc(s.title)}</b>${s.chapter ? `<small>${esc(s.chapter)}</small>` : ''}<q>${esc(s.text.length > 160 ? s.text.slice(0, 159) + '…' : s.text)}</q>${s.thought ? `<p>${esc(s.thought.slice(0, 160))}</p>` : ''}${s.themes.length ? `<small>Themes: ${s.themes.map(esc).join(', ')}</small>` : ''}</div>`;
  const inside = out => `<p class="say sm">A note for each book${out.themes ? ' and each theme' : ''}. In Obsidian they open as linked notes.</p><p class="muted">${count(out.shelf.length, 'book note')}${out.themes ? ` and ${count(out.themes, 'theme note')}` : ''}, and a table of your highlights.</p>${preview(out.sample)}`;
  const row = (...buttons) => `<div class="row-a">${buttons.join('')}</div>`;
  const button = (a, label) => `<button class="quiet" data-a="${a}">${label}</button>`;

  async function make(data) {
    const mine = ++run, main = $('[data-a=outsave]', body);
    made = null;
    main.disabled = true; main.textContent = 'Getting your notes ready';
    try {
      data.answers ??= await answers();
      const input = {items: kept(), books: books(), answers: data.answers, take: under};
      data.all ??= notesOut(input);
      const out = S.scope === 'all' ? data.all : notesOut({...input, only: S.scope});
      if (mine !== run || !main.isConnected) return;
      made = files(out);
      $('#outSay', body).textContent = sentence(out);
      $('#outPick', body).innerHTML = `<label class="lsel">Include <select data-c="scope"><option value="all">everything</option>${data.all.shelf.map(v => `<option value="${esc(v.b)}"${v.b === S.scope ? ' selected' : ''}>${esc(v.title)}</option>`).join('')}</select></label>`;
      $('#outLong', body).innerHTML = row(button('outcopy', 'Copy'), button('outlong', way(made.long)));
      $('#outTable', body).innerHTML = row(button('outtable', way(made.table) + ' table'));
      $('#outInside', body).innerHTML = inside(out);
      made.text = out.long;
      main.disabled = false; main.textContent = way(made.notes, made.loose) + ' notes';
    } catch (e) {
      console.warn(e);
      if (mine !== run || !main.isConnected) return;
      main.textContent = 'Couldn’t get them ready';
      toast('Close this and open it again.');
    }
    grow();
  }

  let data = {};
  function sheet() {
    if (S.scope !== 'all' && !kept().some(k => k.b === S.scope)) S.scope = 'all';
    data = {};
    put('', `<p class="say" id="outSay">Take your highlights with you, as linked notes.</p><button class="btn" data-a="outsave" style="margin:16px 0 14px" disabled></button><ul class="pts">${
      fold('o.what', 'What to include', '<div id="outPick"></div>')}${
      fold('o.other', 'Another way to take them', `<ul class="pts">${fold('o.long', 'One long note', '<div id="outLong"></div>')}${fold('o.table', 'A table for a spreadsheet', '<div id="outTable"></div>')}</ul>`)}${
      fold('o.inside', 'What’s inside', '<div id="outInside"></div>')}</ul>`);
    S.scope ||= 'all';
    make(data);
  }

  return {
    KINDS: {out: sheet},
    pick(v) { S.scope = v; make(data); },
    A: {
      out: () => open('out', 'full'),
      outsave: () => made && hand(made.notes, made.loose),
      outlong: () => made && hand(made.long),
      outtable: () => made && hand(made.table),
      outcopy: b => made && navigator.clipboard.writeText(made.text).then(() => b.textContent = 'Copied', () => toast('Couldn’t copy. Save the note instead.'))
    }
  };
}
