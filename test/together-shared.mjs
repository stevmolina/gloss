// The shared books of reading together (web/shared.js), through the real interface. Build first: `node build.mjs`, then
// `node test/together-shared.mjs`. Three readers on a real local server; Maya is the one on screen.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {stage} from './together-stage.mjs';

const s = await stage({port: +(process.env.AT || 8920)});
const {p, leo, maya} = s;
const sample = name => path.resolve(import.meta.dirname, '../samples', name + '.epub');
const idOf = name => crypto.createHash('sha1').update(fs.readFileSync(sample(name))).digest('hex').slice(0, 16);

let passed = 0;
async function check(name, f) {
  await f();
  passed++;
  console.log('ok', name);
}

const text = (q, page = p) => page.locator(q).first().innerText();
const count = q => p.locator(q).count();
const shows = (q, words, page = p) => page.waitForFunction(([q, words]) => document.querySelector(q)?.innerText.includes(words), [q, words], {timeout: 15000});
const until = async (f, what) => {
  for (let i = 0; i < 100; i++) { if (await f()) return; await s.wait(100); }
  throw new Error('never happened: ' + what);
};
const server = async (id, who = maya) => (await who.state()).circles.find(c => c.id === id);
const member = (c, who) => c.members.find(m => m.id === who.me.id);
const close = () => p.evaluate(() => closeSheet());
const go = async view => { await close(); await p.tap(`#tabs [data-v=${view}]`); };
const refresh = () => p.evaluate(() => TOG.refresh());
const share = async (from, book, t, people, file = false) =>
  (await from.do({do: 'share', book, t, a: 'Someone', d: '', lang: 'en', file, people: people.map(x => x.me.id)})).c;

await s.read('There are really four dimensions');
await s.at(maya, 'There are really four dimensions');
await p.evaluate(() => { closeSheet(); view('lib'); });
await refresh();

await check('a shared cover shows the others, and the tab has its dot', async () => {
  await p.waitForSelector('#lib .hero .shfc');
  assert.equal(await count('#lib .hero .shfc .fc'), 2);
  assert.match(await p.locator('#lib .hero').textContent(), /Shared with Leo and Ana|Shared with Ana and Leo/);
  assert.equal(await p.locator('#tabs .bdg').isVisible(), true);
});

await check('the Friends tab lists the book with where the others are', async () => {
  await go('pals');
  await shows('#pals .shbook', 'The Time Machine');
  assert.match(await text('#pals .shbook small'), /Ana is \d+% ahead of you.*\d new/s);
  assert.equal(await count('#pals .shbook .shline .shdot'), 3);
  assert.equal(await count('#pals .shbook .shline .shme'), 1);
});

await check('what is ahead is never quoted in the activity', async () => {
  const news = await text('#pals');
  assert.match(news, /Ana commented further on/);
  assert.match(news, /Leo commented on The Time Machine, chapter I\b/);
  assert.doesNotMatch(news, /feel sorry/);
});

await check('looking at the tab marks the activity as seen', async () => {
  await until(async () => await p.locator('#tabs .bdg').isHidden(), 'the dot goes');
  await until(async () => (await maya.state()).seen > 0, 'the server hears it');
});

await check('the shared book shows everyone, and Ana without a chapter name', async () => {
  await p.tap('#pals .shbook');
  await shows('#body .shs', 'Leo Hart');
  assert.match(await text('#body .shms'), /You\nChapter I, \d+%/);
  assert.match(await text('#body .shms'), /Further on, \d+%/);
  assert.equal(await count('#body [data-a=alGo]'), 2);
  assert.equal(await text('#body .btn'), 'Open book');
});

await check('comments ahead stay shut until asked for twice', async () => {
  assert.match(await text('#body .shahead'), /2 comments ahead of you/);
  assert.equal(await count('#body .shq'), 1);
  await p.tap('#body [data-a=shShow]');
  assert.match(await text('#body .shahead'), /Tap again/);
  assert.equal(await count('#body .shq'), 1);
  await p.tap('#body [data-a=shShow]');
  await shows('#body .shs', 'feel sorry');
  assert.equal(await count('#body [data-a=shShow]'), 0);
  assert.equal(await count('#body .shq[data-a=maOpen]'), 3);
});

