// Bringing highlights in: the reading of four kinds of file in node, then the sheet in real browsers with a server of its own.
// Usage: PW=.../playwright-core/index.mjs EXE=.../chrome node test/import.mjs [port]
// OLD=<dist folder of an earlier build> also runs that version next to this one, on the same account.
import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import {decode, read, plan, fits, kindleDate, titleLine} from '../web/clippings.js';
import {network, markdown, graphHtml} from '../web/graph.js';
const ok = n => console.log('ok   ' + n), wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- the files, all made up here ----------
const DIFF = 'There is no difference between Time and any of the three dimensions of Space except that our consciousness moves along it.';
const PEOPLE = '"Scientific people," proceeded the Time Traveller, after the pause required for the proper assimilation of this, "know very well that Time is only a kind of Space.';
const REVENGE = 'The best kind of revenge is, not to become like unto them.';
const RASH = 'Let nothing be done rashly, and at random, but all things according to the most exact and perfect rules of art.';
const SALT = 'An invented orchard keeps its own calendar, and nobody is asked to agree with it.';
const entry = (head, meta, text = '') => `${head}\r\n- ${meta}\r\n\r\n${text}\r\n==========\r\n`;
const TM = 'The Time Machine (H. G. Wells)', MED = 'Meditations (Penguin Classics) (Marcus Aurelius)', SO = 'The Salt Orchard (Ferreira, Ana M.)';
const KINDLE = '\uFEFF' + [
  entry(TM, 'Your Highlight on page 5 | Location 72-73 | Added on Monday, March 3, 2025 10:15:22 AM', 'There is no difference between Time and any of the three dimensions'),
  entry(TM, 'Your Highlight on page 5 | Location 72-74 | Added on Monday, March 3, 2025 10:16:00 AM', DIFF),
  entry(TM, 'Your Note on page 5 | Location 74 | Added on Monday, March 3, 2025 10:17:00 AM', 'The whole idea in one line #time'),
  entry(TM, 'Your Bookmark on page 6 | Location 80 | Added on Monday, March 3, 2025 10:18:00 AM'),
  entry(TM, 'La subrayado en la página 6 | posición 90-93 | Añadido el martes, 4 de marzo de 2025 21:05:09', PEOPLE),
  entry(MED, 'Ihre Markierung auf Seite 40 | Position 500-501 | Hinzugefügt am Mittwoch, 5. März 2025 08:00:00', REVENGE),
  entry(MED, 'Votre surlignement sur la page 41 | emplacement 600-602 | Ajouté le jeudi 6 mars 2025 09:30:00', RASH),
  entry(MED, 'Votre note sur la page 41 | emplacement 602 | Ajouté le jeudi 6 mars 2025 09:31:00', 'À relire'),
  entry(SO, 'La tua evidenziazione a pagina 3 | posizione 30-31 | Aggiunto in data venerdì 7 marzo 2025 10:00:00', SALT),
  entry(SO, 'Seu destaque na página 4 | posição 40-41 | Adicionado: sábado, 8 de março de 2025 11:00:00', 'The second invented line is about a gate that opens only for patient people.'),
  entry(SO, 'Sua nota na página 4 | posição 41 | Adicionado: sábado, 8 de março de 2025 11:01:00', 'Paciência'),
  entry(SO, 'Your Highlight on Location 50-51 | Added on no date at all', 'A third invented line, saved without a date that can be read.'),
  entry(SO, 'Your Highlight on Location 60-61 | Added on Sunday, March 9, 2025 12:00:00 PM', ' <You have reached the clipping limit for this item>')
].join('');
const cell = s => `"${String(s).replace(/"/g, '""')}"`, line = l => l.map(cell).join(',');
const READWISE = ['Highlight,Book Title,Book Author,Amazon Book ID,Note,Color,Tags,Location Type,Location,Highlighted at,Document tags',
  line(['“Scientific people,” proceeded the Time Traveller, after the pause required for the proper assimilation of this, “know very well that Time is only a kind of Space.', 'The Time Machine', 'H. G. Wells', '', '', 'yellow', '', 'location', '90', '2025-03-04 21:05:09+00:00', '']),
  line([REVENGE, 'Meditations', 'Marcus Aurelius', '', 'He said "no" to it,\r\nand meant it', '', 'calm, hard days', 'location', '500', '2025-03-05 08:00:00+00:00', '']),
  line(['A line only the export has, about a lantern that nobody remembers lighting.', 'The Salt Orchard', 'Ana M. Ferreira', '', '', '', '', 'page', '9', '2025-02-01 08:00:00+00:00', ''])].join('\r\n') + '\r\n';
