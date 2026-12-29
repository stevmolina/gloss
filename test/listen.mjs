// Listening: the sleep timer in a browser, and the iPhone app's own reading against a stand-in for its native half.
// Usage: PW=.../playwright-core/index.mjs EXE=.../chrome node test/listen.mjs [port] [web|app]   (after `node build.mjs`)
import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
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
  await p.click('#pp'); await p.clock.runFor(100); ok('and the sentence is where he goes on', (await state()).i === s.i && await ev(i => said.at(-1) === text().slice(sents()[i].a, sents()[i].z), s.i));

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

try {
  for (let i = 0; i < 80; i++) { if (await fetch(U + '/health').then(r => r.ok, () => false)) break; await wait(100); }
  if (only !== 'app') await web();
  assert.deepEqual(errors, []);
  console.log(`listen: ${count} checks passed`);
} finally { await browser.close(); kid.kill(); fs.rmSync(dir, {recursive: true, force: true}); }
