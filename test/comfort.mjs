// Reading comfort: Auto light, minutes left in the chapter, the slider for the whole book, margins and the dictionary.
// Usage: PW=.../playwright-core/index.mjs EXE=.../chrome node test/comfort.mjs [port]   (after `node build.mjs`)
import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import * as C from '../web/comfort.js';
let count = 0; const ok = n => { count++; console.log('ok   ' + n); };

// ---------- without a browser ----------
assert.equal(C.partner(['paper', 'night'], false), 'paper'); assert.equal(C.partner(['paper', 'night'], true), 'night');
const four = ['paper', 'white', 'dusk', 'night'];
assert.equal(C.partner(four, false), 'paper'); assert.equal(C.partner(four, true), 'night'); assert.equal(C.partner(four, false, {light: 'white', dark: 'dusk'}), 'white'); assert.equal(C.partner(four, true, {light: 'white', dark: 'dusk'}), 'dusk');
assert.equal(C.partner(['paper', 'night'], true, {dark: 'dusk'}), 'night', 'a theme the look does not have'); assert.equal(C.partner(four, true, {dark: 'paper'}), 'night', 'a light theme is never the dark partner'); ok('the light and dark partner of each look');

let l = [];
for (const [chars, ms] of [[1200, 2900], [1200, 181000], [40, 10000], [0, 10000]]) l = C.addTurn(l, chars, ms);
assert.deepEqual(l, [], 'a glance, a pause and an almost empty page say nothing');
for (let i = 0; i < 7; i++) l = C.addTurn(l, 1200, 60000);
assert.equal(C.pace(l), 0); l = C.addTurn(l, 1200, 60000); assert.equal(C.pace(l), 1200); ok('the pace shows after eight real turns');
assert.equal(C.pace([...l, 90000, 90000, 1, 1]), 1200); assert.equal(C.pace(Array(8).fill(10)), 150); assert.equal(C.pace(Array(8).fill(99999)), 3000); assert.equal(C.pace(null), 0); assert.equal(C.pace(['x', 1200]), 0);
for (let i = 0; i < 60; i++) l = C.addTurn(l, 600, 60000); assert.equal(l.length, 40); assert.equal(C.pace(l), 600); ok('one odd turn does not move it, and it stays in a sane range');
assert.equal(C.minutesLeft(12000, 1000), 12); assert.equal(C.minutesLeft(12400, 1000), 12); assert.equal(C.minutesLeft(10, 1000), 1); assert.equal(C.timeText(1), 'About a minute left'); assert.equal(C.timeText(12), '12 min left'); assert.equal(C.language('ja-JP'), 'ja'); assert.equal(C.language(''), 'en'); ok('whole minutes, one language at a time');

assert.deepEqual(C.spot([100, 50, 50], 0), {s: 0, o: 0}); assert.deepEqual(C.spot([100, 50, 50], .5), {s: 1, o: 0}); assert.deepEqual(C.spot([100, 50, 50], .9), {s: 2, o: 30}); assert.deepEqual(C.spot([100, 50, 50], 1), {s: 2, o: 49}); assert.deepEqual(C.spot([100, 0, 100], .5), {s: 2, o: 0}); assert.deepEqual(C.spot([100], 2), {s: 0, o: 99}); ok('a point on the slider is a place in the book');
assert.deepEqual(C.ticks([0, .2, .2, .5]), [.2, .5]); assert.deepEqual(C.ticks(Array.from({length: 60}, (_, i) => i / 60)), []); ok('chapter ticks, unless there are too many to tell apart');

assert.equal(C.margin(27, 1, 393), 27); assert.equal(C.margin(27, 0, 393), 15); assert.equal(C.margin(24, 0, 375), 14); assert.equal(C.margin(27, 2, 393), 43); assert.equal(C.margin(92, 2, 820), 147); assert.equal(C.margin(100, 2, 420), 100, 'wide is never narrower than normal'); assert.equal(C.margin(24, 2, 300), 30); ok('narrow, normal and wide margins');

assert.equal(C.headword('“Weena’s,”'), 'Weena'); assert.equal(C.headword(' dogs\' '), 'dogs'); assert.equal(C.headword('well-being.'), 'well-being'); assert.equal(C.headword('…'), ''); ok('the word as a dictionary knows it');

