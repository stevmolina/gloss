// Reads highlights from other apps and works out what Kept should get. No screen and no database here, so it runs in the tests as it is.
import {hashOf} from './epub.js';

// ---------- the file ----------
// Text out of the bytes, or why there is none: 'book', 'other'.
export function decode(bytes) {
  const b = new Uint8Array(bytes), starts = (...x) => x.every((v, i) => b[i] === v);
  if (starts(0x50, 0x4b)) return {why: 'book'};
  if (starts(0x25, 0x50, 0x44, 0x46)) return {why: 'other'};
  const utf16 = starts(0xff, 0xfe) ? 'utf-16le' : starts(0xfe, 0xff) ? 'utf-16be' : '';
  if (utf16) return {text: new TextDecoder(utf16).decode(b)};
  if (b.includes(0)) return {why: 'other'};
  try { return {text: new TextDecoder('utf-8', {fatal: true}).decode(b)}; } catch { return {text: new TextDecoder('windows-1252').decode(b)}; } // Old spreadsheets.
}

const RULE = /^={8,}[ \t]*$/m;
// What the text is, by what is in it. The name of the file is never trusted.
export function read(text, name = '') {
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (RULE.test(text) && /^-\s.+\|/m.test(text)) return kindle(text);
  if (/^\s*[<{]/.test(text)) return null; // A web page or a data file.
  return table(text) || notes(text, name.replace(/\.[^.]+$/, ''));
}

// ---------- Kindle ----------
const MONTHS = ['january enero janvier januar gennaio janeiro', 'february febrero fevrier februar febbraio fevereiro', 'march marzo mars marz marco', 'april abril avril aprile', 'may mayo mai maggio maio', 'june junio juin juni giugno junho',
  'july julio juillet juli luglio julho', 'august agosto aout', 'september septiembre setiembre septembre settembre setembro', 'october octubre octobre oktober ottobre outubro', 'november noviembre novembre novembro', 'december diciembre decembre dezember dicembre dezembro'];
const MONTH = new Map(MONTHS.flatMap((l, i) => l.split(' ').map(m => [m, i])));
const plain = s => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

export function kindleDate(s) {
  const t = plain(s), month = (t.match(/[a-z]+/g) || []).map(w => MONTH.get(w)).find(m => m !== undefined), year = t.match(/\b(19|20)\d\d\b/);
  const clock = t.match(/\b(\d{1,2})[:h](\d\d)(?::(\d\d))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)?/), day = t.replace(clock?.[0] || '', ' ').match(/\b([0-3]?\d)(?:\.|º|°|o|er|st|nd|rd|th)?(?![\w])/);
  if (month === undefined || !year || !day) return 0;
  let h = clock ? +clock[1] : 0;
  if (clock?.[4]) h = h % 12 + (clock[4][0] === 'p' ? 12 : 0);
  return new Date(+year[0], month, +day[1], h, clock ? +clock[2] : 0, +clock?.[3] || 0).getTime() || 0;
}

// "Wells, H. G." is written surname first. "King, Jr." is not.
const person = s => { const m = s.trim().match(/^([^,]+),\s*([^,]+)$/); return m && !/^(jr|sr|ii|iii|iv|phd|md)\.?$/i.test(m[2]) ? `${m[2]} ${m[1]}` : s.trim(); };
const people = s => s.split(';').map(person).filter(Boolean).join(' and ');
// The author is in the last pair of brackets. Brackets before it belong to the title.
export function titleLine(line) {
  const l = line.replace(/\uFEFF/g, '').trim();
  if (l.endsWith(')')) {
    for (let i = l.length - 1, open = 0; i > 0; i--) {
      open += l[i] === ')' ? 1 : l[i] === '(' ? -1 : 0;
      if (!open) return {title: l.slice(0, i).trim(), author: people(l.slice(i + 1, -1))};
    }
  }
  return {title: l, author: ''};
}

