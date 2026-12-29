// The spoken overview: what it is written from, what is kept, and listening to it with the words to follow. Real browsers, a server and a fake AI of its own.
// The sound is made up: short silent pieces for the narrator, and a stand-in for the device's voice.
// Usage: PW=.../playwright-core/index.mjs EXE=.../chrome node test/overview.mjs [port]
// OLD=<dist folder of an earlier build> also runs that version next to this one, on the same account.
import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import {count, readTalk, okTalk, script} from '../web/talk.js'; import {TASKS} from '../prompts.mjs';
const ok = n => console.log('ok   ' + n), wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- without a screen ----------
const sentence = 'The host tells his guests that time is a direction. ', long = sentence.repeat(20);
assert.equal(readTalk({glance: 'x', text: 'Far too short to be an overview.'}, 'en'), null);
for (const text of [undefined, 7, ['a'], {}, '']) assert.equal(readTalk({glance: 'x', text}, 'en'), null);
const marked = readTalk({glance: '**Time** is a direction.', text: `# The idea\n\n- **One** thing [1]\n- Two _things_ here\n> A [link](https://example.com) in a quote\n\`\`\`\n<b>${long}</b>\n---`}, 'en');
assert.equal(marked.glance, 'Time is a direction.'); assert.doesNotMatch(marked.text, /[*_#`[\]<>]|https|^-/m); assert.match(marked.text, /^The idea\.\nOne thing\.\nTwo things here\.\nA link in a quote\./);
const cut = readTalk({text: sentence.repeat(100)}, 'en'); assert.ok(count(cut.text, 'en') <= 700 && count(cut.text, 'en') > 680); assert.ok(cut.text.endsWith('direction.')); assert.equal(cut.glance, sentence.trim());
assert.ok(readTalk({text: '時間は第四の方向であると主人は客に語ります。'.repeat(20)}, 'ja'), 'writing without spaces is counted too');
assert.equal(okTalk({glance: 'x', text: 'short'}, 'en'), null); assert.equal(okTalk(null, 'en'), null);
assert.deepEqual(okTalk({qa: [], glance: 'G.', text: long, at: {s: -1, o: 2}, done: 'many', when: 'now', evil: 1}, 'en'), {qa: [], glance: 'G.', text: long.trim(), at: null, done: 0, when: 0});
const endless = 'word '.repeat(300).trim() + '.', sc = script(`${long}\n${endless}`, 'en');
for (const c of sc.chunks) assert.ok(c.z - c.a <= 500); assert.equal(sc.chunks[0].first, 0); assert.equal(sc.chunks.at(-1).last, sc.sents.length - 1);
sc.chunks.forEach((c, i) => i && assert.equal(c.first, sc.chunks[i - 1].last + 1)); assert.equal(sc.sents.map(s => `${long}\n${endless}`.slice(s.a, s.z)).join(' ').replace(/\s+/g, ' '), `${long} ${endless}`.replace(/\s+/g, ' ').trim());
const [sys, usr] = TASKS.overview.make({scope: 'chapter', title: 'T', read: 'READ-PART', ahead: 'AHEAD-PART', answerLang: 'Spanish'});
assert.match(sys, /Write in Spanish/); assert.match(usr, /Already read by the reader:\n"""READ-PART"""/); assert.match(usr, /Not read yet:\n"""AHEAD-PART"""/); assert.match(usr, /For the part not read yet: Decide/);
assert.doesNotMatch(TASKS.overview.make({scope: 'chapter', read: 'x'})[1], /Not read yet/); assert.ok(TASKS.overview.make({scope: 'nonsense'})[1]);
ok('an answer is cleaned, checked and cut where a sentence ends, and its pieces are whole sentences');

// ---------- in the browser ----------
const {chromium} = (m => m.default ?? m)(await import(process.env.PW || 'playwright-core')), port = +process.argv[2] || 8430, U = `http://localhost:${port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-overview-'));
const run = (f, a, env) => spawn(process.execPath, [f, ...a], {env: {...process.env, ...env}, stdio: ['ignore', 'ignore', 'inherit']});
const kids = [run('test/fake-ai.mjs', ['30', 'demo'], {PORT: port + 1}), run('server.mjs', [], {PORT: port, DATA: dir, AI_BASE: `http://localhost:${port + 1}`, AI_KEY: 'none', PASSWORD: 'correct horse battery', PULSE: '20'})];
for (let i = 0; i < 80; i++) { if (await fetch(U + '/health').then(r => r.ok, () => false)) break; await wait(100); }
const browser = await chromium.launch({executablePath: process.env.EXE, args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required']}), TYPES = {html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json', woff2: 'font/woff2', epub: 'application/epub+zip', png: 'image/png'};
const PCM = Buffer.alloc(24000 * 2 * 4).toString('base64'); // Four silent seconds a piece.

// Counts what is making sound, and stands in for the device's voice.
function ears() {
  window.playing = new Set(); window.spoken = [];
  const {start, stop} = AudioBufferSourceNode.prototype;
  AudioBufferSourceNode.prototype.start = function (...a) { playing.add(this); this.addEventListener('ended', () => playing.delete(this)); return start.apply(this, a); };
  AudioBufferSourceNode.prototype.stop = function (...a) { playing.delete(this); return stop.apply(this, a); };
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  let timer, now;
  const synth = {speaking: false, getVoices: () => [{lang: 'en-GB', name: 'Stand-in', voiceURI: 'stand-in'}], speak(u) { if (!u.text.trim()) return; now = u; this.speaking = true; spoken.push(u.text); timer = setTimeout(() => { this.speaking = false; now = null; u.onend?.(); }, 500); }, cancel() { clearTimeout(timer); this.speaking = false; const u = now; now = null; u?.onerror?.({error: 'interrupted'}); }};
  Object.defineProperty(window, 'speechSynthesis', {value: synth, configurable: true});
}

async function device({w = 393, h = 852, old, out} = {}) {
  const c = await browser.newContext({viewport: {width: w, height: h}, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block'}), p = await c.newPage(), asked = [], narrated = [], errs = []; p.setDefaultTimeout(9000);
  p.on('pageerror', e => errs.push(e.message)); await c.addInitScript(ears);
  // `summary` is left out: short notes on finished chapters come by themselves.
  c.on('request', r => { if (r.url().endsWith('/api/ai') && r.method() === 'POST') { const q = JSON.parse(r.postData()); if (q.task === 'narrate') narrated.push(q); else if (q.task !== 'summary') asked.push(q); } });
  await c.route('**/api/ai', r => r.request().method() === 'POST' && JSON.parse(r.request().postData()).task === 'narrate' ? r.fulfill({json: {audio: PCM}}) : r.fallback());
  const past = old && (r => { const f = path.join(old, new URL(r.request().url()).pathname.replace(/\/$/, '/index.html')); return fs.existsSync(f) ? r.fulfill({body: fs.readFileSync(f), contentType: TYPES[f.split('.').pop()] || 'application/octet-stream'}) : r.fallback(); });
  if (old) await c.route('**/*', past);
  if (!out) assert.ok((await c.request.post(U + '/auth/password', {headers: {origin: U, 'x-gloss': '1'}, data: {password: 'correct horse battery'}})).ok());
  const d = {c, p, asked, narrated, errs, tap: s => p.tap(s), ev: (f, a) => p.evaluate(f, a), text: () => p.textContent('#body'),
    load: async () => { await p.goto(U); await p.waitForFunction(o => window.S?.view && (o || window.Who?.user), out); },
    calm: async () => { await p.evaluate(async () => { await sync.run(); await sync.run(); }); await p.waitForFunction(() => !sync.st.busy && !sync.waiting() && !sync.st.up && !Object.keys(sync.st.down).length && Object.values(BOOKS()).every(b => !b.away && b.file), null, {timeout: 25000}); },
    sample: async n => { await p.evaluate(n => A.sample({dataset: {n}}), String(n)); await p.waitForFunction(() => S.view === 'reader' && S.pages > 0); await wait(200); await p.evaluate(() => S.kind && closeSheet()); return p.evaluate(() => S.book); },
    open: async id => { await p.evaluate(async id => { await A.open({dataset: {id}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet(); }, id); await wait(300); },
    // Contents, then the line for the overview, as a reader does it.
    overview: async () => { await p.evaluate(() => S.kind && closeSheet()); await wait(120); await p.evaluate(() => open('toc', 'half')); await p.tap('[data-a=overview]'); await p.waitForFunction(() => document.querySelector('#ov') && !document.querySelector('#ov .wait')); await wait(150); },
    ready: () => p.waitForSelector('#ov .gl'),
    label: () => p.textContent('.ovbar .btn'), now: () => p.evaluate(() => [...document.querySelectorAll('.ovs')].findIndex(e => e.classList.contains('now'))), sounds: () => p.evaluate(() => playing.size + (speechSynthesis.speaking ? 1 : 0)),
    fits: async why => assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#sheet *')].filter(e => e.getClientRects().length && !e.closest('svg')).map(e => e.getBoundingClientRect()).filter(r => r.width && (r.right > innerWidth + 1 || r.left < -1)).length), 0, why)};
  await d.load(); return d;
}

try {
  // ---------- 1. a chapter, partly read ----------
  const a = await device(), id = await a.sample(0); await a.ev(async () => { await goSec(2); go(2, false); }); await wait(300);
  await a.ev(() => open('toc', 'half')); const contents = await a.p.locator('#body .next').allTextContents(); assert.deepEqual(contents.slice(2, 4), ['Book map', 'Listen to an overview']);
  await a.overview(); let t = await a.text(); assert.match(t, /Hear what you have read of this chapter in about three minutes\./); assert.match(t, /The book so far instead/); assert.equal(await a.label(), 'Listen'); assert.equal(await a.p.locator('#body .btn').count(), 1);
  assert.equal(a.asked.length + a.narrated.length, 0, 'nothing is made without a tap'); assert.equal(await a.p.getAttribute('#sheet', 'aria-label'), 'Overview');
  const place = await a.ev(async () => { const all = text(), o = rects && S.page; return {page: o, first: all.slice(0, 40), end: all.slice(-60), here: all.slice(S.anchor, S.anchor + 60)}; });
  await a.tap('.ovbar .btn'); await a.ready(); const q = a.asked[0]; assert.equal(q.task, 'overview'); assert.equal(q.scope, 'chapter'); assert.equal(a.asked.length, 1);
  assert.ok(q.read.startsWith(place.first) && q.read.includes(place.here), 'what is read goes up to this page'); assert.ok(!q.read.includes(place.end) && q.ahead.includes(place.end), 'what is ahead goes apart'); assert.ok(!q.ahead.includes(place.first)); assert.ok(!q.read.includes(q.ahead.slice(0, 80)));
  ok('nothing is asked before the tap, and what was read and what is ahead go separately');

  // ---------- 2. listening ----------
  await a.p.waitForFunction(() => playing.size === 1); assert.equal(await a.label(), 'Pause'); assert.equal(await a.p.getAttribute('[data-id="ov.words"]', 'aria-expanded'), 'false', 'on a phone the words wait'); assert.equal(a.narrated[0].lang, 'en'); assert.ok(a.narrated[0].text.startsWith('Here is the big idea.') && a.narrated[0].text.length <= 500);
  assert.equal(await a.ev(() => navigator.mediaSession.metadata?.title), 'I. Introduction'); await a.tap('[data-id="ov.words"]'); await a.p.waitForSelector('.ovs.now', {state: 'visible'});
  await a.p.waitForFunction(() => [...document.querySelectorAll('.ovs')].findIndex(e => e.classList.contains('now')) >= 2, null, {timeout: 12000}); await a.tap('.ovbar .btn'); assert.equal(await a.label(), 'Go on'); const i = await a.now(), n = a.narrated.length; assert.equal(await a.sounds(), 0); await wait(900); assert.equal(await a.now(), i);
  await a.tap('.ovbar .btn'); await a.p.waitForFunction(() => playing.size === 1); assert.ok(await a.now() >= i); assert.equal(a.narrated.length, n, 'going on asks for nothing'); ok('pause keeps the place, and going on asks for nothing');
  const last = await a.p.locator('.ovs').count() - 1; await a.tap(`.ovs >> nth=${last - 1}`); await a.p.waitForFunction(n => document.querySelectorAll('.ovs')[n].classList.contains('now'), last - 1); await a.p.waitForFunction(() => playing.size === 1); assert.equal(await a.sounds(), 1, 'one voice at a time');
  await wait(400); assert.ok(await a.ev(() => { const r = document.querySelector('.ovs.now').getBoundingClientRect(), b = document.querySelector('#body').getBoundingClientRect(), bar = document.querySelector('.ovbar').getBoundingClientRect(); return r.top >= bar.bottom - 2 && r.bottom <= Math.min(b.bottom, innerHeight) + 2; }), 'the sentence being read is in view, under the button');
  await a.p.waitForFunction(() => document.querySelector('.ovbar .btn').textContent === 'Listen', null, {timeout: 9000}); assert.equal(await a.now(), -1); assert.equal(await a.ev(() => navigator.mediaSession.metadata), null); await a.fits('phone'); ok('a tap on a sentence goes there, it stays in view, and the end is a fresh start');
  // Closing while it plays, and while the next piece is on its way.
  await a.tap('.ovbar .btn'); await a.p.waitForFunction(() => playing.size === 1); await a.ev(() => closeSheet()); await wait(600); assert.equal(await a.sounds(), 0); assert.equal(await a.ev(() => navigator.mediaSession.metadata), null);
  await a.overview(); assert.match(await a.text(), /A host tells his dinner guests/); assert.equal(await a.p.getAttribute('[data-id="ov.words"]', 'aria-expanded'), 'true', 'opened once, it stays open'); assert.equal(a.asked.length, 1);
  await a.tap('.ovbar .btn'); await a.p.waitForFunction(() => playing.size === 1); await a.ev(() => A.leave()); await wait(600); assert.equal(await a.sounds(), 0); await a.open(id);
  // The book's own listening and this one take turns.
  await a.ev(() => A.listen()); await a.p.waitForFunction(() => playing.size === 1); await a.overview(); await a.tap('.ovbar .btn'); await a.p.waitForFunction(() => playing.size === 1 && !S.play.on); await wait(300); assert.equal(await a.sounds(), 1);
  await a.ev(() => A.listen()); await a.p.waitForFunction(() => S.play.on && playing.size === 1); await wait(300); assert.equal(await a.sounds(), 1); assert.equal(await a.label(), 'Listen', 'the overview stopped'); await a.ev(() => A.stop()); await a.ev(() => closeSheet()); ok('closing or leaving is silent, and it takes turns with the book being read aloud');

  // ---------- 3. saved: no request, also after a reload and without a connection ----------
  await a.load(); await a.open(id); await a.overview(); let asked = a.asked.length, heard = a.narrated.length; await a.tap('.ovbar .btn'); await a.p.waitForFunction(() => playing.size === 1); await a.ev(() => closeSheet());
  await a.c.setOffline(true); await a.overview(); await a.tap('.ovbar .btn'); await a.p.waitForFunction(() => playing.size === 1); assert.equal(a.asked.length, asked); assert.equal(a.narrated.length, heard, 'the sound is kept on the device'); await a.ev(() => closeSheet());
  await a.ev(async () => { await goSec(6); }); await a.overview(); await a.tap('.ovbar .btn'); await a.p.waitForSelector('#ov [data-a=ovplay].quiet'); assert.match(await a.text(), /You’re offline/); await a.c.setOffline(false); ok('a saved one plays again without a request, also after a reload and offline');

  // ---------- 4. the device's own voice ----------
  await a.ev(async () => { closeSheet(); await goSec(2); go(2, false); S.voice = 'device'; }); await a.overview(); await a.tap('.ovbar .btn'); await a.p.waitForFunction(() => spoken.length === 2); assert.equal(await a.p.locator('.ovs >> nth=1').textContent(), await a.ev(() => spoken[1]));
  await a.tap('.ovbar .btn'); const said = await a.ev(() => spoken.length); await wait(900); assert.equal(await a.ev(() => spoken.length), said); await a.tap('.ovbar .btn'); await a.p.waitForFunction(n => spoken.length > n, said); assert.equal(await a.ev(() => spoken.at(-1) === spoken.at(-2)), true, 'the same sentence again');
  await a.tap('.ovs >> nth=12'); await a.p.waitForFunction(() => spoken.at(-1) === document.querySelectorAll('.ovs')[12].textContent); await a.ev(() => closeSheet()); const after = await a.ev(() => spoken.length); await wait(900); assert.equal(await a.ev(() => spoken.length), after); await a.ev(() => S.voice = ''); ok('the device’s own voice reads it sentence by sentence, pauses and stops');

  // ---------- 5. finished meanwhile ----------
  await a.ev(async () => { await goSec(2); go(S.pages - 1, false); }); await wait(200); await a.overview(); assert.match(await a.text(), /Make a new one/); assert.equal(a.asked.length, asked, 'never by itself'); await a.tap('[data-a=ovnew]'); await a.ready(); await a.p.waitForFunction(() => playing.size === 1);
  assert.equal(a.asked.length, asked + 1); assert.equal(a.asked.at(-1).ahead, ''); assert.doesNotMatch(await a.text(), /Make a new one/); await a.ev(() => closeSheet()); ok('after the chapter is finished a new one is offered, and made with a tap');

  // ---------- 6. the book so far ----------
  await a.ev(async () => { await goSec(4); go(1, false); const b = BOOKS()[S.book]; b.sums = {2: 'NOTE-ON-THE-FIRST', 4: 'NOTE-ON-AN-UNFINISHED', 7: 'NOTE-FROM-AHEAD'}; }); await a.overview(); await a.tap('[data-a=ovswitch]'); await a.p.waitForFunction(() => /book so far in about/.test(document.querySelector('#ov')?.textContent)); assert.match(await a.p.textContent('#body h3'), /Time Machine/); assert.match(await a.text(), /This chapter instead/);
  asked = a.asked.length; await a.tap('.ovbar .btn'); await a.ready(); const bk = a.asked.at(-1); assert.equal(a.asked.length, asked + 1); assert.equal(bk.scope, 'book'); assert.ok(bk.notes.length >= 1 && bk.notes.some(x => x.note === 'NOTE-ON-THE-FIRST'));
  const beyond = await a.ev(async () => { const b = BOOKS()[S.book], all = (await dbx.secsOf(b.id, b.lens.length)).map(x => x.text); return {rest: all[4].slice(-80), next: all[5].slice(100, 180), later: b.toc.filter(c => c.s > 4).map(c => c.t)}; });
  const sent = JSON.stringify([bk.notes, bk.read, bk.chapter]); for (const x of [beyond.rest, beyond.next, 'NOTE-FROM-AHEAD', 'NOTE-ON-AN-UNFINISHED', ...beyond.later]) assert.ok(!sent.includes(JSON.stringify(x).slice(1, -1)), 'from ahead: ' + x); assert.ok(bk.read.length > 100);
  assert.match(await a.text(), /So far, a confident host/); await a.ev(() => closeSheet()); ok('the book so far is made from finished chapters and this one up to the reader’s place, nothing from ahead');
  await a.ev(async () => { await goSec(5); }); await a.overview(); await a.tap('[data-a=ovswitch]'); await a.ready(); assert.doesNotMatch(await a.text(), /Make a new one/, 'one chapter is not much'); await a.ev(async () => { closeSheet(); await goSec(7); }); await a.overview(); await a.tap('[data-a=ovswitch]'); await a.ready(); assert.match(await a.text(), /Make a new one/); assert.equal(a.asked.length, asked + 1); ok('a book overview offers a new one only when the reader is more than one chapter on');

  // ---------- 7. when it goes wrong ----------
  let answer = {status: 400, json: {error: 'task'}}; const broken = r => JSON.parse(r.request().postData()).task === 'overview' ? r.fulfill(answer) : r.fallback(); await a.c.route('**/api/ai', broken);
  await a.ev(async () => { closeSheet(); await goSec(8); }); await a.overview(); await a.tap('.ovbar .btn'); await a.p.waitForSelector('#ov [data-a=ovplay].quiet'); t = await a.p.textContent('#ov'); assert.match(t, /This isn’t ready yet\. Try again later\./); assert.doesNotMatch(t, /server/i);
  answer = {status: 200, json: {glance: 'x', text: 'Too short.'}}; await a.tap('#ov [data-a=ovplay]'); await a.p.waitForFunction(() => /didn’t come out right/.test(document.querySelector('#ov').textContent)); assert.match(await a.p.textContent('#ov'), /Try again/); assert.equal(await a.ev(async () => (await dbx.under('ans', S.book + '/talk/')).some(([k]) => k.includes('/talk/10.0'))), false);
  await a.c.unroute('**/api/ai', broken); await a.tap('#ov [data-a=ovplay]'); await a.ready(); await a.ev(() => closeSheet()); ok('an old server and a thin answer are said plainly, and one tap tries again');
  // Closed while it is being written: it is kept, and makes no sound.
  let free; const held = new Promise(r => free = r), slow = async r => { if (JSON.parse(r.request().postData()).task === 'overview') await held; return r.fallback(); }; await a.c.route('**/api/ai', slow);
  await a.ev(async () => { await goSec(9); }); await a.overview(); await a.tap('.ovbar .btn'); await a.p.waitForSelector('#ov .wait'); assert.match(await a.text(), /Writing your overview/); await a.ev(() => closeSheet()); free(); await wait(900); assert.equal(await a.sounds(), 0); asked = a.asked.length; await a.overview(); await a.ready(); assert.equal(a.asked.length, asked); assert.equal(await a.sounds(), 0); await a.c.unroute('**/api/ai', slow); await a.ev(() => closeSheet()); ok('closed while being written, it is kept and stays silent');

  // ---------- 8. not started, another book, signed out ----------
  await a.ev(() => A.leave()); await a.sample(1); await a.overview(); await a.tap('[data-a=ovswitch]'); await a.p.waitForFunction(() => /what kind of book this is/.test(document.querySelector('#ov')?.textContent)); await a.tap('.ovbar .btn'); await a.ready(); assert.equal(a.asked.at(-1).scope, 'start'); assert.ok(a.asked.at(-1).opening.length > 1000 && !a.asked.at(-1).read); await a.ev(() => closeSheet()); ok('with nothing read it says what kind of book it is, from the opening');
  const x = await device({out: 1}); await x.ev(() => A.sample({dataset: {n: '0'}})); await x.p.waitForFunction(() => S.view === 'reader' && S.pages > 0); await x.ev(() => goSec(2)); await x.overview(); assert.match(await x.text(), /for ChatGPT answers/); assert.equal(await x.p.locator('.ovbar').count(), 0); assert.equal(x.asked.length, 0); assert.deepEqual(x.errs, []); ok('signed out, the usual words say why');

  // ---------- 9. other devices ----------
  await a.calm(); const key = id + '/talk/2.0-en', row = await a.ev(k => dbx.get('ans', k), key); assert.deepEqual(Object.keys(row).sort(), ['at', 'done', 'glance', 'qa', 'text', 'when']); assert.deepEqual(row.qa, []);
  for (const [w, h] of [[820, 1180], [1180, 820]]) {
    const b = await device({w, h}); await b.calm(); await b.open(id); await b.ev(async () => { await goSec(2); go(S.pages - 1, false); }); await b.c.setOffline(true); await b.overview(); await b.ready(); assert.equal(await b.p.getAttribute('[data-id="ov.words"]', 'aria-expanded'), 'true', 'there is room for the words');
    await b.tap('.ovbar .btn'); await b.p.waitForFunction(() => spoken.length > 1); assert.equal(await b.now(), await b.ev(() => spoken.length - 1)); await b.fits(w + 'x' + h); assert.equal(b.asked.length + b.narrated.length, 0);
    if (w > h) { assert.ok(await b.ev(() => side())); await b.tap('.ovs >> nth=20'); await wait(400); await b.ev(() => next(1)); await b.p.waitForFunction(() => speechSynthesis.speaking); assert.equal(await b.label(), 'Pause', 'turning the page beside it goes on'); }
    await b.ev(() => closeSheet()); await wait(700); assert.equal(await b.sounds(), 0); assert.deepEqual(b.errs, []); await b.c.close();
  }
  ok('a second device opens it from the account, offline, on an iPad upright and on its side');
  if (process.env.OLD) {
    const o = await device({old: path.resolve(process.env.OLD)}); await o.calm(); assert.equal(await o.ev(() => 'overview' in A), false, 'this really is the earlier app'); await o.open(id);
    assert.equal((await o.ev(k => dbx.get('ans', k), key)).text, row.text, 'the earlier app keeps the row'); await o.ev(async () => { await goSec(2); const s = sents()[2]; light(s.a, s.z); S.lens = null; open('pass', 'compact'); await A.lens({dataset: {k: 'highlight'}}); closeSheet(); open('toc', 'half'); closeSheet(); A.leave(); view('kept'); }); await o.calm(); await o.load(); await o.calm(); assert.deepEqual(o.errs, []);
    await a.calm(); assert.deepEqual(await a.ev(k => dbx.get('ans', k), key), row, 'and nothing happens to it'); assert.equal(await a.ev(() => kept().length), 1); ok('the earlier app syncs the same account, stores the row and passes over it');
  }
  assert.deepEqual(a.errs, []); ok('no script errors');
} catch (e) { for (const c of browser.contexts()) for (const p of c.pages()) console.log('at the failure:', (await p.evaluate(() => [S.view, S.kind, document.querySelector('#toast').textContent, document.querySelector('#body').innerText.slice(0, 300)].join(' | ')).catch(() => '')).replace(/\n/g, ' ')); throw e;
} finally { await browser.close(); kids.forEach(k => k.kill()); await wait(200); fs.rmSync(dir, {recursive: true, force: true}); }
