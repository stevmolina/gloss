// Book details: what a person adds to a book (state, shelves, their own title, author, cover) and how it gets to their other
// devices, past older versions of the app and of the server. Real browsers, real server, a stand-in AI.
// Usage: PW=.../playwright-core/index.mjs EXE=.../chrome node test/book.mjs [port]
// OLD=<dist folder of an earlier build, inside its own checkout> also runs that version of the app, and of the server.
// ONLY=server runs the rules of the server alone, which needs no browser.
import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
const port = +process.argv[2] || 8600, ONLY = process.env.ONLY || '', OLD = process.env.OLD && path.resolve(process.env.OLD), wait = ms => new Promise(r => setTimeout(r, ms)), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-book-'));
let passed = 0; const ok = n => { passed++; console.log('ok   ' + n); }, kids = new Set();
const run = (f, a, env, cwd) => { const k = spawn(process.execPath, [f, ...a], {cwd, env: {...process.env, ...env}, stdio: ['ignore', 'ignore', 'inherit']}); kids.add(k); return k; };
const stop = async k => { const gone = new Promise(r => k.once('exit', r)); k.kill(); await gone; kids.delete(k); };
async function server(p, data, cwd = process.cwd()) {
  const k = run('server.mjs', [], {PORT: p, DATA: data, PUBLIC_URL: `http://localhost:${p}`, AI_BASE: `http://localhost:${port + 1}`, AI_KEY: 'none', PASSWORD: 'correct horse battery'}, cwd);
  for (let i = 0; i < 80; i++) { if (await fetch(`http://localhost:${p}/health`).then(r => r.ok, () => false)) return k; await wait(100); } throw new Error('no server');
}
run('test/fake-ai.mjs', ['20', 'demo'], {PORT: port + 1});
// The earlier server with today's app in front of it, as when the app is updated first or the server is taken back.
function oldServer() {
  const from = path.dirname(OLD), to = path.join(tmp, 'oldserver'); fs.mkdirSync(to);
  for (const f of ['server.mjs', 'account.mjs', 'together.mjs', 'chatgpt.mjs', 'prompts.mjs', 'package.json']) if (fs.existsSync(path.join(from, f))) fs.copyFileSync(path.join(from, f), path.join(to, f));
  fs.cpSync('dist', path.join(to, 'dist'), {recursive: true}); fs.symlinkSync(path.resolve('node_modules'), path.join(to, 'node_modules')); return to;
}