const NOTE = /\bnot[ae]s?\b|notiz/i, MARK = /bookmark|marcador|marcap[aá]ginas|signet|lesezeichen|segnalibro/i, SPOT = /\bloc(\.|ation)?\b|posici[oó]n|posizione|posi[cç][aã]o|position|emplacement/i;
function meta(line) {
  const parts = line.replace(/^-\s*/, '').split('|'), when = parts.length > 1 ? parts.pop() : '';
  const at = parts.find(p => SPOT.test(p)) || parts.at(-1) || '', m = at.match(/(\d+)(?:\s*-\s*(\d+))?/);
  let range = null;
  if (m) {
    const a = +m[1];
    let z = m[2] === undefined ? a : +m[2];
    if (z < a) z = +(m[1].slice(0, -m[2].length) + m[2]); // "1234-45" means 1234 to 1245.
    range = [a, z];
  }
  return {note: NOTE.test(parts[0]), mark: MARK.test(parts[0]), range, kind: SPOT.test(at) ? 'loc' : 'page', when: kindleDate(when)};
}

function kindle(text) {
  const books = new Map();
  for (const block of text.split(/^={8,}[ \t]*$/m)) {
    const lines = block.replace(/^\s+/, '').split('\n'), head = lines[0]?.replace(/\uFEFF/g, '').trim();
    if (!head || !lines[1]?.startsWith('-')) continue;
    const m = meta(lines[1]), body = lines.slice(2).join('\n').trim();
    if (m.mark || !body || /^<[^<>]{0,300}>$/.test(body)) continue; // A bookmark, or the store's limit on copying.
    let b = books.get(head);
    if (!b) books.set(head, b = {...titleLine(head), marks: [], notes: []});
    (m.note ? b.notes : b.marks).push({...m, text: body});
  }
  const items = [];
  let lost = 0;
  for (const b of books.values()) {
    const kept = latest(b.marks);
    // A note goes with the highlight whose range holds its place, best the one that ends there.
    const notes = new Map(b.notes.map(n => [n.range ? n.kind + n.range[1] : n.text, n])); // Changing a note saves it again.
    for (const n of notes.values()) {
      const at = n.range?.[1], fits = at === undefined ? [] : kept.filter(h => h.range && h.kind === n.kind && h.range[0] <= at && at <= h.range[1]);
      const h = fits.findLast(h => h.range[1] === at) || fits.at(-1);
      if (h) (h.said ??= []).push(n.text); else lost++;
    }
    for (const h of kept) items.push({title: b.title, author: b.author, text: h.text, note: (h.said || []).join('\n'), chapter: '', tags: [], when: h.when, loc: h.range?.[0] ?? null});
  }
  return {items, lost};
}

// Moving the edge of a highlight saves it again: the places overlap and one text holds the other. The later one is right.
function latest(marks) {
  const out = [];
  for (const h of marks) {
    const t = fold(h.text);
    for (let i = out.length - 1; i >= 0; i--) {
      const o = out[i];
      if (h.range && o.range && h.kind === o.kind && h.range[0] <= o.range[1] && o.range[0] <= h.range[1] && (t.includes(o.t) || o.t.includes(t))) out.splice(i, 1);
    }
    out.push({...h, t});
  }
  return out;
}

// ---------- tables ----------
export function csv(text, sep = ',') {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}

const COLUMNS = {text: ['highlight', 'text', 'quote', 'passage', 'content'], title: ['title', 'book title', 'book'], author: ['book author', 'author'], note: ['note', 'notes', 'comment', 'thought'], tags: ['tags', 'tag'], chapter: ['chapter'], loc: ['location', 'page'], when: ['highlighted at', 'date', 'created', 'created at']};
function table(text) {
  const first = text.slice(0, text.indexOf('\n') + 1 || text.length);
  for (const sep of [',', ';', '\t']) {
    const head = csv(first, sep)[0]?.map(x => x.trim().toLowerCase().replace(/[\s_]+/g, ' ')) || [];
    const col = Object.fromEntries(Object.entries(COLUMNS).map(([k, list]) => [k, list.map(n => head.indexOf(n)).find(i => i >= 0)]));
    if (head.length < 2 || col.text === undefined) continue;
    const items = [];
    for (const r of csv(text, sep).slice(1)) {
      const v = k => (col[k] === undefined ? '' : r[col[k]] || '').trim(), when = Date.parse(v('when').replace(/^(\d{4}-\d\d-\d\d) /, '$1T').replace(' +', '+'));
      if (v('text')) items.push({title: v('title'), author: v('author'), text: v('text'), note: v('note'), chapter: v('chapter'), tags: v('tags').split(/[,;]/).map(t => t.trim()).filter(Boolean), when: when || 0, loc: parseInt(v('loc'), 10) || null});
    }
    return {items, lost: 0};
  }
  return null;
}

