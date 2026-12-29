// What a reader takes out of the app: a note for each book and each theme, one long note, and a table.
// Data goes in and text comes out. No screen, no database and no network here.
import {markdown} from './graph.js'; import {okLevels, allText} from './levels.js';

// ---------- what is kept under one highlight ----------
// The one place that knows the shape of a kept row. A row can give several thoughts, tags, questions and links.
export const fromRow = k => ({thoughts: k.note ? [k.note] : [], tags: [], asks: [], links: k.link?.text ? [k.link] : []});

// The same rule as `topics` in focus.js, which cannot be loaded without the database. test/notes-out.mjs checks they agree.
const lower = s => s.normalize('NFC').toLowerCase();
export const topics = k => Array.from(lower(k.note || '').matchAll(/(?:^|[^\p{L}\p{M}\p{N}_])#([\p{L}\p{N}_][\p{L}\p{M}\p{N}_-]*)/gu), m => m[1]);

// ---------- text that cannot break a note ----------
// Text from a book or a person stays text: it opens no front matter, block id, heading, link, code, comment or tag of HTML.
const clean = s => String(s ?? '').replace(/\r\n?|[\u2028\u2029]/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '');
const safe = s => clean(s).split('\n').map(line => line.trim()
  .replace(/^(\^|---|===|\*\*\*|___|#{1,6}(?=\s|$)|>|\|)/, '\\$1')
  .replace(/```|~~~|\$\$|%%/g, m => [...m].map(c => '\\' + c).join(''))
  .replace(/\[\[/g, '\\[\\[')
  .replace(/<(?=[a-z!/?])/gi, '\\<')
  .replace(/(\s)\^(?=[\w-]+$)/, '$1\\^')).join('\n').trim();
const one = s => safe(s).replace(/\s*\n\s*/g, ' ');
const quoted = s => safe(s).split('\n').map(l => ('> ' + l).trimEnd()).join('\n');
// An answer's numbers point at passages that are not in the file.
const unnumbered = s => clean(s).replace(/[ \t]*\[\d+(?:\s*,\s*\d+)*\]/g, '');

// ---------- file names ----------
const bytes = s => new TextEncoder().encode(s).length;
const cut = (s, chars, size) => { const l = Array.from(s).slice(0, chars); while (bytes(l.join('')) > size) l.pop(); return l.join(''); };
const trim = s => s.replace(/^[.\s]+|[.\s]+$/g, '');
export function fileName(s) {
  const n = trim(cut(trim(clean(s).replace(/[\\/:*?"<>|#^[\]\n\t]/g, ' ').replace(/\s+/g, ' ')), 100, 200));
  return !n ? 'Untitled' : /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(n) ? n + '_' : n;
}
// Names that differ only in capitals are one file on many computers. `extra` (the author) is tried before a number.
export function namer() {
  const used = new Set();
  return (title, extra = '') => {
    const base = fileName(title), who = extra && ' (' + cut(fileName(extra), 40, 80) + ')';
    let name = base;
    for (let i = 1; used.has(lower(name)); i++) {
      const end = who + (who && i === 1 ? '' : ' ' + (who ? i : i + 1));
      name = trim(cut(base, 100 - Array.from(end).length, 200 - bytes(end))) + end;
    }
    used.add(lower(name));
    return name;
  };
}

// ---------- putting the rows together ----------
const num = v => Number.isSafeInteger(v) && v >= 0 ? v : 0;
// A highlight brought in from another app can have no place in its book.
const placed = x => num(x.z) > num(x.a);
const rangeKey = x => placed(x) ? [x.b, num(x.s), num(x.a), num(x.z)].join('-') : x.b + ':' + clean(x.text);
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0).toString(36); };
const chapterOf = (book, x) => placed(x) && book?.toc?.findLast(c => c.s < x.s || c.s === x.s && c.o <= x.a + 2)?.t || '';

function collect({items, books, answers, only, take}) {
  const volumes = new Map(), passages = new Map(), ids = new Set();
  const volume = (b, t, au) => {
    let v = volumes.get(b);
    if (!v) volumes.set(b, v = {b, title: clean(books[b]?.t || t).trim() || 'Untitled', author: clean(books[b]?.a || au).trim(), passages: [], answers: []});
    return v;
  };
  function passage(x, row) {
    const key = rangeKey(x);
    let p = passages.get(key);
    if (p) return p;
    let id = (placed(x) ? 'p-' + key : 'h-' + (row?.id || hash(key))).replace(/[^A-Za-z0-9-]/g, '-');
    while (ids.has(id)) id += '-x';
    ids.add(id);
    p = {key, id, b: x.b, s: num(x.s), a: num(x.a), z: num(x.z), placed: placed(x), text: clean(x.text), ch: clean(row?.ch || chapterOf(books[x.b], x)).trim(), when: row?.when || 0, thoughts: [], tags: new Set(), links: [], back: []};
    passages.set(key, p);
    volume(x.b, x.t, x.au).passages.push(p);
    return p;
  }
  const rows = items.filter(k => k.text && (!only || k.b === only));
  const taken = rows.map(k => {
    const got = take(k), p = passage(k, k);
    for (const t of got.thoughts.map(clean).filter(x => x.trim())) if (!p.thoughts.includes(t)) p.thoughts.push(t);
    const tags = [...new Set([...got.tags.map(t => lower(clean(t).replace(/^#/, '').trim())), ...got.thoughts.flatMap(t => topics({note: t}))])].filter(Boolean);
    for (const t of tags) p.tags.add(t);
    return {k, p, got, tags};
  });
  // Links come second, so one that points at a highlight finds it with its chapter.
  for (const {p, got} of taken) for (const l of got.links.filter(l => l?.text)) {
    const why = clean(l.why).trim(), outside = only && l.b !== only;
    if (outside) {
      const text = clean(l.text), title = clean(books[l.b]?.t || l.t).trim() || 'another book';
      if (!p.links.some(x => x.outside?.text === text)) p.links.push({outside: {text, title}, why});
      continue;
    }
    const to = passage(l);
    if (to === p || p.links.some(x => x.to === to)) continue;
    p.links.push({to, why});
    to.back.push({from: p, why});
  }
  // A question is about a passage that is kept when they share words in the same section.
  const keptAt = a => a.z > a.a ? passages.get(rangeKey(a)) || [...passages.values()].find(p => p.placed && p.b === a.b && p.s === a.s && p.a < a.z && p.z > a.a) : null;
  const ask = (b, entry) => {
    const list = volume(b, books[b]?.t, books[b]?.a).answers;
    const same = list.find(x => entry.passage && x.passage === entry.passage || x.s === entry.s && x.a === entry.a && x.z === entry.z);
    if (!same) return list.push(entry);
    same.explain ||= entry.explain;
    for (const q of entry.qa) if (!same.qa.some(x => x.q === q.q && x.txt === q.txt)) same.qa.push(q);
  };
  const words = qa => (qa || []).map(x => ({q: clean(x.q).trim(), txt: unnumbered(x.txt).trim()})).filter(x => x.txt); // An answer may be kept without a question.
  for (const a of answers) {
    if (only && a.b !== only || !books[a.b] && !volumes.has(a.b)) continue;
    const kept = keptAt(a);
    let explain = unnumbered(a.explain).trim();
    if (kept?.thoughts.some(t => unnumbered(t).trim() === explain)) explain = ''; // Kept as a thought, so it is already there.
    const qa = words(a.qa);
    if (explain || qa.length) ask(a.b, {s: num(a.s), a: num(a.a), z: num(a.z), quote: clean(a.quote || kept?.text), passage: kept, explain, qa});
  }
  for (const {p, got} of taken) {
    const qa = words(got.asks);
    if (qa.length) ask(p.b, {s: p.s, a: p.a, z: p.z, quote: p.text, passage: p, explain: '', qa});
  }
  const inOrder = (x, y) => y.placed - x.placed || (x.placed ? x.s - y.s || x.a - y.a : x.when - y.when);
  for (const v of volumes.values()) { v.passages.sort(inOrder); v.answers.sort((x, y) => x.s - y.s || x.a - y.a); }
  const list = [...volumes.values()].sort((x, y) => x.title.localeCompare(y.title, undefined, {sensitivity: 'base'}) || String(x.b).localeCompare(String(y.b)));
  return {volumes: list, rows: taken};
}

// ---------- the notes ----------
const alias = s => clean(s).replace(/[[\]|\n]/g, ' ').replace(/\s+/g, ' ').trim() || 'Untitled';
const link = (path, label) => `[[${path}|${alias(label)}]]`;
const toPassage = (p, books, label) => { const v = books.get(p.b); return link(`Books/${v.name}#^${p.id}`, label || v.title); };
const because = why => why ? ': ' + one(why) : '';

// The chapter headings are only needed when there is a chapter to name.
function chaptered(list) {
  const out = [];
  let last = null;
  if (list.every(p => !p.ch)) return list.map(p => ({p}));
  // Without a place there is no book order, so those are grouped by chapter instead.
  const free = list.filter(p => !p.placed), first = new Map(free.map((p, i) => [p.ch, i]).reverse());
  for (const p of [...list.filter(p => p.placed), ...free.sort((x, y) => first.get(x.ch) - first.get(y.ch))]) {
    const head = p.ch || (last === null ? '' : 'Other passages');
    out.push({p, head: head && head !== last ? head : ''});
    if (head) last = head;
  }
  return out;
}

function passageBlocks(p, books, themes) {
  const out = [quoted(p.text), '^' + p.id, ...p.thoughts.map(safe)];
  if (p.tags.size) out.push('Themes: ' + [...p.tags].map(t => link('Themes/' + themes.get(t).name, t)).join(', '));
  for (const l of p.links) {
    if (l.to) out.push('Links to ' + toPassage(l.to, books) + because(l.why));
    else out.push(`Links to a passage in ${one(l.outside.title)}${because(l.why)}`, quoted(l.outside.text));
  }
  for (const l of p.back) out.push('Backlink from ' + toPassage(l.from, books) + because(l.why));
  return out;
}

// `where` makes the line that leads back to a kept passage. The long note has none.
function answerBlocks(list, where = () => '') {
  return list.flatMap(x => [
    x.quote && quoted(x.quote),
    x.passage && where(x.passage),
    x.explain && '**Explanation**\n\n' + safe(x.explain),
    ...x.qa.map(q => (q.q ? `**${one(q.q).replace(/\*\*/g, '')}**\n\n` : '') + safe(q.txt))
  ]);
}

function bookNote(v, books, themes) {
  const yaml = s => JSON.stringify(s.replace(/\n/g, ' '));
  const out = [`---\ntitle: ${yaml(v.title)}\nauthor: ${yaml(v.author)}\ntags: [gloss]\n---`, '# ' + one(v.title), one(v.author)];
  for (const {p, head} of chaptered(v.passages)) out.push(head && '## ' + one(head), ...passageBlocks(p, books, themes));
  if (v.answers.length) out.push('## Questions and answers', ...answerBlocks(v.answers, p => toPassage(p, books, 'Go to the passage')));
  return out.filter(Boolean).join('\n\n') + '\n';
}

function themeNote(theme, books) {
  const out = ['# ' + one(theme.tag)];
  for (const v of books.values()) {
    const list = v.passages.filter(p => p.tags.has(theme.tag));
    if (list.length) out.push('## ' + link('Books/' + v.name, v.title), ...list.flatMap(p => [quoted(p.text), toPassage(p, books, 'Open in ' + v.title)]));
  }
  return out.join('\n\n') + '\n';
}

// ---------- one long note ----------
// markdown() in graph.js writes the passages. It tells passages apart by their place, so one without a place gets a made-up one.
function longNote(volumes) {
  let free = 1e9;
  const at = new Map(), shelf = {};
  const range = p => { if (!at.has(p)) { const n = p.placed ? null : free++; at.set(p, {b: p.b, s: n === null ? p.s : 0, a: n ?? p.a, z: n ?? p.z, text: safe(p.text)}); } return at.get(p); };
  const rows = [];
  for (const v of volumes) {
    shelf[v.b] = {t: one(v.title)};
    for (const p of v.passages) {
      const base = {...range(p), au: one(v.author), ch: one(p.ch), t: one(v.title)};
      const links = p.links.map(l => l.to ? {...range(l.to), t: '', why: one(l.why)} : null).filter(Boolean);
      const outside = p.links.filter(l => l.outside).map(l => `Links to a passage in ${one(l.outside.title)}${because(l.why)}\n\n${quoted(l.outside.text)}`);
      rows.push({...base, id: p.id, note: [...p.thoughts.map(safe), [...p.tags].filter(t => !topics({note: p.thoughts.join('\n')}).includes(t)).map(t => '#' + t).join(' '), ...outside].filter(Boolean).join('\n\n'), link: links[0]});
      links.slice(1).forEach((l, i) => rows.push({...base, id: p.id + '.' + i, link: l}));
    }
  }
  const asked = volumes.filter(v => v.answers.length).flatMap(v => ['## Questions and answers: ' + one(v.title), ...answerBlocks(v.answers)]);
  return [markdown(rows, shelf), ...asked].filter(Boolean).join('\n\n') + '\n';
}

// ---------- the table ----------
// A cell that starts like a sum would be worked out by a spreadsheet, so it gets a mark that keeps it as words.
const cell = v => { let s = clean(v); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return /[",\n]|^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const isoDay = t => { const d = new Date(t || NaN); return isNaN(d) ? '' : [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n, i) => String(n).padStart(i ? 2 : 4, '0')).join('-'); };
function table(rows, books) {
  const lines = [['Highlight', 'Book Title', 'Book Author', 'Note', 'Tags', 'Chapter', 'Highlighted at']];
  for (const {k, p, got, tags} of rows) { const v = books.get(k.b); lines.push([k.text, v.title, v.author, got.thoughts.join('\n\n'), tags.join(', '), p.ch, isoDay(k.when)]); }
  return '\ufeff' + lines.map(l => l.map(cell).join(',') + '\r\n').join('');
}

// ---------- all of it ----------
// `only` is one book's id. Nothing private from another book may come out then.
export function notesOut({items, books, answers = [], only = '', take = fromRow}) {
  const {volumes, rows} = collect({items, books, answers, only, take});
  const name = namer(), themeName = namer(), byId = new Map(), themes = new Map(), files = {};
  for (const v of volumes) { v.name = name(v.title, v.author); byId.set(v.b, v); }
  for (const tag of [...new Set(volumes.flatMap(v => v.passages.flatMap(p => [...p.tags])))].sort()) themes.set(tag, {tag, name: themeName(tag)});
  for (const v of volumes) files[`Gloss/Books/${v.name}.md`] = bookNote(v, byId, themes);
  for (const t of themes.values()) files[`Gloss/Themes/${t.name}.md`] = themeNote(t, byId);
  const csv = table(rows, byId);
  files['Gloss/Highlights.csv'] = csv;
  const all = volumes.flatMap(v => v.passages), show = all.find(p => p.thoughts.length && p.tags.size) || all.find(p => p.thoughts.length) || all[0];
  return {
    files, long: longNote(volumes), table: csv,
    highlights: rows.length, themes: themes.size,
    shelf: volumes.map(v => ({b: v.b, title: v.title, highlights: rows.filter(r => r.k.b === v.b).length})),
    sample: show && {title: byId.get(show.b).title, chapter: show.ch, text: show.text, thought: show.thoughts[0] || '', themes: [...show.tags]}
  };
}

// ---------- saved answers ----------
// A thread is stored as <book>/<section>/<from>-<to>/<language>, or /p<place>/ when no words were held.
// Other rows (chapter guides, quizzes, recaps, maps) are not the reader's own questions.
export function threads(rows) {
  return rows.flatMap(([key, v]) => {
    const m = key.match(/^([0-9a-f]{16})\/(\d+)\/(?:(\d+)-(\d+)|p\d+)\/[\w-]*$/);
    if (!m || !v || typeof v !== 'object') return [];
    const e = v.ex, lv = e && e.done !== false ? e.lv && okLevels(e.lv) : null;
    const explain = lv ? allText(lv) : e?.done !== false && typeof e?.txt === 'string' ? e.txt.split(/\n\s*-{3,}\s*(?:\n|$)/)[0] : '';
    const qa = Array.isArray(v.qa) ? v.qa.filter(x => x && x.done !== false && typeof x.q === 'string' && typeof x.txt === 'string' && x.txt.trim()).map(x => ({q: x.q, txt: x.txt})) : [];
    return explain.trim() || qa.length ? [{b: m[1], s: +m[2], a: +(m[3] || 0), z: +(m[4] || 0), explain, qa}] : [];
  });
}
