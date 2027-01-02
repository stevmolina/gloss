// "Download my data": one zip, made on this device. It holds the notes as Markdown, everything else as JSON, and each book as an EPUB.
// Books are added one at a time, so only one is ever open. Nothing that signs a person in goes into it.
import {saveFile} from './mac.js';
import {Zip, ZipDeflate, ZipPassThrough, strToU8} from 'fflate';
import * as db from './store.js';
import * as sync from './sync.js';
import {Who, api} from './where.js';
import {unpack} from './pack.js';
import {markdown} from './graph.js';
import {esc} from './covers.js';
import {epub} from './epub-out.js';
import {plural, size} from './profile.js';
import * as meta from './meta.js';

const bytes = async blob => ({type: blob.type, bytes: new Uint8Array(await blob.arrayBuffer())});
const wait = ms => new Promise(r => setTimeout(r, ms));
// A name that every system takes as a file name, and no two books share.
function fileName(title, taken) {
  const base = String(title || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80) || 'Book';
  let name = base;
  for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${base} (${i})`;
  taken.add(name.toLowerCase());
  return name + '.epub';
}

// The text and pictures of a book: from this device, or else from the account, only for this file. Null when neither has it.
async function contents(book) {
  if (!book.away) {
    const secs = await db.secsOf(book.id, book.lens.length);
    if (secs.length !== book.lens.length) return null;
    const imgs = {};
    for (const [k, v] of await db.under('imgs', book.id + '/')) imgs[k] = {type: v.type, bytes: new Uint8Array(v.bytes)};
    return {secs, imgs, idx: book.idx, toc: book.toc, start: book.start, cover: book.cover && await bytes(book.cover)};
  }
  if (!Who.user || !book.file) return null;
  const r = await api('/api/book/' + book.id, {cache: 'no-store', signal: AbortSignal.timeout(180000)});
  if (!r.ok) return null;
  const p = unpack(new Uint8Array(await r.arrayBuffer())), imgs = {};
  for (const k in p.imgs) imgs[k] = await bytes(p.imgs[k]);
  return {secs: p.secs, imgs, idx: p.book.idx, toc: p.book.toc, start: p.book.start, cover: p.cover && await bytes(p.cover)};
}

async function build(progress, stop) {
  // Whatever the account has that this device has not heard of yet. Without a connection, the file holds what is here.
  if (Who.user && navigator.onLine !== false) await Promise.race([sync.run(), wait(8000)]);
  const books = (await db.all('books')).sort((a, b) => a.added - b.added), kept = await db.all('kept');
  // A title or author the person changed is the one they look for in the file.
  const called = b => ({...b, t: meta.get(b.id + '/title')?.v ?? b.t, a: meta.get(b.id + '/author')?.v ?? b.a});
  const parts = [], zip = new Zip((e, chunk) => { if (e) throw e; parts.push(new Blob([chunk])); });
  const add = (name, data, level) => { const f = level ? new ZipDeflate(name, {level}) : new ZipPassThrough(name); zip.add(f); f.push(data, true); };
  const list = [], missing = [], taken = new Set();
  for (const [i, book] of books.entries()) {
    if (stop()) return null;
    progress(`Adding book ${i + 1} of ${books.length}…`);
    // What is only about this device, or only about reading the stored pages, stays out.
    const {cover, file, away, off, total, idx, lens, toc, ...about} = book;
    const {t: title, a: author} = called(book);
    let name = null;
    try {
      const c = await contents(book);
      if (c) {
        name = 'books/' + fileName(title, taken);
        add(name, epub({...c, id: book.id, title, author, lang: book.lang, about: book.d}), 0);
      }
    } catch (e) { console.warn(e); name = null; }
    if (!name) missing.push(title);
    list.push({...about, contents: toc, file: name});
  }
  const answers = {};
  for (const id of await db.names('ans')) answers[id] = await db.get('ans', id);
  const data = {
    made: new Date().toISOString(),
    books: list,
    kept,
    answers,
    settings: {...await db.get('kv', 'set'), prompts: await db.get('kv', 'prompts')},
    // What a person wrote about a book itself, when there is any.
    details: Object.fromEntries(await db.under('kv', 'meta:')),
    // Thoughts, tags, questions, pictures and connections under a highlight, and the history.
    under: Object.fromEntries((await db.under('kv', 'n:')).filter(([, e]) => e?.v).map(([id, e]) => [id, e.v]))
  };
  add('gloss-data.json', strToU8(JSON.stringify(data, null, 1)), 6);
  add('notes.md', strToU8(markdown(kept, Object.fromEntries(books.map(b => [b.id, called(b)])))), 6);
  zip.end();
  return {blob: new Blob(parts, {type: 'application/zip'}), name: `gloss-data-${data.made.slice(0, 10)}.zip`, missing};
}

export function takeout({S, show, open, flush}) {
  let at = 0, state = {};
  async function make() {
    const mine = ++at, stale = () => mine !== at;
    state = {line: 'Getting your data ready…'}; show();
    try {
      await flush();
      const file = await build(line => { if (!stale()) { state = {line}; show(); } }, stale);
      if (stale()) return;
      state = {file};
    } catch (e) {
      console.warn(e);
      if (stale()) return;
      state = {failed: true};
    }
    show();
  }

  function page() {
    const {line, file, failed} = state;
    const again = '<button class="quiet wide" data-a="retake">Try again</button>';
    const head = '<h3>Download my data</h3><p class="muted what">One file with your books, notes, highlights, answers and settings.</p>';
    if (failed) return `${head}<p class="say sm" role="alert">That didn’t work. Your books and notes are safe on this device.</p>${again}`;
    if (!file) return `${head}<p class="muted what" role="status">${esc(line || '')}</p>`;
    const gone = file.missing;
    return `${head}
      ${gone.length ? `<p class="say sm" role="alert">${plural(gone.length, 'book')} couldn’t be added: ${esc(gone.join(', '))}. ${gone.length === 1 ? 'It isn’t' : 'They aren’t'} on this device, so connect to the internet and try again.</p>` : ''}
      <p class="muted what" role="status">Your file is ready. ${size(file.blob.size)}</p>
      <button class="btn" data-a="savefile">Save file</button>
      ${gone.length ? again : ''}`;
  }

  // In the app the file goes to the system's share sheet, which needs a tap of its own.
  async function save() {
    const {blob, name} = state.file || {};
    if (!blob) return;
    if (__MAC__) {
      try { await saveFile(blob, name); } catch (e) { console.warn(e); }
      return;
    }
    if (__APP__) {
      try { await navigator.share({files: [new File([blob], name, {type: blob.type})]}); } catch (e) { if (e.name !== 'AbortError') console.warn(e); }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  return {
    pages: {takeout: page},
    actions: {
      takeout: () => { open('me', 'half', {p: 'takeout', from: {kind: 'me', arg: S.arg, t: 'Back'}}); make(); },
      retake: make,
      savefile: save
    }
  };
}
