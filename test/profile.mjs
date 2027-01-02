// The avatar, Profile and its screens, and Settings, in real browsers with a server, a stand-in Google and a stand-in AI of its own.
// Usage: PW=.../playwright-core/index.mjs EXE=.../chrome node test/profile.mjs [port]
import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const {chromium} = (m => m.default ?? m)(await import(process.env.PW || 'playwright-core'));
const port = +process.argv[2] || 8480, U = `http://localhost:${port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-profile-')), wait = ms => new Promise(r => setTimeout(r, ms));
let count = 0; const ok = (name, value = true) => { assert.ok(value, name); count++; console.log('ok   ' + name); };
const run = (f, a, env) => spawn(process.execPath, [f, ...a], {env: {...process.env, ...env}, stdio: ['ignore', 'ignore', 'inherit']});
const kids = [run('test/fake-google.mjs', [port + 1]), run('test/fake-ai.mjs', ['20'], {PORT: port + 2}), run('server.mjs', [], {PORT: port, DATA: dir, PUBLIC_URL: U, AI_BASE: `http://localhost:${port + 2}`, AI_KEY: 'none', GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret', TEST_GOOGLE: `http://localhost:${port + 1}`, OWNERS: 'home@example.com', SIGNUPS: 'open', PASSWORD: 'correct horse battery'})];
for (let i = 0; i < 80; i++) { if (await fetch(U + '/health').then(r => r.ok, () => false)) break; await wait(100); }
// Nothing on screen says how Gloss is built.
const TECH = /script|README|server|Gemini|Kokoro|token|API|key\b|\.mjs/i;
const plain = async (d, where) => { const t = await d.ev(() => [document.querySelector('#lib'), document.querySelector('#sheet.open'), document.querySelector('#toast')].filter(e => e && e.getClientRects().length).map(e => e.innerText + ' ' + [...e.querySelectorAll('[aria-label],[placeholder]')].map(x => (x.getAttribute('aria-label') || '') + ' ' + (x.getAttribute('placeholder') || '')).join(' ')).join(' ')); const found = t.match(TECH); assert.ok(!found, `${where} says “${found?.[0]}”: ${t.slice(Math.max(0, found?.index - 80), found?.index + 80)}`); };
const browser = await chromium.launch({executablePath: process.env.EXE, args: ['--no-sandbox', '--disable-dev-shm-usage']}), errors = [];

