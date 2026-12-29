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

  assert.deepEqual(errs, []);
  console.log(`comfort: ${count} checks passed`);
} finally { await browser.close(); kid.kill(); fs.rmSync(dir, {recursive: true, force: true}); }
