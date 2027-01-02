// Finding things inside a book: Contents, the search, highlights, bookmarks and the way back.
// Usage: PW=.../playwright-core/index.mjs EXE=.../chrome node test/find.mjs [port]   (after `node build.mjs`)
import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import {fold, needleOf, matches, around} from '../web/find.js';
let count = 0; const ok = n => { count++; console.log('ok   ' + n); };

// ---------- offsets, without a browser ----------
const found = (text, q) => matches(text, needleOf(q)).map(([a, z]) => text.slice(a, z));
assert.deepEqual(found('A café, a CAFE and a cafe\u0301.', 'cafe'), ['café', 'CAFE', 'cafe\u0301']); assert.deepEqual(found('A cafe\u0301 and a café.', 'CAFÉ'), ['cafe\u0301', 'café']); ok('accents, written as one character or two');
assert.deepEqual(found('İstanbul and istanbul.', 'istanbul'), ['İstanbul', 'istanbul']); assert.deepEqual(found('İİİ then word', 'word'), ['word']); ok('a Turkish İ, whose lower case is longer, keeps later places right');
assert.deepEqual(found('Die Straße. STRASSE.', 'strasse'), ['Straße', 'STRASSE']); assert.deepEqual(found('Straße nach Hause', 'nach'), ['nach']); assert.deepEqual(found('a ﬁne ﬂat oﬃce, then text', 'fine flat office'), ['ﬁne ﬂat oﬃce']); assert.deepEqual(found('ﬁﬁﬁ then', 'then'), ['then']); ok('ß and ligatures');
assert.deepEqual(found('Smile 😀 and 𝒜lpha 😀 again', 'alpha'), ['𝒜lpha']); assert.deepEqual(found('x😀y after 😀 it', '😀 it'), ['😀 it']); assert.deepEqual(found('🙂🙂 word', 'word'), ['word']); ok('emoji and other two-part characters');
assert.deepEqual(found('She said “don’t go” to me.', '"don\'t go"'), ['“don’t go”']); assert.deepEqual(found('She said "don\'t" once.', '“don’t”'), ['"don\'t"']); ok('curly and straight quotes are the same');
assert.deepEqual(found('the end\nof   the\u00a0world', 'END OF THE WORLD'), ['end\nof   the\u00a0world']); assert.deepEqual(found('one two', '  one \n two '), ['one two']); ok('line breaks and spaces are the same, and phrases match');
assert.deepEqual(found('aaaa', 'aa'), ['aa', 'aa']); assert.deepEqual(found('abc', ''), []); assert.deepEqual(found('abc', 'zz'), []); assert.equal(fold('Σς').t, 'σσ'); assert.deepEqual(found('की किताब', 'क'), ['क', 'क']); assert.equal(fold('की').t.length, 2);
const long = 'Alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau.', at = long.indexOf('iota');
const x = around(long, at, at + 4); assert.ok(x.before.startsWith('…') && x.before.endsWith('theta ') && x.hit === 'iota' && x.after.startsWith(' kappa'));
assert.equal(around(long, at, at + 4, at + 11).after, ' kappa '); assert.equal(around(long, at, at + 4, at).after, '', 'nothing after the place'); ok('one line of context, cut at the reader’s place');

