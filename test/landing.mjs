// The page a first visitor sees, and everyone who must get the reader instead. Usage: node build.mjs && node test/landing.mjs
import {spawn} from 'node:child_process'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const {chromium} = await import(process.env.PW || '/data/OpenBot/Agents/agent-ff296961-5d98-4b25-9c62-33411bad8457/gloss-reader-mockup/tools/node_modules/playwright-core/index.mjs');
const P = +process.env.PORT || 8377, U = 'http://localhost:' + P, kids = [], wait = t => new Promise(r => setTimeout(r, t)), ok = n => console.log('ok  ', n);
const serve = async (port, LANDING) => { const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-')), k = spawn(process.execPath, ['server.mjs'], {cwd: path.resolve(import.meta.dirname, '..'), env: {PATH: process.env.PATH, PORT: port, PUBLIC_URL: 'http://localhost:' + port, DATA, PASSWORD: 'correct horse battery', LANDING}, stdio: 'inherit'}); kids.push(k); for (let i = 0; i < 80; i++) { if (await fetch(`http://localhost:${port}/health`).then(r => r.ok, () => false)) return k; await wait(100); } throw Error('no server'); };
const isLanding = t => t.includes('id="pg"'), browser = await chromium.launch({executablePath: process.env.EXE || '/data/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell'});
const fresh = async (o = {}) => { const c = await browser.newContext({viewport: {width: 1280, height: 800}, ...o}), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.on('response', r => r.status() >= 400 && errs.push(r.status() + ' ' + r.url())); return {c, p, errs}; };
const reader = p => p.waitForFunction(() => window.S?.view), on = p => p.locator('#pg').count();
try {
  await serve(P, 'on'); await serve(P + 1, '');
  const get = (u, h = {}) => fetch(U + u, {headers: h}).then(r => r.text());
  assert(isLanding(await get('/'))); ok('a plain first visit gets the landing');
  for (const q of ['/?read', '/?signedin=1', '/?signin=closed', '/?shared=1', '/?join=abc', '/index.html']) assert(!isLanding(await get(q)), q); ok('the button and the way back from signing in get the reader');
  assert(isLanding(await get('/?utm_source=x'))); ok('a link with a campaign tag still gets the landing');
  assert(!isLanding(await get('/', {'sec-fetch-dest': 'empty'}))); ok('the service worker gets the reader');
  assert(!isLanding(await (await fetch(`http://localhost:${P + 1}/`)).text())); assert.equal((await fetch(`http://localhost:${P + 1}/site/index.html`)).status, 404); ok('without LANDING=on nothing changes');
  const tag = (await fetch(U + '/')).headers.get('etag'); assert.equal((await fetch(U + '/?read', {headers: {'if-none-match': tag}})).status, 200); ok('a saved landing is never taken for the reader');

  { const {c, p, errs} = await fresh(); await p.goto(U); await p.waitForLoadState('networkidle'); const notes = [];
    for (const s of await p.locator('.s').all()) { await s.click(); await wait(600); notes.push(await p.textContent('#nt span')); assert.equal(await s.getAttribute('aria-pressed'), 'true'); const a = await s.evaluate(e => e.getClientRects()[0].top), b = (await p.locator('#nt').boundingBox()).y; assert(Math.abs(a - b) < 3, `${a} ${b}`); }
    assert.equal(new Set(notes).size, 3); await p.locator('.s').first().focus(); await p.keyboard.press('Enter'); assert.equal(await p.textContent('#nt span'), notes[0]); ok('each sentence has its note beside it, by mouse and keyboard');
    for (const i of await p.locator('img').all()) { await i.scrollIntoViewIfNeeded(); await i.evaluate(e => e.decode()); } assert.deepEqual(errs, []); ok('no errors, nothing missing or blocked');
    await p.click('.go'); await reader(p); assert.equal(new URL(p.url()).search, ''); ok('Open Gloss opens the reader');
    await p.evaluate(() => navigator.serviceWorker.ready); await wait(500); assert.equal(await p.evaluate(async () => (await (await caches.match('/')).text()).includes('id="pg"')), false); ok('what is kept for offline is the reader');
    await p.goto(U); await reader(p); await c.setOffline(true); await p.goto(U); await reader(p); ok('the next visit is the reader, also offline'); await c.close(); }

  { const {c, p} = await fresh({serviceWorkers: 'block'}); await p.goto(U); assert.equal(await on(p), 1); await p.goto(U + '/?read'); await reader(p); await p.click('[data-a=nome]'); await p.goto(U); await reader(p); assert.equal(await on(p), 0); ok('someone who reads without an account goes back to the books'); await c.close(); }
  { const {c, p} = await fresh({serviceWorkers: 'block'}); const r = await c.request.post(U + '/auth/password', {headers: {origin: U, 'x-gloss': '1'}, data: {password: 'correct horse battery'}}); assert(r.ok()); assert(!isLanding(await (await p.goto(U)).text())); await reader(p); ok('someone signed in gets the reader'); await c.close(); }
  { const {c, p} = await fresh({serviceWorkers: 'block'}); await p.addInitScript(() => Object.defineProperty(navigator, 'standalone', {value: true})); await p.goto(U); await reader(p); ok('the home screen opens the reader'); await c.close(); }
  for (const [w, h] of [[320, 568], [390, 844], [820, 1180], [1440, 900]]) { const {c, p} = await fresh({viewport: {width: w, height: h}}); await p.goto(U); await p.evaluate(() => document.fonts.ready); assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'too wide at ' + w); if (process.env.SHOTS) { await p.screenshot({path: `${process.env.SHOTS}/landing-${w}.png`}); } await c.close(); } ok('fits from 320 to 1440');
} finally { await browser.close(); for (const k of kids) k.kill(); }