// ---------- the rules of the server ----------
async function client(p) {
  const U = `http://localhost:${p}`, head = {origin: U, 'x-gloss': '1', 'content-type': 'application/json'};
  const r = await fetch(U + '/auth/password', {method: 'POST', headers: head, body: JSON.stringify({password: 'correct horse battery'})}); assert.ok(r.ok); const cookie = r.headers.get('set-cookie').split(';')[0];
  const c = {since: 0, me: async () => (await fetch(U + '/api/me', {headers: {cookie}})).json(), sync: async (changes = [], since = 0) => (await fetch(U + '/api/sync', {method: 'POST', headers: {...head, cookie}, body: JSON.stringify({since, now: Date.now(), changes})})).json()};
  return c;
}
const hex = n => crypto.createHash('sha256').update('book' + n).digest('hex').slice(0, 16), B = hex(1), SH = `${B}/in.${hex(2)}`;
const bk = (o = {}) => ({k: 'book', id: B, base: 0, t: Date.now(), add: 1, v: {t: 'Book', lens: [10], toc: []}, ...o}), m = (id, v, t, o = {}) => ({k: 'meta', id, base: 0, t, v, ...o});
const rows = async c => Object.fromEntries((await c.sync()).items.filter(i => i.k === 'meta').map(i => [i.id, i.v]));
async function rules() {
  const data = path.join(tmp, 'rules'), p = port + 2; let srv = await server(p, data), c = await client(p), now = Date.now();
  assert.deepEqual((await c.me()).kinds, ['meta']); ok('the server says it knows the new kind');
  let r = await c.sync([bk(), m(B + '/state', {v: 'want', at: 1}, now), m(B + '/title', {v: 'Mine', at: 1}, now), m(SH, {v: 'Soon', at: 1}, now)]); assert.equal(r.done.filter(d => d.rev).length, 4);
  r = await c.sync([m(B + '/nope', {v: 1}, now), m(B, {v: 1}, now), m(B + '/in.xyz', {v: 'x'}, now), m(B + '/cover', {type: 'image/jpeg', data: 'A'.repeat(4e5)}, now), m(B + '/state', 'done', now)]); assert.deepEqual(r.done.map(d => d.bad), [1, 1, 1, 1, 1]); ok('wrong names, wrong types and a huge cover are refused');
  r = await c.sync([m(B + '/title', {v: 'Older', at: 1}, now - 5000)]); assert.equal(r.done[0].lost.v.v, 'Mine');
  await wait(30); r = await c.sync([m(B + '/title', {v: 'Newer', at: 1}, Date.now())]); assert.ok(r.done[0].rev); assert.equal((await rows(c))[B + '/title'].v, 'Newer'); ok('the later change of one fact wins');
  r = await c.sync([m(SH, null, Date.now())]); assert.ok(r.done[0].rev);
  r = await c.sync([m(SH, {v: 'Soon', at: 1}, now - 9000)]); assert.equal(r.done[0].lost.v, null);
  await wait(5); r = await c.sync([m(SH, {v: 'Soon', at: 1}, Date.now())]); assert.ok(r.done[0].rev, 'put back on the shelf by someone who had not seen it come off'); ok('a shelf can be taken off and put back, and the newest wins');
  const rev = (await c.sync()).items.find(i => i.k === 'book').rev;
  await c.sync([bk({base: rev, v: null, add: undefined})]); assert.deepEqual(await rows(c), {}); r = await c.sync([m(B + '/state', {v: 'done', at: 1}, Date.now())]); assert.equal(r.done[0].gone, 1); ok('removing a book removes its facts, and none come back for it');
  await c.sync([bk({t: Date.now() + 1})]); assert.deepEqual(await rows(c), {}); ok('added again, it starts clean');
  if (OLD) {
    const old = oldServer(); await c.sync([m(B + '/title', {v: 'Kept by the old server', at: 1}, Date.now())]); await stop(srv); srv = await server(p, data, old); c = await client(p);
    assert.equal((await c.me()).kinds, undefined); r = await c.sync([m(B + '/state', {v: 'done', at: 1}, Date.now())]); assert.equal(r.done[0].bad, 1, 'this really is the earlier server');
    await c.sync([bk({base: (await c.sync()).items.find(i => i.k === 'book').rev, v: null, add: undefined})]); await stop(srv); srv = await server(p, data); c = await client(p);
    assert.equal(Object.keys(await rows(c)).length, 1, 'the earlier server left a row behind'); await c.sync([bk({t: Date.now() + 1})]); assert.deepEqual(await rows(c), {}); ok('a book removed by an earlier server and added again starts clean too');
  }
  await stop(srv);
}