// ---------- notes written as Markdown ----------
const unquote = s => s.trim().replace(/^(["'])(.*)\1$/, '$2');
function front(lines) {
  const out = {};
  if (lines[0]?.trim() !== '---') return out;
  const end = lines.findIndex((l, i) => i && l.trim() === '---');
  if (end < 0) return out;
  for (const l of lines.splice(0, end + 1)) {
    const m = l.match(/^(title|author)\s*:\s*(.+)$/i);
    if (m) out[m[1].toLowerCase()] = unquote(m[2].replace(/^\[+|\]+$/g, ''));
  }
  return out;
}

function notes(text, file) {
  const lines = text.split('\n'), top = front(lines), quotes = lines.some(l => /^\s*>/.test(l));
  if (!quotes && !lines.some(l => /^\s*[-*+]\s+\S/.test(l))) return null;
  const ours = lines.some(l => /^\^p-/.test(l)); // Kept's own export has the author on a line by itself.
  const items = [];
  let title = top.title || file, author = top.author || '', chapter = '', last = null, block = [], head = false;
  const add = body => { body = body.trim(); if (body) items.push(last = {title, author, text: body, note: '', chapter, tags: [], when: 0, loc: null}); };
  // Lines without a blank one between them are one paragraph.
  const flush = () => {
    const p = block.join('\n').trim(), quote = block.quote;
    block = [];
    if (!p) return;
    if (quote) return add(p.replace(/^\[![^\]]*\][+-]?[^\n]*\n?/, ''));
    const by = !last && p.match(/^(?:\*\*)?(?:author\s*:|by )\s*(?:\*\*)?\s*(.+)$/i);
    if (by) { author = unquote(by[1]); return; }
    if (head && ours && !p.includes('\n')) { author = p; head = false; return; }
    head = false;
    const ch = p.match(/^\*([^*\n]+)\*$/);
    if (last && ch && !last.note) { last.chapter = ch[1].trim(); return; }
    if (last && quotes) last.note += (last.note ? '\n\n' : '') + p;
  };
  for (const line of lines) {
    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (heading) {
      flush(); last = null; head = heading[1].length === 1;
      if (head) { title = heading[2]; author = top.author || ''; chapter = ''; } else chapter = heading[2];
      continue;
    }
    // Block ids, lines that only link, and rules between parts say nothing.
    if (/^\s*\^[\w-]+\s*$/.test(line)) { flush(); continue; }
    if (/^\s*(?:(?:Links to|Backlink)\s+)?!?\[\[[^\]]*\]\](?:\s*·.*)?\s*$/.test(line)) { flush(); if (last && /Backlink/.test(line)) last.linked = 1; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); last = null; continue; }
    const q = line.match(/^\s*>\s?(.*)$/);
    if (q) { if (!block.quote) { flush(); block.quote = true; head = false; } block.push(q[1].replace(/\s+\^[\w-]+$/, '')); continue; }
    const item = !quotes && line.match(/^\s*(?:[-*+]|\d+[.)])\s+(.*)$/);
    if (item) { flush(); add(item[1].replace(/\s+\^[\w-]+$/, '')); continue; }
    if (!line.trim() || block.quote) flush();
    if (line.trim()) block.push(line);
  }
  flush();
  return {items, lost: 0};
}