async function device(w = 393, h = 852) {
  const c = await browser.newContext({viewport: {width: w, height: h}, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block'}), p = await c.newPage();
  p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(e.message));
  await p.goto(U); await p.waitForFunction(() => window.S?.view && window.sync?.st.info); await plain({ev: (f, x) => p.evaluate(f, x)}, 'the welcome screen'); await p.click('[data-a=nome]');
  const d = {c, p,
    ev: (f, a) => p.evaluate(f, a),
    tap: async s => { await p.click(s); await wait(350); },
    body: () => p.evaluate(() => document.querySelector('#body').textContent),
    title: () => p.evaluate(() => document.querySelector('#body h3')?.textContent),
    avatar: () => p.evaluate(() => { const b = [...document.querySelectorAll('.mee')].find(b => b.getClientRects().length); return {label: b.getAttribute('aria-label'), dot: b.classList.contains('dot'), text: b.textContent}; }),
    label: l => p.waitForFunction(l => [...document.querySelectorAll('.mee')].some(b => b.getClientRects().length && b.getAttribute('aria-label') === l), l),
    close: async () => { await p.evaluate(() => S.kind && closeSheet()); await wait(120); },
    openProfile: async () => { await d.close(); await d.tap('.mee:visible'); await p.waitForSelector('#sheet.open #me'); await plain(d, 'Profile'); },
    page: async k => { await d.openProfile(); await d.tap(`#me [data-a=pd][data-k=${k}]`); await plain(d, k); },
    async google(email = 'home@example.com', name = 'Alex Reader') { await fetch(`http://localhost:${port + 1}/as`, {method: 'POST', body: JSON.stringify({sub: email, name, email, email_verified: true})}); await d.openProfile(); await p.click('#me .goog'); await p.waitForFunction(() => window.S?.view && window.Who?.user, null, {timeout: 15000}); await d.close(); },
    calm: async () => { await p.evaluate(async () => { await sync.run(); await sync.run(); }); await p.waitForFunction(() => !sync.st.busy && !sync.waiting() && !sync.st.up && !Object.keys(sync.st.down).length, null, {timeout: 25000}); },
    async sample(n) { await p.evaluate(n => A.sample({dataset: {n}}), String(n)); await p.waitForFunction(() => S.view === 'reader' && S.pages > 0, null, {timeout: 20000}); await wait(300); await d.close(); },
    lib: async () => { await d.close(); await p.evaluate(() => S.view === 'reader' ? A.leave() : view('lib')); await wait(200); }
  };
  return d;
}

try {
  const a = await device();
  // Never signed in.
  let v = await a.avatar();
  ok('the avatar says how to sign in, with no dot', v.label === 'Profile, Sign in' && !v.dot);
  ok('the bottom bar is Library, Kept and Friends', await a.ev(() => [...document.querySelectorAll('#tabs button')].filter(b => b.getClientRects().length).map(b => b.textContent).join()) === 'Library,Kept,Friends');
  ok('the empty library has a plus and no look button', await a.p.isVisible('#lib [data-a=add][aria-label="Add a book"]') && !await a.p.$('[data-a=look][aria-label="Change the look"]'));
  await a.openProfile();
  let t = await a.body();
  ok('signed out, Profile offers sign-in and the same rows', /Your books on every device/.test(t) && /Continue with Google/.test(t) && /Sign in/.test(t) && /Answers/.test(t) && /Reading/.test(t) && /Data/.test(t) && /About/.test(t) && !/Sign out/.test(t));
  await a.tap('#me [data-a=pd][data-k=answers]');
  ok('signed out on the web, Answers says where ChatGPT works', /ChatGPT\s*Sign in to ChatGPT in the Gloss app on your iPhone or iPad\./.test(await a.body()) && !await a.p.$('#body [data-a=addplan]'));
  await a.tap('[data-a=pback]');
  ok('back returns to Profile', /Your books on every device/.test(await a.body()));

  await a.openProfile();
  ok('signed out, the password waits behind one link', !await a.p.$('#me input[type=password]') && (await a.p.textContent('#me [data-a=other]')) === 'Other ways to sign in');
  await a.tap('#me [data-a=other]');
  ok('which opens the password, with no address on the web', await a.title() === 'Other ways to sign in' && /Sign in with a password/.test(await a.body()) && await a.p.isVisible('#body input[type=password]') && !await a.p.$('#body [data-a=server]'));
  await plain(a, 'Other ways to sign in');
  await a.p.fill('#body input[type=password]', 'wrong wrong wrong'); await a.tap('#body .pw .btn'); await a.p.waitForFunction(() => /isn’t right/.test(document.querySelector('#mm').textContent));
  await plain(a, 'a wrong password'); ok('a wrong password is said plainly');
  await a.tap('[data-a=pback]'); ok('and back to Profile', await a.title() === 'Your books on every device');
  await a.tap('#me [data-a=other]'); await a.p.fill('#body input[type=password]', 'correct horse battery'); await a.tap('#body .pw .btn'); await a.p.waitForFunction(() => window.Who.user?.owner);
  await a.openProfile(); ok('the password signs in, and Profile says so plainly', /Signed in with a password/.test(await a.body()));
  await a.tap('#me [data-a=out2]'); await a.p.waitForFunction(() => !window.Who.user);

  // Signed in.
  await a.google(); await a.sample(0); await a.lib(); await a.calm();
  ok('one book leaves no empty shelf heading and no add tile', await a.ev(() => !/On the shelf/.test(document.querySelector('#lib').textContent) && !document.querySelector('#lib .grid [data-a=add], #lib .plus')));
  await a.label('Profile, Synced'); v = await a.avatar();
  ok('synced shows the initial and no dot', v.text === 'A' && !v.dot);
  await a.openProfile(); t = await a.body();
  ok('Profile shows who, and one line about sync', /Alex Reader/.test(t) && /home@example\.com/.test(t) && /Synced just now/.test(t) && /Sign out/.test(t));

  // Every row opens and goes back.
  for (const [k, title, has] of [['sync', 'Sync', /Last synced.*Sync now/s], ['answers', 'Answers', /My language.*Saved prompts.*Open answers in/s], ['reading', 'Reading', /Look.*Pause at the end of a chapter/s], ['data', 'Data', /Books and notes.*no limit/s], ['about', 'About', /Hold a sentence.*Version\s*0\.1\.0$/s]]) {
    await a.page(k);
    const back = await a.p.$('#body [data-a=pback]'), box = await back.boundingBox();
    ok(`${title} opens, with a back row of 44px or more`, await a.title() === title && has.test(await a.body()) && /Profile/.test(await back.textContent()) && box.height >= 44);
    await a.tap('[data-a=pback]');
    ok(`${title} goes back, and the focus is on its row`, await a.ev(k => !!document.querySelector('#me [data-a=pd][data-k=answers]') && document.activeElement?.dataset.k === k, k));
  }
  await a.page('reading');
  const voices = await a.ev(() => [...document.querySelectorAll('#body select[data-c=voice] option')].map(o => o.value));
  ok('Reading offers Automatic, the device voice and Kokoro', voices.slice(0, 3).join() === ',device,kokoro' && /Automatic.*Device voice.*Offline voice \(English and Spanish\)/s.test(await a.body()));
  await a.p.selectOption('#body select[data-c=voice]', 'kokoro');
  ok('the chosen voice is kept', await a.ev(() => S.voice === 'kokoro'));
  await a.p.selectOption('#body select[data-c=voice]', ''); await a.tap('[data-a=pback]');
  await a.page('reading'); await a.tap('#body [data-a=look]');
  ok('Look opens with a way back to Reading', await a.p.isVisible('#body .lks') && /Reading/.test(await a.p.textContent('#body [data-a=pback]')));
  await a.tap('#body [data-a=setlook][data-k=slate]');
  ok('choosing a look keeps the way back', await a.ev(() => S.look === 'slate' && !!document.querySelector('#body [data-a=pback]')));
  await a.tap('[data-a=pback]'); ok('back to Reading', await a.title() === 'Reading' && /Slate/.test(await a.body()));
  await a.tap('[data-a=pback]'); ok('and back to Profile, which names the look', /Reading\s*Slate/.test(await a.body()));
  await a.page('answers'); await a.tap('#body [data-a=myprompts]');
  ok('Saved prompts opens', await a.title() === 'Saved prompts');
  await a.tap('#body [data-a=promptback]'); ok('and returns to Answers', await a.title() === 'Answers');

  // The Text sheet in the reader.
  await a.close(); await a.tap('#lib [data-a=open] >> nth=0'); await a.p.waitForFunction(() => S.view === 'reader' && S.pages > 0); await wait(300); await a.close();
  await a.ev(() => open('type', 'half')); await wait(300); t = await a.body();
  ok('Text holds only what changes the page', /Look/.test(t) && /Line spacing/.test(t) && /More settings/.test(t) && !/My language|Saved prompts|Open answers in|Pause at the end/.test(t));
  await a.tap('#body [data-a=pd][data-k=reading]');
  ok('More settings opens Reading with a way back to Text', await a.title() === 'Reading' && /Text/.test(await a.p.textContent('#body [data-a=pback]')));
  await a.tap('[data-a=pback]'); ok('back to Text', await a.ev(() => S.kind === 'type'));
  await a.tap('#body [data-a=look]'); await a.tap('[data-a=pback]'); ok('Look from Text goes back to Text', await a.ev(() => S.kind === 'type'));
  await a.lib();

  // Settings changed here reach another device.
  const b = await device(); await b.google(); await b.calm();
  await a.page('reading'); await a.tap('#body [data-a=set][data-k=pauseEnd][data-n="0"]');
  ok('the choice shows as chosen', await a.ev(() => document.querySelector('#body [data-k=pauseEnd][data-n="0"]').getAttribute('aria-pressed') === 'true'));
  await a.page('answers'); await a.p.selectOption('#body select[data-c=lang]', 'fr'); await wait(300);
  ok('choosing a language offers explanations in it', /Explain things in.*French/s.test(await a.body()));
  await a.tap('#body [data-a=set][data-k=mine][data-n="1"]'); await a.tap('#body [data-a=set][data-k=openIn][data-n="2"]');
  await a.close(); await a.calm(); await b.calm();
  ok('settings changed in Profile reach a second device', await b.ev(() => S.pauseEnd === 0 && S.lang === 'fr' && S.mine === 1 && S.look === 'slate' && S.openIn === 0));
  await b.c.close();

  // ChatGPT: signed in only when the server says so, and never how it is set up.
  let answers;
  await a.p.route('**/api/me', async r => { const x = await r.fetch(), j = await x.json(); if (j.user) { if (answers === undefined) delete j.user.answers; else j.user.answers = answers; } await r.fulfill({response: x, json: j}); });
  for (const [str, value] of [[undefined, 'On'], ['ChatGPT connected · Gemini backup', 'ChatGPT'], ['ChatGPT connected · Gemini for quick answers', 'ChatGPT'], ['Gemini · ChatGPT disconnected', 'On'], ['Gemini · Reconnect ChatGPT', 'On'], ['Gemini · ChatGPT unavailable', 'On'], ['Gemini', 'On']]) {
    answers = str; await a.ev(() => sync.refresh()); await a.openProfile();
    ok(`${str ?? 'no string'}: the row says ${value}`, await a.ev(() => document.querySelector('#me [data-k=answers] i').textContent) === value);
    await a.tap('#me [data-a=pd][data-k=answers]'); const state = await a.ev(() => document.querySelector('#aistate').textContent);
    ok(`${str ?? 'no string'}: and ChatGPT is one plain row`, value === 'ChatGPT' ? state === 'ChatGPTSigned in' : state === 'ChatGPTSign in to ChatGPT in the Gloss app on your iPhone or iPad.');
    await plain(a, 'Answers');
  }
  await a.p.unroute('**/api/me'); await a.ev(() => sync.refresh());

  // A failed sync never hides the account.
  await a.lib(); await a.p.route('**/api/sync', r => r.fulfill({status: 503, json: {error: 'failed'}})); await a.ev(() => sync.run()); await a.label('Profile, Sync failed');
  ok('a failed sync shows a dot', (await a.avatar()).dot); await a.openProfile(); await plain(a, 'a failed sync'); await a.close();
  await a.openProfile(); t = await a.body();
  ok('the avatar still opens Profile, with the reason and Try again', /Alex Reader/.test(t) && /Your changes are safe on this device/.test(t) && /Try again/.test(t));
  await a.p.unroute('**/api/sync'); await a.tap('#me [data-a=syncnow]'); await a.p.waitForFunction(() => !/Try again/.test(document.querySelector('#me').textContent));
  await a.close(); await a.label('Profile, Synced'); ok('Try again recovers and the dot goes', !(await a.avatar()).dot);

  for (const code of ['storage', 'space']) { await a.p.route('**/api/sync', r => r.fulfill({status: 413, json: {error: code}})); await a.ev(() => sync.run()); await a.page('sync'); await plain(a, code); await a.openProfile(); await plain(a, code + ' on Profile'); await a.p.unroute('**/api/sync'); await a.ev(() => sync.retrySync()); await a.calm(); }

  // Offline with something to send.
  await a.c.setOffline(true); await a.label('Profile, Offline, will sync later');
  ok('offline with nothing to send has no dot', !(await a.avatar()).dot);
  await a.page('reading'); await a.tap('#body [data-a=set][data-k=pauseEnd][data-n="1"]'); await a.close();
  await a.p.waitForFunction(() => document.querySelector('#lib .mee').classList.contains('dot'));
  await a.openProfile(); ok('offline with changes shows a dot and counts them', /Offline, 1 change to send/.test(await a.body()));
  await a.c.setOffline(false); await a.close(); await a.calm();

  // Large text on a narrow phone.
  await a.p.setViewportSize({width: 375, height: 667}); await a.ev(() => { document.documentElement.style.fontSize = '24px'; });
  await a.lib();
  const sideways = () => a.ev(() => { const e = S.kind ? document.querySelector('#body') : document.querySelector('#lib'); return e.scrollWidth > e.clientWidth || [...document.querySelectorAll('.mee, [data-a=add]')].some(b => b.getClientRects().length && b.getBoundingClientRect().right > innerWidth); });
  ok('no sideways scroll in Library', !await sideways());
  await a.openProfile(); ok('no sideways scroll in Profile', !await sideways());
  for (const k of ['sync', 'answers', 'reading', 'data', 'about']) { await a.page(k); ok('no sideways scroll in ' + k, !await sideways()); }
  await a.ev(() => { document.documentElement.style.fontSize = ''; }); await a.p.setViewportSize({width: 393, height: 852});

  // Long titles stay clear of the plus and the avatar.
  await a.p.setViewportSize({width: 375, height: 667}); await a.lib();
  for (const [kind, name] of [['a long title', 'The Remarkable and Curious Voyages of a Very Patient Reader'], ['one long word', 'Pneumonoultramicroscopics']]) for (const look of ['clear', 'ink', 'slate', 'harbour']) {
    const bad = await a.ev(([look_, name]) => {
      const b = Object.values(BOOKS())[0], was = b.t; window.look(look_, 'paper'); b.t = name; view('lib'); document.querySelector('#lib').scrollTop = 0;
      const buttons = [...document.querySelectorAll('.mee, #lib [data-a=add]')].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect()), out = [], walk = document.createTreeWalker(document.querySelector('#lib'), NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode());) { if (!n.textContent.includes(name)) continue; const r = document.createRange(); r.selectNodeContents(n); let box = n.parentElement.getBoundingClientRect(); const clips = getComputedStyle(n.parentElement).overflow !== 'visible';
        for (const q of r.getClientRects()) { const right = clips ? Math.min(q.right, box.right) : q.right; if (right > innerWidth + 1) out.push('off screen'); if (buttons.some(x => q.left < x.right && right > x.left && q.top < x.bottom && q.bottom > x.top)) out.push('under a button'); } }
      b.t = was; return [...new Set(out)];
    }, [look, name]);
    ok(`${look}: ${kind} stays clear of the corner at 375${bad.length ? ' (' + bad.join() + ')' : ''}`, !bad.length);
  }
  await a.p.setViewportSize({width: 393, height: 852}); await a.ev(() => { window.look('clear', 'paper'); view('lib'); });

  // Every button with only a picture has a name.
  const nameless = () => a.ev(() => [...document.querySelectorAll('button')].filter(b => b.getClientRects().length && !b.textContent.trim() && !b.getAttribute('aria-label')).map(b => b.outerHTML.slice(0, 80)));
  await a.lib(); let bad = await nameless(); await a.openProfile(); bad.push(...await nameless()); for (const k of ['sync', 'answers', 'reading', 'data', 'about']) { await a.page(k); bad.push(...await nameless()); }
  assert.deepEqual(bad, []); ok('every picture button has a name');
  ok('every tap target in the corner is 44px', await a.ev(() => [...document.querySelectorAll('.corner button')].filter(b => b.getClientRects().length).every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44)));

  // Signing out keeps the books.
  await a.lib(); await a.openProfile(); await a.tap('#me [data-a=out2]'); await a.p.waitForFunction(() => !window.Who.user);
  ok('signing out keeps the books, and says so', await a.ev(() => Object.keys(BOOKS()).length === 1) && /Your books and notes are still here/.test(await a.p.textContent('#toast')));
  ok('then the avatar says how to sign in', (await a.avatar()).label === 'Profile, Sign in');

  // Signed out by the server.
  await a.google(); await a.calm(); await a.c.clearCookies(); await a.ev(() => sync.run()); await a.p.waitForFunction(() => !window.Who.user); await a.lib();
  v = await a.avatar(); ok('signed out by the server shows a dot', v.label === 'Profile, Sign in again' && v.dot);
  await a.openProfile(); ok('and Profile says what happened', /You were signed out here/.test(await a.body()));
  await a.close(); await a.ev(() => open('locked', 'half')); await plain(a, 'the card that asks to sign in'); await a.close();

  // Somebody who is not the owner, and an iPad.
  const g = await device(820, 1180); await g.google('guest@example.com', 'Sam Guest'); await g.calm();
  ok('on an iPad the plus and avatar end the top bar', await g.ev(() => [...document.querySelectorAll('#tabs button')].filter(b => b.getClientRects().length).length === 5 && !document.querySelector('#lib .corner') && document.querySelector('#tabs .mee').getBoundingClientRect().right > innerWidth * .85));
  await g.ev(() => view('kept')); await wait(200); ok('in Kept too', await g.p.isVisible('#tabs .mee'));
  await g.page('answers'); ok('a guest on the web reads where ChatGPT works', /Sign in to ChatGPT in the Gloss app on your iPhone or iPad\./.test(await g.body()));
  await g.page('data'); ok('Data has no address row', !await g.p.$('#body [data-a=server]'));
  await g.page('data'); ok('a guest sees the room they have', /of 5(00|24) MB/.test(await g.body()));
  assert.deepEqual(errors, []); ok('no script errors');
  console.log(`${count}/${count} passed`);
} finally {
  await browser.close(); kids.forEach(k => k.kill()); fs.rmSync(dir, {recursive: true, force: true});
}