// ---------- real devices ----------
const TYPES = {html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json', woff2: 'font/woff2', epub: 'application/epub+zip', png: 'image/png'};
let browser; const errors = [];
const pastOf = r => { const f = path.join(OLD, new URL(r.request().url()).pathname.replace(/\/$/, '/index.html')); return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({body: fs.readFileSync(f), contentType: TYPES[f.split('.').pop()] || 'application/octet-stream'}) : r.continue(); };
function page(p, U, old) {
  p.setDefaultTimeout(9000); p.on('pageerror', e => errors.push((old ? 'old: ' : '') + e.message));
  const d = {p, ev: (f, a) => p.evaluate(f, a), load: async () => { await p.goto(U); await p.waitForFunction(() => window.S?.view && window.Who?.user && !window.sync.st.busy); },
    calm: async () => { await p.evaluate(async () => { await sync.run(); await sync.run(); }); await p.waitForFunction(() => !sync.st.busy && !sync.waiting() && !sync.st.up && !Object.keys(sync.st.down).length && Object.values(BOOKS()).every(b => !b.away && b.file), null, {timeout: 25000}); },
    sample: async n => { await p.evaluate(n => A.sample({dataset: {n}}), String(n)); await p.waitForFunction(() => S.view === 'reader' && S.pages > 0); await wait(150); await p.evaluate(() => { if (S.kind) closeSheet(); }); const id = await p.evaluate(() => S.book); await p.evaluate(() => A.leave()); await p.waitForFunction(() => S.view === 'lib'); return id; },
    // What this device shows for a book, and what it has saved as the book itself.
    see: id => p.evaluate(async id => { const b = BOOKS()[id]; if (!b) return null; const get = f => window.meta?.get(id + '/' + f)?.v; const saved = await dbx.get('books', id); return {t: b.t, a: b.a, own: !!b.own, state: get('state'), shelves: window.meta?.onShelves(id), saved: saved.t, savedAuthor: saved.a, orig: 'orig' in saved}; }, id),
    set: (id, f, v) => p.evaluate(async ([id, f, v]) => { await sync.setMeta(f.startsWith('in:') ? await meta.shelfId(id, f.slice(3)) : id + '/' + f, v); }, [id, f, v]),
    facts: id => p.evaluate(async id => (await dbx.under('kv', 'meta:' + id)).length, id),
    offline: () => p.route('**/api/sync', r => r.abort()), online: () => p.unroute('**/api/sync'),
    removeAll: async id => { await p.evaluate(async id => { await sync.remove(id, true); view('lib'); }, id); }};
  return d;
}
async function device(U, {old} = {}) {
  const c = await browser.newContext({viewport: {width: 393, height: 852}, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block'});
  if (old) await c.route('**/*', pastOf);
  assert.ok((await c.request.post(U + '/auth/password', {headers: {origin: U, 'x-gloss': '1'}, data: {password: 'correct horse battery'}})).ok());
  const d = page(await c.newPage(), U, old); d.c = c;
  d.update = async () => { await c.unroute('**/*', pastOf); await d.load(); }; d.downgrade = async () => { await c.route('**/*', pastOf); await d.load(); };
  await d.load(); return d;
}
const cover = d => d.ev(async () => { const c = document.createElement('canvas'); c.width = 300; c.height = 400; const x = c.getContext('2d'); x.fillStyle = '#c33'; x.fillRect(0, 0, 300, 400); return {type: 'image/jpeg', data: c.toDataURL('image/jpeg').split(',')[1], ar: .75}; });

// The screens, on a device with no account.
async function screens(U) {
  const c = await browser.newContext({viewport: {width: 393, height: 852}, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block'}), d = page(await c.newPage(), U), p = d.p;
  await p.goto(U); await p.click('[data-a=nome]'); const id = await d.sample(0), sheet = () => d.ev(() => S.kind), text = () => p.textContent('#body'), pressed = () => p.textContent('.states [aria-pressed=true]'), shut = () => d.ev(() => closeSheet());
  const size = s => p.locator(s).first().boundingBox();
  let box = await size('#lib .hd'); assert.ok(box.width >= 44 && box.height >= 44); assert.match(await p.getAttribute('#lib .hd', 'aria-label'), /Details of The Time Machine/);
  await p.tap('#lib .hd'); assert.equal(await sheet(), 'book'); assert.match(await text(), /Remove from this device/); assert.equal(await pressed(), 'Not started'); await shut(); ok('the ⋯ on the book in front opens its details');
  await wait(450); await p.tap('#lib .hero'); await p.waitForFunction(() => S.view === 'reader'); await d.ev(() => { if (S.kind) closeSheet(); A.leave(); }); await p.waitForFunction(() => S.view === 'lib');
  const touch = await c.newCDPSession(p), press = async (s, ms) => { const b = await size(s), at = [{x: b.x + b.width / 2, y: b.y + b.height / 3}]; await touch.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: at}); await wait(ms); await touch.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []}); await wait(300); };
  await press('#lib .hero', 700); assert.deepEqual([await sheet(), await d.ev(() => S.view)], ['book', 'lib']); ok('tapping the book in front still opens it, and a long press shows its details');
  await p.tap('.states [data-v=want]'); assert.equal(await pressed(), 'Want to read'); assert.match(await p.textContent('#lib'), /Want to read/); await p.tap('.states [data-v=done]'); assert.match(await p.textContent('#lib'), /Finished/); await p.tap('.states [data-v=new]');
  assert.equal(await p.locator('.bkd').evaluate(e => getComputedStyle(e).webkitLineClamp), '3'); ok('the state is chosen with one tap, and the library says it');
  await p.tap('[data-p=shelves]'); await p.fill('.bkadd input', '  Read   soon '); await p.tap('.bkadd .quiet'); await p.waitForSelector('.bks[aria-pressed=true]'); await p.fill('.bkadd input', 'read SOON'); await p.tap('.bkadd .quiet'); await wait(200); assert.equal(await p.locator('.bks').count(), 1);
  await p.tap('.bks'); await p.waitForFunction(() => !meta.shelves().length); await p.fill('.bkadd input', '<b>Trips</b>'); await p.tap('.bkadd .quiet'); await p.waitForSelector('.bks'); assert.equal(await p.textContent('.bks b'), '<b>Trips</b>'); await p.tap('.back'); assert.match(await p.textContent('[data-p=shelves]'), /<b>Trips<\/b>/); ok('shelves are made, taken off and listed, and one name is one shelf');
  await p.tap('[data-p=edit]'); assert.equal(await p.locator('[data-a=bkorig]').count(), 0); await p.fill('[name=t]', 'My own title'); await p.fill('[name=a]', ''); await p.setInputFiles('[data-c=bkcover]', 'web/icons/icon-512.png'); await p.waitForSelector('.bkc img'); assert.equal(await p.inputValue('[name=t]'), 'My own title', 'choosing a cover keeps what was typed');
  assert.ok(await d.ev(id => meta.get(id + '/cover').data.length * .75 <= 200 * 1024, id)); await p.tap('.bke .btn'); await p.waitForSelector('.states'); let s = await d.see(id); assert.deepEqual([s.t, s.a, s.own, s.saved, s.savedAuthor, s.orig], ['My own title', '', true, 'The Time Machine', 'H. G. Wells', false]);
  await p.reload(); await p.waitForFunction(() => window.S?.view && document.querySelector('#lib .hero img')); assert.equal((await d.see(id)).t, 'My own title'); ok('title, author and cover can be the person’s own, and stay after a restart');
  await p.tap('#lib .hd'); await p.tap('[data-p=edit]'); await p.tap('[data-a=bkorig]'); await p.waitForFunction(() => !document.querySelector('.bkc img')); s = await d.see(id); assert.deepEqual([s.t, s.a, s.own], ['The Time Machine', 'H. G. Wells', false]); assert.equal(await p.inputValue('[name=t]'), 'The Time Machine'); await shut();
  await p.tap('#lib .hd'); await p.tap('[data-p=edit]'); await p.setInputFiles('[data-c=bkcover]', 'package.json'); await p.waitForFunction(() => /didn’t open/.test(document.querySelector('#toast').textContent)); assert.equal(await d.ev(id => meta.get(id + '/cover'), id), undefined); await shut(); ok('“Use the original” brings back the book’s own, and a file that is no picture changes nothing');
  await p.tap('#lib .hd'); await p.tap('[data-a=rm]'); await p.tap('[data-a=rm]'); await p.waitForFunction(() => !Object.keys(BOOKS()).length); assert.equal(await d.facts(id), 0); ok('removing a book clears what was added to it, without an account too');
  await c.close();
}

// Books that are only on the shelf: enough to fill a library.
const fill = (d, titles) => d.ev(async titles => { const one = Object.values(await dbx.all('books'))[0]; for (const [i, [t, a]] of titles.entries()) await dbx.put('books', 'f'.repeat(15) + i.toString(16), {id: 'f'.repeat(15) + i.toString(16), t, a, lang: 'en', added: 1000 + i, lens: one.lens, toc: [], start: 0}); }, titles);
const TITLES = [['Émile', 'Rousseau'], ['Walden', 'Thoreau'], ['Dracula', 'Bram Stoker'], ['Emma', 'Jane Austen'], ['Persuasion', 'Jane Austen'], ['Ulysses', 'James Joyce'], ['Candide', 'Voltaire']];
async function library(U) {
  for (const [w, h] of [[393, 852], [1180, 820]]) {
    const c = await browser.newContext({viewport: {width: w, height: h}, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block'}), d = page(await c.newPage(), U), p = d.p, load = async () => { await p.reload(); await p.waitForFunction(() => window.S?.view && document.querySelector('#lib [data-a=book]')); };
    await p.goto(U); await p.click('[data-a=nome]'); const time = await d.sample(0); await fill(d, TITLES); await load();
    const seen = () => d.ev(() => [...document.querySelectorAll('#lib :is(.grid,.names,.rows,.shelf) [data-a=book]:not([hidden])')].map(t => BOOKS()[t.dataset.id].t));
    assert.equal(await p.locator('.find').count(), 0, 'eight books: nothing new'); assert.equal((await seen()).length, 7);
    await d.sample(1); await d.ev(() => view('lib')); assert.equal(await p.locator('.find').count(), 1); assert.equal((await seen()).length, 8, 'the one in front is not listed twice');
    const q = p.locator('.findq'); await q.click(); await q.pressSequentially('emi'); assert.deepEqual(await seen(), ['Émile']); await q.fill('austen emma'); assert.deepEqual(await seen(), ['Emma']); await q.fill('time'); assert.deepEqual(await seen(), ['The Time Machine']);
    await d.ev(() => { window.kept = document.querySelector('.findq'); }); await d.set(time, 'state', {v: 'want'}); await wait(150); assert.ok(await d.ev(() => document.activeElement === window.kept), 'a change from elsewhere does not take the field away'); await q.fill('zzz'); assert.deepEqual(await seen(), []); assert.ok(await p.locator('.findnone').isVisible()); await q.fill(''); await q.blur();
    await p.click('[data-a=sorting]'); await p.click('[data-k=sort][data-v=title]'); let l = await seen(); assert.equal(l.length, 9); assert.deepEqual(l, [...l].sort((a, b) => a.localeCompare(b))); await p.click('[data-k=sort][data-v=author]'); l = await seen(); assert.ok(l.indexOf('Emma') < l.indexOf('Ulysses') && l.indexOf('Ulysses') < l.indexOf('Émile'));
    await p.click('[data-k=show][data-v=want]'); assert.deepEqual(await seen(), ['The Time Machine']); await p.click('[data-k=show][data-v=done]'); assert.deepEqual(await seen(), []); await p.click('[data-k=show][data-v=all]'); await p.click('#body [data-a=close]');
    await d.set(time, 'in:Long', {v: 'Long'}); await p.click('[data-a=sorting]'); await p.click('[data-k=shelf][data-v=Long]'); assert.deepEqual(await seen(), ['The Time Machine']); await p.click('#body [data-a=close]'); assert.equal(await p.textContent('#lib h2:not([hidden])').catch(() => 'Long'), 'Long');
    await load(); assert.deepEqual(await seen(), ['The Time Machine'], 'remembered on this device'); await d.set(time, 'in:Long', null); await wait(150); assert.equal((await seen()).length, 9, 'a shelf that is gone filters nothing');
    const box = await p.locator('[data-a=sorting]').boundingBox(); assert.ok(box.height >= 44);
    await c.close();
  }
  ok('with more than eight books: search, sort and filter, on phone and iPad');
  const c = await browser.newContext({viewport: {width: 393, height: 852}, reducedMotion: 'reduce', serviceWorkers: 'block'}), d = page(await c.newPage(), U), p = d.p;
  await p.goto(U); await p.click('[data-a=nome]'); const id = await d.sample(0); assert.equal(await p.locator('.find').count(), 0); await d.set(id, 'in:One', {v: 'One'}); await wait(150); assert.equal(await p.locator('.find').count(), 1); assert.equal(await p.locator('#lib h2:not([hidden])').count(), 0, 'no empty heading'); ok('a shelf brings the row even to a small library');
  await c.close();
}

async function devices() {
  const {chromium} = (x => x.default ?? x)(await import(process.env.PW || 'playwright-core'));
  browser = await chromium.launch({executablePath: process.env.EXE, args: ['--no-sandbox', '--disable-dev-shm-usage']});
  const P = port + 3, U = `http://localhost:${P}`, data = path.join(tmp, 'main'); let srv = await server(P, data);
  await screens(U);
  await library(U);
  const a = await device(U), id = await a.sample(0); await a.calm(); const b = await device(U); await b.calm(); await a.calm();

  // Two devices, both offline.
  await a.offline(); await b.offline();
  await a.set(id, 'state', {v: 'want'}); await a.set(id, 'title', {v: 'Title from A'}); await wait(20);
  await b.set(id, 'author', {v: 'Author from B'}); await b.set(id, 'in:Read soon', {v: 'Read soon'}); await b.set(id, 'title', {v: 'Title from B'});
  await b.online(); await b.calm(); await a.online(); await a.calm(); await b.calm();
  const both = {t: 'Title from B', a: 'Author from B', own: false, state: 'want', shelves: ['Read soon'], saved: 'The Time Machine', savedAuthor: 'H. G. Wells', orig: false};
  assert.deepEqual(await a.see(id), both); assert.deepEqual(await b.see(id), both); ok('two offline devices: different facts both arrive, and the later one of the same fact wins');
  await b.load(); assert.deepEqual(await b.see(id), both); ok('after a restart the person’s words are on screen, and the book itself is saved as it came');
  await a.set(id, 'in:Read soon', null); await a.calm(); await b.calm(); assert.deepEqual((await b.see(id)).shelves, []);
  await b.set(id, 'in:Read soon', {v: 'Read soon'}); await b.set(id, 'cover', await cover(b)); await b.set(id, 'title', null); await b.calm(); await a.calm();
  let s = await a.see(id); assert.deepEqual([s.shelves, s.own, s.t, s.saved], [['Read soon'], true, 'The Time Machine', 'The Time Machine']);
  assert.ok(await a.ev(id => BOOKS()[id].cover instanceof Blob && !!document.querySelector('#lib .hero img'), id)); ok('a shelf taken off and put back, a new cover and the original title reach the other device');

  // Turning a page ends "Want to read".
  await a.ev(async id => { await A.open({dataset: {id}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet(); }, id); await wait(200);
  assert.equal((await a.see(id)).state, 'want', 'opening is not reading'); await a.ev(() => next(1)); await wait(400); assert.equal((await a.see(id)).state, 'read'); await a.ev(() => A.leave()); await a.calm(); await b.calm(); assert.equal((await b.see(id)).state, 'read'); ok('a turned page ends “Want to read”, on every device');

  // Removing and adding again.
  await a.removeAll(id); await a.calm(); await b.calm(); assert.equal(await b.see(id), null); assert.equal(await a.facts(id), 0); assert.equal(await b.facts(id), 0);
  await b.sample(0); await b.calm(); await a.calm(); s = await a.see(id); assert.deepEqual([s.t, s.a, s.own, s.state, s.shelves], ['The Time Machine', 'H. G. Wells', false, undefined, []]); ok('removing a book clears its facts everywhere, and adding it again starts clean');

  // Nothing that arrives is trusted.
  await a.p.route('**/api/sync', async r => { const x = await r.fetch(), j = await x.json(); const evil = (f, v, n) => ({k: 'meta', id: f.includes('/') ? f : id + '/' + f, rev: 9e6 + n, t: 1, v});
    j.items = [evil('title', {v: '<img id="evil" src=x onerror="window.pwned=1">'}, 1), evil('author', {v: {toString: 'x'}}, 2), evil('state', {v: 'gone'}, 3), evil('cover', {type: 'image/jpeg', data: 'A'.repeat(3e5)}, 4), evil('cover', {type: 'text/html', data: 'AAAA'}, 5), evil('"><b>', {v: 'x'}, 6), evil(id + '/in.0000000000000000', {v: 7}, 7), {k: 'meta', id: 'ffffffffffffffff/title', rev: 9e6 + 8, t: 1, v: {v: 'no such book'}}];
    await r.fulfill({response: x, json: j}); });
  await a.ev(async () => { await sync.run(); view('lib'); }); await wait(200); s = await a.see(id);
  assert.match(s.t, /^<img id="evil"/); assert.deepEqual([s.a, s.own, s.state, s.shelves], ['H. G. Wells', false, undefined, []]); assert.equal(await a.ev(() => !!document.querySelector('#evil') || !!window.pwned), false); assert.equal(await a.facts(id), 1); await a.online(); ok('a script in a title stays text, and wrong types and a huge cover are not taken');
  await a.set(id, 'title', null); await a.calm(); await b.calm();

  if (OLD) await older(U, a, b, id);
  srv = await restored(P, data, srv, a, b, id);
  await stop(srv);
  if (OLD) await oldServerDevices();
  assert.deepEqual(errors, []); ok('no script errors, in the new app or the old one');
}

async function older(U, a, b, id) {
  // An earlier version on another device, in between.
  const o = await device(U, {old: true}); assert.equal(await o.ev(() => 'meta' in window), false, 'this really is the earlier app'); await o.calm();
  await a.set(id, 'title', {v: 'Edited'}); await a.set(id, 'in:Shared', {v: 'Shared'}); await a.calm();
  const before = await o.ev(async () => (await dbx.get('kv', 'acct')).cursor); await o.calm(); await o.load(); await o.calm();
  assert.ok(await o.ev(async () => (await dbx.get('kv', 'acct')).cursor) > before, 'the earlier app moved past the new rows'); assert.equal((await o.see(id)).t, 'The Time Machine');
  await o.ev(async id => { await A.open({dataset: {id}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet(); next(1); await new Promise(r => setTimeout(r, 400)); A.leave(); }, id); await o.calm(); await a.calm(); assert.equal((await a.see(id)).t, 'Edited');
  await o.update(); await o.calm(); let s = await o.see(id); assert.deepEqual([s.t, s.shelves, s.saved], ['Edited', ['Shared'], 'The Time Machine']); ok('an earlier app keeps working beside the new rows, and has them all after its update');
  // The app goes back a version with changes still to send.
  await o.offline(); await o.set(id, 'author', {v: 'Sent late'}); await o.online(); await o.p.route('**/api/sync', r => r.abort()); await o.offline(); await o.c.route('**/*', pastOf); await o.online(); await o.load(); await o.calm();
  assert.equal(await o.ev(() => 'meta' in window), false); await a.calm(); assert.equal((await a.see(id)).a, 'H. G. Wells'); await o.update(); await o.calm(); await a.calm(); assert.equal((await a.see(id)).a, 'Sent late'); ok('a change still to send outlives a step back to the earlier app, and goes after the next update');
  await o.c.close();

  // Both versions open at once, with one database between them.
  const c = await device(U); await c.calm(); const e = await c.c.newPage(); await e.route('**/*', pastOf); const old = page(e, U, true); await old.load();
  await c.offline(); await c.set(id, 'state', {v: 'done'}); await c.set(id, 'title', {v: 'Two tabs'}); await c.set(id, 'in:Shared', null); await wait(200);
  await old.ev(async () => { await sync.run(); }); await old.ev(async id => { await A.open({dataset: {id}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet(); next(1); await new Promise(r => setTimeout(r, 400)); A.leave(); await sync.run(); }, id); await old.load(); await old.calm();
  await a.calm(); assert.equal((await a.see(id)).t, 'Edited', 'not sent yet'); await c.online(); await c.load(); await c.calm(); await a.calm(); await b.calm();
  for (const d of [a, b, c]) { s = await d.see(id); assert.deepEqual([s.t, s.state, s.shelves, s.saved, s.orig], ['Two tabs', 'done', [], 'The Time Machine', false]); } ok('an older tab next to a new one loses none of its changes, not even ones that were not sent');
  await c.c.close();
}

// The server comes back from an older copy.
async function restored(P, data, srv, a, b, id) {
  await stop(srv); fs.cpSync(data, data + '-copy', {recursive: true}); srv = await server(P, data);
  await a.set(id, 'title', {v: 'After the copy'}); await a.set(id, 'in:Later', {v: 'Later'}); await a.calm(); await b.calm();
  await stop(srv); fs.rmSync(data, {recursive: true}); fs.cpSync(data + '-copy', data, {recursive: true}); srv = await server(P, data);
  await a.calm(); await b.calm(); const n = await device(`http://localhost:${P}`); await n.calm(); let s = await n.see(id); assert.equal(s.t, 'After the copy'); assert.ok(s.shelves.includes('Later')); ok('after the server comes back from an older copy, the facts are sent again');
  await n.c.close();
  if (OLD) {
    // The same, but an older tab is the one that finds out.
    await stop(srv); fs.rmSync(data + '-copy', {recursive: true}); fs.cpSync(data, data + '-copy', {recursive: true}); srv = await server(P, data);
    await a.set(id, 'author', {v: 'Only here'}); await a.calm();
    const e = await a.c.newPage(); await e.route('**/*', pastOf); const old = page(e, `http://localhost:${P}`, true); await old.load(); await old.calm(); await a.p.goto('about:blank');
    await stop(srv); fs.rmSync(data, {recursive: true}); fs.cpSync(data + '-copy', data, {recursive: true}); srv = await server(P, data);
    await old.calm(); await e.close(); await a.load(); await a.calm(); const m = await device(`http://localhost:${P}`); await m.calm(); assert.equal((await m.see(id)).a, 'Only here'); ok('and also when an older tab is the one that finds out');
    await m.c.close();
  }
  return srv;
}

// Today's app, the earlier server.
async function oldServerDevices() {
  const P = port + 4, U = `http://localhost:${P}`, data = path.join(tmp, 'late'), old = path.join(tmp, 'oldserver'); if (!fs.existsSync(old)) oldServer();
  let srv = await server(P, data, old); const a = await device(U), id = await a.sample(1); await a.calm();
  await a.set(id, 'title', {v: 'Waiting'}); await a.set(id, 'state', {v: 'want'}); await a.set(id, 'in:Soon', {v: 'Soon'}); await a.calm(); await a.ev(() => view('lib'));
  assert.equal(await a.ev(() => sync.st.err), ''); await a.p.waitForFunction(() => document.querySelector('.mee')?.getAttribute('aria-label') === 'Profile, Synced');
  assert.equal((await a.ev(async () => (await dbx.under('kv', 'qm:')).length)), 3); assert.equal((await a.see(id)).t, 'Waiting'); ok('with an earlier server the changes wait on the device, and sync says Synced');
  await a.load(); await a.calm(); assert.equal((await a.see(id)).t, 'Waiting');
  await stop(srv); srv = await server(P, data); await a.load(); await a.calm(); assert.equal((await a.ev(async () => (await dbx.under('kv', 'qm:')).length)), 0);
  const b = await device(U); await b.calm(); const s = await b.see(id); assert.deepEqual([s.t, s.state, s.shelves], ['Waiting', 'want', ['Soon']]); ok('once the server is updated they arrive');
  await stop(srv); await a.c.close(); await b.c.close();
}

try {
  await rules();
  if (ONLY !== 'server') await devices();
  console.log(`book ${passed} passed${OLD ? '' : ' (OLD not set: nothing ran against an earlier version)'}`);
} catch (e) {
  for (const c of browser?.contexts() || []) for (const p of c.pages()) console.log('at the failure:', await p.evaluate(() => [S.view, S.kind, sync.st.err, sync.waiting(), document.querySelector('#toast').textContent].join(' | ')).catch(() => ''));
  console.log(errors); throw e;
} finally { await browser?.close(); kids.forEach(k => k.kill()); await wait(200); fs.rmSync(tmp, {recursive: true, force: true}); }