// ---------- the same book, the same words ----------
// Letters and digits only, with no case or accents. With `map`, also where each one stands in the original.
export function fold(s, map) {
  let out = '';
  for (let i = 0; i < s.length;) {
    const c = s.charCodeAt(i);
    let n = 1, f = '';
    if (c >= 97 && c <= 122 || c >= 48 && c <= 57) f = s[i];
    else if (c >= 65 && c <= 90) f = s[i].toLowerCase();
    else if (c > 127) { const ch = String.fromCodePoint(s.codePointAt(i)); n = ch.length; f = plain(ch).replace(/[^\p{L}\p{N}]/gu, ''); }
    if (map) for (let j = 0; j < f.length; j++) { map.a.push(i); map.z.push(i + n); }
    out += f; i += n;
  }
  return out;
}
const words = s => plain(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const ARTICLE = /^(the|a|an|el|la|los|las|un|una|le|les|l|der|die|das|il|lo|gli|o|os|as) (?=.)/;
export function core(title) {
  const bare = title.replace(/\([^()]*\)|\[[^\]]*\]/g, ' ').split(/:| [-\u2013\u2014] /)[0];
  return words(bare).replace(ARTICLE, '') || words(title);
}
const names = a => new Set(words(a).split(' ').filter(w => w.length > 2 && !/^(and|the)$/.test(w)));
export function fits(title, author, book) {
  const x = core(title), y = core(book.t), [s, l] = x.length < y.length ? [x, y] : [y, x], same = x === y, starts = s.includes(' ') && l.startsWith(s + ' ');
  if (!author) return same;
  const theirs = names(book.a || '');
  return (same || starts) && (!theirs.size || [...names(author)].some(n => theirs.has(n)));
}
const sha = s => hashOf(new TextEncoder().encode(s));
export const rowId = async (title, text) => 'i-' + await sha(core(title) + '\n' + fold(text));

// ---------- where the words are in the book ----------
// `secs` are the folded sections of one book. Short words must be whole and stand in one place only.
function find(secs, source) {
  const q = fold(source);
  if (!q) return null;
  const long = q.length >= 12, edge = /[\p{L}\p{N}]/u;
  let hit = null;
  for (const [s, x] of secs.entries()) {
    for (let at = x.folded.indexOf(q); at >= 0; at = x.folded.indexOf(q, at + 1)) {
      const a = x.a[at], z = x.z[at + q.length - 1];
      if (long) return stretch(x.text, s, a, z, source);
      if (edge.test(x.text[a - 1] || '') || edge.test(x.text[z] || '')) continue;
      if (hit) return null;
      hit = stretch(x.text, s, a, z, source);
    }
  }
  return hit;
}
// Takes in the punctuation around the words when the source had it too.
function stretch(text, s, a, z, source) {
  const count = x => x.replace(/\s+/g, '').length, punct = /\p{P}/u, src = source.trim();
  for (let n = count(src.match(/^[^\p{L}\p{N}]*/u)[0]); n > 0 && punct.test(text[a - 1] || ''); n--) a--;
  for (let n = count(src.match(/[^\p{L}\p{N}]*$/u)[0]); n > 0 && punct.test(text[z] || ''); n--) z++;
  return {s, a, z, text: text.slice(a, z).replace(/\n/g, ' ')};
}

