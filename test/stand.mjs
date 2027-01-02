// A server and a stand-in AI of their own for one test, and devices that sign in to it. Each device is a browser with its own database.
// `old` is the dist folder of an earlier build: that device runs the earlier app, with today's server behind it.
import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const {chromium} = (m => m.default ?? m)(await import(process.env.PW || 'playwright-core')), port = +process.argv[2] || 8390, U = `http://localhost:${port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-learn-')), wait = ms => new Promise(r => setTimeout(r, ms)), ok = n => console.log('ok   ' + n);
export {U, wait, ok, browser};
const run = (f, a, env) => spawn(process.execPath, [f, ...a], {env: {...process.env, ...env}, stdio: ['ignore', 'ignore', 'inherit']});
const kids = [run('test/fake-ai.mjs', ['30', 'demo'], {PORT: port + 1}), run('server.mjs', [], {PORT: port, DATA: dir, AI_BASE: `http://localhost:${port + 1}`, AI_KEY: 'none', PASSWORD: 'correct horse battery', PULSE: '20'})];
for (let i = 0; i < 80; i++) { if (await fetch(U + '/health').then(r => r.ok, () => false)) break; await wait(100); }
const browser = await chromium.launch({executablePath: process.env.EXE, args: ['--no-sandbox', '--disable-dev-shm-usage']}), TYPES = {html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json', woff2: 'font/woff2', epub: 'application/epub+zip', png: 'image/png'};

export async function device({w = 393, h = 852, old, film} = {}) {
  const c = await browser.newContext({viewport: {width: w, height: h}, hasTouch: true, reducedMotion: film ? 'no-preference' : 'reduce', serviceWorkers: 'block', ...(film ? {recordVideo:{dir:film, size:{width:w,height:h}}} : {})}), p = await c.newPage(), asked = [], errs = []; p.setDefaultTimeout(7000);
  p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 4).join(' '))); p.on('request', r => { if (r.url().endsWith('/api/ai')) { const q = JSON.parse(r.postData()); if (q.task !== 'summary' && q.task !== 'illustrate') asked.push(q); } });
  // `summary` is left out: short notes on finished chapters were there before, and come by themselves.
  // The earlier app, from its own files, with today's server behind it.
  const pastOf = old => r => { const f = path.join(old, new URL(r.request().url()).pathname.replace(/\/$/, '/index.html')); return fs.existsSync(f) ? r.fulfill({body: fs.readFileSync(f), contentType: TYPES[f.split('.').pop()] || 'application/octet-stream'}) : r.continue(); }, past = old && pastOf(old); if (old) await c.route('**/*', past);
  assert.ok((await c.request.post(U + '/auth/password', {headers: {origin: U, 'x-gloss': '1'}, data: {password: 'correct horse battery'}})).ok());
  const d = {c, p, pastOf, asked, errs, tap: s => p.tap(s), ev: (f, a) => p.evaluate(f, a), text: () => p.textContent('#body') /* innerText leaves out what is still fading in */,
    load: async () => { await p.goto(U); await p.waitForFunction(() => window.S?.view && window.Who?.user); },
    calm: async () => { await p.evaluate(async () => { await sync.run(); await sync.run(); }); await p.waitForFunction(() => !sync.st.busy && !sync.waiting() && !sync.st.up && !Object.keys(sync.st.down).length && Object.values(BOOKS()).every(b => !b.away && b.file), null, {timeout: 25000}); },
    ready: async () => { await p.waitForFunction(() => !document.querySelector('#body .wait')); await wait(250); },
    sample: async n => { await p.evaluate(n => A.sample({dataset: {n}}), String(n)); await p.waitForFunction(() => S.view === 'reader' && S.pages > 0); await wait(200); await p.evaluate(() => S.kind && closeSheet()); return p.evaluate(() => S.book); },
    open: async id => { await p.evaluate(async id => { await A.open({dataset: {id}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet(); }, id); await wait(300); },
    // Opens lines by name, one level after the other.
    deep: async (...ids) => { for (const id of ids) { await p.waitForSelector(`[data-id="${id}"]`, {state: 'attached'}); await p.evaluate(id => { const e = document.querySelector(`[data-id="${id}"]`); if (e.getAttribute('aria-expanded') !== 'true') e.click(); }, id); } await wait(250); },
    contents: () => p.evaluate(() => open('toc', 'full')), update: async () => { await c.unroute('**/*', past); await d.load(); }};
  await d.load(); return d;
}
// What is on screen in the open sheet: not what is folded away.
export const seenNow = (d, at = '#body') => d.ev(at => { const w = document.createTreeWalker(document.querySelector(at), 4), o = []; while (w.nextNode()) if (w.currentNode.parentElement.checkVisibility()) o.push(w.currentNode.data.trim()); return o.filter(Boolean).join(' '); }, at);
export async function finish(e) { if (e) { for (const c of browser.contexts()) for (const p of c.pages()) console.log('at the failure:', (await p.evaluate(() => [S.view, S.kind, document.querySelector('#toast').textContent, document.querySelector('#body').innerText.slice(0, 300)].join(' | ')).catch(() => '')).replace(/\n/g, ' ')); }
  await browser.close(); kids.forEach(k => k.kill()); await wait(200); fs.rmSync(dir, {recursive: true, force: true}); if (e) throw e; }
