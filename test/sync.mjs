// Two or three devices and one server, in real browsers with real books. Google and the AI are small stand-ins.
// Usage: PW=.../playwright-core/index.js EXE=.../chrome node test/sync.mjs [group …]   Groups run side by side, each with a server of its own: read, clash, first, files, other, web
import {spawn} from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const {chromium} = (m => m.default ?? m)(await import(process.env.PW || 'playwright-core')), exe = process.env.EXE, wait = ms => new Promise(r => setTimeout(r, ms)), want = process.argv.slice(2), all = [];
const browser = await chromium.launch({executablePath: exe, args: ['--no-sandbox', '--disable-dev-shm-usage']});

async function world(name, i, env = {}) {
  const port = +(process.env.AT || 8200) + i * 10, U = `http://localhost:${port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-sync-')), kids = [], out = [], ok = (n, c, x = '') => { const l = `${c ? 'ok   ' : 'FAIL '}${name}: ${n}${c || x === '' ? '' : ' ' + JSON.stringify(x)}`; console.log(l); out.push(l); };
  const node = (f, a = [], e = {}) => { const k = spawn(process.execPath, [f, ...a], {env: {...process.env, ...e}, stdio: ['ignore', 'ignore', 'inherit']}); kids.push(k); return k; }; node('test/fake-google.mjs', [port + 1]); node('test/fake-ai.mjs', ['20'], {PORT: port + 2}); let srv; const up = async (more = {}) => { srv = node('server.mjs', [], {PORT: port, DATA: dir, PUBLIC_URL: U, AI_BASE: `http://localhost:${port + 2}`, AI_KEY: 'none', GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret', TEST_GOOGLE: `http://localhost:${port + 1}`, OWNERS: 'home@example.com, work@example.com', PASSWORD: 'correct horse battery', ...env, ...more}); for (let k = 0; k < 80; k++) { try { if ((await fetch(U + '/api/me')).ok) return; } catch {} await wait(100); } throw new Error('no server'); }; await up();
  const down = () => new Promise(r => { srv.once('exit', r); srv.kill(); }), as = o => fetch(`http://localhost:${port + 1}/as`, {method: 'POST', body: JSON.stringify({sub: o.email, name: 'Test Reader', email_verified: true, ...o})}), devs = [];
  async function device(label, w = 393, h = 852) {
    const c = await browser.newContext({viewport: {width: w, height: h}, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block', ...(process.env.FILM && label === 'arrival' ? {recordVideo:{dir:process.env.FILM, size:{width:w,height:h}}} : {})}), d = {label, c, errs: []}; devs.push(d); const page = async () => { const p = d.p = await c.newPage(); p.on('pageerror', e => d.errs.push(e.message)); await p.goto(U); await p.waitForFunction(() => window.S?.view && window.sync?.st.info, null, {timeout: 15000}); return p; }; await page();
    if (name !== 'welcome') await d.p.click('[data-a=nome]');
    return Object.assign(d, {page, ev: (f, a) => d.p.evaluate(f, a), until: (f, a, t = 15000) => d.p.waitForFunction(f, a, {timeout: t}).then(() => true, () => false),
      async google(email = 'home@example.com') { await as({email}); await d.p.evaluate(() => A.me()); await d.p.click('#me .goog'); await d.p.waitForFunction(() => window.S?.view && window.Who?.user, null, {timeout: 15000}); await d.ev(() => S.kind && closeSheet()); },
      async sample(n) { await d.ev(n => A.sample({dataset: {n}}), String(n)); await d.p.waitForFunction(() => S.view === 'reader' && S.pages > 0, null, {timeout: 20000}); await wait(200); await d.ev(() => S.kind && closeSheet()); return d.ev(() => S.book); },
      // A round now, and nothing left to send, upload or fetch.
      async calm() { await d.ev(async () => { await sync.run(); await sync.run(); }); await d.p.waitForFunction(() => !sync.st.busy && !sync.waiting() && !sync.st.up && !Object.keys(sync.st.down).length && (!Who.user || Object.values(BOOKS()).every(b => b.off || (b.away ? !b.file : b.file))), null, {timeout: 25000}); },
      open: id => d.ev(async id => { await A.open({dataset: {id}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet(); }, id), turn: k => d.ev(async k => { for (let i = 0; i < k; i++) { next(1); await new Promise(r => setTimeout(r, 40)); } }, k), place: id => d.ev(id => { const b = BOOKS()[id]; return b?.pos && {s: b.pos.s, o: b.pos.o}; }, id), lib: () => d.ev(() => { if (S.kind) closeSheet(); if (S.view === 'reader') A.leave(); else view('lib'); }), offline: v => c.setOffline(v)});
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), end = async () => { for (const d of devs) { ok(`no script errors on ${d.label}`, !d.errs.length, d.errs); await d.c.close(); } kids.forEach(k => k.kill()); await wait(200); fs.rmSync(dir, {recursive: true, force: true}); all.push(...out); };
  return {U, port, dir, ok, up, down, as, device, same, end};
}

const T = {
  // A book, its place, a bookmark, highlights, notes, answers and settings go from the phone to the iPad and back.
  async read(w) { const {ok, same} = w, a = await w.device('phone'), b = await w.device('iPad', 1180, 820); await a.google(); await b.google('work@example.com');
    const id = await a.sample(0); await a.ev(() => goSec(3)); await a.turn(3); await a.ev(() => A.mark()); await a.ev(async () => { const s = sents().find(s => s.a >= S.anchor && s.z - s.a > 40); light(s.a, s.z); open('pass', 'compact'); await A.lens({dataset: {k: 'highlight'}}); await A.lens({dataset: {k: 'explain'}}); }); await a.until(() => S.t?.ex?.done); await a.ev(() => A.keepans()); await a.ev(() => closeSheet()); await a.calm();
    await b.calm(); ok('a book added on the phone arrives on the iPad', await b.ev(id => !!BOOKS()[id] && !BOOKS()[id].away, id)); await b.open(id); ok('it opens there at the same place', same(await a.place(id), await b.place(id)) && await b.ev(() => S.view === 'reader' && S.s === 3 && text().length > 500), [await a.place(id), await b.place(id)]);
    await a.ev(async id => {
      const key = id + '/review/example';
      const card = {q:'Which one?', options:['One','Two'], answer:0, why:'First', quote:'First passage', s:0, due:2, last:1, gap:1};
      await dbx.many([['ans',key,card], ...sync.row('ans',key)]);
    },id);
    await a.calm(); await b.calm();
    ok('the review arrived on the iPad', await b.ev(async id => (await dbx.get('ans',id + '/review/example'))?.q === 'Which one?',id));
    ok('the text is exactly the same', await a.ev(async id => JSON.stringify(await dbx.secsOf(id, 99)), id) === await b.ev(async id => JSON.stringify(await dbx.secsOf(id, 99)), id)); ok('the bookmark is there', await b.ev(id => BOOKS()[id].marks?.length, id) === 1); const k = await b.ev(() => kept()); ok('the highlight and its note are there', k.length === 1 && await b.ev(async () => (await dbx.under('kv', 'n:')).some(([, x]) => x.v?.y === 'ask' && x.v.on === kept()[0].id && x.v.txt.length > 5)), k); ok('the answer is there without asking again', await b.ev(async () => { const k = kept()[0]; light(k.a, k.z); S.lens = null; open('pass', 'half'); await new Promise(r => setTimeout(r, 300)); const t = document.querySelector('#out').textContent; closeSheet(); return t.length > 40; }));
    await b.turn(2); await b.ev(async () => { const k = kept()[0]; k.note = 'Written on the iPad'; await A.v({dataset: {v: 'kept'}}); await new Promise(r => setTimeout(r, 100)); A.cedit({dataset: {n: 'note'}}); const t = document.querySelector('[data-c=note]'); t.value = 'Written on the iPad'; t.dispatchEvent(new Event('input', {bubbles: true})); }); await b.calm();
    const far = await b.place(id); await a.calm(); ok('the phone is told about the newer place and its page stays', await a.ev(() => /other device is at/.test(document.querySelector('#toast').textContent) && !!S.far) && same(await a.place(id), far)); await a.ev(() => A.far()); await wait(400); ok('one tap goes there', await a.ev(p => S.s === p.s && pageOf(p.o) === S.page, far)); await a.calm(); ok('going there does not move the iPad', same(await b.place(id), far)); ok('the edited note comes back', await a.ev(() => kept()[0].note) === 'Written on the iPad');
    await a.ev(() => { A.setlook({dataset: {k: 'slate'}}); A.theme.call; S.kind = null; }); await a.ev(() => { open('type', 'half'); A.set({dataset: {k: 'lh', n: '2'}}); A.size({dataset: {n: '1'}}); closeSheet(); }); await a.calm(); const fs0 = await b.ev(() => S.fs); await b.calm(); ok('the look and line spacing follow, text size stays with the device', await b.ev(() => S.look === 'slate' && dev.dataset.look === 'slate' && S.lh === 2) && await b.ev(() => S.fs) === fs0);
    await a.ev(() => A.mark()); await a.ev(async () => { const x = {dataset: {id: kept()[0].id}}; await A.rmitem(x); await A.rmitem(x); }); await a.calm(); await b.calm(); ok('removing a note reaches the iPad', await b.ev(() => kept().length) === 0);
    await b.lib(); await a.lib(); await a.ev(async id => { open('book', 'half', id); const b = document.querySelector('[data-all]'); await A.rm(b); await A.rm(b); }, id); await a.calm(); await b.calm(); ok('removing from all devices reaches the iPad', await b.ev(id => !BOOKS()[id], id) && await b.ev(async id => !(await dbx.secsOf(id, 9)).length, id)); ok('and the server keeps no file', !fs.readdirSync(path.join(w.dir, 'books')).length);
    await b.sample(0); await b.calm(); await a.calm(); ok('the same book can be added again', await a.ev(id => !!BOOKS()[id], id)); },
  // Both offline and both changed.
  async clash(w) { const {ok, same} = w, a = await w.device('phone'), b = await w.device('iPad', 820, 1180); await a.google(); const id = await a.sample(0), id2 = await a.ev(async () => { const r = await (await fetch('/samples/meditations.epub')).arrayBuffer(); await addFiles([{name: 'm.epub', arrayBuffer: async () => r}], {art: 'med', t: 'Meditations', a: 'Marcus Aurelius', d: ''}); await new Promise(r => setTimeout(r, 300)); return Object.values(BOOKS()).find(b => b.art === 'med').id; }); await a.calm(); await b.google(); await b.calm(); await a.open(id); await b.open(id);
    await a.offline(true); await b.offline(true); await a.ev(() => goSec(2)); await a.turn(1); const keepOne = (d, n) => d.ev(async n => { const s = sents().filter(s => s.z - s.a > 40)[n]; light(s.a, s.z); open('pass', 'compact'); await A.lens({dataset: {k: 'highlight'}}); closeSheet(); }, n); await keepOne(a, 1); await wait(30); await b.ev(() => goSec(4)); await b.turn(2); await keepOne(b, 2); ok('both keep working offline', await a.ev(() => S.pages > 1) && await b.ev(() => S.pages > 1)); await wait(400); ok('changes wait on the device', await a.ev(() => sync.waiting()) >= 2);
    await b.p.close(); await b.offline(false); await b.page(); await b.calm(); const newer = await b.place(id); await a.offline(false); await a.calm(); await b.calm(); ok('the newest place wins on both, also when the older one is sent last', same(await a.place(id), newer) && same(await b.place(id), newer) && newer.s === 4, [await a.place(id), await b.place(id)]); ok('both highlights are kept', await a.ev(() => kept().length) === 2 && await b.ev(() => kept().length) === 2);
    // An old device that was away for long does not bring anything back.
    const c = await w.device('old phone'); await c.google(); await c.calm(); await c.open(id); await c.offline(true); await c.ev(async () => { const k = kept()[0]; k.note = 'old'; view('kept'); open('item', 'half', k.id); A.cedit({dataset: {n: 'note'}}); const t = document.querySelector('[data-c=note]'); t.value = 'old thought'; t.dispatchEvent(new Event('input', {bubbles: true})); closeSheet(); }); await c.open(id); await c.turn(1); const kid = await c.ev(() => kept()[0].id); await wait(50);
    await a.ev(async i => { await A.rmitem({dataset: {id: i}}); }, kid); await a.lib(); await a.ev(async i => { await sync.remove(i, true); view('lib'); }, id); await a.calm(); await b.calm(); await c.offline(false); await c.calm(); await a.calm(); ok('a deleted note does not come back from an old device', await a.ev(i => !kept().some(k => k.id === i), kid) && await c.ev(i => !kept().some(k => k.id === i), kid)); ok('a deleted book does not come back from an old device', await a.ev(i => !BOOKS()[i], id) && await c.ev(i => !BOOKS()[i], id)); ok('the open book closes when it was removed elsewhere', await c.ev(() => S.view === 'lib')); ok('the other book stays', await c.ev(i => !!BOOKS()[i], id2));
    // Opening a book, turning the screen and larger letters are not a new place.
    await a.open(id2); await a.ev(() => goSec(2)); await a.turn(2); await a.calm(); const p = await a.place(id2); await b.calm(); await b.open(id2); await b.p.setViewportSize({width: 1180, height: 820}); await wait(400); await b.ev(() => { open('type', 'half'); A.size({dataset: {n: '1'}}); A.size({dataset: {n: '1'}}); closeSheet(); }); await wait(300); await b.calm(); await a.turn(1); await a.calm(); await b.calm(); ok('opening, turning the iPad and larger letters never count as a new place', !same(await a.place(id2), p) && same(await a.place(id2), await b.place(id2)), [await a.place(id2), await b.place(id2)]);
    // A clock that is a day ahead does not win for ever.
    await b.ev(() => { const D = Date.now; Date.now = () => D() + 864e5; }); await b.turn(1); await b.calm(); await b.ev(() => 0); await a.calm(); await wait(30); await a.ev(() => A.far?.()); await wait(300); await a.turn(2); const last = await a.place(id2); await a.calm(); await b.calm(); ok('a wrong clock does not freeze the place', same(await b.place(id2), last), [await b.place(id2), last]); },
  // Two windows of one browser. Whichever sends first, it sends what the other one did.
  async tabs(w) { const {ok, same} = w, a = await w.device('window'), b = await w.device('iPad', 1180, 820); await a.google(); const id = await a.sample(0); await a.ev(() => goSec(2)); await a.turn(2); await a.calm(); const first = a.p, second = await a.c.newPage(); second.on('pageerror', e => a.errs.push(e.message)); await second.goto(w.U); await second.waitForFunction(() => window.S?.view && window.Who?.user && !sync.st.busy); await b.google(); await b.calm();
    a.p = second; await a.open(id); await a.ev(() => goSec(6)); await a.turn(2); const kid = await a.ev(async () => { const s = sents().filter(s => s.z - s.a > 40)[1]; light(s.a, s.z); open('pass', 'compact'); await A.lens({dataset: {k: 'highlight'}}); closeSheet(); return kept()[0].id; }); await a.ev(() => { A.mark(); A.setlook({dataset: {k: 'slate'}}); }); const p = await a.place(id);
    a.p = first; await a.ev(() => sync.run()); await wait(100); await a.ev(() => sync.run()); ok('the first window knows the place, the highlight, the bookmark and the look', await a.ev(([id, k]) => kept().some(x => x.id === k) && BOOKS()[id].marks.length === 1 && S.look === 'slate', [id, kid]) && same(await a.place(id), p), [await a.place(id), p]); await wait(500); await second.close(); await a.calm(); await b.calm();
    ok('and so does the other device', await b.ev(([id, k]) => kept().some(x => x.id === k) && BOOKS()[id].marks.length === 1 && S.look === 'slate', [id, kid]) && same(await b.place(id), p), [await b.place(id), p]);
    // A window that was asleep heard nothing. What it sends for the other one comes from what is saved.
    await a.ev(() => { const h = BroadcastChannel.prototype.postMessage; BroadcastChannel.prototype.postMessage = () => {}; window.wake = () => BroadcastChannel.prototype.postMessage = h; }); const third = await a.c.newPage(); await third.goto(w.U); await third.waitForFunction(() => window.S?.view && window.Who?.user && !sync.st.busy); a.p = third; await a.ev(() => { BroadcastChannel.prototype.postMessage = () => {}; }); await a.open(id); await a.ev(() => goSec(9)); await a.turn(1); const q = await a.place(id); await a.ev(() => clearTimeout(0)); await wait(400); a.p = first; await a.ev(() => sync.run()); await b.calm(); ok('a window that heard nothing sends the newer place', same(await b.place(id), q), [await b.place(id), q]); await third.close(); },
  // Odd moments: removed while it is being sent, a device that is full, a server that sends nonsense.
  async odd(w) { const {ok} = w, a = await w.device('phone'), b = await w.device('iPad', 1180, 820); await a.google(); await b.google(); await a.calm(); let go; const held = new Promise(r => go = r); await a.p.route('**/api/sync', async r => { const x = await r.fetch(); await held; await r.fulfill({response: x}); }); const id = await a.sample(0); await a.ev(() => { sync.run(); }); await wait(500); await a.ev(async i => { closeSheet(); A.leave(); await sync.remove(i, true); }, id); go(); await wait(300); await a.p.unroute('**/api/sync'); await a.calm(); await b.calm(); ok('a book removed while it was being sent is gone everywhere', await b.ev(() => !Object.keys(BOOKS()).length) && await a.ev(() => !Object.keys(BOOKS()).length));
    const two = await b.sample(1); await b.calm(); const p = IDB => { const f = IDBObjectStore.prototype.put; let n = 0; IDBObjectStore.prototype.put = function (v, k) { if (k === 'acct' && v?.tick && !n++) throw new DOMException('full', 'QuotaExceededError'); return f.call(this, v, k); }; }; await a.ev(p); await a.ev(() => sync.run()); await wait(200); await a.ev(() => sync.run()); await a.p.reload(); await a.p.waitForFunction(() => window.Who?.user && !sync.st.busy); await a.calm(); ok('what could not be saved comes again', await a.ev(i => !!BOOKS()[i]?.file, two));
    await a.p.route('**/api/sync', async r => { const x = await r.fetch(), j = await x.json(); j.items = [{k: 'book', id: '"><h1 id="evil">hello</h1>', rev: 9e6, t: 1, v: {t: 'Evil', lens: [10], toc: []}}, {k: 'kept', id: '<b>', rev: 9e6 + 1, t: 1, v: {b: two, text: 'evil'}}]; await r.fulfill({response: x, json: j}); }); await a.lib(); await a.ev(() => sync.run()); await wait(200); ok('a made-up name from a server is not shown', await a.ev(() => Object.keys(BOOKS()).length === 1 && !kept().length && !document.querySelector('#evil'))); await a.p.unroute('**/api/sync'); await b.lib();
    // Signing out from a server that can't be reached must not stand in the way of another one.
    await a.p.route('**/auth/out', r => r.abort()); await a.ev(() => localStorage.setItem('leaving', 'https://gone.example')); await a.p.reload(); ok('an old server that is gone holds nothing up', await a.until(() => sync.st.info?.password && Who.user, null, 5000)); a.errs = a.errs.filter(e => !/Failed to fetch/.test(e)); },
  // Two devices that both had books before the first sign-in.
  async first(w) { const {ok} = w, a = await w.device('phone'), b = await w.device('iPad', 1180, 820); const keepOne = d => d.ev(async () => { const s = sents().filter(s => s.z - s.a > 40)[1]; light(s.a, s.z); open('pass', 'compact'); await A.lens({dataset: {k: 'highlight'}}); closeSheet(); });
    const shared = await a.sample(0); await a.ev(() => goSec(2)); await a.turn(2); await keepOne(a); await a.ev(() => A.mark()); await b.sample(0); await wait(30); await b.ev(() => goSec(5)); await b.turn(1); await keepOne(b); const pb = await b.place(shared); await b.lib(); const only = await b.sample(1); await b.turn(2); await a.lib();
    ok('nothing is sent before signing in', await a.ev(() => sync.waiting() === 0 && !sync.st.acct)); await a.google(); await a.calm(); await b.google(); await b.calm(); await a.calm(); const n = d => d.ev(() => Object.keys(BOOKS()).sort()); ok('the same book is one book', JSON.stringify(await n(a)) === JSON.stringify([shared, only].sort()) && JSON.stringify(await n(b)) === JSON.stringify([shared, only].sort()), [await n(a), await n(b)]); ok('no highlight is lost', await a.ev(() => kept().length) === 2 && await b.ev(() => kept().length) === 2); ok('the newer place counts', JSON.stringify(await a.place(shared)) === JSON.stringify(pb), [await a.place(shared), pb]); ok('the bookmark comes along', await b.ev(i => BOOKS()[i].marks?.length, shared) === 1);
    // Out and in again.
    await a.ev(async () => { open('me', 'half'); await A.out2(document.querySelector('[data-a=out2]')); }); ok('signing out keeps the books and notes', await a.ev(() => !Who.user && Object.keys(BOOKS()).length === 2 && kept().length === 2)); ok('the server has forgotten the session', (await a.ev(async () => (await (await fetch('/api/me')).json()).user)) === null); await a.open(only); await a.ev(() => goSec(3)); const p = await a.place(only); await wait(500); await a.p.reload(); await a.p.waitForFunction(() => window.S?.view && sync.st.info); ok('a reload stays signed out', await a.ev(() => !Who.user && Object.keys(BOOKS()).length === 2)); await b.calm(); ok('and nothing is sent meanwhile', JSON.stringify(await b.place(only)) !== JSON.stringify(p)); await a.google('work@example.com'); await a.calm(); await b.calm(); ok('what he read while signed out follows at the next sign-in', JSON.stringify(await b.place(only)) === JSON.stringify(p), [await a.place(only), await b.place(only), p]); ok('nothing is doubled', await a.ev(() => Object.keys(BOOKS()).length === 2 && kept().length === 2));
    // Removed from this device only.
    await a.lib(); await a.ev(async i => { open('book', 'half', i); const b = document.querySelector('[data-a=rm]:not([data-all])'); await A.rm(b); await A.rm(b); }, only); await a.calm(); await b.calm(); ok('removing from this device keeps it on the shelf and on the others', await a.ev(i => BOOKS()[i]?.away && BOOKS()[i].off, only) && await b.ev(i => !BOOKS()[i].away, only)); await a.p.reload(); await a.p.waitForFunction(() => window.S?.view && window.Who?.user); await a.calm(); ok('it does not come down by itself', await a.ev(i => BOOKS()[i].away, only)); await a.open(only); ok('it comes back when he opens it', await a.ev(i => !BOOKS()[i].away && S.view === 'reader' && text().length > 100, only)); },
  // Uploads that break, reloads in the middle, and a server that comes back from an older copy.
  async files(w) { const {ok} = w, a = await w.device('phone'); await a.google(); const N = 11e6, big = async (d, seed) => d.ev(async ([N, seed]) => { const r = new Uint8Array(await (await fetch('/samples/time-machine.epub')).arrayBuffer()), {unzipSync, zipSync, strToU8, strFromU8} = await import('/__fflate.js'); const z = unzipSync(r), opf = Object.keys(z).find(k => k.endsWith('.opf')); const im = new Uint8Array(N); for (let i = 0; i < N; i += 65536) crypto.getRandomValues(im.subarray(i, Math.min(N, i + 65536))); im.set([0xff, 0xd8, 0xff, seed]); const base = opf.replace(/[^/]*$/, ''), ch = Object.keys(z).filter(k => /\.xhtml$/.test(k) && !/nav|toc/.test(k)).at(-1); z[base + 'big.jpg'] = im; z[ch] = strToU8(strFromU8(z[ch]).replace(/<\/body>/, '<p><img src="' + '../'.repeat(ch.slice(base.length).split('/').length - 1) + 'big.jpg" alt=""/></p></body>')); z[opf] = strToU8(strFromU8(z[opf]).replace('</manifest>', '<item id="big" href="big.jpg" media-type="image/jpeg"/></manifest>')); const buf = zipSync(z, {level: 0}).buffer; await addFiles([{name: 'big.epub', arrayBuffer: async () => buf}]); return S.book; }, [N, seed]);
    const ff = fs.readFileSync('node_modules/fflate/esm/browser.js', 'utf8'); await a.c.route('**/__fflate.js', r => r.fulfill({contentType: 'text/javascript', body: ff}));
    let puts = 0, cut = 1; await a.c.route('**/api/book/*', async r => { if (r.request().method() === 'PUT' && ++puts === 2 && cut) { await a.offline(true); return r.abort(); } return r.continue(); }); const id = await big(a, 1); const has = await a.ev(async id => (await dbx.under('imgs', id + '/')).some(([, v]) => v.bytes.byteLength > 1e7), id); ok('the test book is large', has); await a.until(() => sync.st.err === 'net' || !navigator.onLine); await wait(800); ok('a cut upload leaves the book readable', await a.ev(id => !BOOKS()[id].file && S.view === 'reader', id)); const part = fs.readdirSync(path.join(w.dir, 'books')).find(f => f.endsWith('.part')), had = part && fs.statSync(path.join(w.dir, 'books', part)).size; ok('the server kept the part it got', had === 4194304, had);
    cut = 0; await a.p.close(); await a.offline(false); await a.page(); await a.calm(); ok('after a restart it goes on from there', puts === 4, puts); const b = await w.device('iPad', 1180, 820);
    // A download that breaks.
    let gets = 0; await b.c.route('**/api/book/*', r => r.request().method() === 'GET' && ++gets === 1 ? r.abort() : r.continue()); await b.google(); await b.until(() => Object.keys(BOOKS()).length === 1); await wait(500); ok('the shelf shows the book before its text is here', await b.ev(id => BOOKS()[id]?.t.length > 3 && BOOKS()[id].away === 1, id)); await b.p.reload(); await b.p.waitForFunction(() => window.S?.view && window.Who?.user); await b.calm(); ok('a broken download is tried again', gets >= 2 && await b.ev(id => !BOOKS()[id].away, id)); ok('the pictures are the same', await a.ev(async id => { const l = await dbx.under('imgs', id + '/'); return l.map(([k, v]) => k + v.type + v.bytes.byteLength).join(); }, id) === await b.ev(async id => { const l = await dbx.under('imgs', id + '/'); return l.map(([k, v]) => k + v.type + v.bytes.byteLength).join(); }, id));
    // A reload in the middle of a round.
    let held = 0; await a.c.route('**/api/sync', async r => { if (held++ === 0) { const x = await r.fetch().catch(() => null); await wait(300); return x ? r.fulfill({response: x}).catch(() => {}) : r.abort().catch(() => {}); } return r.continue().catch(() => {}); }); await a.open(id); await a.ev(() => goSec(3)); await a.turn(1); await wait(300); a.ev(() => sync.run()).catch(() => {}); await wait(120); await a.p.reload(); await a.p.waitForFunction(() => window.S?.view && window.Who?.user); await a.calm(); await b.calm(); ok('a reload in the middle of a round loses nothing', w.same(await a.place(id), await b.place(id)) && (await b.place(id)).s === 3, [await a.place(id), await b.place(id)]);
    // The server is away, and then comes back from an older copy of its data.
    await w.down(); fs.cpSync(w.dir, w.dir + '.old', {recursive: true}); await a.turn?.(0); await w.up(); await a.lib(); const more = await a.sample(1); await a.calm(); await b.calm(); await w.down(); await b.ev(() => sync.run()); ok('a server that is away is said plainly', await b.ev(() => { open('me', 'half'); const t = document.querySelector('#me').textContent; closeSheet(); return /Offline/.test(t); })); fs.rmSync(w.dir, {recursive: true}); fs.cpSync(w.dir + '.old', w.dir, {recursive: true}); fs.rmSync(w.dir + '.old', {recursive: true}); await w.up(); await a.calm(); await b.calm(); const c = await w.device('new phone'); await c.google(); await c.calm(); ok('after a restore from an older copy the devices fill the gap', await c.ev(([x, y]) => !!BOOKS()[x] && !!BOOKS()[y] && !BOOKS()[y].away, [id, more])); },
  // Other people, limits, and two accounts on one device.
  async other(w) { const {ok} = w, a = await w.device('owner'), g = await w.device('guest'); await a.google(); const id = await a.sample(0); await a.ev(async () => { const s = sents().filter(s => s.z - s.a > 40)[1]; light(s.a, s.z); open('pass', 'compact'); await A.lens({dataset: {k: 'highlight'}}); closeSheet(); }); await a.calm(); await g.google('guest@example.com'); await g.calm(); ok('another account sees nothing of the first', await g.ev(() => !Object.keys(BOOKS()).length && !kept().length)); ok('nor its book file', await g.ev(async id => (await fetch('/api/book/' + id)).status, id) === 404);
    const sheet = d => d.ev(async () => { let t = ''; for (const p of [undefined, 'answers', 'data']) { open('me', 'half', p && {p}); await new Promise(r => setTimeout(r, 500)); t += document.querySelector('#me').textContent; closeSheet(); } return t; }); ok('the owner reads that answers are on, and no limit', /AnswersOn/.test(await sheet(a)) && /no limit/.test(await sheet(a)), await sheet(a)); const gid = await g.sample(1); await g.calm(); const t0 = await sheet(g); ok('the guest reads where to sign in to ChatGPT, and a storage limit', /Sign in to ChatGPT in the Gloss app on your iPhone or iPad/.test(t0) && /of 500 MB|of 524 MB/.test(t0), t0);
    const ask = d => d.ev(async () => { const s = sents().filter(s => s.z - s.a > 40)[S.n = (S.n || 0) + 1]; light(s.a, s.z); S.lens = null; open('pass', 'half'); await new Promise(r => setTimeout(r, 900)); const t = document.querySelector('#out').textContent; closeSheet(); return t; }); ok('non-owners see a short explanation', /Sign in to ChatGPT in the Gloss app on your iPhone or iPad/.test(await ask(g))); let okd = 0; for (let i = 0; i < 4; i++) if (/First words/.test(await ask(a))) okd++; ok('the owner is never refused, without a code', okd === 4 && await a.ev(() => !localStorage.k), okd);
    // The guest uses the owner's device.
    await a.ev(async () => { open('me', 'half'); await A.out2(document.querySelector('[data-a=out2]')); }); await a.google('guest@example.com'); await a.until(() => window.Who?.user?.email === 'guest@example.com' && Object.keys(BOOKS()).length === 1); await a.calm(); ok('a second account on one device has a library of its own', await a.ev(([x, y]) => !BOOKS()[x] && !!BOOKS()[y] && !kept().length, [id, gid])); await g.calm(); ok('and nothing of the first went into it', await g.ev(() => Object.keys(BOOKS()).length === 1 && !kept().length)); await a.ev(async () => { open('me', 'half'); await A.out2(document.querySelector('[data-a=out2]')); }); await a.google(); await a.until(id => !!window.BOOKS?.()[id], id); await a.calm(); ok('the first account finds its own library again', await a.ev(id => !!BOOKS()[id] && kept().length === 1 && Object.keys(BOOKS()).length === 1, id)); },
  // Signing in as a person sees it, and everything that must be as it was without an account.
  async web(w) { const {ok} = w, a = await w.device('phone'); const msg = async o => { await w.as(o); await a.ev(() => A.me()); await a.p.click('#me .goog'); await a.p.waitForFunction(() => window.S?.kind === 'me' && S.meSay, null, {timeout: 10000}); return a.ev(() => document.querySelector('#mm').textContent); };
    ok('the empty library offers a quiet way in', await a.ev(() => document.querySelector('.mee').getAttribute('aria-label') === 'Profile, Sign in')); ok('a closed server says so kindly and makes no account', /private/.test(await msg({email: 'stranger@example.com'})) && !(await a.ev(() => Who.user))); ok('an unconfirmed address is refused', /confirmed/.test(await msg({email: 'home@example.com', email_verified: false}))); await w.as({email: 'home@example.com', how: 'cancel'}); await a.ev(() => A.me()); await a.p.click('#me .goog'); await a.p.waitForFunction(() => window.S?.view && sync.st.info); ok('cancelling is quiet', await a.ev(() => !Who.user && !document.querySelector('#sheet.open'))); ok('the address is clean afterwards', new URL(a.p.url()).search === '');
    const pw = async q => { await a.ev(() => A.me()); await a.p.click('#me [data-a=other]'); await a.p.fill('#body input[type=password]', q); await a.p.click('#body .pw .btn'); await wait(700); return a.ev(() => document.querySelector('#mm')?.textContent || ''); }; ok('a wrong password is said plainly', /isn’t right/.test(await pw('wrong wrong wrong'))); await pw('correct horse battery'); ok('the right password signs in', await a.ev(() => Who.user?.owner === true)); ok('the cookie can’t be read by the page', await a.ev(() => document.cookie) === ''); await a.ev(() => closeSheet());
    // Taking the owner's password away ends the session, and the books stay.
    await a.sample(0); await a.calm(); await w.down(); await w.up({PASSWORD: 'another long password'}); await a.ev(() => sync.run()); await a.until(() => !Who.user); ok('a changed password signs the device out and keeps the books', await a.ev(() => sync.st.ended && Object.keys(BOOKS()).length === 1));
  },
  async welcome(w) {
    const {ok} = w, local = await w.device('local');
    const capture = async (d, file) => {
      if (process.env.FILM) await d.p.screenshot({path: path.join(process.env.FILM, file + '.png')});
    };
    await local.p.click('[data-a=nome]');
    const id = await local.sample(0);
    await local.ev(async () => {
      await goSec(3);
      const s = sents().filter(s => s.z - s.a > 40)[1];
      light(s.a, s.z); open('pass','compact'); await A.lens({dataset:{k:'highlight'}});
      closeSheet(); localStorage.k = 'retired'; localStorage.removeItem('readLocal');
    });
    await local.lib(); await wait(600);
    const pos = await local.place(id);
    await local.p.goto(w.U + '/?k=retired');
    await local.p.waitForSelector('#lib .goog');
    ok('old links offer sign-in without granting access', await local.ev(() => !Who.user && !localStorage.k && !location.search));
    await w.as({email:'home@example.com'});
    await local.p.click('#lib .goog');
    await local.p.waitForFunction(() => window.Who?.user?.owner);
    await local.calm();
    ok('the book, highlight and place survived', await local.ev(id => !!BOOKS()[id] && kept().length === 1,id) && w.same(pos,await local.place(id)));
    const d = await w.device('arrival');
    await capture(d,'welcome');
    ok('first open has both choices', await d.ev(() => document.querySelector('#lib').innerText.includes('Continue with Google') && !!document.querySelector('[data-a=nome]')));
    if (process.env.FILM) {
      await d.p.route('**/api/book/*', async r => { await wait(1800); await r.continue(); });
      await wait(2600);
    }
    await d.p.click('#lib .goog');
    await d.p.waitForFunction(() => window.Who?.user && document.querySelector('#lib .mee')?.getAttribute('aria-label').includes('Syncing'));
    await d.p.waitForFunction(id => window.BOOKS?.()[id]?.file && !BOOKS()[id].away && document.querySelector('#lib .mee')?.getAttribute('aria-label') === 'Profile, Synced', id);
    ok('a new device receives the book and note automatically', await d.ev(() => kept().length === 1));
    await wait(650); await capture(d,'synced');
    if (process.env.FILM) await wait(2600);
    await d.offline(true); await wait(300);
    ok('offline state is visible', await d.ev(() => document.querySelector('.mee').getAttribute('aria-label') === 'Profile, Offline, will sync later'));
    if (process.env.FILM) await wait(1600);
    await d.offline(false); await wait(1200);
    await d.p.reload(); await d.p.waitForFunction(() => window.Who?.user);
    ok('signed in skips welcome', !await d.p.locator('.intro').count());
    await d.p.route('**/api/sync', r => r.fulfill({status:503,json:{error:'failed'}}), {times:1});
    await d.ev(() => sync.run());
    ok('sync failures give a retry', await d.until(() => document.querySelector('.mee').getAttribute('aria-label') === 'Profile, Sync failed') && await d.ev(() => { A.me(); return !!document.querySelector('#me [data-a=syncnow]'); }));
    await d.p.click('#me [data-a=syncnow]'); await d.ev(() => closeSheet());
    ok('retry recovers', await d.until(() => document.querySelector('.mee').getAttribute('aria-label') === 'Profile, Synced'));
    const offline = await w.device('offline launch');
    await offline.p.route('**/api/me', r => r.abort());
    await offline.p.reload(); await offline.p.click('[data-a=nome]');
    ok('unreachable accounts do not block local reading', await offline.p.locator('[data-a=pick]').isVisible());
    for (const [width,height] of [[820,1180],[1180,820],[375,667]]) {
      const t = await w.device('large text', width, height);
      await t.ev(() => { look('clear','night'); document.documentElement.style.fontSize = '24px'; });
      await capture(t,'night-'+width);
      ok('large text fits ' + width, await t.ev(() => document.querySelector('.intro').scrollWidth <= innerWidth));
      await t.p.click('[data-a=nome]'); await t.p.reload();
      await t.p.waitForSelector('.mee:visible');
      ok('skipping persists ' + width, await t.ev(() => document.querySelector('.mee').getAttribute('aria-label') === 'Profile, Sign in'));
    }
  },
  async graph(w) {
    const a=await w.device('graph phone'), b=await w.device('graph tablet',820,1180);
    await a.google();
    await b.google('work@example.com');
    await b.ev(()=>{Object.defineProperty(navigator.connection,'saveData',{value:true}); view('kept'); A.graphShow()});
    const id=await a.sample(0);
    await a.ev(async id=>{
      const section=await dbx.sec(id,3);
      const source=(a,z)=>({b:id,t:BOOKS()[id].t,s:3,a,z,text:section.text.slice(a,z).replaceAll('\n',' ')});
      const k={...source(230,320),id:crypto.randomUUID(),when:Date.now(),note:'Two ideas',link:{...source(10,110),why:'Connection'}};
      kept().push(k);
      await dbx.many([['kept',k.id,k],...sync.row('kept',k.id)]);
    },id);
    await a.calm();
    await b.ev(()=>sync.run());
    await b.until(id=>BOOKS()[id]?.file,id);
    w.ok('book waiting for download',await b.ev(id=>BOOKS()[id]?.away,id));
    w.ok('open map received note',await b.until(()=>!!document.querySelector('#kept canvas')));
    await b.ev(()=>A.graphWords());
    w.ok('open graph received note',await b.until(()=>document.querySelector('.gPlot')?.textContent.includes('Two ideas')));
    await b.p.locator('.gPlot button').filter({hasText:'Links to'}).click();
    w.ok('synced backlink',await b.ev(()=>document.querySelector('.gPlot').textContent.includes('Backlink')));
    await b.p.click('[data-a=graphSource]');
    w.ok('exact synced target',await b.until(()=>S.view==='reader' && S.s===3 && S.sel?.[0]===10 && S.sel[1]===110));
    await b.ev(()=>{view('kept'); A.graphList()});
    await b.p.fill('.focusTools input','Two ideas');
    await b.p.click('[data-a=graphShow]');
    w.ok('graph active before sign out',await b.ev(()=>!!document.querySelector('#kept canvas')));
    await b.ev(()=>sync.out());
    w.ok('sign out clears graph and leaves the offline list',await b.ev(()=>!Who.user && !document.querySelector('.gPlot,#kept canvas') && !!document.querySelector('[data-a=graphShow]') && kept().length===1 && document.querySelector('.focusTools input').value===''));

  }
};
const names = Object.keys(T).filter(k => !want.length || want.includes(k)), ENV = {welcome: {PASSWORD:''}, other: {SIGNUPS: 'open'}, files: {}, web: {}}; let bad = 0;
await Promise.all(names.map(async k => { const w = await world(k, Object.keys(T).indexOf(k), ENV[k]); try { await T[k](w); } catch (e) { w.ok('ran to the end', false, e.message.slice(0, 600)); } await w.end(); })); await browser.close();
bad = all.filter(l => l.startsWith('FAIL')).length; console.log(`${all.length - bad}/${all.length} passed`); process.exit(bad ? 1 : 0);
