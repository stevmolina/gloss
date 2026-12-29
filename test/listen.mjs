// Listening: the sleep timer in a browser, and the iPhone app's own reading against a stand-in for its native half.
// Usage: PW=.../playwright-core/index.mjs EXE=.../chrome node test/listen.mjs [port] [web|app]   (after `node build.mjs`)
import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import http from 'node:http'; import {build} from 'esbuild'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const {chromium} = (m => m.default ?? m)(await import(process.env.PW || 'playwright-core'));
const port = +process.argv[2] || 8700, only = process.argv[3], U = `http://localhost:${port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-listen-')), wait = ms => new Promise(r => setTimeout(r, ms));
let count = 0; const ok = (name, value = true) => { assert.ok(value, name); count++; console.log('ok   ' + name); };
const kid = spawn(process.execPath, ['server.mjs'], {env: {...process.env, PORT: port, DATA: dir, PUBLIC_URL: U, AI_BASE: `http://localhost:${port + 2}`, AI_KEY: 'none', PASSWORD: 'correct horse battery'}, stdio: ['ignore', 'ignore', 'inherit']});
const browser = await chromium.launch({executablePath: process.env.EXE, args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required']}), errors = [];

// A voice for the browser that takes two seconds a sentence.
const VOICE = () => {
  window.said = []; let timer;
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  Object.defineProperty(window, 'speechSynthesis', {value: {getVoices: () => [], speak(u) { said.push(u.text); clearTimeout(timer); timer = setTimeout(() => u.onend?.(), 2000); }, cancel() { clearTimeout(timer); }}});
};

async function web() {
  const c = await browser.newContext({viewport: {width: 393, height: 852}, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block'}), p = await c.newPage();
  p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(e.message));
  await p.clock.install(); await p.addInitScript(VOICE);
  await p.goto(U); await p.waitForFunction(() => window.S?.view && window.sync?.st.info); await p.click('[data-a=nome]');
  const ev = (f, a) => p.evaluate(f, a);
  // The book: two chapters in the first section, a third one in the second.
  await ev(async () => {
    const lines = (from, n) => Array.from({length: n}, (_, i) => `Sentence number ${from + i} walks slowly along the river bank today.`);
    const secs = [lines(1, 16), lines(17, 8)], texts = secs.map(l => l.join('\n') + '\n');
    const b = {id: 'river', t: 'The River', a: 'A. Writer', lang: 'en', toc: [{t: 'One', s: 0, o: 0, d: 0}, {t: 'Two', s: 0, o: texts[0].indexOf('Sentence number 9 '), d: 0}, {t: 'Three', s: 1, o: 0, d: 0}], lens: texts.map(t => t.length), idx: {}, start: 0, added: Date.now()};
    for (const [n, l] of secs.entries()) await dbx.put('secs', 'river/0000' + n, {html: l.map(t => `<p>${t}</p>`).join('\n') + '\n', text: texts[n], ids: {}});
    BOOKS().river = b; S.voice = 'device';
    await A.open({dataset: {id: 'river'}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet();
  });
  const moon = () => ev(() => { const b = document.querySelector('#player [data-a=sleep]'), r = b.getBoundingClientRect(); return {label: b.getAttribute('aria-label'), text: b.textContent.trim(), w: r.width, h: r.height}; });
  const state = () => ev(() => S.play && {on: S.play.on, i: S.play.i, s: S.s});
  const pick = async name => { await p.click('#player [data-a=sleep]'); await p.clock.runFor(600); await p.click(`#body [data-a=sleepset] >> text=${name}`); await p.clock.runFor(600); };
  const listen = async n => { await ev(async n => { if (S.play) A.stop(); if (S.s) await goSec(0); const s = sents()[n]; go(pageOf(s.a), false); S.anchor = s.a; A.listen(); }, n); await p.clock.runFor(100); };
  const fits = () => ev(() => [...document.querySelectorAll('#player button')].every(b => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth; }));

  await listen(0);
  let m = await moon(); ok('the player has a moon that says the timer is off', m.label === 'Sleep timer, off' && m.w >= 44 && m.h >= 44);
  ok('the player fits', await fits());
  await p.setViewportSize({width: 375, height: 667}); await p.clock.runFor(600); ok('and on the smallest phone', await fits()); await p.setViewportSize({width: 393, height: 852}); await p.clock.runFor(600);
  await p.click('#player [data-a=sleep]'); await p.clock.runFor(600);
  assert.deepEqual(await ev(() => [...document.querySelectorAll('#body [data-a=sleepset]')].map(b => b.textContent.trim() + (b.getAttribute('aria-pressed') === 'true' ? '*' : ''))), ['Off*', '15 min', '30 min', '45 min', 'End of chapter']); ok('the sheet has the five choices');
  await p.click('#body [data-a=sleepset] >> text=15 min'); await p.clock.runFor(600);
  m = await moon(); ok('choosing closes the sheet and the button shows the minutes', !await ev(() => S.kind) && m.text === '15' && m.label === 'Sleep timer, 15 minutes left');
  ok('the player still fits with a number', await fits());
  await p.clock.fastForward('03:00'); await p.clock.runFor(600); ok('three minutes later it shows 12', (await moon()).text === '12');
  await p.click('#pp'); await p.clock.fastForward('30:00'); await p.clock.runFor(600);
  ok('pausing by hand stops the clock', (await moon()).text === '12' && !(await state()).on);
  await p.click('#pp'); await p.clock.runFor(100); ok('playing goes on with it', (await moon()).text === '12' && (await state()).on);
  await p.clock.fastForward('12:10'); await p.clock.runFor(1000);
  let s = await state(); m = await moon(); ok('at the end it pauses, keeps the player and turns itself off', s && !s.on && m.label === 'Sleep timer, off' && await p.isVisible('#player'));
  await p.click('#pp'); await p.clock.runFor(100); ok('and the sentence is where reading goes on', (await state()).i === s.i && await ev(i => said.at(-1) === text().slice(sents()[i].a, sents()[i].z), s.i));

  await pick('30 min'); await ev(() => A.stop()); await listen(0); ok('Done ends the timer', (await moon()).label === 'Sleep timer, off');

  // End of a chapter that ends in the middle of a section.
  await listen(6); await pick('End of chapter'); ok('the button says it stops with the chapter', (await moon()).label === 'Sleep timer, end of chapter');
  for (let k = 0; k < 6; k++) await p.clock.runFor(2000);
  s = await state(); ok('it pauses before the next chapter is read', !s.on && s.s === 0 && await ev(i => text().slice(sents()[i].a).startsWith('Sentence number 9 '), s.i) && !await ev(() => said.some(t => t.includes('number 9 '))) && (await moon()).label === 'Sleep timer, off');
  // And one that ends with its section.
  await ev(() => { said.length = 0; }); await listen(14); await pick('End of chapter');
  for (let k = 0; k < 6; k++) await p.clock.runFor(2000);
  s = await state(); ok('or before the next section', !s.on && s.s === 1 && s.i === 0 && await ev(() => said.some(t => t.includes('number 16 ')) && !said.some(t => t.includes('number 17 '))));
  await pick('30 min'); await p.reload(); await p.waitForFunction(() => window.S?.view && window.sync?.st.info);
  await ev(async () => { S.voice = 'device'; await A.open({dataset: {id: 'river'}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet(); A.listen(); }); await p.clock.runFor(100);
  ok('a restart forgets the timer', (await moon()).label === 'Sleep timer, off');

  // Ready audio: it fades over the last seconds, and one clip never runs into the next chapter.
  const asked = [];
  await p.route('**/api/ai', r => { const b = r.request().postDataJSON(); asked.push(b.text); r.fulfill({json: {audio: Buffer.alloc(24000 * 2 * 60).toString('base64')}}); });
  await ev(() => A.stop()); assert.equal((await c.request.post(U + '/auth/password', {headers: {origin: U, 'x-gloss': '1'}, data: {password: 'correct horse battery'}})).status(), 200);
  await p.reload(); await p.waitForFunction(() => window.Who?.user?.owner);
  await ev(async () => { await A.open({dataset: {id: 'river'}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet(); await goSec(0); go(0, false); S.voice = ''; window.ramps = []; const P = AudioParam.prototype, f = P.linearRampToValueAtTime; P.linearRampToValueAtTime = function (v, t) { ramps.push(v); return f.call(this, v, t); }; A.listen(); });
  await p.waitForFunction(() => S.play?.source);
  ok('a clip stops where the next chapter starts', /number 8 /.test(asked[0]) && !/number 9 /.test(asked[0]));
  await pick('15 min'); await p.clock.fastForward('14:56'); await p.clock.runFor(600); ok('it fades out before the end', await ev(() => ramps.includes(0) && S.play.on));
  await p.clock.runFor(5000); ok('then pauses, with the sound back for next time', await ev(() => !S.play.on && S.play.gain.gain.value === 1));
  await c.close();
}

// ---------- the iPhone app ----------
// A stand-in for ios/App/App/Listening.swift: it holds the queue and reads it by a clock of its own, four seconds a sentence.
// It lives in sessionStorage, so it goes on when the page is loaded again, as the phone does when the page is gone.
const PHONE = withPlugin => {
  const P = JSON.parse(sessionStorage.getItem('phone') || 'null') || {session: null, state: 'idle', items: [], clips: [], i: 0, rate: 1, voice: '', minutes: 0, left: 0, part: 0, calls: [], place: null, end: null, kill: false, deaf: false};
  const save = () => sessionStorage.setItem('phone', JSON.stringify(P));
  let listener;
  const now = () => { const x = P.items[P.i]; return {session: P.session, book: P.book, state: P.state, id: P.i, s: x?.s, a: x?.a, timer: {minutes: P.minutes, left: P.left}}; };
  const emit = (type = 'state') => { save(); if (!P.deaf) listener?.({type, ...now()}); };
  const mark = () => { const x = P.items[P.i]; if (x) P.place = {book: P.book, s: x.s, a: x.a, at: Date.now()}; };
  const timer = m => { P.minutes = m; P.left = m > 0 ? m * 60 : 0; P.end = m < 0 && P.items[P.i] ? [P.items[P.i].s, P.items[P.i].c] : null; };
  const go = i => { P.i = i; P.part = 0; mark(); };
  const methods = {
    start(o) { Object.assign(P, {session: o.session, book: o.book, title: o.title, author: o.author, cover: o.cover, chapters: o.chapters, items: o.items, rate: o.rate, voice: o.voice, clips: [], state: 'playing', sent: o}); go(o.index); if (o.timer !== undefined) timer(o.timer); (o.clips || []).forEach(c => methods.clip({...c, session: o.session})); emit('sentence'); },
    add(o) { if (o.session === P.session) P.items.push(...o.items); },
    clip(o) { if (o.session === P.session) P.clips.push({first: o.first, last: o.last, bytes: atob(o.pcm).length}); },
    play() { if (P.session && P.state !== 'ended') { P.state = 'playing'; emit(); } },
    pause() { if (P.state === 'playing') { P.state = 'paused'; emit(); } },
    back() { go(Math.max(0, P.i - 1)); emit('sentence'); },
    tune(o) { P.rate = o.rate; },
    timer(o) { timer(o.minutes); emit(); },
    stop() { if (P.kill) return; P.state = 'idle'; P.session = null; timer(0); },
    state() { return P.session ? now() : {state: 'idle'}; },
    place() { const p = P.place; P.place = null; return p || {}; },
    voices() { return {voices: [{id: 'com.apple.voice.enhanced.en-US.Ava', name: 'Ava', lang: 'en-US'}, {id: 'com.apple.voice.compact.es-ES.Monica', name: 'Mónica', lang: 'es-ES'}]}; }
  };
  window.phone = {
    P,
    // Seconds of reading. A page that is asleep hears nothing of it.
    run(seconds) {
      for (let k = 0; k < seconds && P.state === 'playing'; k++) {
        if (P.minutes > 0 && --P.left <= 0) { timer(0); P.state = 'paused'; emit(); break; }
        P.part += P.rate;
        if (P.part < 4) continue;
        const n = P.items[P.i + 1];
        if (!n) { P.state = 'ended'; emit(); break; }
        go(P.i + 1);
        if (P.minutes < 0 && (n.s > P.end[0] || n.s === P.end[0] && n.c > P.end[1])) { timer(0); P.state = 'paused'; emit(); break; }
        emit('sentence');
      }
      save();
    },
    // The lock screen's buttons.
    press(name) { methods[name](); save(); }
  };
  const header = (name, list) => ({name, methods: [...list.map(n => ({name: n, rtype: 'promise'})), {name: 'addListener', rtype: 'callback'}, {name: 'removeListener', rtype: 'promise'}]});
  window.webkit = {messageHandlers: {bridge: {postMessage() {}}}};
  window.Capacitor = {
    PluginHeaders: [header('Gloss', ['paint', 'ready', 'tap', 'done']), header('GlossAccount', ['signIn', 'token']), header('GlossPlan', ['planAction']), ...(withPlugin ? [header('GlossListen', Object.keys(methods))] : [])],
    nativePromise: async (plugin, method, options) => { if (plugin !== 'GlossListen') return {value: ''}; P.calls.push(method); const r = methods[method](structuredClone(options || {})); save(); return structuredClone(r || {}); },
    nativeCallback: (plugin, method, options, callback) => { if (plugin === 'GlossListen') listener = callback; return '1'; }
  };
};

// The app's own build, served as the phone serves it, with the test's handles left in.
async function appServer() {
  const live = `http://localhost:${port + 1}`;
  await new Promise((done, no) => spawn(process.execPath, ['build.mjs', 'app'], {env: {...process.env, GLOSS_API: live + '/api/ai'}, stdio: ['ignore', 'ignore', 'inherit']}).on('exit', c => c ? no(Error('build failed')) : done()));
  const handles = {name: 'handles', setup: b => b.onLoad({filter: /web\/app\.js$/}, a => ({contents: fs.readFileSync(a.path, 'utf8').replace("if (!__APP__ && location.hostname === 'localhost') Object.assign(window, {", "if (location.hostname === 'localhost') Object.assign(window, {LIB, "), loader: 'js'}))};
  const js = (await build({entryPoints: ['web/app.js'], bundle: true, write: false, format: 'esm', charset: 'utf8', define: {__APP__: 'true', __SERVER__: JSON.stringify(live), __VERSION__: '"0"'}, plugins: [handles]})).outputFiles[0].text;
  const root = path.resolve('dist-app'), name = fs.readFileSync(root + '/index.html', 'utf8').match(/\/a\/\w+\.js/)[0];
  const types = {html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', epub: 'application/epub+zip'};
  const server = http.createServer((q, r) => {
    const u = q.url.split('?')[0], file = path.join(root, u === '/' ? 'index.html' : u);
    const body = u === name ? js : u === '/voice/v1/reader.js' ? 'onmessage = () => postMessage(new Float32Array(2400));' : file.startsWith(root) && fs.existsSync(file) && fs.statSync(file).isFile() ? fs.readFileSync(file) : null;
    if (body === null) { r.writeHead(404); return r.end(); }
    r.writeHead(200, {'content-type': types[file.split('.').pop()] || 'application/octet-stream'}); r.end(body);
  });
  await new Promise(done => server.listen(port + 1, done));
  return server;
}

async function device(plugin = true) {
  const c = await browser.newContext({viewport: {width: 393, height: 852}, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block'}), p = await c.newPage();
  p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(VOICE); await p.addInitScript(PHONE, plugin);
  await p.goto(`http://localhost:${port + 1}/`); await p.waitForFunction(() => window.S?.view && window.sync?.st.info !== undefined); await p.click('[data-a=nome]');
  const d = {p, c, ev: (f, a) => p.evaluate(f, a),
    // A long book: 60 sections of 30 sentences, two chapters in the first.
    add: (id, lang = 'en', sections = 60) => p.evaluate(async ([id, lang, sections]) => {
      const texts = Array.from({length: sections}, (_, n) => Array.from({length: 30}, (_, i) => `Sentence number ${n * 30 + i + 1} walks slowly along the river bank today.`).join('\n') + '\n');
      const toc = [{t: 'One', s: 0, o: 0, d: 0}, {t: 'Two', s: 0, o: texts[0].indexOf('Sentence number 9 '), d: 0}, ...texts.slice(1).map((_, n) => ({t: 'Part ' + (n + 3), s: n + 1, o: 0, d: 0}))];
      const b = {id, t: 'The River', a: 'A. Writer', lang, toc, lens: texts.map(t => t.length), idx: {}, start: 0, added: Date.now()};
      for (const [n, t] of texts.entries()) await dbx.put('secs', id + '/' + String(n).padStart(5, '0'), {html: t.trim().split('\n').map(l => `<p>${l}</p>`).join('\n') + '\n', text: t, ids: {}});
      await dbx.put('books', id, b); BOOKS()[id] = b;
    }, [id, lang, sections]),
    open: id => p.evaluate(async id => { await A.open({dataset: {id}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet(); }, id),
    phone: () => p.evaluate(() => { const {sent, ...P} = window.phone.P; return P; }),
    run: async n => { await p.evaluate(n => window.phone.run(n), n); await wait(250); },
    listen: async () => { await p.evaluate(() => A.listen()); await p.waitForFunction(() => window.phone.P.state === 'playing' && S.play?.on); await wait(200); },
    // The sentence the page shows as the one being read.
    at: () => p.evaluate(() => S.play && {s: S.s, i: S.play.i, on: S.play.on, text: text().slice(sents()[S.play.i].a, sents()[S.play.i].z), seen: pageOf(sents()[S.play.i].a) === S.page, pos: BOOKS()[S.book].pos}),
    sleepy: on => p.evaluate(on => { window.phone.P.deaf = on; Object.defineProperty(document, 'hidden', {configurable: true, get: () => on}); document.dispatchEvent(new Event('visibilitychange')); }, on),
    label: () => p.evaluate(() => document.querySelector('#player [data-a=sleep]').getAttribute('aria-label')),
    pick: async name => { await p.click('#player [data-a=sleep]'); await wait(300); await p.click(`#body [data-a=sleepset] >> text=${name}`); await wait(300); }
  };
  return d;
}
const number = t => +t.match(/number (\d+) /)[1];

async function app() {
  const server = await appServer();
  try {
    // An older app without the new part reads as before.
    const old = await device(false); await old.add('river'); await old.open('river'); await old.ev(() => { S.voice = 'device'; A.listen(); });
    await old.p.waitForFunction(() => said.length); ok('an app without the new part reads in the page, as before', (await old.phone()).calls.length === 0);
    await old.c.close();

    const d = await device(); await d.add('river'); await d.open('river');
    await d.ev(() => { go(1, false); }); const top = await d.ev(() => sents()[sentAt(S.anchor) + (sents()[sentAt(S.anchor)].a < S.anchor - 2 ? 1 : 0)].a);
    await d.listen();
    let P = await d.phone(), sent = await d.ev(() => window.phone.P.sent);
    const chars = sent.items.slice(sent.index).reduce((n, x) => n + x.z - x.a, 0);
    ok('the sentences from here go to the phone, about an hour of them', sent.items[sent.index].a === top && sent.items.every((x, i) => x.id === i && x.text.length === x.z - x.a && x.lang === 'en') && chars > 55000 && chars < 61000);
    ok('with the chapters that follow', new Set(sent.items.map(x => x.s)).size > 20 && new Set(sent.items.filter(x => x.s === 0).map(x => x.c)).size === 2);
    ok('a few from before, for Back', sent.index > 0 && sent.index <= 5);
    ok('and what the lock screen shows', sent.title === 'The River' && sent.author === 'A. Writer' && sent.chapters[1] === 'Two' && sent.cover.length > 1000 && sent.cover.startsWith('/9j/') && sent.rate === 1 && sent.voice === '' && sent.timer === 0);
    await d.p.waitForFunction(() => window.phone.P.clips.length >= 3);
    P = await d.phone(); ok('ready audio goes ahead, a few runs only', P.clips.length === 3 && P.clips[0].first === sent.index && P.clips[0].bytes === 4800 && P.clips[1].first === P.clips[0].last + 1);
    ok('a run stays inside its chapter', P.clips.every(c => sent.items[c.first].c === sent.items[c.last].c && sent.items[c.first].s === sent.items[c.last].s));
    ok('the page does not read as well', await d.ev(() => said.length === 0 && !S.play.source));

    await d.run(20); let a = await d.at(); ok('the page follows the phone', a.text === sent.items[(await d.phone()).i].text && a.seen && number(a.text) === number(sent.items[sent.index].text) + 5);
    // Asleep for ten minutes, then awake again.
    await d.sleepy(true); await d.run(600); const before = await d.at(); ok('a page that is asleep stays where it was', before.i === a.i);
    await d.sleepy(false); await d.p.waitForFunction(() => S.s > 0); await wait(400);
    P = await d.phone(); a = await d.at(); const item = P.items[P.i];
    ok('waking, it goes to the sentence being read', a.s === item.s && a.text === item.text && a.seen && a.on);
    ok('and saves the place', a.pos.s === item.s && a.pos.o > 0 && a.pos.o <= item.a);
    ok('a sleeping page keeps the queue topped up once awake', await (async () => { await d.sleepy(true); await d.run(2400); await d.sleepy(false); await d.p.waitForFunction(() => window.phone.P.calls.includes('add')); const q = await d.phone(); return q.items.slice(q.i).reduce((n, x) => n + x.z - x.a, 0) > 30000 && q.items.every((x, i) => x.id === i); })());

    await d.p.click('[data-a=rate]'); await wait(200); ok('speed goes to the phone', (await d.phone()).rate === 1.2);
    await d.p.click('#pp'); await wait(200); const held = (await d.phone()).i; await d.run(60); ok('pause holds it', (await d.phone()).i === held && (await d.phone()).state === 'paused');
    await d.p.click('[data-a=rew]'); await wait(400); ok('back goes one sentence, on the phone and on the page', (await d.phone()).i === held - 1 && (await d.at()).text === (await d.phone()).items[held - 1].text);
    await d.p.click('#pp'); await wait(200); ok('and play goes on', (await d.phone()).state === 'playing');
    await d.ev(() => phone.press('pause')); await wait(300); ok('pausing from the lock screen shows in the player', !(await d.at()).on && await d.p.getAttribute('#pp', 'aria-label') === 'Play');
    await d.ev(() => phone.press('play')); await wait(300); ok('and playing again', (await d.at()).on);

    await d.pick('15 min'); P = await d.phone(); ok('the phone keeps the timer', P.minutes === 15 && await d.label() === 'Sleep timer, 15 minutes left');
    await d.run(200); ok('the button counts down with it', /1[12] minutes left/.test(await d.label()), await d.label());
    await d.sleepy(true); await d.run(1200); await d.sleepy(false); await wait(400);
    ok('it ends while the page sleeps', (await d.phone()).state === 'paused' && !(await d.at()).on && await d.label() === 'Sleep timer, off');
    await d.p.click('#pp'); await wait(200); await d.pick('End of chapter'); const chapter = (await d.phone()).items[(await d.phone()).i].s; await d.run(400); await wait(300);
    a = await d.at(); ok('end of chapter stops before the next one', !a.on && a.s === chapter + 1 && a.i === 0 && await d.label() === 'Sleep timer, off');

    // Another voice starts the queue again, with the timer left alone.
    await d.p.click('#pp'); await wait(200); await d.pick('30 min'); await d.run(100);
    const session = (await d.phone()).session;
    await d.ev(() => { A.me(); A.pd({dataset: {k: 'reading'}}); }); await wait(300);
    ok('the voices offered are the phone’s own, for the book’s language', await d.ev(() => [...document.querySelectorAll('[data-c=voice] option')].map(o => o.textContent).join()).then(t => /Ava/.test(t) && !/Mónica/.test(t)));
    await d.p.selectOption('[data-c=voice]', 'com.apple.voice.enhanced.en-US.Ava'); await d.p.waitForFunction(s => window.phone.P.session !== s, session); await wait(300);
    P = await d.phone(); ok('choosing one starts again there, without its audio, the timer going on', P.voice === 'com.apple.voice.enhanced.en-US.Ava' && P.clips.length === 0 && P.minutes === 30 && P.left < 1800 - 90);
    await d.ev(() => { closeSheet(); S.voice = ''; });

    // Another voice is still on its way when he pauses, or is done: the old reading does not go on by itself.
    const change = v => d.ev(v => { S.voice = v; document.querySelector('#pp').click(); document.querySelector('#pp').click(); document.querySelector('#pp').click(); }, v);
    await d.ev(() => { if (!S.play.on) A.pp(); }); await wait(200); await change('device'); await wait(400);
    ok('pausing while another voice is on its way stops the old one', (await d.phone()).state === 'paused' && !(await d.at()).on);
    await d.p.click('#pp'); await d.p.waitForFunction(() => window.phone.P.state === 'playing' && window.phone.P.voice === 'device'); await d.ev(() => { S.voice = ''; });

    // Gone with the book, the reader and the account.
    const idle = async name => { await wait(300); ok(name, (await d.phone()).state === 'idle' && !await d.ev(() => S.play)); };
    await d.p.click('[data-a=stop]'); await idle('Done stops the phone');
    await d.listen(); await d.ev(() => A.leave()); await idle('leaving the book stops it');
    await d.open('river'); await d.listen(); await d.ev(() => LIB.gone('river')); await idle('a book removed elsewhere stops it');
    await d.open('river'); await d.listen(); await d.ev(() => { Who.user = {acct: 'somebody else'}; LIB.who(); }); await idle('another account stops it');
    await d.ev(() => { Who.user = null; LIB.who(); });

    // The end of the book.
    await d.add('short', 'en', 1); await d.ev(() => A.leave()); await d.open('short'); await d.listen(); await d.run(400);
    ok('at the end of the book the player waits', !(await d.at()).on && (await d.at()).i === 29);
    const last = (await d.phone()).session; await d.p.click('#pp'); await d.p.waitForFunction(s => window.phone.P.session !== s && window.phone.P.state === 'playing', last); ok('and play reads the last sentence again');

    // Another language.
    await d.ev(() => A.leave()); await d.add('rio', 'es', 1); await d.open('rio'); await d.listen(); sent = await d.ev(() => window.phone.P.sent);
    ok('a Spanish book is read as Spanish', sent.items.every(x => x.lang === 'es'));
    await d.ev(() => A.leave()); await d.c.close();

    // The page is gone while the phone reads, and the app starts again.
    const e = await device(); await e.add('river'); await e.open('river'); await e.listen();
    await e.sleepy(true); await e.run(80); await e.ev(() => { phone.P.state = 'paused'; phone.P.kill = true; phone.run(0); sessionStorage.setItem('phone', JSON.stringify(phone.P)); });
    const reached = (await e.phone()).place; await e.p.reload(); await e.p.waitForFunction(() => window.S?.view && window.BOOKS?.().river);
    await e.p.waitForFunction(at => BOOKS().river.pos.o === at, reached.a); ok('the next start moves the place to where the phone got');
    await e.ev(() => { phone.P.kill = false; });
    await e.ev(() => A.leave?.()); await e.open('river'); await e.listen(); await e.sleepy(true); await e.run(80); await e.ev(async () => { phone.P.state = 'paused'; phone.P.kill = true; const b = BOOKS().river; b.pos = {s: 3, o: 0}; await dbx.put('books', 'river', b); phone.run(0); });
    await e.p.reload(); await e.p.waitForFunction(() => window.BOOKS?.().river && window.phone.P.calls.filter(c => c === 'place').length >= 2); await wait(600);
    ok('unless it was moved somewhere else meanwhile', await e.ev(() => BOOKS().river.pos.s === 3 && BOOKS().river.pos.o === 0));
    // Still reading when the page comes back.
    await e.ev(() => { phone.P.kill = false; }); await e.open('river'); await e.listen(); await e.pick('45 min'); await e.sleepy(true); await e.run(60); await e.ev(() => { phone.P.kill = true; phone.run(0); });
    const was = (await e.phone()).i; await e.p.reload(); await e.p.waitForFunction(() => window.S?.view === 'reader' && S.play?.on && window.phone.P.state === 'playing'); await wait(400);
    P = await e.phone(); a = await e.at(); ok('reading that is still going gets its player back', a.on && a.s === P.items[P.i].s && a.text === P.items[P.i].text && P.minutes === 45);
    await e.c.close();
  } finally { server.close(); }
}

try {
  for (let i = 0; i < 80; i++) { if (await fetch(U + '/health').then(r => r.ok, () => false)) break; await wait(100); }
  if (only !== 'app') await web();
  if (only !== 'web') await app();
  assert.deepEqual(errors, []);
  console.log(`listen: ${count} checks passed`);
} finally { await browser.close(); kid.kill(); fs.rmSync(dir, {recursive: true, force: true}); }
