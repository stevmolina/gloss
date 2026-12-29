// The short daily review of kept passages: the choosing in node, then the sheet in real browsers with a server of its own.
// Usage: PW=.../playwright-core/index.mjs EXE=.../chrome node test/themes.mjs [port]
// OLD=<dist folder of an earlier build> also runs that version next to this one, on the same account.
import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import {choose, cueOf, dayOf} from '../web/theme-plan.js'; import {day, schedule, valid} from '../web/review.js';
const ok = n => console.log('ok   ' + n);

// ---------- choosing ----------
{
  const NOW = 20000, at = d => d * 86400000 + 43200000, A = 'aaaaaaaaaaaaaaaa', B = 'bbbbbbbbbbbbbbbb';
  const k = (id, b, tags = [], old = 5) => ({id: 'passage-' + id, b, tags, when: at(NOW - old), text: 'One two three four five ' + id, s: 0, a: 0, z: 9});
  const card = (k, more) => ({q: 'q', why: '', quote: k.text, kept: k.id, options: [k.text], answer: 0, s: 0, gap: 3, last: NOW - 3, due: NOW, ...more});
  const run = (kept, {cards = {}, ...more} = {}) => choose({kept, card: k => cards[k.id], tags: k => k.tags, title: k => k.b === A ? 'First' : 'Second', now: NOW, ...more});
  const ids = g => g.items.map(x => x.id.slice(8));
  const all = [k(1, A, ['calm'], 9), k(2, A, ['calm'], 8), k(3, A, [], 7), k(4, B, ['calm'], 6), k(5, B, ['calm'], 5), k(6, B, ['calm'], 4), k(7, B, ['calm'], 3), k(8, A, [], 2)];
  let p = run(all).pick;
  assert.equal(p.id, '#calm'); assert.equal(p.items.length, 5); assert.equal(p.books, 2);
  assert.deepEqual(p.items.map(x => x.b === A ? 'a' : 'b').join(''), 'ababb', 'the books are mixed');
  assert.deepEqual(run(all), run(all.toReversed()), 'the same day gives the same review');
  ok('a theme across two books comes first, five at most, the books in turn');
  const cards = {[all[3].id]: card(all[3], {due: NOW - 1}), [all[0].id]: card(all[0], {retired: true}), [all[1].id]: card(all[1], {due: NOW + 2}), [all[4].id]: card(all[4], {last: NOW, due: NOW + 1})};
  p = run([...all, {...k(9, B, ['calm']), when: at(NOW)}], {cards}).pick;
  assert.deepEqual(ids(p).sort(), ['4', '6', '7'], 'not retired, not later, not seen today, not kept today');
  assert.equal(ids(run(all.slice(0, 3), {cards: {[all[2].id]: card(all[2])}}).pick)[0], '3', 'a card that is due goes first');
  assert.equal(run([{...k(1, A), when: at(NOW)}]).pick, null);
  ok('due first, then never reviewed, oldest kept first; the others wait');
  const two = [k(1, A, ['calm']), k(2, A, ['calm']), k(3, A, ['calm']), k(4, B), k(5, B), k(6, B)];
  assert.equal(run(two).pick.id, '#calm', 'a theme before a book when equal');
  assert.notEqual(run(two, {record: {day: NOW - 1, group: '#calm', ids: []}}).pick.id, '#calm', 'not the one done last time');
  assert.equal(run(two.slice(3), {record: {day: NOW - 1, group: B, ids: []}}).pick.id, B, 'the only one there is, again');
  ok('themes before books, and not the same one twice in a row');
  const record = {day: NOW, group: '#calm', name: 'calm', ids: two.slice(0, 3).map(x => x.id)};
  const graded = {[two[0].id]: card(two[0], {last: NOW, due: NOW + 3})}, seen = ['kept-' + two[0].id];
  let r = run(two, {record, cards: graded, seen});
  assert.deepEqual(ids(r.pick), ['2', '3'], 'the rest of the same passages'); assert.ok(r.groups.every(g => g.items.length <= 4));
  assert.equal(run(two, {record, cards: Object.fromEntries(two.slice(0, 3).map(x => [x.id, card(x, {last: NOW, due: NOW + 3})])), seen: record.ids.map(x => 'kept-' + x)}).pick, null, 'all seen: done for the day');
  assert.equal(run(all, {seen: ['x1', 'x2']}).pick.items.length, 3, 'two from the Library leave three');
  assert.equal(run(all, {seen: ['x1', 'x2', 'x3']}).pick, null, 'the Library’s three are a day’s review');
  ok('one daily review: what was seen today counts');
  const tz = process.env.TZ, moment = Date.parse('2030-01-01T02:00:00Z');
  process.env.TZ = 'America/New_York'; const west = dayOf(moment); process.env.TZ = 'Asia/Tokyo'; assert.equal(dayOf(moment), west + 1); assert.equal(dayOf(Date.now()), day());
  process.env.TZ = 'Pacific/Kiritimati'; assert.equal(dayOf(Date.now()), day()); if (tz) process.env.TZ = tz; else delete process.env.TZ;
  assert.ok(valid(schedule({...card(all[0]), gap: 0, due: 0, last: 0}, true)).gap === 3); assert.match(cueOf(all[0]), /^Complete the passage: One two three…$/);
  ok('days are the reader’s own, in any time zone');
}