const PLAIN = 'Quote;Book;Author;Comment;Chapter;Page\n"A ferry that runs on Tuesdays; never else.";The Paper Ferry;Ivo Lindqvist;first;One;3\nSecond ferry line, plainly written.;The Paper Ferry;Ivo Lindqvist;;Two;8\n';
const MARKDOWN = '---\nauthor: Ivo Lindqvist\n---\n# Notes on Lamps\n\n## The first lamp\n\n> A lamp is a promise\n> that somebody will return. ^a1\n\n*Dusk*\n\nI believe this.\n\n[[Another page]]\n\n> [!quote] Kept for later\n> The wick remembers.\n\n^p-zz\n';
const LIST = '# Sayings of an invented town\nby Nobody Real\n\n- The well is deeper on holidays.\n- Never count the geese twice.\n';

{ // What each file says.
  assert.deepEqual(titleLine('\uFEFFMeditations (Penguin Classics) (Marcus Aurelius)'), {title: 'Meditations (Penguin Classics)', author: 'Marcus Aurelius'});
  assert.equal(titleLine('A Story (Wells, H. G.)').author, 'H. G. Wells'); assert.equal(titleLine('A Story (King, Jr.)').author, 'King, Jr.');
  const k = read(KINDLE, 'x').items, by = t => k.find(x => x.text.startsWith(t));
  assert.equal(k.length, 7, 'the moved edge, the bookmark and the limit line are not highlights');
  assert.equal(by('There is no').note, 'The whole idea in one line #time'); assert.equal(by('The second').note, 'Paciência'); assert.equal(by('Let nothing').note, 'À relire');
  const day = (m, d, h, mi, s) => new Date(2025, m, d, h, mi, s).getTime();
  assert.deepEqual([by('There is no').when, by('"Scientific').when, by('The best').when, by('Let nothing').when, by('An invented').when, by('The second').when, by('A third').when], [day(2, 3, 10, 16, 0), day(2, 4, 21, 5, 9), day(2, 5, 8, 0, 0), day(2, 6, 9, 30, 0), day(2, 7, 10, 0, 0), day(2, 8, 11, 0, 0), 0]);
  assert.equal(kindleDate('Monday, March 3, 2025 12:05:00 AM'), day(2, 3, 0, 5, 0));
  const r = read(READWISE).items; assert.equal(r.length, 3); assert.equal(r[1].note, 'He said "no" to it,\nand meant it'); assert.deepEqual(r[1].tags, ['calm', 'hard days']); assert.ok(r[0].when > 0);
  const p = read(PLAIN).items; assert.deepEqual(p.map(x => [x.title, x.chapter, x.loc, x.note]), [['The Paper Ferry', 'One', 3, 'first'], ['The Paper Ferry', 'Two', 8, '']]); assert.equal(p[0].text, 'A ferry that runs on Tuesdays; never else.');
  assert.equal(read(PLAIN.replace(/;(?=[A-Za-z"\n]|;)/g, '\t')).items.length, 2);
  const m = read(MARKDOWN, 'file.md').items; assert.deepEqual(m.map(x => [x.title, x.author, x.text, x.chapter, x.note]), [['Notes on Lamps', 'Ivo Lindqvist', 'A lamp is a promise\nthat somebody will return.', 'Dusk', 'I believe this.'], ['Notes on Lamps', 'Ivo Lindqvist', 'The wick remembers.', 'The first lamp', '']]);
  assert.deepEqual(read(LIST, 'town.md').items.map(x => [x.title, x.author, x.text]), [['Sayings of an invented town', 'Nobody Real', 'The well is deeper on holidays.'], ['Sayings of an invented town', 'Nobody Real', 'Never count the geese twice.']]);
  assert.equal(read('> Only a quote.', 'My file.txt').items[0].title, 'My file');
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(KINDLE.slice(1), 'utf16le')]);
  assert.equal(read(decode(utf16).text).items.length, 7); assert.equal(decode(fs.readFileSync('samples/time-machine.epub')).why, 'book'); assert.equal(decode(new Uint8Array([137, 80, 78, 71, 0, 0])).why, 'other'); assert.equal(read('Just a letter to nobody.\nWith two lines.'), null); assert.equal(read('<html></html>'), null);
  ok('Kindle in six languages, Readwise, plain tables and notes are read');
  assert.ok(fits('Meditations (Penguin Classics)', 'Marcus Aurelius', {t: 'Meditations', a: 'Emperor of Rome Marcus Aurelius'}));
  assert.ok(fits('Time Machine: A Novel', 'Wells', {t: 'The Time Machine', a: 'H. G. Wells'})); assert.ok(!fits('Time', 'Wells', {t: 'The Time Machine', a: 'H. G. Wells'})); assert.ok(!fits('The Time Machine', 'Jo Other', {t: 'The Time Machine', a: 'H. G. Wells'})); assert.ok(!fits('The Time Machine Returns', '', {t: 'The Time Machine'}));
}
{ // What Kept gets, with a shelf made up of a few lines.
  const text = 'Before. “Scientific people,” proceeded the Time Traveller, “know this.” Cat. A cat sat.\nThere is no difference between\nTime and Space. End.';
  const books = [{id: 'a'.repeat(16), t: 'The Time Machine', a: 'H. G. Wells', lens: [text.length]}], o = {books, sections: async () => [text], chapter: () => 'One', now: 2e12};
  const items = read('text,title,author\n' + [['"Scientific people," proceeded the Time Traveller, "know this."', TM], ['there is no difference between time and space', TM], ['cat', TM], ['Before', TM], ['nothing like this is in there at all', TM], ['Something else', 'Unknown Book']].map(([t, b]) => line([t, b, ''])).join('\n')).items;
  const p = await plan(items, {...o, kept: []}), by = t => p.add.find(k => k.text.toLowerCase().includes(t));
  assert.equal(by('scientific').text, '“Scientific people,” proceeded the Time Traveller, “know this.”'); for (const k of p.add.filter(k => k.z > k.a)) assert.equal(text.slice(k.a, k.z).replace(/\n/g, ' '), k.text);
  assert.equal(by('difference').text, 'There is no difference between Time and Space'); assert.equal(by('before').ch, 'One');
  const loose = p.add.filter(k => k.s === 0 && k.a === k.z); assert.deepEqual(loose.map(k => k.a).sort(), [1, 1, 2], 'a short word that stands twice is not placed; numbers start at 1 in each book');
  for (const k of p.add) assert.deepEqual(Object.keys(k).filter(x => !['id', 'b', 't', 'au', 'ch', 's', 'a', 'z', 'text', 'when', 'note', 'link'].includes(x)), []);
  assert.equal(p.add.find(k => k.t === 'Unknown Book').b.length, 16); assert.ok(p.add.every(k => /^i-[0-9a-f]{16}$/.test(k.id) && k.when <= 2e12));
  const again = await plan(items, {...o, kept: p.add}); assert.equal(again.add.length, 0); assert.equal(again.move.length, 0); assert.equal(again.already, 6);
  const native = {id: 'f4c1c2aa-0000-4000-8000-000000000000', b: books[0].id, t: 'The Time Machine', s: 0, a: 1, z: 9, text: 'Before', when: 1};
  assert.equal((await plan(items, {...o, kept: [native]})).add.some(k => k.text === 'Before'), false, 'highlighted here already');
  // The book comes later: the rows move to their places and keep their id, note and date.
  const early = await plan(items, {...o, books: [], kept: []}); early.add[0].note = 'mine';
  const later = await plan(items, {...o, kept: early.add}); assert.equal(later.add.length, 0); assert.equal(later.move.length, 3);
  for (const [was, now] of later.move) { assert.equal(now.id, was.id); assert.equal(now.when, was.when); assert.equal(now.note, was.note); assert.equal(now.b, books[0].id); assert.ok(now.z > now.a); }
  const graph = network(loose.concat({...loose[0], id: 'x', a: 9, z: 9}), {}); assert.equal(graph.passages.size, 4, 'unplaced rows stay apart'); assert.ok(graphHtml(graph, {key: '', start: 0}, {}).length); assert.ok(markdown(loose, {}).includes('# Unknown Book'));
  ok('rows are placed, numbered, never twice, and move to their places when the book arrives');
}

// ---------- the sheet ----------
const {chromium} = (m => m.default ?? m)(await import(process.env.PW || 'playwright-core')), port = +process.argv[2] || 8410, U = `http://localhost:${port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-import-'));
const run = (f, a, env) => spawn(process.execPath, [f, ...a], {env: {...process.env, ...env}, stdio: ['ignore', 'ignore', 'inherit']});
const kids = [run('test/fake-ai.mjs', ['30', 'demo'], {PORT: port + 1}), run('server.mjs', [], {PORT: port, DATA: dir, AI_BASE: `http://localhost:${port + 1}`, AI_KEY: 'none', PASSWORD: 'correct horse battery', PULSE: '20'})];
for (let i = 0; i < 80; i++) { if (await fetch(U + '/health').then(r => r.ok, () => false)) break; await wait(100); }
const browser = await chromium.launch({executablePath: process.env.EXE, args: ['--no-sandbox', '--disable-dev-shm-usage']}), TYPES = {html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json', woff2: 'font/woff2', epub: 'application/epub+zip', png: 'image/png'};
const file = (name, body) => ({name, mimeType: 'text/plain', buffer: Buffer.from(body)});

async function device({w = 393, h = 852, old} = {}) {
  const c = await browser.newContext({viewport: {width: w, height: h}, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block'}), p = await c.newPage(), errs = []; p.setDefaultTimeout(9000);
  p.on('pageerror', e => errs.push(e.message));
  if (old) await c.route('**/*', r => { const f = path.join(old, new URL(r.request().url()).pathname.replace(/\/$/, '/index.html')); return fs.existsSync(f) ? r.fulfill({body: fs.readFileSync(f), contentType: TYPES[f.split('.').pop()] || 'application/octet-stream'}) : r.continue(); });
  assert.ok((await c.request.post(U + '/auth/password', {headers: {origin: U, 'x-gloss': '1'}, data: {password: 'correct horse battery'}})).ok());
  await p.goto(U); await p.waitForFunction(() => window.S?.view && window.Who?.user);
  const d = {c, p, errs, w, ev: (f, a) => p.evaluate(f, a), tap: s => p.tap(s), text: () => p.textContent('#body'),
    calm: async () => { await p.evaluate(async () => { await sync.run(); await sync.run(); }); await p.waitForFunction(() => !sync.st.busy && !sync.waiting() && !sync.st.up && !Object.keys(sync.st.down).length && Object.values(BOOKS()).every(b => !b.away && b.file), null, {timeout: 60000}); },
    sample: async n => { await p.evaluate(n => A.sample({dataset: {n}}), String(n)); await p.waitForFunction(() => S.view === 'reader' && S.pages > 0); await wait(400); await p.evaluate(() => { if (S.kind) closeSheet(); A.leave(); }); await wait(300); },
    kept: () => p.evaluate(() => kept()), toKept: async () => { await p.evaluate(() => { if (S.kind) closeSheet(); view('kept'); }); },
    // Chooses files through the sheet, as a person does, and waits for what it says.
    bring: async (...files) => { if (await p.evaluate(() => S.kind !== 'import')) { if (!await p.isVisible('#kept [data-a=importOpen]')) await p.tap('.keptMore'); await p.tap('#kept [data-a=importOpen]'); } else await p.evaluate(() => open('import', 'full')); const chooser = p.waitForEvent('filechooser'); await p.tap('#body [data-a=importPick]'); await (await chooser).setFiles(files); await p.waitForFunction(() => !document.querySelector('#body .wait')); await wait(350); return p.textContent('#body'); },
    add: async () => { await p.tap('#body [data-a=importAdd]'); await p.waitForFunction(() => S.kind !== 'import'); await wait(200); return p.textContent('#toast'); },
    // Nothing wider than the screen, and everything to tap is big enough.
    fits: async () => assert.deepEqual(await p.evaluate(() => { const W = innerWidth, bad = []; for (const e of document.querySelectorAll('#sheet *,#kept *')) { if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden' || e.closest('svg')) continue; const r = e.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1)) bad.push(e.tagName + '.' + e.className); if (e.matches('#body button,#kept .gTools button') && r.height && r.height < 43.5) bad.push('small ' + e.textContent); } return bad.slice(0, 4); }), [])};
  return d;
}
const seen = d => d.ev(() => { const w = document.createTreeWalker(document.querySelector('#body'), 4), o = []; while (w.nextNode()) if (w.currentNode.parentElement.checkVisibility()) o.push(w.currentNode.data.trim()); return o.filter(Boolean).join(' '); });

try {
  const a = await device(); await a.sample(0); await a.toKept();
  assert.match(await a.p.textContent('#kept'), /Nothing here yet/); assert.equal(await a.p.locator('#kept [data-a=importOpen]').count(), 1); await a.tap('#kept .btn[data-a=importOpen]'); await wait(400);
  let t = await seen(a); assert.match(t, /Bring your highlights from another app\. Choose a file/); assert.doesNotMatch(t, /documents folder/); assert.equal(await a.p.locator('#sheet .btn').count(), 1); assert.equal(await a.p.getAttribute('#importFile', 'accept'), null);
  await a.tap('[data-id="im.kindle"]'); assert.match(await seen(a), /documents folder/); await a.tap('[data-id="im.other"]'); t = await seen(a); assert.doesNotMatch(t, /documents folder/); assert.match(t, /one highlight on each line/); await a.fits(); ok('the first view is one sentence and one button, with help folded below');

  t = await a.bring(file('a.epub', fs.readFileSync('samples/time-machine.epub'))); assert.match(t, /That is a book/); assert.equal(await a.p.locator('#sheet .btn').textContent(), 'Choose a file');
  t = await a.bring(file('photo.png', Buffer.from([137, 80, 78, 71, 0, 0, 0]))); assert.match(t, /can’t read highlights in that file/);
  t = await a.bring(file('letter.txt', 'Dear you, nothing to see.')); assert.match(t, /can’t read highlights/); assert.equal((await a.kept()).length, 0); ok('a wrong file says what to choose instead');

  // A device that can not save keeps nothing of the file, and says so.
  await a.bring(file('My Clippings.txt', KINDLE)); await a.ev(() => { const put = IDBObjectStore.prototype.put; window.mend = () => IDBObjectStore.prototype.put = put; IDBObjectStore.prototype.put = function (...x) { if (this.name !== 'kept') return put.apply(this, x); this.transaction.abort(); return {}; }; });
  await a.tap('#body [data-a=importAdd]'); await a.p.waitForFunction(() => /could not save/.test(document.querySelector('#body').textContent)); assert.equal((await a.kept()).length, 0); await a.ev(() => mend()); assert.equal(await a.ev(async () => (await dbx.all('kept')).length), 0); assert.equal(await a.p.locator('#sheet .btn').textContent(), 'Try again'); await a.ev(() => closeSheet()); ok('when saving fails nothing is half done');
  t = await a.bring(file('My Clippings.txt', KINDLE)); assert.match(await seen(a), /7 new highlights from 3 books\./); assert.equal((await a.kept()).length, 0, 'nothing is saved before the tap'); assert.equal(await a.ev(async () => (await dbx.all('kept')).length), 0);
  assert.doesNotMatch(await seen(a), /On your shelf/); await a.tap('#body :is(.deeper,[data-id="im.whole"])'); t = await seen(a); assert.match(t, /The Time Machine 2 highlights · On your shelf/); assert.match(t, /The Salt Orchard 3 highlights · Kept under this name/); assert.match(t, /Meditations \(Penguin Classics\) 2 highlights · Kept under this name/); assert.doesNotMatch(t, /invented orchard/);
  await a.tap('[data-id="im.0"]'); assert.match(await seen(a), /invented orchard/); await a.fits(); ok('the count shows first, and each book opens to its first highlights');
  assert.equal(await a.add(), '7 highlights added'); let k = await a.kept(); assert.equal(k.length, 7); assert.equal(await a.p.locator('#kept .item').count(), 7); assert.equal(await a.ev(async () => (await dbx.all('kept')).length), 7);
  assert.deepEqual(await a.ev(async () => { const bad = []; for (const k of kept()) if (k.z > k.a && (await dbx.sec(k.b, k.s)).text.slice(k.a, k.z).replace(/\n/g, ' ') !== k.text) bad.push(k.text); return bad; }), []);
  const people = k.find(x => /Scientific people/.test(x.text)); assert.ok(people.z > people.a); assert.match(people.text, /^“Scientific people,” .*kind of Space\.$/); assert.ok(people.ch); assert.equal(people.when, new Date(2025, 2, 4, 21, 5, 9).getTime());
  t = await a.bring(file('My Clippings.txt', KINDLE)); assert.match(await seen(a), /Everything in this file is in Kept already\./); assert.equal(await a.p.locator('#sheet .btn').textContent(), 'Done'); await a.tap('#sheet .btn'); assert.equal((await a.kept()).length, 7); ok('adding saves all of it, and the same file again adds nothing');

  // A placed one opens at its words. One without a place offers neither the book nor a review.
  await a.tap(`#kept [data-id="${people.id}"]`); await wait(400); await a.tap('#body [data-id="c.more"]'); await wait(350); await a.tap('#body [data-a=toitem]'); await a.p.waitForFunction(() => S.view === 'reader' && S.sel); await wait(400); assert.equal(await a.ev(() => text().slice(...S.sel).replace(/\n/g, ' ')), people.text); assert.ok(await a.ev(() => CSS.highlights.get('g-hl').size) >= 1);
  await a.ev(() => { closeSheet(); A.leave(); }); await a.toKept(); const loose = k.find(x => x.text.startsWith('The best')); assert.equal(loose.a, loose.z);
  await a.tap(`#kept [data-id="${loose.id}"]`); await wait(400); assert.equal(await a.p.locator('#body [data-a=toitem]').count(), 0); assert.equal(await a.p.locator('#body [data-a=makeCard]').count(), 0); assert.equal(await a.p.locator('#body [data-a=rmitem]').count(), 1); await a.ev(() => closeSheet());
  await a.tap('#kept [data-a=graphShow]'); await a.tap('#kept [data-a=graphWords]'); assert.match(await a.p.textContent('#kept'), /3 books › · 7 passages · 3 notes/); await a.fits(); ok('a placed highlight opens at its words, and the graph holds them all');
  // Bringing in is offered in the list, behind More.
  await a.ev(() => A.graphList());
  t = await a.bring(file('readwise.csv', READWISE)); assert.match(await seen(a), /1 new highlight from 1 book\./); assert.match(await seen(a), /2 are in Kept already\./); await a.add(); assert.equal((await a.kept()).length, 8); assert.ok(await a.p.locator('#kept .item').count()); ok('the same highlight from another app is one row');
  t = await a.bring(file('a.csv', PLAIN), file('lamps.md', MARKDOWN), file('town.md', LIST)); assert.match(await seen(a), /6 new highlights from 3 books\./); await a.add(); assert.equal((await a.kept()).length, 14);
  assert.ok(await a.ev(() => kept().find(k => k.text === 'The wick remembers.'))); assert.ok(await a.p.locator('.tagBar [data-tag=time]').count()); ok('several files of different kinds come in together');

  // The export, with a highlight made here in it, brings nothing new back.
  await a.ev(() => A.open({dataset: {id: Object.values(BOOKS())[0].id}, matches: () => false, querySelector: () => null})); await a.p.waitForFunction(() => S.view === 'reader'); await wait(400);
  await a.ev(async () => { if (S.kind) closeSheet(); await goSec(5); const s = sents().find(s => s.z - s.a > 60); light(s.a, s.z); S.lens = null; open('pass', 'compact'); await A.lens({dataset: {k: 'highlight'}}); closeSheet(); A.leave(); }); await wait(300); await a.toKept(); assert.equal((await a.kept()).length, 15);
  const exported = markdown(await a.ev(() => dbx.all('kept')), await a.ev(() => Object.fromEntries(Object.values(BOOKS()).map(b => [b.id, {t: b.t}])))); assert.match(exported, /# The Salt Orchard/);
  t = await a.bring(file('gloss-notes.md', exported)); assert.match(await seen(a), /Everything in this file is in Kept already\./); await a.ev(() => closeSheet()); ok('the app’s own export comes back with nothing new');

  // The book arrives after its highlights.
  const before = (await a.kept()).filter(x => /Meditations/.test(x.t)); await a.sample(1); await a.toKept();
  t = await a.bring(file('My Clippings.txt', KINDLE)); assert.match(await seen(a), /2 highlights can now open in the book\./); assert.equal(await a.add(), '2 highlights now open in the book');
  k = await a.kept(); assert.equal(k.length, 15); for (const was of before) { const now = k.find(x => x.id === was.id); assert.ok(now.z > now.a); assert.notEqual(now.b, was.b); assert.equal(now.note, was.note); assert.equal(now.when, was.when); }
  await a.tap(`#kept [data-id="${loose.id}"]`); await wait(400); await a.tap('#body [data-id="c.more"]'); await wait(350); await a.tap('#body [data-a=toitem]'); await a.p.waitForFunction(() => S.view === 'reader' && S.sel); await wait(400); assert.match(await a.ev(() => text().slice(...S.sel)), /^The best kind of revenge/); ok('after the book is added the same file places its highlights');

  // 3000 at once: the page stays alive.
  await a.ev(() => { closeSheet(); A.leave(); }); await a.toKept();
  const sentences = await a.ev(async () => { const b = Object.values(BOOKS()).find(b => /Time Machine/.test(b.t)); return (await dbx.secsOf(b.id, b.lens.length)).flatMap(s => s.text.split(/(?<=[.!?])\s+|\n/)).filter(x => x.length > 40).slice(0, 1500); });
  const many = 'Highlight,Book Title,Book Author\n' + [...sentences.map(s => line([s, 'The Time Machine', 'H. G. Wells'])), ...Array.from({length: 3000 - sentences.length}, (_, i) => line([`Invented highlight number ${i} about a harbour that was never built.`, `Invented Volume ${i % 40}`, 'Nobody Real']))].join('\n');
  await a.ev(() => { window.gap = 0; let last = performance.now(); window.beat = setInterval(() => { const n = performance.now(); gap = Math.max(gap, n - last); last = n; }, 20); });
  let from = Date.now(); await a.bring(file('many.csv', many)); const reading = Date.now() - from, frozen = await a.ev(() => gap); t = await seen(a); assert.match(t, /new highlights from 4[01] books\./);
  assert.equal(await a.p.locator('#body .pt:not(:has(.pt))').count(), 9, 'eight books and the rest in one line');
  from = Date.now(); await a.add(); const adding = Date.now() - from; await a.ev(() => clearInterval(beat)); const n = (await a.kept()).length; assert.ok(n > 2900, n); assert.ok(reading < 20000 && adding < 20000, `${reading} ${adding}`); assert.ok(frozen < 2000, frozen);
  console.log(`     3000 highlights: read and placed in ${reading} ms (longest pause ${Math.round(frozen)} ms), saved in ${adding} ms`); ok('3000 highlights take seconds and the page stays alive');

  // Another device, and the app as it was before.
  await a.calm(); const b = await device({w: 1180, h: 820}); await b.calm(); assert.equal((await b.kept()).length, n); await b.toKept(); await b.fits(); await b.p.isVisible('#kept [data-a=importOpen]') || await b.tap('.keptMore'); await b.tap('#kept [data-a=importOpen]'); await wait(500); await b.fits(); await b.ev(() => closeSheet()); await b.p.setViewportSize({width: 820, height: 1180}); await wait(500); await b.p.isVisible('#kept [data-a=importOpen]') || await b.tap('.keptMore'); await b.tap('#kept [data-a=importOpen]'); await wait(500); assert.equal(await b.p.locator('#sheet .btn').count(), 1); await b.fits(); ok('a second device has them all, and the sheet fits an iPad both ways');
  if (process.env.OLD) {
    const o = await device({old: path.resolve(process.env.OLD)}); assert.equal(await o.ev(() => 'importOpen' in A), false, 'this really is the earlier app'); await o.calm(); assert.equal((await o.kept()).length, n); await o.toKept(); assert.equal(await o.p.locator('#kept .item').count(), n);
    // One without a place, of a book on the shelf there.
    const un = await o.ev(() => kept().find(k => k.a === k.z && /Invented Volume/.test(k.t)).id); await o.tap(`#kept [data-id="${un}"]`); await wait(500); assert.equal(await o.p.locator('#body [data-a=rmitem]').count(), 1);
    await o.ev(() => closeSheet()); const shelved = await o.ev(() => { const k = kept().find(k => k.a === k.z && BOOKS()[k.b]); return k?.id; });
    const id = shelved || await o.ev(async () => { const b = Object.values(BOOKS())[0], k = {...kept().find(k => k.a === k.z), id: 'i-0000000000000000', b: b.id}; kept().push(k); return k.id; });
    await o.ev(id => open('item', 'half', id), id); await wait(500); if (await o.p.locator('#body [data-a=toitem]').count()) { await o.tap('#body [data-a=toitem]'); await o.p.waitForFunction(() => S.view === 'reader'); await wait(900); }
    await o.ev(() => { closeSheet(); if (S.view === 'reader') A.leave(); view('kept'); }); await o.tap('#kept [data-a=graphShow]'); await wait(500); assert.deepEqual(o.errs, []); await a.calm(); assert.ok((await a.kept()).length >= n); ok('the earlier app shows them without an error, also one without a place');
  }
  for (const d of [a, b]) assert.deepEqual(d.errs, []); ok('no script errors');
} catch (e) { for (const c of browser.contexts()) for (const p of c.pages()) console.log('at the failure:', (await p.evaluate(() => [S.view, S.kind, document.querySelector('#toast').textContent, document.querySelector('#body').innerText.slice(0, 400)].join(' | ')).catch(() => '')).replace(/\n/g, ' ')); throw e;
} finally { await browser.close(); kids.forEach(k => k.kill()); await wait(200); fs.rmSync(dir, {recursive: true, force: true}); }