await check('hiding my place and going quiet reach the server', async () => {
  await p.tap('#body [data-a=shPlace]');
  await until(async () => member(await server(s.circle), maya).hidden, 'hidden');
  assert.equal(await p.getAttribute('#body [data-a=shPlace]', 'aria-pressed'), 'false');
  assert.match(await text('#body .shms'), /Your place is hidden/);
  await p.tap('#body [data-a=shQuiet]');
  await until(async () => (await server(s.circle)).quiet, 'quiet');
  await p.tap('#body [data-a=shPlace]');
  await until(async () => !member(await server(s.circle), maya).hidden, 'shown');
});

await check('the one who shared can remove or stop behind the dots, each after a second tap', async () => {
  await p.tap('#body [data-a=shMore]');
  assert.equal(await count('#body [data-a=shLeaveAsk]'), 0);
  await p.tap('#body [data-a=shStop]');
  assert.match(await text('#body [data-a=shStop]'), /Tap again/);
  assert.ok(await server(s.circle));
});

await check('a book’s details lead to sharing it', async () => {
  await close();
  await go('lib');
  await p.tap('#lib .hw .hd');
  assert.match(await text('#body [data-a=shBookRow]'), /Read together\nWith (Leo and Ana|Ana and Leo)/);
  await close();
  const id = idOf('meditations');
  await p.evaluate(id => open('book', 'half', id), id);
  await p.tap('#body [data-a=shBookRow]');
  await shows('#body .shs', 'Invite by link');
  assert.equal(await p.locator('#body [data-a=shInvite]').isDisabled(), true);
});

let meditations;
await check('inviting names the friends and shows them as invited', async () => {
  await p.tap(`#body [data-a=shToggle][data-id="${leo.me.id}"]`);
  assert.equal(await text('#body [data-a=shInvite]'), 'Invite Leo');
  await p.tap(`#body [data-a=shToggle][data-id="${s.ana.me.id}"]`);
  assert.equal(await text('#body [data-a=shInvite]'), 'Invite Leo and Ana');
  await p.tap('#body [data-a=shHow]:nth-child(2)');
  assert.match(await text('#body .shwhy'), /The file stays with you/);
  await p.tap('#body [data-a=shInvite]');
  await shows('#body .shms', 'Invited');
  meditations = (await maya.state()).circles.find(c => c.book === idOf('meditations'));
  assert.equal(meditations.file, false);
  assert.deepEqual(meditations.members.map(m => m.state).sort(), ['asked', 'asked', 'in']);
});

await check('a link invites to the book', async () => {
  await p.evaluate(() => { window.sent = null; navigator.share = async x => { window.sent = x; }; });
  await p.tap('#body [data-a=shAdd]');
  await p.tap('#body [data-a=shLink]');
  await p.waitForFunction(() => window.sent);
  const sent = await p.evaluate(() => window.sent);
  assert.match(sent.url, /\/\?join=[\w-]{16,}$/);
  assert.match(sent.text, /Meditations/);
});

// Leo shares two books that Maya doesn't have. One of them she gets as her own copy.
const frank = await share(leo, idOf('frankenstein'), 'Frankenstein', [maya]);
const dorian = await share(leo, 'aaaabbbbccccdddd', 'The Picture of Dorian Gray', [maya]);

await check('invitations sit on top of the tab, and Not now declines', async () => {
  await close();
  await go('pals');
  await refresh();
  await shows('#pals', 'wants to read Frankenstein with you');
  assert.equal(await count('#pals .shinv'), 2);
  assert.equal(await count('#pals .btn'), 1);
  await p.tap(`#pals [data-a=shNotNow][data-id="${dorian}"]`);
  await until(async () => !await server(dorian), 'declined');
  await until(async () => await count('#pals .shinv') === 1, 'the card goes');
});