// ---------- on the screen ----------
const {chromium} = (m => m.default ?? m)(await import(process.env.PW || 'playwright-core')), port = +process.argv[2] || 8440, U = `http://localhost:${port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-themes-')), wait = ms => new Promise(r => setTimeout(r, ms));
const run = (f, a, env) => spawn(process.execPath, [f, ...a], {env: {...process.env, ...env}, stdio: ['ignore', 'ignore', 'inherit']});
const kids = [run('test/fake-ai.mjs', ['5', 'demo'], {PORT: port + 1}), run('server.mjs', [], {PORT: port, DATA: dir, AI_BASE: `http://localhost:${port + 1}`, AI_KEY: 'none', PASSWORD: 'correct horse battery', PULSE: '20'})];
for (let i = 0; i < 80; i++) { if (await fetch(U + '/health').then(r => r.ok, () => false)) break; await wait(100); }
const browser = await chromium.launch({executablePath: process.env.EXE, args: ['--no-sandbox', '--disable-dev-shm-usage']}), TYPES = {html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json', woff2: 'font/woff2', epub: 'application/epub+zip', png: 'image/png'};
const DAY = 86400000, START = Date.now();

async function device({w = 393, h = 852, old, days = 0} = {}) {
  const c = await browser.newContext({viewport: {width: w, height: h}, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block'}), p = await c.newPage(), errs = []; p.setDefaultTimeout(7000);
  p.on('pageerror', e => errs.push(e.message));
  if (old) await c.route('**/*', r => { const f = path.join(old, new URL(r.request().url()).pathname.replace(/\/$/, '/index.html')); return fs.existsSync(f) ? r.fulfill({body: fs.readFileSync(f), contentType: TYPES[f.split('.').pop()] || 'application/octet-stream'}) : r.continue(); });
  assert.ok((await c.request.post(U + '/auth/password', {headers: {origin: U, 'x-gloss': '1'}, data: {password: 'correct horse battery'}})).ok());
  const d = {c, p, errs, tap: s => p.tap(s), ev: (f, a) => p.evaluate(f, a),
    // Moves this device's clock, counted in days from now.
    clock: n => p.clock.setFixedTime(new Date(START + n * DAY)),
    load: async () => { await p.goto(U); await p.waitForFunction(() => window.S?.view && window.Who?.user); },
    calm: async () => { await p.evaluate(async () => { await sync.run(); await sync.run(); }); await p.waitForFunction(() => !sync.st.busy && !sync.waiting() && !sync.st.up && !Object.keys(sync.st.down).length && Object.values(BOOKS()).every(b => !b.away && b.file), null, {timeout: 25000}); },
    sample: async n => { await p.evaluate(n => A.sample({dataset: {n}}), String(n)); await p.waitForFunction(() => S.view === 'reader' && S.pages > 0); await wait(200); await p.evaluate(() => S.kind && closeSheet()); return p.evaluate(() => S.book); },
    // Highlights a sentence and writes its note, as a reader does.
    keep: async (sec, nth, note) => {
      const id = await p.evaluate(async ([sec, nth]) => { closeSheet(); await goSec(sec); const s = sents().filter(s => s.z - s.a > 60 && s.z - s.a < 260)[nth]; go(pageOf(s.a), false); light(s.a, s.z); S.lens = null; open('pass', 'compact'); await A.lens({dataset: {k: 'highlight'}}); closeSheet(); return kept().at(-1).id; }, [sec, nth]);
      if (note) { await p.evaluate(async ([id, note]) => { const k = kept().find(k => k.id === id); k.note = note; await dbx.many([['kept', id, k], ...sync.row('kept', id)]); }, [id, note]); }
      return id;
    },
    kept: async () => { await p.evaluate(() => { closeSheet(); if (S.view === 'reader') A.leave(); }); await wait(80); await p.evaluate(() => view('kept')); await wait(350); if (await p.isVisible('.keptMore[aria-expanded=false]')) await p.tap('.keptMore'); },
    line: () => p.evaluate(() => document.querySelector('#todaySlot')?.textContent || ''),
    text: () => p.textContent('#body'),
    rows: () => p.evaluate(async () => { const out = {}; for (const id of Object.keys(BOOKS())) for (const [k, v] of await dbx.under('ans', id + '/review/')) out[k.replace('kept-', '')] = v; return out; }),
    over: () => p.evaluate(() => [...document.querySelectorAll('#sheet *,#kept *')].filter(e => { if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden' || e.closest('svg')) return; const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).slice(0, 4).map(e => e.tagName + '.' + e.className)),
    // Grades what is on the card now.
    grade: async got => { await p.waitForSelector('#body [data-a=todayShow]'); await p.tap('#body [data-a=todayShow]'); await p.waitForSelector('#body [data-a=todayGrade]'); const n = await p.textContent('#body .muted'); await p.tap(`#body [data-a=todayGrade]${got ? '[data-got]' : ':not([data-got])'}`); await p.waitForFunction(n => document.querySelector('#body .muted')?.textContent !== n || /That’s all/.test(document.querySelector('#body').textContent), n); },
    filled: () => p.evaluate(() => [...document.querySelectorAll('#sheet .btn')].filter(e => e.checkVisibility()).length)};
  await p.goto(U); if (days) { await d.clock(days); } await d.load(); return d;
}

try {
  const a = await device(); await a.clock(-6); await a.load(); const tm = await a.sample(0);
  const P1 = await a.keep(2, 0, 'Time as a direction. #patience'); await a.clock(-5); const P2 = await a.keep(2, 3, '#patience'); await a.clock(-4); const P3 = await a.keep(3, 1);
  await a.ev(() => { closeSheet(); A.leave(); }); const med = await a.sample(1);
  await a.clock(-3); const P4 = await a.keep(3, 0, 'Wait before judging. #patience'); await a.clock(-2); const P5 = await a.keep(3, 2, '#patience'); await a.clock(-1); const P6 = await a.keep(4, 0, '#virtue');
  await a.clock(0); await a.load(); await a.ev(id => A.open({dataset: {id}, matches: () => false, querySelector: () => null}), med); await wait(300); await a.keep(4, 2, '#patience'); await a.kept();
  assert.match(await a.line(), /^Today: 4 passages about patience$/); assert.deepEqual(await a.over(), []); assert.equal(Object.keys(await a.rows()).length, 0);
  ok('Kept offers one line for today, without what was kept today');

  await a.tap('.today'); await a.p.waitForSelector('#body [data-a=todayStart]'); await wait(200);
  const seen = () => a.ev(() => document.querySelector('#body').innerText.replace(/\s+/g, ' ').trim());
  assert.equal(await seen(), '4 passages about patience, from 2 books. About two minutes. Choose another Start'); assert.equal(await a.filled(), 1);
  await a.tap('#body [data-id="today.other"]'); let t = await seen(); assert.match(t, /The Time Machine 3/); assert.match(t, /Meditations 4|Meditations 3/); assert.match(t, /About virtue 1/); assert.deepEqual(await a.over(), []);
  await a.tap(`#body [data-g="${med}"]`); assert.match(await seen(), /^3 passages from Meditations\. About two minutes\./);
  await a.tap('#body [data-id="today.other"]'); await a.tap('#body [data-g="#patience"]'); assert.match(await seen(), /^4 passages about patience, from 2 books/);
  ok('the sheet starts with one sentence and one button, and another theme or book is one tap away');

  await a.tap('#body [data-a=todayStart]'); await a.p.waitForSelector('#body [data-a=todayShow]'); t = await seen(); assert.match(t, /^1 of 4 /); assert.match(t, /“.+…”/); assert.equal(await a.filled(), 1); assert.doesNotMatch(t, /#patience|Complete the passage/);
  const full = await a.ev(id => kept().find(k => k.id === id).text, P1); assert.ok(!t.includes(full), 'only its start');
  await a.tap('#body [data-a=todayShow]'); await a.p.waitForSelector('#body [data-a=todayGrade]'); t = await seen(); assert.ok(t.includes(full)); assert.match(t, /Time as a direction/); assert.match(t, /Read in context/); assert.match(t, /Again tomorrow Got it/); assert.equal(await a.filled(), 1); assert.deepEqual(await a.over(), []);
  await a.tap('#body summary'); assert.ok(await a.p.locator('#body details mark').isVisible());
  await a.tap('#body [data-a=todayGrade][data-got]'); await a.p.waitForFunction(() => /2 of 4/.test(document.querySelector('#body').textContent)); await a.grade(false);
  let rows = await a.rows(); const [one, other] = Object.keys(rows).sort((x, y) => rows[y].gap - rows[x].gap);
  assert.equal(Object.keys(rows).length, 2); assert.equal(one, P1); for (const v of Object.values(rows)) { assert.ok(valid(v)); assert.equal(v.seen, true); assert.equal(v.retired, false); assert.equal(v.options.length, 1); assert.equal(v.options[0], v.quote); }
  assert.deepEqual([rows[one].gap, rows[one].due - rows[one].last, rows[other].gap], [3, 3, 1]);
  ok('a passage is recalled from its start, then shown, and graded into the row the Library reads');

  await a.ev(() => closeSheet()); await wait(350); assert.match(await a.line(), /^Today: 2 passages about patience$/); await a.load(); await a.c.setOffline(true); await a.kept(); assert.match(await a.line(), /2 passages about patience/);
  await a.tap('.today'); await a.p.waitForSelector('#body [data-a=todayStart]'); await a.tap('#body [data-a=todayStart]'); await a.grade(true); await a.grade(true);
  t = await seen(); assert.match(t, /^That’s all for today\./); assert.equal(await a.p.locator('#body .pt').count(), 4); assert.equal(await a.filled(), 1); await a.tap('#body .pt>button >> nth=0'); assert.ok((await seen()).includes(full));
  await a.tap('#body [data-a=close]'); await wait(350); assert.equal(await a.line(), ''); assert.doesNotMatch(await a.p.textContent('#kept'), /Today:|That’s all/); await a.c.setOffline(false);
  ok('closing half way loses nothing, it works without a connection, and when done the line is gone');

  await a.calm(); const b = await device({w: 820, h: 1180}); await b.calm(); await b.kept(); assert.equal(await b.line(), '', 'what was reviewed on one device is not offered on the other');
  rows = await a.rows(); assert.deepEqual(await b.rows(), rows);
  ok('a second device has the same schedule');

  // Tomorrow: the one asked for again, and another group than yesterday’s.
  await b.clock(1); await b.load(); await b.calm(); await b.kept(); let line = await b.line(); assert.ok(line && !/patience/.test(line), line); assert.deepEqual(await b.over(), []);
  await b.tap('.today'); await b.p.waitForSelector('#body [data-a=todayStart]'); await b.ev(() => document.querySelector('[data-id="today.other"]').click()); assert.match(await b.text(), /About patience1|About patience2/); assert.deepEqual(await b.over(), []); await b.tap('#body [data-a=todayStart]'); await b.p.waitForSelector('#body [data-a=todayShow]'); assert.deepEqual(await b.over(), []); await b.ev(() => closeSheet());
  ok('the next day another group is offered, on an upright iPad too');

  // A question the reader wrote comes first, and stays on the card.
  await a.clock(0); await a.kept(); await a.ev(id => open('item', 'half', id), P6); await wait(300); await a.tap('#body [data-a=makeCard]'); await a.p.fill('#prompt', 'What did the author say of virtue?'); await a.tap('#body [data-a=saveCard]:not([data-hide])'); await wait(200);
  await a.clock(3); await a.load(); await a.kept(); await a.tap('.today'); await a.p.waitForSelector('#body [data-a=todayStart]'); await a.ev(() => document.querySelector('[data-id="today.other"]').click()); await a.tap('#body [data-g="#virtue"]'); await a.tap('#body [data-a=todayStart]'); await a.p.waitForSelector('#body [data-a=todayShow]');
  t = await seen(); assert.match(t, /What did the author say of virtue\?/); assert.match(t, /Show answer/); await a.tap('#body [data-a=todayShow]'); await a.p.waitForSelector('#body [data-a=todayGrade]'); await a.tap('#body [data-a=todayGrade][data-got]'); await a.p.waitForFunction(() => /That’s all/.test(document.querySelector('#body').textContent));
  rows = await a.rows(); assert.equal(rows[P6].q, 'What did the author say of virtue?'); assert.equal(rows[P6].gap, 3); ok('a passage with a question asks it, and keeps it');

  // Brought in from somewhere else: one with no place, one of a book that is not on the shelf.
  const AWAY = 'feedfacefeedface', NOPLACE = 'imported-no-place-1', NOBOOK = 'imported-no-book-1', GONE = 'imported-no-book-2';
  await a.clock(10); await a.load();
  await a.ev(async ({med, AWAY, NOPLACE, NOBOOK, GONE, when}) => { const add = async k => { kept().push(k); await dbx.many([['kept', k.id, k], ...sync.row('kept', k.id)]); }; const base = {au: 'An Invented Writer', ch: '', s: 0, a: 0, z: 0, when};
    await add({...base, id: NOPLACE, b: med, t: 'Meditations', text: 'A made up line with no place in the book, kept for later.', note: '#imported'});
    await add({...base, id: NOBOOK, b: AWAY, t: 'The Invented Orchard', text: 'The pears ripen when nobody is counting the days for them.', note: '#imported'});
    await add({...base, id: GONE, b: AWAY, t: 'The Invented Orchard', text: 'A second made up line, which will be removed again.', note: '#imported'}); }, {med, AWAY, NOPLACE, NOBOOK, GONE, when: START - 20 * DAY});
  await a.kept(); await a.tap('.today'); await a.p.waitForSelector('#body [data-a=todayStart]');
  if (!/about imported/.test(await seen())) { await a.ev(() => document.querySelector('[data-id="today.other"]').click()); await a.tap('#body [data-g="#imported"]'); }
  await a.tap('#body [data-a=todayStart]');
  for (let i = 0; i < 3; i++) { await a.p.waitForSelector('#body [data-a=todayShow]'); await a.tap('#body [data-a=todayShow]'); await a.p.waitForSelector('#body [data-a=todayGrade]'); t = await seen(); assert.doesNotMatch(t, /Read in context/); assert.match(t, /made up line|pears ripen/); await a.tap('#body [data-a=todayGrade][data-got]'); await a.p.waitForFunction(i => /That’s all/.test(document.querySelector('#body').textContent) || document.querySelector('#body .muted').textContent.startsWith(i + 2 + ' of'), i); }
  const ansKeys = () => a.ev(() => dbx.names('ans')), own = () => a.ev(() => dbx.get('kv', 'themeCards'));
  assert.ok(!(await ansKeys()).some(k => k.startsWith(AWAY)), 'nothing is written for a book that is not on the shelf'); assert.deepEqual(Object.keys(await own()).sort(), [NOBOOK, GONE]); assert.ok(valid((await own())[NOBOOK])); assert.ok((await ansKeys()).includes(`${med}/review/kept-${NOPLACE}`));
  await a.calm(); ok('highlights without a place show their own words, and a book off the shelf keeps its schedule here');
  await a.ev(async GONE => { const i = kept().findIndex(k => k.id === GONE); kept().splice(i, 1); await dbx.many([['kept', GONE, undefined], ...sync.row('kept', GONE, {del: 1})]); }, GONE);
  await a.clock(17); await a.load(); await a.kept(); await a.tap('.today'); await a.p.waitForSelector('#body [data-a=todayStart]'); await a.ev(() => document.querySelector('[data-id="today.other"]').click()); await a.tap('#body [data-g="#imported"]'); await a.tap('#body [data-a=todayStart]');
  await a.grade(true); await a.grade(true); assert.deepEqual(Object.keys(await own()), [NOBOOK]); assert.equal((await own())[NOBOOK].gap, 7); ok('it comes back on its day, and a removed highlight leaves no schedule behind');

  // A book whose text is not here, with the sheet on an iPad on its side.
  const s = await device({w: 1180, h: 820, days: 40}); await s.calm(); await s.ev(() => { for (const b of Object.values(BOOKS())) b.away = 1; view('kept'); }); await wait(400); assert.match(await s.line(), /^Today: /); assert.deepEqual(await s.over(), []);
  await s.tap('.keptMore'); await s.tap('.today'); await s.p.waitForSelector('#body [data-a=todayStart]'); await wait(300); assert.deepEqual(await s.over(), []); await s.tap('#body [data-a=todayStart]'); await s.p.waitForSelector('#body [data-a=todayShow]'); await s.tap('#body [data-a=todayShow]'); await s.p.waitForSelector('#body [data-a=todayGrade]'); assert.doesNotMatch(await s.text(), /Read in context/); assert.deepEqual(await s.over(), []); ok('a book that is not downloaded shows the kept words, on an iPad on its side too');

  // ---------- an earlier version on the same account ----------
  if (process.env.OLD) {
    await a.calm(); const o = await device({old: path.resolve(process.env.OLD), days: 40}); await o.calm(); assert.equal(await o.ev(() => 'today' in A), false, 'this really is the earlier app');
    await o.ev(() => view('lib')); await o.p.waitForSelector('#reviewSlot [data-a=review]'); await o.tap('#reviewSlot [data-a=review]'); await o.p.waitForSelector('#body [data-a=reveal]'); await o.tap('#body .btn[data-a=reveal]'); await o.p.waitForSelector('#body [data-a=grade][data-got]'); await o.tap('#body [data-a=grade][data-got]'); await wait(300); await o.calm(); await o.ev(() => { closeSheet(); view('kept'); }); await wait(300);
    assert.deepEqual(o.errs, []); ok('the earlier app syncs these rows and reviews them in its Library');
  }
  for (const d of [a, b, s]) assert.deepEqual(d.errs, []); ok('no script errors');
} catch (e) { for (const c of browser.contexts()) for (const p of c.pages()) console.log('at the failure:', (await p.evaluate(() => [S.view, S.kind, document.querySelector('#todaySlot')?.textContent, document.querySelector('#body').innerText.slice(0, 300)].join(' | ')).catch(() => '')).replace(/\n/g, ' ')); throw e;
} finally { await browser.close(); kids.forEach(k => k.kill()); await wait(200); fs.rmSync(dir, {recursive: true, force: true}); }