// ---------- in a real browser ----------
const {chromium} = (m => m.default ?? m)(await import(process.env.PW || 'playwright-core')), port = +process.argv[2] || 8500, U = `http://localhost:${port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-find-')), wait = ms => new Promise(r => setTimeout(r, ms));
const kid = spawn(process.execPath, ['server.mjs'], {env: {...process.env, PORT: port, DATA: dir, AI_KEY: 'none', PASSWORD: 'correct horse battery'}, stdio: ['ignore', 'ignore', 'inherit']});
for (let i = 0; i < 80; i++) { if (await fetch(U + '/health').then(r => r.ok, () => false)) break; await wait(100); }
const browser = await chromium.launch({executablePath: process.env.EXE, args: ['--no-sandbox', '--disable-dev-shm-usage']});
try {
  const c = await browser.newContext({viewport: {width: 393, height: 852}, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block'}), p = await c.newPage(), errs = []; p.setDefaultTimeout(7000); p.on('pageerror', e => errs.push(e.message));
  assert.ok((await c.request.post(U + '/auth/password', {headers: {origin: U, 'x-gloss': '1'}, data: {password: 'correct horse battery'}})).ok());
  await p.goto(U); await p.waitForFunction(() => window.S?.view && window.Who?.user);
  const ev = (f, a) => p.evaluate(f, a), tap = s => p.tap(s), contents = async () => { await ev(() => open('toc', 'half')); await wait(150); };
  const place = () => ev(() => { const b = BOOKS()[S.book]; return {s: b.pos.s, o: b.pos.o}; }), here = () => ev(() => ({s: S.s, page: S.page}));
  const shown = s => ev(s => { const e = document.querySelector(s); return !!e && !e.hidden && getComputedStyle(e).visibility !== 'hidden' && !!e.getClientRects().length; }, s);
  const search = async q => { if (await p.getAttribute('[data-a=gsearch]', 'aria-expanded') !== 'true') await tap('[data-a=gsearch]'); await p.fill('.fsearch input', q); await p.waitForSelector('.fcount'); await wait(400); };
  // To a chapter as a reader does it: its part, its title, then Read.
  const jump = async n => {
    await contents(); if (await p.isVisible('[data-a=fclear]')) await tap('[data-a=fclear]'); await tap('.fbar [data-k=ch]'); await p.waitForSelector('.astop');
    const row = p.locator(`[data-a=achap][data-n="${n}"]`);
    for (let i = 0; i < await p.locator('.astop').count() && !await row.count(); i++) await p.locator('.astop').nth(i).tap();
    await row.tap(); await p.locator('[data-atlas-read]').tap();
  };
  const sheetHtml = () => ev(() => document.querySelector('#body').innerHTML);
  await ev(() => A.sample({dataset: {n: '0'}})); await p.waitForFunction(() => S.view === 'reader' && S.pages > 0); await wait(200); await ev(() => S.kind && closeSheet());
  const ch = await ev(() => BOOKS()[S.book].toc.map((c, i) => ({...c, i})).filter(c => c.s > 1));
  await ev(async s => { await goSec(s); go(1, false); }, ch[2].s); await wait(200);

  await contents();
  assert.deepEqual(await p.locator('.fbar button').allTextContents(), ['Guide', 'Highlights', 'Bookmarks', 'Study']); assert.equal(await p.getAttribute('.fsearch input', 'placeholder'), 'Search this book'); assert.equal(await p.getAttribute('.fsearch input', 'enterkeyhint'), 'search');
  assert.equal(await p.locator('#sheet :is(.seg,.chips)').count(), 0, 'one set of buttons, not two');
  const low = () => ev(() => { const r = document.querySelector('.fbar').getBoundingClientRect(), b = document.querySelector('#body').getBoundingClientRect(); return Math.abs(r.bottom - b.bottom) < 1.5 && r.width > 0 && [...document.querySelectorAll('.fbar button')].every(e => e.offsetHeight >= 44); });
  await p.waitForSelector('[data-atlas]'); await wait(500); assert.ok(await low()); await ev(() => document.querySelector('#body').scrollTop = 9999); await wait(100); assert.ok(await low(), 'the bar stays while the list moves'); await ev(() => document.querySelector('#body').scrollTop = 0);
  await tap('.fbar [data-k=st]'); assert.deepEqual(await ev(() => [...document.querySelectorAll('#fbody button')].map(b => b.dataset.a)), ['recapnow', 'study', 'overview', 'map', 'places']); assert.ok(await low(), 'also under a short list');
  await contents(); assert.equal(await p.getAttribute('.fbar [data-k=ch]', 'aria-pressed'), 'true', 'it opens at the guide again');
  ok('contents has the search, and one bar at the bottom for the guide, highlights, bookmarks and the four study tools');

  // ---------- the study guide ----------
  await p.waitForSelector('[data-atlas]');
  const stops = await p.locator('.astop').count(); assert.ok(stops >= 2 && stops <= 5);
  assert.ok(await p.locator('[data-a=achap]').count() > 0); assert.equal(await p.locator('[data-atlas-detail]').count(), 0);
  assert.match(await p.textContent('.akind'), /\S/); assert.deepEqual(await ev(() => { const b = document.querySelector('#fbody').getBoundingClientRect(), r = document.querySelector('.ach').getBoundingClientRect(); return [r.left - b.left, b.right - r.right].map(Math.round); }), [0, 0], 'chapters use the whole width');
  await p.locator('.astop').nth(1).tap(); await wait(200); assert.ok(await p.locator('[data-a=achap]').count() > 0);
  const an = await p.locator('[data-a=achap]').first().getAttribute('data-n'), gs = await ev(n => BOOKS()[S.book].toc[+n].s, an);
  await p.locator('[data-a=achap]').first().tap(); await p.waitForSelector('[data-atlas-detail] [data-atlas-read]');
  await p.locator('[data-atlas-detail] [data-atlas-read]').tap(); await p.waitForFunction(s => S.s === s && !S.kind, gs); await wait(200);
  assert.equal((await place()).s, gs);
  ok('the guide shows the parts, and one title opens its reading link');
  // After a low sheet (the one a marked passage opens), Contents still starts where it should.
  const opened = async s => { await ev(async s => { closeSheet(); await goSec(s); go(0, false); const l = sents()[1]; light(l.a, l.z); S.lens = null; open('pass', 'compact'); }, s); await wait(600); await ev(() => closeSheet()); await wait(600); await ev(() => open('toc', 'half')); await wait(700); await p.waitForSelector('.ach .here'); return ev(() => ({top: document.querySelector('#body').scrollTop, row: +document.querySelector('.ach:has(.here) button').dataset.n, here: document.querySelector('.astop.here').getAttribute('aria-pressed')})); };
  for (const k of [2, 9]) assert.deepEqual(await opened(ch[k].s), {top: 0, row: ch[k].i, here: 'true'});
  await ev(async s => { closeSheet(); await goSec(s); go(1, false); }, ch[2].s); await wait(200); await contents();
  ok('contents opens at its top, on the part being read, with the chapter marked');

  // ---------- no spoilers ----------
  const before = await place();
  await search('Weena'); assert.match(await p.textContent('.fcount'), /^\d+ found$/);
  assert.equal(await p.locator('.fr mark').count(), 0); assert.ok(await p.locator('.fr .fhid').count() > 5); assert.match(await p.textContent('#body'), /Further on in the book/);
  assert.doesNotMatch(await sheetHtml(), /weena|little (woman|creature)/i); assert.equal(await ev(() => [...document.querySelectorAll('#sheet [aria-label], #sheet [title]')].filter(e => /weena/i.test(e.getAttribute('aria-label') + e.title)).length), 0);
  assert.equal(await p.locator('.fr').count() <= 60, true); assert.equal(await shown('.fbar'), false); ok('matches further on are counted, and their words are not in the page');
  await search('the'); const n = +(await p.textContent('.fcount')).split(' ')[0]; assert.ok(n > 60); assert.equal(await p.locator('.fr').count(), 60); await tap('[data-a=fmore]'); assert.equal(await p.locator('.fr').count(), 120); ok('60 rows, then more');
  // The last words before the place and the first after it: the line stops at the place, and a match across it is hidden.
  const edge = await ev(async () => { closeSheet(); await goSec(S.s); go(1, false); const b = BOOKS()[S.book]; open('toc', 'half'); const end = (() => { closeSheet(); const t = text(); let a = S.anchor; while (a < t.length && pageOf(a) <= S.page) a++; return a; })(); return {end, text: text(), s: S.s}; });
  const straddle = edge.text.slice(edge.end - 12, edge.end + 12);
  await contents(); await search(straddle); assert.equal(await p.textContent('.fcount'), '1 found'); assert.equal(await p.locator('.fr .fhid').count(), 1); assert.equal(await p.locator('.fr mark').count(), 0); ok('a match across the reader’s place counts as further on');
  const lastWords = edge.text.slice(edge.end - 45, edge.end - 20), nextWords = edge.text.slice(edge.end + 5, edge.end + 25).trim();
  await search(lastWords); assert.equal(await p.locator('.fr mark').count(), 1); assert.ok(!(await p.textContent('#body')).replace(/\s+/g, ' ').includes(nextWords.replace(/\s+/g, ' '))); ok('the line around a match stops at the reader’s place');

  // ---------- going to a result keeps the place ----------
  await search('Weena'); await p.locator('.fr').nth(2).tap(); assert.equal(await p.locator('.fr mark').count(), 1); assert.equal(await ev(() => S.kind), 'toc'); assert.deepEqual(await place(), before);
  await ev(() => document.querySelector('#body').scrollTop = 90); await wait(100); const at = await here();
  await p.locator('.fr mark').tap(); await p.waitForFunction(() => S.view === 'reader' && !S.kind && S.sel); assert.match(await ev(() => text().slice(...S.sel)), /^Weena$/i);
  assert.equal(await p.textContent('#pill'), 'Back to where you were'); assert.equal(await shown('#pill'), true); assert.equal(await shown('#was'), false); assert.deepEqual(await place(), before);
  await tap('#pill'); await wait(300); assert.deepEqual(await here(), at); assert.deepEqual(await place(), before); ok('the first tap shows a hidden match, the second goes there, and the place is kept');
  await contents(); await wait(150); assert.equal(await p.inputValue('.fsearch input'), 'Weena'); assert.equal(await p.locator('.fr mark').count(), 1); assert.equal(await ev(() => document.querySelector('#body').scrollTop), 90); ok('coming back keeps the search, its results and the scroll');
  await c.setOffline(true); await search('Morlocks'); assert.match(await p.textContent('.fcount'), /found/); await c.setOffline(false); ok('search works without a connection');
  await tap('[data-a=fclear]'); assert.equal(await p.inputValue('.fsearch input'), ''); assert.equal(await shown('.fbar'), true); await p.waitForSelector('[data-atlas]');

  // ---------- the chapters move the place, and there is a way back ----------
  await jump(ch[5].i); await p.waitForFunction(s => S.s === s && !S.kind, ch[5].s); await wait(200);
  assert.equal((await place()).s, ch[5].s); assert.equal(await shown('#was'), true); assert.equal(await shown('#pill'), false); assert.equal(await p.textContent('#was'), 'Back to where you were');
  const box = await ev(() => { const a = document.querySelector('#was').getBoundingClientRect(), t = document.querySelector('#pager').getBoundingClientRect(), f = document.querySelector('#foot').getBoundingClientRect(); return {h: a.height, bottom: a.bottom, top: t.top, foot: f.top}; }); assert.ok(box.h >= 44 && box.bottom <= box.top && box.bottom < box.foot, JSON.stringify(box));
  await jump(ch[7].i); await p.waitForFunction(s => S.s === s && !S.kind, ch[7].s); await wait(200);
  await tap('#was'); await p.waitForFunction(s => S.s === s, before.s); await wait(300); assert.deepEqual(await place(), before); assert.equal(await shown('#was'), false); ok('a chapter jump moves the place, and one tap goes back to the first place');
  await jump(ch[5].i); await p.waitForFunction(s => S.s === s && !S.kind, ch[5].s); await wait(200);
  for (let i = 0; i < 2; i++) { await ev(() => next(1)); await wait(100); assert.equal(await shown('#was'), true); } await ev(() => next(1)); await wait(150); assert.equal(await shown('#was'), false); assert.equal(await ev(() => S.from), null); ok('three page turns and the way back leaves');
  await ev(async s => { await goSec(s); go(0, false); }, ch[5].s); await jump(ch[5].i); await wait(500); assert.equal(await shown('#was'), false); ok('no way back is offered to the page that is showing');
  // Looking ahead has its own pill, and the two never show together.
  await jump(ch[3].i); await wait(400); assert.equal(await shown('#was'), true);
  await contents(); await search('Weena'); await p.locator('.fr').first().tap(); if (!await ev(() => !S.kind)) await p.locator('.fr mark').first().tap(); await p.waitForFunction(() => !S.kind); await wait(300); assert.equal(await shown('#pill'), true); assert.equal(await shown('#was'), false); await tap('#pill'); await wait(300); assert.equal(await shown('#was'), true); ok('the two pills never show together');
  // A jump from Contents or from the search ends reading aloud, as a chapter tap always has.
  const aloud = () => ev(() => { speechSynthesis.speak = () => {}; speechSynthesis.cancel = () => {}; A.listen(); return !!S.play; });
  assert.ok(await aloud()); await jump(ch[4].i); await p.waitForFunction(s => S.s === s && !S.kind, ch[4].s); assert.equal(await ev(() => S.play), null);
  assert.ok(await aloud()); await contents(); await search('Weena'); await p.locator('.fr').first().tap(); if (await ev(() => !!S.kind)) await p.locator('.fr mark').first().tap(); await p.waitForFunction(() => !S.kind); await wait(300); assert.equal(await ev(() => S.play), null); ok('a jump from contents or search stops reading aloud');
  await ev(() => A.leave()); await wait(200); assert.equal(await ev(() => S.from), null); await ev(async () => { await A.open({dataset: {id: Object.keys(BOOKS())[0]}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet(); }); await wait(300); assert.equal(await shown('#was'), false);
  await contents(); assert.equal(await p.inputValue('.fsearch input'), ''); ok('closing the book forgets the search and the way back');

  // ---------- highlights and bookmarks ----------
  await tap('[data-k=bm]'); assert.match(await p.textContent('#fbody'), /^No bookmarks in this book yet\.$/); await tap('[data-k=hl]'); assert.match(await p.textContent('#fbody'), /^Nothing highlighted in this book yet\.$/);
  await ev(async ([x, y]) => {
    closeSheet();
    for (const [s, note] of [[y, ''], [x, 'My <b>note</b>']]) { await goSec(s); go(0, false); A.mark(); const l = sents().find(k => k.a > 200); light(l.a, l.z); S.lens = null; open('pass', 'compact'); await A.lens({dataset: {k: 'highlight'}}); if (note) { const k = kept().at(-1); k.note = note; } closeSheet(); }
    await goSec(y + 1);
  }, [ch[1].s, ch[4].s]);
  await contents(); await tap('[data-k=hl]'); const h = await p.locator('.fh').allTextContents(); assert.equal(h.length, 2); assert.match(h[0], /My <b>note<\/b>/); assert.equal(await p.locator('.fh b').count(), 0); assert.equal(await p.locator('.fh .fq').count(), 2);
  const from = await place(); await p.locator('.fh').first().tap(); await p.waitForFunction(s => S.s === s && S.kind === 'pass', ch[1].s); await wait(300); assert.equal((await place()).s, ch[1].s); await ev(() => closeSheet()); assert.equal(await shown('#was'), true); await tap('#was'); await wait(400); assert.deepEqual(await place(), from); ok('highlights are in reading order, open where they are, and can be left again');
  await contents(); await tap('[data-k=bm]'); const m = await ev(() => [...document.querySelectorAll('[data-a=bmark]')].map(e => BOOKS()[S.book].marks[e.dataset.n].s)); assert.deepEqual(m, [ch[1].s, ch[4].s]);
  await p.locator('[data-a=bmark]').first().tap(); await p.waitForFunction(s => S.s === s && !S.kind, ch[1].s); await wait(200); assert.equal((await place()).s, ch[1].s); assert.equal(await shown('#was'), true); ok('bookmarks are in reading order, move the place and offer the way back');

  // ---------- narrow, with large text ----------
  await p.setViewportSize({width: 375, height: 667}); await ev(() => document.documentElement.style.fontSize = document.querySelector('#dev').style.fontSize = '24px'); await wait(300);
  const wide = () => ev(() => ['#body', '#head', '#sheet', '.fbar'].filter(s => { const e = document.querySelector(s); return e && e.scrollWidth > e.clientWidth + 1; }));
  await contents(); for (const k of ['ch', 'hl', 'bm', 'st']) { await tap(`[data-k=${k}]`); assert.deepEqual(await wide(), [], k); } await search('time'); assert.deepEqual(await wide(), []); ok('nothing scrolls sideways at 375 px with 24px root text');
  await p.setViewportSize({width: 393, height: 852}); await ev(() => document.documentElement.style.fontSize = document.querySelector('#dev').style.fontSize = ''); await wait(300);

  // ---------- the text is not on this device ----------
  const id = await ev(() => S.book); await ev(async id => { closeSheet(); const b = BOOKS()[id]; for (let i = 0; i < b.lens.length; i++) if (i !== S.s) await dbx.put('secs', id + '/' + String(i).padStart(5, '0'), undefined); A.leave(); }, id);
  await ev(async id => { await A.open({dataset: {id}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet(); }, id); await wait(300);
  await contents(); await tap('[data-a=gsearch]'); await p.fill('.fsearch input', 'Weena'); await p.waitForSelector('.fnone'); assert.match(await p.textContent('#fbody'), /isn’t on this device/);
  await tap('[data-a=fclear]'); await tap('[data-k=hl]'); const still = await here(); await p.locator('.fh').last().tap(); await wait(300); assert.match(await p.textContent('#toast'), /isn’t on this device/); assert.deepEqual(await here(), still);
  await tap('[data-k=bm]'); await p.locator('[data-a=bmark]').last().tap(); await wait(300); assert.deepEqual(await here(), still); ok('a book without its text says so plainly');

  // ---------- a very long book ----------
  const size = await ev(async () => {
    closeSheet(); A.leave();
    const words = 'the river ran past the old mill and into the valley where nobody had gone for years '.split(' '), secs = [];
    for (let s = 0; s < 60; s++) { let t = ''; for (let i = s; t.length < 25000; i++) t += words[i % words.length] + (i % 13 ? ' ' : ' café “quoted” '); secs.push(t + (s === 59 ? ' the needle at the end' : '') + '\n'); }
    const b = {id: 'long', t: 'A very long book', a: '', lang: 'en', toc: secs.map((_, s) => ({t: 'Part ' + (s + 1), s, o: 0, d: 0})), lens: secs.map(t => t.length), idx: {}, start: 0, added: Date.now()};
    for (const [s, t] of secs.entries()) await dbx.put('secs', 'long/' + String(s).padStart(5, '0'), {html: `<p>${t}</p>`, text: t, ids: {}});
    BOOKS().long = b; await A.open({dataset: {id: 'long'}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet();
    return secs.join('').length;
  });
  assert.ok(size >= 1.5e6, size); await contents();
  const time = q => ev(async q => { let last = performance.now(), gap = 0, on = true; const beat = () => { const t = performance.now(); gap = Math.max(gap, t - last); last = t; if (on) setTimeout(beat, 4); }; beat(); const i = document.querySelector('.fsearch input'), t = performance.now(); i.value = q; i.dispatchEvent(new Event('input', {bubbles: true})); const want = () => document.querySelector('.fcount')?.textContent; const was = want(); while (want() === was) await new Promise(r => setTimeout(r, 5)); on = false; return {ms: Math.round(performance.now() - t), gap: Math.round(gap), found: want()}; }, q);
  const first = await time('needle at the end'), again = await time('cafe "quoted"');
  console.log(`     ${size} characters: first search ${first.ms} ms (longest pause ${first.gap} ms), the next ${again.ms} ms (longest pause ${again.gap} ms), both with the 180 ms wait for typing`);
  assert.equal(first.found, '1 found'); assert.ok(first.ms < 5000 && first.gap < 250 && again.gap < 250);
  await tap('[data-a=gsearch]'); await p.fill('.fsearch input', 'river'); await p.fill('.fsearch input', 'needle'); await wait(800); assert.equal(await p.textContent('.fcount'), '1 found', 'the newer search wins'); ok('a 1.5 million character book is searched while the page stays awake');

  assert.deepEqual(errs, []);
  console.log(`find: ${count} checks passed`);
} finally { await browser.close(); kid.kill(); fs.rmSync(dir, {recursive: true, force: true}); }