await check('joining says what others see, with the switch right there', async () => {
  await p.tap(`#pals [data-a=shInvited][data-id="${frank}"]`);
  await shows('#body .shs', 'What the others will see');
  assert.equal(await p.getAttribute('#body [data-a=shShowPlace]', 'aria-pressed'), 'true');
  await p.tap('#body [data-a=shShowPlace]');
  await p.tap('#body [data-a=shJoin]');
  await shows('#body .shs', 'Add your copy');
  const c = await server(frank);
  assert.equal(member(c, maya).state, 'in');
  assert.equal(member(c, maya).hidden, true);
});

await check('the wrong file is refused and the right one opens the book', async () => {
  await p.setInputFiles('#body [data-c=shFile]', sample('meditations'));
  await shows('#body .shs', 'different copy');
  await p.setInputFiles('#body [data-c=shFile]', sample('frankenstein'));
  await p.waitForFunction(id => S.view === 'reader' && S.book === id, idOf('frankenstein'), {timeout: 20000});
});

await check('a member can leave and keep or take their comments', async () => {
  await p.evaluate(() => { closeSheet(); view('pals'); });
  await p.tap(`#pals [data-a=shCircle][data-id="${frank}"]`);
  assert.equal(await text('#body .btn'), 'Open book');
  await p.tap('#body [data-a=shMore]');
  await p.tap('#body [data-a=shLeaveAsk]');
  assert.equal(await count('#body [data-a=shLeave]'), 2);
  await p.tap('#body [data-a=shLeave][data-v=drop]');
  await until(async () => !await server(frank), 'left');
});

await check('the activity sheet lists by day', async () => {
  await close();
  await go('pals');
  await p.tap('#pals [data-a=shActivity]');
  await shows('#body .shs', 'Activity');
  assert.match(await text('#body .shch'), /Today/);
  assert.ok(await count('#body .shev') >= 5);
});

await check('a link opened while signed in leads to the invitation', async () => {
  const c = await share(leo, 'eeeeffff00001111', 'Dracula', []);
  const {code} = await leo.do({do: 'invite', c});
  await p.goto(`${s.base}/?join=${code}`);
  await shows('#body .shs', 'Leo invited you to read');
  assert.match(await text('#body .shs'), /Dracula/);
  assert.equal(await p.evaluate(() => location.search), '');
});

await check('signed out, the welcome screen says who invited you, and sign-in carries the code', async () => {
  const c = await share(leo, '1111222233334444', 'Emma', []);
  const {code} = await leo.do({do: 'invite', c});
  const context = await s.b.newContext({viewport: {width: s.w, height: s.h}, hasTouch: true, isMobile: true});
  const q = await context.newPage();
  q.on('pageerror', e => s.errs.push(e.message));
  await q.goto(`${s.base}/?join=${code}`);
  await shows('#lib', 'Leo Hart invited you to read Emma', q);
  await fetch(s.google + '/as', {method: 'POST', body: JSON.stringify({email: 'sam@example.com', sub: 'sam@example.com', name: 'Sam Field', email_verified: true})});
  const asked = q.waitForRequest(r => r.url().includes('/auth/google?'));
  await q.tap('[data-a=google]');
  assert.ok((await asked).url().endsWith('/auth/google?invite=' + code));
  await shows('#body .shs', 'Leo invited you to read', q);
  await q.tap('#body [data-a=shJoin]');
  await shows('#body .shs', 'Open book', q).catch(() => shows('#body .shs', 'Add your copy', q));
  assert.equal(await q.evaluate(() => localStorage.getItem('join')), null);
  await context.close();
});

await check('signed out, the Friends tab asks to sign in', async () => {
  const context = await s.b.newContext({viewport: {width: s.w, height: s.h}, hasTouch: true, isMobile: true});
  const q = await context.newPage();
  await q.goto(s.base);
  await q.tap('[data-a=nome]');
  await q.tap('#tabs [data-v=pals]');
  assert.match(await text('#pals', q), /Sign in to read books with friends/);
  assert.equal(await q.locator('#pals .btn').count(), 1);
  await context.close();
});

await check('nothing went wrong on the way', async () => assert.deepEqual(s.errs, []));

console.log(`\n${passed} checks passed`);
await s.close();