// ---------- what Kept gets ----------
const slug = t => t.trim().replace(/^#+/, '').replace(/\s+/g, '-').replace(/[^\p{L}\p{M}\p{N}_-]/gu, '');
// Topics in Kept are the #words in notes, so tags become those.
function noteOf(x) {
  const has = new Set((x.note.match(/#[\p{L}\p{M}\p{N}_-]+/gu) || []).map(t => t.toLowerCase()));
  const tags = [...new Set(x.tags.map(slug).filter(Boolean))].map(t => '#' + t).filter(t => !has.has(t.toLowerCase()));
  return [x.note.trim(), tags.join(' ')].filter(Boolean).join(' ').slice(0, 2e4);
}

// What is in Kept already, by its words: under the title it was saved with and under the book it belongs to.
function already(kept, books) {
  const byWords = new Map(), unknown = new Map(), links = new Set(), numbers = new Map();
  for (const k of kept) {
    const shelf = books.find(x => x.id === k.b), text = fold(k.text);
    for (const key of new Set([core(k.t || '') + '\n' + text, k.b + '\n' + text, ...(shelf ? [core(shelf.t) + '\n' + text] : [])])) {
      if (!byWords.has(key)) byWords.set(key, []);
      byWords.get(key).push(k);
    }
    if (!shelf) unknown.set(core(k.t || ''), {b: k.b, t: k.t, a: k.au});
    if (k.link?.text) links.add(fold(k.link.text));
    if (k.s === 0 && k.a === k.z) numbers.set(k.b, Math.max(numbers.get(k.b) || 0, k.z));
  }
  return {byWords, unknown, links, numbers};
}

// Each book in the file finds its place: on the shelf, or under a name of its own.
async function group(items, books, unknown) {
  const groups = new Map();
  for (const [order, x] of items.entries()) {
    const title = x.title.trim() || 'Untitled', key = core(title) + '|' + words(x.author);
    let g = groups.get(key);
    if (!g) {
      const fit = books.filter(b => fits(title, x.author, b)).sort((a, b) => (core(b.t) === core(title)) - (core(a.t) === core(title)) || !!a.away - !!b.away)[0];
      const old = !fit && unknown.get(core(title)), same = old && (!x.author || !old.a || fits(title, x.author, old));
      g = fit ? {b: fit.id, t: fit.t, au: fit.a || '', shelf: fit} : same ? {b: old.b, t: old.t, au: old.a || ''} : {b: await sha(key), t: title, au: x.author.trim()};
      groups.set(key, {...g, rows: []});
      g = groups.get(key);
    }
    g.rows.push({...x, title, order});
  }
  return [...groups.values()];
}

// `books` is the shelf, `kept` is what is there now, `sections(book)` gives its texts. Nothing is saved here.
export async function plan(items, {books, kept, sections, chapter, now = Date.now(), pause = async () => {}}) {
  const {byWords, unknown, links, numbers} = already(kept, books);
  const add = [], move = [], out = new Map(), seen = new Map();
  let old = 0, done = 0;
  for (const g of await group(items, books, unknown)) {
    await pause();
    const shelf = g.shelf && !g.shelf.away ? g.shelf : null;
    const secs = shelf ? (await sections(shelf)).map(text => { const map = {a: [], z: []}; return {text, folded: fold(text, map), ...map}; }) : [];
    const fresh = [];
    for (const x of g.rows.sort((a, b) => (a.loc ?? Infinity) - (b.loc ?? Infinity) || a.order - b.order)) {
      if (++done % 100 === 0) await pause();
      const text = x.text.trim().slice(0, 2e4), letters = fold(text);
      if (!letters) continue;
      const keys = [core(x.title) + '\n' + letters, g.b + '\n' + letters], again = keys.find(k => seen.has(k));
      if (again) { // Twice in the files: one row, with the note if only the second has one.
        const twin = seen.get(again), note = twin && !twin.note && noteOf(x);
        if (note) twin.note = note;
        continue;
      }
      const at = secs.length ? find(secs, text) : null;
      const place = at && {s: at.s, a: at.a, z: at.z, text: at.text, ch: (chapter(shelf, at.s, at.a) || x.chapter).slice(0, 200)};
      const had = byWords.get(keys[0]) || byWords.get(keys[1]);
      if (had || x.linked && links.has(letters)) { // The second is the far end of a saved link, from our own export.
        old++; keys.forEach(k => seen.set(k, null));
        // Saved before its book was here: now it gets its place, and keeps its note and its date.
        const loose = had?.every(k => k.z <= k.a) && had.find(k => k.id.startsWith('i-'));
        if (loose && place) move.push([loose, {...loose, b: g.b, t: g.t.slice(0, 400), au: g.au.slice(0, 300), ...place}]);
        continue;
      }
      const note = noteOf(x), when = Math.min(x.when || now - items.length + x.order, now);
      const row = {id: await rowId(x.title, text), b: g.b, t: g.t.slice(0, 400), au: g.au.slice(0, 300), ch: x.chapter.slice(0, 200), text, when, ...(note ? {note} : {}), ...place};
      if (!place) { // Nothing to paint: a and z are equal, and each row of a book has its own number.
        const n = (numbers.get(g.b) || 0) + 1;
        numbers.set(g.b, n);
        Object.assign(row, {s: 0, a: n, z: n});
      }
      keys.forEach(k => seen.set(k, row)); fresh.push(row);
    }
    if (!fresh.length) continue;
    add.push(...fresh);
    const book = out.get(g.b) || {b: g.b, title: g.t, author: g.au, shelf: !!g.shelf, count: 0, first: []};
    book.count += fresh.length;
    book.first.push(...fresh.slice(0, 3 - book.first.length).map(r => r.text));
    out.set(g.b, book);
  }
  return {add, move, already: old, books: [...out.values()].sort((a, b) => b.count - a.count)};
}
