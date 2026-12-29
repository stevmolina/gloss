// Taking highlights, thoughts and answers out: the files, checked in node, then the real sheet in a browser with a server and a fake AI of its own.
// Usage: PW=.../playwright-core/index.mjs EXE=.../chrome node test/notes-out.mjs [port]     (without PW only the node checks run)
// OLD=<dist folder of an earlier build> also runs that version on the same account.
import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import {unzipSync, strFromU8} from 'fflate';
import {notesOut, threads, topics, fileName, namer} from '../web/notes-out.js';
const ok = n => console.log('ok   ' + n), wait = ms => new Promise(r => setTimeout(r, ms));

// Every [[link]] names a file that is there, and a block that is in it.
function checkLinks(files) {
  let n = 0;
  for (const [from, text] of Object.entries(files).filter(([n]) => n.endsWith(".md"))) for (const [, target] of text.matchAll(/(?<!\\)\[\[([^\]]*)\]\]/g)) {
    const [file, id] = target.split('|')[0].split('#^'), to = files[`Gloss/${file}.md`];
    assert.ok(to !== undefined, `${from} links to a file that is not there: ${target}`);
    if (id) { assert.match(id, /^[A-Za-z0-9-]+$/); assert.equal(to.split(`\n\n^${id}\n`).length, 2, `${from}: the block ${id} is not there once`); }
    n++;
  }
  return n;
}
// A table, read back the way a spreadsheet reads it.
function csv(s) {
  assert.equal(s[0], '\ufeff'); const rows = [[]]; let v = '', q = false;
  for (let i = 1; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c !== '"') v += c; else if (s[i + 1] === '"') { v += '"'; i++; } else q = false; }
    else if (c === '"') q = true; else if (c === ',') { rows.at(-1).push(v); v = ''; }
    else if (c === '\r') { assert.equal(s[++i], '\n'); rows.at(-1).push(v); v = ''; rows.push([]); } else v += c;
  }
  assert.deepEqual(rows.pop(), []); return rows;
}

// ---------- in node ----------
const A = 'a'.repeat(16), B = 'b'.repeat(16), C = 'c'.repeat(16), D = 'd'.repeat(16);
const books = {[A]: {t: 'The Garden: a “Walk”?', a: 'Ann Writer', toc: [{t: 'One', s: 0, o: 0}, {t: 'Two', s: 1, o: 0}]}, [B]: {t: 'Stillness', a: 'Ben Other', toc: [{t: 'Morning', s: 0, o: 0}]}, [C]: {t: 'stillness', a: 'Cy Third', toc: []}};
const k = (id, b, s, a, text, more = {}) => ({id, b, t: books[b]?.t || more.t, au: books[b]?.a || '', ch: books[b]?.toc[s]?.t || '', s, a, z: a + text.length, text, when: Date.UTC(2026, 2, 3, 12), ...more});
const bench = {b: B, s: 0, a: 50, z: 90, text: 'A bench that nobody had highlighted.', t: 'Stillness', why: 'Both are about waiting.'};
const items = [
  k('id-later', A, 1, 5, 'The later passage.', {note: 'Second #Waiting thought'}),
  k('id-first', A, 0, 10, 'The first passage,\nwith "quotes", commas.', {note: '---\ntitle: x\n^fake\n# not a heading\n```\n[[nowhere]] %% <!-- hidden\nsee this ^abc\n#waiting #Slow-time', link: bench}),
  k('id-bee', B, 0, 200, 'Private words from the other book.', {note: 'SECRET thought #waiting #private', link: {b: A, s: 0, a: 10, z: 50, text: 'The first passage', t: books[A].t, why: 'SECRET reason'}}),
  k('id-cee', C, 0, 1, '=1+1 is not a sum here', {}),
  {id: 'imported-0001', b: D, t: 'A Book / Not On The Shelf', au: 'Dee', ch: '', s: 0, a: 0, z: 0, text: 'Brought in from elsewhere.', note: '#waiting', when: Date.UTC(2025, 0, 2, 12)},
  {id: 'imported-0002', b: D, t: 'A Book / Not On The Shelf', au: 'Dee', ch: 'Late', s: 0, a: 0, z: 0, text: 'Another one with no place.', when: Date.UTC(2025, 5, 2, 12)}
];
const rows = [
  [`${A}/0/10-50/`, {k: 'x', ex: {done: true, txt: 'It is about patience. [2]\n---\nWhy?'}, qa: [{q: 'Who waits?', txt: 'The gardener does [1, 3].', done: true}, {q: 'Unfinished', txt: 'half', done: false}]}],
  [`${A}/1/p40/es`, {ex: null, qa: [{q: '¿Qué pasa?', txt: 'Nada.'}]}],
  [`${B}/0/200-234/`, {ex: {done: true, lv: {glance: 'SECRET glance.', points: [{t: 'A point', d: 'More.'}]}}, qa: []}],
  [`${A}/guide/0/en`, {qa: [], guide: {about: 'NOT MINE'}}], [`${A}/quiz/0/end/`, [{q: 'NOT MINE'}]], [`${A}/recap/0/1/`, 'NOT MINE'], [`${A}/0/1-2/`, {ex: null, qa: [], viz: {kind: 'flow'}}]
];
const answers = threads(rows);
assert.equal(answers.length, 3); ok('saved answers are threads only, not guides, quizzes or recaps');