// ---------- in a real browser ----------
const {chromium} = (m => m.default ?? m)(await import(process.env.PW || 'playwright-core')), port = +process.argv[2] || 8910, U = `http://localhost:${port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-comfort-')), wait = ms => new Promise(r => setTimeout(r, ms));
const kid = spawn(process.execPath, ['server.mjs'], {env: {...process.env, PORT: port, DATA: dir, AI_KEY: 'none', PASSWORD: 'correct horse battery'}, stdio: ['ignore', 'ignore', 'inherit']});
for (let i = 0; i < 80; i++) { if (await fetch(U + '/health').then(r => r.ok, () => false)) break; await wait(100); }
const browser = await chromium.launch({executablePath: process.env.EXE, args: ['--no-sandbox', '--disable-dev-shm-usage']}), errs = [];
async function device({scheme = 'light', size = [393, 852], signed = true} = {}) {
  const c = await browser.newContext({viewport: {width: size[0], height: size[1]}, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block', colorScheme: scheme}), p = await c.newPage(); p.setDefaultTimeout(7000); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { const real = Date.now; window.skew = 0; Date.now = () => real() + window.skew; });
  await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => window.first = [document.querySelector('#dev').dataset.theme, document.documentElement.style.background]));
  if (signed) assert.ok((await c.request.post(U + '/auth/password', {headers: {origin: U, 'x-gloss': '1'}, data: {password: 'correct horse battery'}})).ok());
  const load = async () => { await p.waitForFunction(() => window.S?.view); await wait(200); };
  await p.goto(U); await load(); if (signed) await p.waitForFunction(() => window.Who?.user); else await p.click('[data-a=nome]').catch(() => {});
  const ev = (f, a) => p.evaluate(f, a), tap = s => p.tap(s), shown = () => ev(() => document.querySelector('#dev').dataset.theme);
  const sample = async () => { await ev(() => A.sample({dataset: {n: '0'}})); await p.waitForFunction(() => S.view === 'reader' && S.pages > 0); await wait(200); await ev(() => S.kind && closeSheet()); };
  return {c, p, ev, tap, shown, sample, load};
}
try {
  // ---------- Auto ----------
  const a = await device();
  const pressed = () => a.ev(() => [...document.querySelectorAll('[data-a=theme]')].map(b => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')));
  const type = async () => { await a.ev(() => open('type', 'half')); await wait(150); };
  await a.sample(); await type(); assert.deepEqual(await pressed(), ['Light', 'Dark', 'Auto*']); ok('a new library starts on Auto');
  await a.p.emulateMedia({colorScheme: 'dark'}); await wait(300); assert.equal(await a.shown(), 'night'); assert.equal(await a.ev(() => S.theme), 'paper'); assert.equal(await a.ev(async () => (await dbx.get('kv', 'set'))?.theme || 'paper'), 'paper'); assert.equal(await a.ev(() => document.querySelector('meta[name=theme-color]').content), '#000'); ok('the screen follows the system while open, and the synced theme is not written');
  await a.ev(() => closeSheet()); await a.ev(() => { A.size({dataset: {n: '1'}}); }); await wait(100); assert.equal(await a.ev(async () => (await dbx.get('kv', 'set')).theme), 'paper'); ok('saving another setting does not save the light of the moment');
  await a.p.reload(); await a.load(); await a.p.waitForFunction(() => window.Who?.user); assert.deepEqual(await a.ev(() => window.first), ['night', 'rgb(0, 0, 0)']); assert.equal(await a.shown(), 'night'); ok('dark from the first frame after a restart');
  await a.sample(); await type(); await a.tap('[data-a=theme][data-k=paper]'); assert.deepEqual(await pressed(), ['Light*', 'Dark', 'Auto']); assert.equal(await a.shown(), 'paper');
  await a.p.emulateMedia({colorScheme: 'light'}); await wait(100); await a.p.emulateMedia({colorScheme: 'dark'}); await wait(200); assert.equal(await a.shown(), 'paper'); ok('choosing Light turns Auto off and it stays');
  await a.tap('[data-a=theme][data-k=auto]'); await wait(200); assert.deepEqual(await pressed(), ['Light', 'Dark', 'Auto*']); assert.equal(await a.shown(), 'night');
  await a.ev(() => { A.setlook({dataset: {k: 'harbour'}}); }); await type(); assert.deepEqual(await pressed(), ['Paper', 'White', 'Dusk', 'Night', 'Auto*']); assert.equal(await a.shown(), 'night');
  const box = await a.ev(() => [...document.querySelectorAll('[data-a=theme]')].map(b => { const r = b.getBoundingClientRect(); return [r.width >= 44, r.height >= 44, r.right <= innerWidth]; })); assert.ok(box.every(x => x.every(Boolean)), JSON.stringify(box));
  await a.tap('[data-a=theme][data-k=dusk]'); await a.tap('[data-a=theme][data-k=white]'); await a.tap('[data-a=theme][data-k=auto]'); await wait(150); assert.equal(await a.shown(), 'dusk'); await a.p.emulateMedia({colorScheme: 'light'}); await wait(200); assert.equal(await a.shown(), 'white'); ok('Auto uses the last light and the last dark theme chosen here');

  // A theme from another device is remembered, and Auto stays.
  const b = await device();
  await a.ev(() => { closeSheet(); A.setlook({dataset: {k: 'clear'}}); }); await type(); await a.tap('[data-a=theme][data-k=night]'); await a.ev(() => sync.run());
  await b.p.waitForFunction(async () => { await sync.run(); return S.theme === 'night'; }, null, {timeout: 20000}); assert.equal(await b.shown(), 'paper'); assert.equal(await b.ev(async () => (await dbx.get('kv', 'set')).theme), 'night'); await b.ev(() => open('type', 'half')); await wait(150); assert.equal(await b.ev(() => document.querySelector('[data-a=theme][aria-pressed=true]').textContent), 'Auto'); ok('a theme from another device is remembered and does not end Auto');

  // A look from another device while the Kept page is showing.
  await b.ev(() => { closeSheet(); view('kept'); }); await a.ev(() => { if (S.kind) closeSheet(); A.setlook({dataset: {k: 'slate'}}); }); await a.ev(() => sync.run());
  await b.p.waitForFunction(async () => { await sync.run(); return (await dbx.get('kv', 'set'))?.look === 'slate' && dev.dataset.look === 'slate'; }, null, {timeout: 12000}); ok('a look from another device arrives on any screen');

  // ---------- time left ----------
  const t = await device({signed: false}); await t.sample();
  const foot = () => t.ev(() => document.querySelector('#foot').textContent), learned = () => t.ev(() => JSON.parse(localStorage.getItem('gloss-comfort'))?.pace?.en?.length || 0);
  const start = await t.ev(async () => { const b = BOOKS()[S.book], c = b.toc.filter(c => c.s > 1).sort((x, y) => b.lens[y.s] - b.lens[x.s])[0]; await goSec(c.s); go(0, false); return c.s; });
  const turn = (ms = 30000) => t.ev(ms => { window.skew += ms; next(1); }, ms);
  assert.match(await foot(), /\d+ pages? left/);
  await turn(1000); await turn(200000); assert.equal(await learned(), 0);
  await t.ev(() => open('toc', 'half')); await turn(); await t.ev(() => closeSheet()); await turn(); assert.equal(await learned(), 0, 'a page seen with a sheet open');
  await t.ev(() => { window.skew += 30000; go(S.page + 1); }); assert.equal(await learned(), 0, 'a jump is not a turn');
  await t.ev(() => { Object.defineProperty(document, 'hidden', {configurable: true, get: () => true}); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await turn(); assert.equal(await learned(), 0, 'a page seen while the app was away');
  await t.ev(() => { S.ret = {}; }); await turn(); await t.ev(() => { S.ret = null; }); assert.equal(await learned(), 0, 'looking ahead');
  await t.ev(() => { S.play = {on: false}; }); await turn(); await t.ev(() => { S.play = null; }); assert.equal(await learned(), 0, 'listening');
  await turn(); await turn(); assert.ok(await learned() >= 1);
  for (let i = await learned(); i < 7; i++) await turn();
  assert.match(await foot(), /pages? left/); assert.equal(await t.p.locator('#foot [data-a=units]').count(), 0); await turn(); assert.equal(await learned(), 8);
  assert.match(await foot(), /(\d+ min|About a minute) left/); ok('after eight turns the footer gives minutes, and nothing but real turns counts');
  const was = await foot(); await t.ev(() => { window.skew += 90000; layout(); }); assert.equal(await foot(), was); ok('it does not change while the page stays');
  const tapBox = await t.p.locator('#foot [data-a=units]').boundingBox(); assert.ok(tapBox.height >= 44, JSON.stringify(tapBox));
  await t.tap('#foot [data-a=units]'); assert.match(await foot(), /\d+ pages? left/); await t.tap('#foot [data-a=units]'); assert.match(await foot(), /min|minute/); await t.tap('#foot [data-a=units]');
  await t.p.reload(); await t.load(); await t.ev(async () => { await A.open({dataset: {id: Object.keys(BOOKS())[0]}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet(); }); await wait(300); assert.match(await foot(), /pages? left/); await t.tap('#foot [data-a=units]'); assert.match(await foot(), /(\d+ min|About a minute) left/); ok('a tap switches between minutes and pages, and both the choice and the pace survive a restart');
  await t.ev(async s => { await goSec(s); go(S.pages - 1, false); }, start); assert.match(await foot(), /Last page/); ok('the last page still says so');

  // ---------- the whole book ----------
  const s = await device({signed: false}); await s.sample();
  const toc = await s.ev(() => BOOKS()[S.book].toc), far = toc.filter(c => c.s > 1);
  await s.ev(async n => { await goSec(n); go(1, false); }, far[1].s); await wait(100);
  const controls = async () => { await s.p.touchscreen.tap(196, 340); await wait(1100); };
  await controls();
  const track = () => s.p.locator('#scrub').boundingBox(), here = () => s.ev(() => ({s: S.s, page: S.page, pos: BOOKS()[S.book].pos})), attr = n => s.p.getAttribute('#scrub', n);
  const pc = await s.ev(() => parseInt(document.querySelector('#foot span').textContent));
  assert.equal(await attr('role'), 'slider'); assert.equal(await attr('aria-label'), 'Place in the book'); assert.equal(await attr('aria-valuemax'), '100'); assert.equal(+await attr('aria-valuenow'), pc); assert.match(await attr('aria-valuetext'), new RegExp(`, ${pc}%$`));
  const spread = await s.p.locator('#scrub .ticks u').count(); assert.ok(spread > 5 && spread <= 30, spread);
  let r = await track(); assert.ok(Math.abs(await s.ev(() => parseFloat(document.querySelector('#scrub b').style.left)) - pc) <= 1); ok('the slider shows the place in the whole book, with chapter ticks');
  const before = await here(), y = r.y + r.height / 2;
  await s.p.mouse.move(r.x + r.width * .2, y); await s.p.mouse.down(); await s.p.mouse.move(r.x + r.width * .8, y, {steps: 6});
  const label = await s.p.textContent('#scrub .sl'); assert.match(label, /80%/); const want = await s.ev(() => { const b = BOOKS()[S.book], t = b.lens.reduce((a, x) => a + x, 0) * .8; let n = 0, i = 0; while (n + b.lens[i] <= t) n += b.lens[i++]; return b.toc.filter(c => c.s < i || c.s === i && c.o <= t - n).at(-1).t; }); assert.ok(label.includes(want), label + ' / ' + want);
  assert.deepEqual(await here(), before); assert.equal(await s.p.locator('#scrub .sl').isVisible(), true); ok('dragging names the chapter and the percent, and renders nothing');
  await s.p.mouse.up(); await s.p.waitForFunction(n => S.s !== n, before.s); await wait(300);
  assert.equal(await s.p.locator('#scrub .sl').isVisible(), false); assert.ok(Math.abs(+await attr('aria-valuenow') - 80) <= 1, await attr('aria-valuenow')); assert.equal(await s.p.textContent('#was'), 'Back to where you were'); assert.equal(await s.p.locator('#was').isVisible(), true); assert.equal(await s.ev(() => S.chrome), false, 'the controls close, so the offer covers no words');
  await s.tap('#was'); await s.p.waitForFunction(n => S.s === n, before.s); await wait(300); assert.deepEqual((await here()).pos, before.pos); ok('letting go goes there, and one tap comes back');
  await s.ev(() => S.chrome || 0) || await controls(); r = await track(); const now = await here(), at = +await attr('aria-valuenow');
  await s.p.focus('#scrub'); await s.p.keyboard.press('ArrowRight'); await wait(200); assert.equal((await here()).page, now.page + 1); await s.p.keyboard.press('ArrowDown'); await wait(200); assert.equal((await here()).page, now.page); assert.equal(await s.ev(() => S.chrome), true); assert.equal(+await attr('aria-valuenow'), at); ok('arrows on the slider turn one page and keep the controls');
  // A book with part of its text gone says so and stays put.
  await s.ev(async () => { const b = BOOKS()[S.book]; for (let i = 0; i < b.lens.length; i++) if (i !== S.s) await dbx.put('secs', b.id + '/' + String(i).padStart(5, '0'), undefined); });
  const still = await here(); await s.p.mouse.click(r.x + r.width * .9, y); await wait(400); assert.match(await s.p.textContent('#toast'), /isn’t on this device/); assert.equal((await here()).s, still.s); assert.equal(+await attr('aria-valuenow'), at); ok('a place whose text is not here says so');
  // Looking ahead stays looking ahead.
  const o = await device({signed: false});
  await o.ev(async () => {
    const t = 'the river ran past the old mill and into the valley where nobody had gone '.repeat(120) + '\n';
    const b = {id: 'one', t: 'One chapter', a: '', lang: 'en', toc: [{t: 'The only one', s: 0, o: 0, d: 0}], lens: [t.length], idx: {}, start: 0, added: Date.now()};
    await dbx.put('secs', 'one/00000', {html: `<p>${t}</p>`, text: t, ids: {}}); BOOKS().one = b; await A.open({dataset: {id: 'one'}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet();
  });
  await wait(300); await o.p.touchscreen.tap(196, 340); await wait(1100); const q = await o.p.locator('#scrub').boundingBox();
  assert.equal(await o.p.locator('#scrub .ticks u').count(), 0); await o.p.mouse.click(q.x + q.width * .5, q.y + q.height / 2); await wait(300); assert.ok(await o.ev(() => S.page > 0)); assert.match(await o.p.getAttribute('#scrub', 'aria-valuetext'), /^The only one, (49|50)%$/); ok('a book of one chapter works the same');

  // Looking ahead stays looking ahead.
  const ahead = await s.ev(async () => { S.ret = {book: S.book, s: S.s, o: S.anchor}; const was = S.ret, pos = {...BOOKS()[S.book].pos}; return {was, pos}; });
  await o.ev(() => { S.ret = {book: 'one', s: 0, o: 0}; }); const saved = await o.ev(() => ({...BOOKS().one.pos})); await o.p.touchscreen.tap(196, 340); await wait(400); if (!await o.ev(() => S.chrome)) { await o.p.touchscreen.tap(196, 340); await wait(1100); } await o.p.mouse.click(q.x + q.width * .9, q.y + q.height / 2); await wait(500); assert.ok(await o.ev(() => !!S.ret)); assert.deepEqual(await o.ev(() => ({...BOOKS().one.pos})), saved); ok('looking ahead, the slider does not move the saved place');

  // ---------- margins ----------
  const measure = d => d.ev(() => { const v = n => parseFloat(getComputedStyle(document.querySelector('#dev')).getPropertyValue(n)); return {m: v('--m'), line: v('--P') - 2 * v('--m'), fs: parseFloat(getComputedStyle(document.querySelector('#flow')).fontSize), foot: document.querySelector('#foot').getBoundingClientRect().left}; });
  for (const [size, normal] of [[[393, 852], 27], [[375, 667], 24], [[820, 1180]], [[1180, 820]], [[1366, 1024]]]) {
    const d = await device({signed: false, size}); await d.sample(); await d.ev(async () => { await goSec(BOOKS()[S.book].toc.find(c => c.s > 1).s); go(2, false); }); await wait(100);
    const was = await measure(d); if (normal) assert.equal(was.m, normal);
    const word = await d.ev(() => S.anchor), still = () => d.ev(w => { const p = pageOf(w); return p >= S.page && p <= lastOn(); }, word);
    // The side sheet stays open while the margins change.
    await d.ev(() => open('me', 'half', {p: 'reading'})); await wait(200);
    const names = () => d.ev(() => [...document.querySelectorAll('[data-a=margins]')].map(b => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')));
    assert.deepEqual(await names(), ['Narrow', 'Normal*', 'Wide']);
    const at = {};
    for (const [k, n] of [['wide', 2], ['narrow', 0], ['normal', 1], ['wide', 2]]) { await d.tap(`[data-a=margins][data-n="${n}"]`); await wait(150); at[k] = await measure(d); assert.ok(await still(), size + ' ' + k + ' keeps the words'); }
    assert.ok(at.narrow.m < was.m && at.narrow.m >= 14 && at.wide.m > was.m && at.normal.m === was.m, size + ' ' + JSON.stringify([was.m, at.narrow.m, at.wide.m]));
    assert.ok(at.wide.line / at.wide.fs <= 36 && at.normal.line / at.normal.fs <= 36, size + ' readable');
    assert.ok(Math.abs(at.wide.foot - at.wide.m) <= 1, 'the footer lines up with the text');
    assert.deepEqual(await names(), ['Narrow', 'Normal', 'Wide*']); await d.ev(() => closeSheet()); await wait(100); assert.ok(await still());
    await d.p.reload(); await d.load(); await d.ev(async () => { await A.open({dataset: {id: Object.keys(BOOKS())[0]}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet(); }); await wait(300); assert.equal((await measure(d)).m, at.wide.m);
    assert.equal(await d.ev(async () => JSON.stringify(await dbx.get('kv', 'set') || {}).includes('margin')), false);
    await d.c.close();
  }
  ok('margins change on every size, keep the words, stay readable and are remembered on this device only');

  // ---------- the dictionary ----------
  const d = await device({signed: false}); await d.sample(); await d.ev(async () => { await goSec(BOOKS()[S.book].toc.find(c => c.s > 1).s); go(1, false); }); await wait(100);
  const word = () => d.ev(() => { if (S.kind) closeSheet(); const m = [...text().matchAll(/\b[a-z]{6,9}\b/g)].find(x => x.index > S.anchor + 40); light(m.index, m.index + m[0].length); S.tapw = [m.index, m.index + m[0].length]; S.lens = null; open('pass', 'compact'); return m[0]; });
  const rows = () => d.p.locator('#body .cdict').count();
  await word(); await d.ev(() => A.word()); await wait(300); assert.equal(await rows(), 0); await d.ev(() => A.term()); await wait(300); assert.equal(await rows(), 0); ok('no dictionary row on the web');
  await d.ev(() => { window.asked = []; COMFORT.dictionary = {define: async w => { window.asked.push(w); return {found: true}; }}; });
  const w = await word(); await d.ev(() => A.word()); await wait(300); assert.equal(await rows(), 1); assert.equal((await d.p.textContent('#body .cdict')).trim(), 'Dictionary'); assert.ok((await d.p.locator('#body .cdict').boundingBox()).height >= 44);
  await d.tap('#body .cdict'); assert.deepEqual(await d.ev(() => window.asked), [w]);
  await d.ev(() => A.term()); await wait(400); assert.equal(await rows(), 1); await d.ev(() => A.termagain()); await wait(400); assert.equal(await rows(), 1); await d.tap('#body .cdict'); assert.deepEqual(await d.ev(() => window.asked), [w, w]); ok('one Dictionary row on a word’s answer, and on the word so far');
  await d.ev(() => { closeSheet(); const l = sents().find(x => x.a > S.anchor + 40 && x.z - x.a > 30); light(l.a, l.z); S.tapw = [l.a, l.a + 3]; S.lens = null; open('pass', 'compact'); return A.lens({dataset: {k: 'explain'}}); }); await wait(300); assert.equal(await rows(), 0); ok('a sentence has none');

  assert.deepEqual(errs, []);
  console.log(`comfort: ${count} checks passed`);
} finally { await browser.close(); kid.kill(); fs.rmSync(dir, {recursive: true, force: true}); }