const all = notesOut({items, books, answers}), names = Object.keys(all.files).sort();
assert.deepEqual(names, ['Gloss/Books/A Book Not On The Shelf.md', 'Gloss/Books/Stillness.md', 'Gloss/Books/The Garden a “Walk”.md', 'Gloss/Books/stillness (Cy Third).md', 'Gloss/Highlights.csv', 'Gloss/Themes/private.md', 'Gloss/Themes/slow-time.md', 'Gloss/Themes/waiting.md']);
assert.equal(all.highlights, 6); assert.equal(all.themes, 3); assert.equal(all.shelf.length, 4);
assert.ok(checkLinks(all.files) >= 12); ok('a note for each book and theme, and every link finds its file and block');
const garden = all.files['Gloss/Books/The Garden a “Walk”.md'], still = all.files['Gloss/Books/Stillness.md'];
assert.ok(garden.startsWith('---\ntitle: "The Garden: a “Walk”?"\nauthor: "Ann Writer"\ntags: [gloss]\n---\n\n# The Garden: a “Walk”?\n\nAnn Writer\n\n## One\n\n> The first passage,\n> with "quotes", commas.\n\n^p-' + A + '-0-10-'), garden.slice(0, 300));
assert.ok(garden.indexOf('## One') < garden.indexOf('## Two') && garden.indexOf('## Two') < garden.indexOf('The later passage.'));
for (const l of ['\\---', '\\^fake', '\\# not a heading', '\\`\\`\\`', '\\[\\[nowhere', '\\%\\%', '\\<!-- hidden', 'see this \\^abc', '#waiting #Slow-time']) assert.ok(garden.includes(l), 'kept as words: ' + l);
assert.match(garden, /Themes: \[\[Themes\/waiting\|waiting\]\], \[\[Themes\/slow-time\|slow-time\]\]/);
assert.match(garden, /Links to \[\[Books\/Stillness#\^p-b+-0-50-90\|Stillness\]\]: Both are about waiting\./);
assert.match(still, /> A bench that nobody had highlighted\.\n\n\^p-b+-0-50-90\n\nBacklink from \[\[Books\/The Garden a “Walk”#\^p-a+-0-10-/);
assert.match(still, /## Morning/); ok('passages in book order under chapters, with thoughts, themes, links and backlinks, and nothing that breaks the note');
const asked = garden.slice(garden.indexOf('## Questions and answers'));
assert.match(asked, /\[\[Books\/The Garden a “Walk”#\^p-a+-0-10-\d+\|Go to the passage\]\]\n\n\*\*Explanation\*\*\n\nIt is about patience\.\n\n\*\*Who waits\?\*\*\n\nThe gardener does\./); assert.match(asked, /\*\*¿Qué pasa\?\*\*\n\nNada\./); assert.doesNotMatch(asked, /Unfinished|Why\?|\[\d/); assert.match(still, /SECRET glance\.\n\nA point\. More\./);
assert.doesNotMatch(Object.values(all.files).join(''), /NOT MINE/); ok('answers are under their quote, linked to the passage, without numbers that point nowhere');
const theme = all.files['Gloss/Themes/waiting.md'];
assert.ok(theme.startsWith('# waiting\n\n## [[Books/A Book Not On The Shelf|A Book / Not On The Shelf]]\n\n> Brought in from elsewhere.'), theme.slice(0, 200)); assert.equal(theme.match(/^## /gm).length, 3); ok('a theme quotes each passage, grouped by book');
const away = all.files['Gloss/Books/A Book Not On The Shelf.md'];
assert.match(away, /\^h-imported-0001\n/); assert.match(away, /## Late\n\n> Another one with no place\.\n\n\^h-imported-0002/); ok('highlights with no place, from a book that is not on the shelf, come out fine');

const t = csv(all.table);
assert.deepEqual(t[0], ['Highlight', 'Book Title', 'Book Author', 'Note', 'Tags', 'Chapter', 'Highlighted at']); assert.equal(t.length, 7);
assert.deepEqual(t[2], [items[1].text, books[A].t, 'Ann Writer', "'" + items[1].note, 'waiting, slow-time', 'One', '2026-03-03']);
assert.equal(t[4][0], "'=1+1 is not a sum here"); assert.equal(t[5][6], '2025-01-02'); assert.equal(all.files['Gloss/Highlights.csv'], all.table); ok('the table reads back as it went in, and nothing in it is worked out as a sum');

assert.match(all.long, /# The Garden: a “Walk”\?/); assert.match(all.long, /Links to \[\[#\^p-b+-0-50-90\|Stillness · passage\]\] · Both are about waiting\./); assert.match(all.long, /## Questions and answers: Stillness/);
for (const [, id] of all.long.matchAll(/\[\[#\^([^|]+)/g)) assert.ok(all.long.includes('\n^' + id + '\n'), id);
assert.equal(all.long.split('> Brought in from elsewhere.').length, 2); assert.equal(all.long.split('> Another one with no place.').length, 2); ok('one long note has every passage once, with links that resolve inside it');

const onlyA = notesOut({items, books, answers, only: A}), text = Object.values(onlyA.files).join('') + onlyA.long + onlyA.table;
assert.doesNotMatch(text, /SECRET|private|Private words/i); assert.deepEqual(Object.keys(onlyA.files).filter(f => f.includes('/Books/')), ['Gloss/Books/The Garden a “Walk”.md']);
assert.match(onlyA.files['Gloss/Books/The Garden a “Walk”.md'], /Links to a passage in Stillness: Both are about waiting\.\n\n> A bench that nobody had highlighted\./); assert.match(onlyA.long, /Links to a passage in Stillness/);
assert.equal(onlyA.highlights, 2); assert.equal(csv(onlyA.table).length, 3); assert.deepEqual(Object.keys(onlyA.files).filter(f => f.includes('/Themes/')).sort(), ['Gloss/Themes/slow-time.md', 'Gloss/Themes/waiting.md']); checkLinks(onlyA.files); ok('one book takes nothing private from another, and a link to it keeps its quote and reason');

// What another shape of row would give.
const many = notesOut({items: [items[0]], books, take: () => ({thoughts: ['First.', 'Second #two'], tags: ['Extra'], asks: [{q: 'Why here?', txt: 'Because [1].'}], links: [bench, {...bench, a: 100, z: 120, text: 'Another bench.'}]})});
const m = many.files['Gloss/Books/The Garden a “Walk”.md']; assert.match(m, /First\.\n\nSecond #two\n\nThemes: .*extra.*two/); assert.equal(m.match(/^Links to /gm).length, 2); assert.match(m, /\*\*Why here\?\*\*\n\nBecause\./); assert.equal(many.long.match(/^Links to /gm).length, 2); checkLinks(many.files); ok('a row with several thoughts, tags, questions and links comes out whole');

const twice = notesOut({items: [items[1]], books, answers, take: () => ({thoughts: [], tags: ['deep/er'], asks: [{q: 'Who waits?', txt: 'The gardener does.'}, {q: '', txt: 'Kept without a question.'}], links: []})}), tw = twice.files['Gloss/Books/The Garden a “Walk”.md'];
assert.equal(tw.split('**Who waits?**').length, 2); assert.match(tw, /Kept without a question\./); assert.ok(twice.files['Gloss/Themes/deep er.md']); checkLinks(twice.files); ok('a question saved in two places comes out once');

assert.equal(fileName(' ..a/b\\c:d*e?f"g<h>i|j#k^l[m]n\u0007. '), 'a b c d e f g h i j k l m n'); assert.equal(fileName('...'), 'Untitled'); assert.equal(fileName('con'), 'con_'); assert.equal(fileName('x'.repeat(300)).length, 100); assert.ok(Buffer.byteLength(fileName('書'.repeat(300))) <= 200);
const next = namer(), long = 'y'.repeat(100), got = [next('Same', 'Ann'), next('same', 'Ben'), next('SAME', 'Ben'), next('Same', 'Ben'), next(long), next(long), next(long, 'Z')];
assert.deepEqual(got.slice(0, 4), ['Same', 'same (Ben)', 'SAME (Ben) 2', 'Same (Ben) 3']); assert.equal(new Set(got.map(x => x.toLowerCase())).size, got.length); assert.ok(got.every(x => x.length <= 100)); ok('file names are safe, short, never empty and different in more than capitals');
// The same tag rule as the app's own list: its two lines are read from focus.js and run.
const src = fs.readFileSync(new URL('../web/focus.js', import.meta.url), 'utf8'), theirs = new Function(src.match(/^const fold = .*$/m)[0] + src.match(/^(?:export )?(const topics = .*)$/m)[1] + 'return topics;')();
for (const note of ['#One two #été #E\u0301te #a_b-c', 'no#tag x_#no (#yes) #1 ##double #-no', '', undefined]) assert.deepEqual(topics({note}), theirs({note}), String(note));
ok('tags are read the same way as in the app');

if (!process.env.PW) process.exit(0);

// ---------- in the browser ----------
const {chromium} = (m => m.default ?? m)(await import(process.env.PW)), port = +process.argv[2] || 8420, U = `http://localhost:${port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-out-'));
const run = (f, a, env) => spawn(process.execPath, [f, ...a], {env: {...process.env, ...env}, stdio: ['ignore', 'ignore', 'inherit']});
const kids = [run('test/fake-ai.mjs', ['30', 'demo'], {PORT: port + 1}), run('server.mjs', [], {PORT: port, DATA: dir, AI_BASE: `http://localhost:${port + 1}`, AI_KEY: 'none', PASSWORD: 'correct horse battery', PULSE: '20'})];
for (let i = 0; i < 80; i++) { if (await fetch(U + '/health').then(r => r.ok, () => false)) break; await wait(100); }
const browser = await chromium.launch({executablePath: process.env.EXE, args: ['--no-sandbox', '--disable-dev-shm-usage']}), TYPES = {html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json', woff2: 'font/woff2', epub: 'application/epub+zip', png: 'image/png'};

// share: 'all' takes any file, 'nozip' refuses a zip, like some browsers.
async function device({w = 393, h = 852, old, share} = {}) {
  const c = await browser.newContext({viewport: {width: w, height: h}, hasTouch: true, isMobile: true, reducedMotion: 'reduce', serviceWorkers: 'block'}), p = await c.newPage(), errs = []; p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(share => {
    window.copied = ''; Object.defineProperty(navigator, 'clipboard', {value: {writeText: async t => { window.copied = t; }}});
    window.shared = []; if (!share) { Object.defineProperty(navigator, 'share', {value: undefined, configurable: true}); return; }
    Object.defineProperty(navigator, 'canShare', {value: d => share === 'all' || !d.files.some(f => f.name.endsWith('.zip')), configurable: true});
    Object.defineProperty(navigator, 'share', {value: async d => { window.shared.push(d.files); if (window.refuse) throw new DOMException('no', window.refuse); }, configurable: true});
  }, share);
  if (old) await c.route('**/*', r => { const f = path.join(old, new URL(r.request().url()).pathname.replace(/\/$/, '/index.html')); return fs.existsSync(f) ? r.fulfill({body: fs.readFileSync(f), contentType: TYPES[f.split('.').pop()] || 'application/octet-stream'}) : r.continue(); });
  assert.ok((await c.request.post(U + '/auth/password', {headers: {origin: U, 'x-gloss': '1'}, data: {password: 'correct horse battery'}})).ok());
  await p.goto(U); await p.waitForFunction(() => window.S?.view && window.Who?.user);
  const d = {c, p, errs, ev: (f, a) => p.evaluate(f, a), tap: s => p.tap(s), text: () => p.textContent('#body'),
    calm: async () => { await p.evaluate(async () => { await sync.run(); await sync.run(); }); await p.waitForFunction(() => !sync.st.busy && !sync.waiting() && !sync.st.up && !Object.keys(sync.st.down).length && Object.values(BOOKS()).every(b => !b.away && b.file), null, {timeout: 25000}); },
    sheet: async () => { await p.evaluate(() => { closeSheet(); if (S.view === 'reader') A.leave(); view('kept'); }); await wait(300); await p.tap('[data-a=out]'); await p.waitForSelector('[data-a=outsave]:enabled'); await wait(200); },
    deep: async (...ids) => { for (const id of ids) await p.tap(`#body [data-id="${id}"]`); await wait(300); },
    download: async s => { const [dl] = await Promise.all([p.waitForEvent('download'), p.tap(s)]); return {name: dl.suggestedFilename(), data: fs.readFileSync(await dl.path())}; },
    seen: () => p.evaluate(() => [...document.querySelectorAll('#body button, #body p, #body select')].filter(e => e.checkVisibility() && !e.closest('[hidden]')).map(e => e.textContent.trim())),
    over: () => p.evaluate(() => [...document.querySelectorAll('#sheet *')].filter(e => e.checkVisibility() && !e.closest('svg,select')).filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).map(e => e.tagName + '.' + e.className).slice(0, 4))};
  return d;
}
const zipped = data => Object.fromEntries(Object.entries(unzipSync(new Uint8Array(data))).map(([n, b]) => [n, strFromU8(b, false)]));
const bom = s => s.startsWith('\ufeff') ? s : '\ufeff' + s; // Reading the bytes as text drops the mark.

try {
  const a = await device();
  const sample = async n => { const was = await a.ev(() => { closeSheet(); const was = S.book; if (S.view === 'reader') A.leave(); return was; }); await wait(300); await a.ev(n => A.sample({dataset: {n}}), String(n)); await a.p.waitForFunction(was => S.view === 'reader' && S.book !== was && S.pages > 0 && document.querySelector('#toast').hidden, was); await wait(300); await a.ev(() => closeSheet()); return a.ev(() => S.book); };
  const highlight = async (start, note) => {
    await a.ev(async start => { closeSheet(); const all = await dbx.secsOf(S.book, 999), n = all.findIndex(s => s.text.includes(start)); await goSec(n); const o = text().indexOf(start); go(pageOf(o), false); const s = sents()[sentAt(o)]; light(s.a, s.z); S.lens = null; open('pass', 'compact'); await A.lens({dataset: {k: 'highlight'}}); }, start);
    if (note) { await a.ev(() => { const k = kept().at(-1); closeSheet(); open('item', 'full', k.id); }); await a.p.fill('#body textarea', note); await wait(200); await a.ev(() => closeSheet()); }
  };
  const meditations = await sample(1); await a.ev(() => goSec(4)); await wait(300);
  await highlight(await a.ev(() => sents().map(s => text().slice(s.a, s.z)).find(t => t.length > 80 && t.length < 200).slice(0, 30)), 'Start the day expecting this. #patience');
  const machine = await sample(0);
  await highlight('Had Filby shown', 'Trust goes to the plain speaker. #trust #patience');
  // A saved explanation and a question of the reader's own.
  await a.ev(() => { open('pass', 'compact'); const s = sents()[sentAt(text().indexOf('Had Filby shown'))]; light(s.a, s.z); }); await a.ev(() => A.lens({dataset: {k: 'explain'}})); await a.p.waitForFunction(() => S.t?.ex?.done);
  await a.p.fill('#body .askf input', 'Why trust Filby more?'); await a.p.press('#body .askf input', 'Enter'); await a.p.waitForFunction(() => S.t.qa[0]?.done); await wait(300);
  // And a link to the other book, found and kept the way a reader does it.
  await a.ev(() => A.lens({dataset: {k: 'connect'}})); await a.p.waitForSelector('#body [data-a=explainLink]'); await a.tap('#body [data-a=explainLink]'); await a.p.waitForSelector('#body [data-a=keeplink]'); await a.tap('#body [data-a=keeplink]'); await wait(300);
  assert.equal(await a.ev(() => kept().find(k => k.link)?.link.b), meditations);

  await a.sheet();
  let seen = await a.seen(); assert.deepEqual(seen, ['Take 2 highlights from 2 books with you, as linked notes.', 'Save notes', 'What to include', 'Another way to take them', 'What’s inside'], JSON.stringify(seen));
  assert.equal(await a.p.locator('#body .btn').count(), 1); assert.ok((await a.p.locator('#body [data-a=outsave]').boundingBox()).height >= 44); assert.deepEqual(await a.over(), []); ok('the sheet opens on one sentence, one button and three lines');
  const got = await a.download('#body [data-a=outsave]'); assert.equal(got.name, 'Gloss notes.zip'); const out = zipped(got.data);
  assert.deepEqual(Object.keys(out).sort(), ['Gloss/Books/Meditations.md', 'Gloss/Books/The Time Machine.md', 'Gloss/Highlights.csv', 'Gloss/Themes/patience.md', 'Gloss/Themes/trust.md']); assert.ok(checkLinks(out) >= 8);
  const tm = out['Gloss/Books/The Time Machine.md']; assert.match(tm, /> Had Filby shown/); assert.match(tm, /Trust goes to the plain speaker/); assert.match(tm, /Links to \[\[Books\/Meditations#\^p-/); assert.match(out['Gloss/Books/Meditations.md'], /Backlink from \[\[Books\/The Time Machine#/);
  assert.match(tm, /## Questions and answers[^]*> Had Filby shown[^]*Go to the passage\]\][^]*\*\*Why trust Filby more\?\*\*/); assert.match(tm, /\*\*Explanation\*\*/);
  assert.equal(csv(bom(out['Gloss/Highlights.csv'])).length, 3); assert.equal(out['Gloss/Themes/patience.md'].match(/^## /gm).length, 2);
  assert.match(await a.p.textContent('#toast'), /Saved.*downloads/); ok('saving gives the folder of notes, with the thoughts, themes, link and answers made in the app');

  await a.deep('o.other', 'o.long'); assert.deepEqual(await a.over(), []); await a.tap('#body [data-a=outcopy]'); await a.p.waitForFunction(() => /Copied/.test(document.querySelector('[data-a=outcopy]').textContent)); const long = await a.ev(() => copied); assert.match(long, /# Meditations[^]*# The Time Machine[^]*Why trust Filby more/);
  const one = await a.download('#body [data-a=outlong]'); assert.equal(one.name, 'Gloss notes.md'); assert.equal(one.data.toString(), long);
  await a.deep('o.table'); const sheet = await a.download('#body [data-a=outtable]'); assert.equal(sheet.name, 'Gloss highlights.csv'); assert.deepEqual([...sheet.data.subarray(0, 3)], [0xef, 0xbb, 0xbf]); assert.equal(csv(sheet.data.toString()).length, 3); ok('one long note can be copied or saved, and the table saved');
  await a.deep('o.inside'); assert.match(await a.text(), /A note for each book and each theme\. In Obsidian they open as linked notes\./); assert.equal(await a.p.locator('#body .outpeek q').count(), 1); assert.doesNotMatch((await a.seen()).join(' '), /csv|markdown|zip|\bfile/i); assert.deepEqual(await a.over(), []); ok('what is inside is said plainly, with a look at one note');
  await a.deep('o.what'); await a.p.selectOption('#body [data-c=scope]', machine); await a.p.waitForFunction(() => /from 1 book/.test(document.querySelector('#outSay').textContent) && !document.querySelector('[data-a=outsave]').disabled); assert.match(await a.text(), /Take 1 highlight from 1 book/);
  const some = zipped((await a.download('#body [data-a=outsave]')).data); assert.ok(!some['Gloss/Books/Meditations.md']); assert.doesNotMatch(Object.values(some).join(''), /expecting this/); assert.match(some['Gloss/Books/The Time Machine.md'], /Links to a passage in Meditations/); checkLinks(some); ok('one book can be chosen, and nothing of the other comes along');
  await a.calm();

  for (const [w, h] of [[820, 1180], [1180, 820]]) {
    const d = await device({w, h}); await d.calm(); await d.sheet(); assert.equal(await d.p.locator('#body .btn').count(), 1); await d.deep('o.other', 'o.long'); await d.deep('o.table'); await d.deep('o.inside'); await d.deep('o.what'); assert.deepEqual(await d.over(), [], `${w}x${h}`);
    const z = zipped((await d.download('#body [data-a=outsave]')).data); assert.match(z['Gloss/Books/The Time Machine.md'], /Why trust Filby more/); checkLinks(z);
    await d.ev(() => { closeSheet(); look('clear', 'night'); }); await d.sheet(); await d.ev(() => snapTo('screen')); await wait(400); assert.deepEqual(await d.over(), []); assert.deepEqual(d.errs, []); await d.c.close();
  }
  ok('both iPad ways: the same notes on a second device, nothing wider than the screen');

  const s = await device({share: 'all'}); await s.calm(); await s.sheet(); assert.equal(await s.p.textContent('#body [data-a=outsave]'), 'Share notes'); await s.tap('#body [data-a=outsave]');
  const files = await s.ev(async () => Promise.all(shared[0].map(async f => [f.name, f.type, [...new Uint8Array(await f.arrayBuffer())]]))); assert.equal(files.length, 1); assert.deepEqual(files[0].slice(0, 2), ['Gloss notes.zip', 'application/zip']); assert.equal(Object.keys(zipped(files[0][2])).length, 5);
  await s.p.waitForFunction(() => /Shared/.test(document.querySelector('#toast').textContent)); await s.ev(() => { window.refuse = 'AbortError'; document.querySelector('#toast').hidden = true; }); await s.tap('#body [data-a=outsave]'); await wait(300); assert.equal(await s.p.isVisible('#toast'), false, 'closing the share panel says nothing');
  await s.ev(() => { window.refuse = 'NotAllowedError'; }); assert.equal((await s.download('#body [data-a=outsave]')).name, 'Gloss notes.zip'); assert.deepEqual(s.errs, []); await s.c.close(); ok('a phone shares the notes as one file, saves them if that is refused, and cancelling is not a failure');
  const n = await device({share: 'nozip'}); await n.calm(); await n.sheet(); assert.equal(await n.p.textContent('#body [data-a=outsave]'), 'Share notes'); await n.tap('#body [data-a=outsave]');
  assert.deepEqual((await n.ev(() => shared[0].map(f => f.name))).sort(), ['Highlights.csv', 'Meditations.md', 'The Time Machine.md', 'patience.md', 'trust.md']); assert.deepEqual(n.errs, []); await n.c.close(); ok('where a zip cannot be shared, the notes are shared one by one');

  if (process.env.OLD) {
    const o = await device({old: path.resolve(process.env.OLD)}); assert.equal(await o.ev(() => 'outsave' in A), false, 'this really is the earlier app'); await o.calm(); await o.ev(() => view('kept')); assert.equal(await o.ev(() => kept().length), 2); assert.deepEqual(o.errs, []); await o.c.close();
    await a.calm(); assert.equal(await a.ev(() => kept().length), 2); ok('the earlier app on the same account still has both highlights; taking notes out writes nothing');
  }
  assert.deepEqual(a.errs, []); ok('no script errors');
} catch (e) { for (const c of browser.contexts()) for (const p of c.pages()) console.log('at the failure:', (await p.evaluate(() => [S.view, S.kind, document.querySelector('#toast').textContent, document.querySelector('#body').innerText.slice(0, 300)].join(' | ')).catch(() => '')).replace(/\n/g, ' ')); throw e;
} finally { await browser.close(); kids.forEach(k => k.kill()); await wait(200); fs.rmSync(dir, {recursive: true, force: true}); }
