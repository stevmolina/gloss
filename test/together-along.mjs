// Where everyone is while reading, through the real screens: `node build.mjs && node test/together-along.mjs`.
// Maya is on screen. Leo also has a screen of his own, so that his page turns really travel to hers.
import assert from 'node:assert/strict';
import {stage, PEOPLE} from './together-stage.mjs';

const s = await stage({size: 'std', port: +(process.env.AT || 8940)});
const {p} = s;
let count = 0;
const ok = (value, what) => { assert.ok(value, what); console.log('ok', ++count, what); };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); console.log('ok', ++count, what); };
const wait = ms => p.waitForTimeout(ms);
const until = (f, arg, page = p) => page.waitForFunction(f, arg, {timeout: 30000});

const chrome = async () => {
  if (await p.evaluate(() => document.querySelector('#top').classList.contains('off'))) await p.touchscreen.tap(s.w / 2, s.h / 2);
  await wait(500);
};
const openSheet = async () => { await chrome(); await s.tap('#top .al-top'); await wait(800); };
const text = q => p.evaluate(q => document.querySelector(q)?.textContent.replace(/\s+/g, ' ').trim() ?? null, q);
const shows = q => p.evaluate(q => { const e = document.querySelector(q); return !!e && !e.hidden && e.getClientRects().length > 0; }, q);
const place = () => p.evaluate(() => ({s: S.s, o: S.anchor, page: S.page}));
const own = () => p.evaluate(() => ({pos: BOOKS()[S.book].pos, far: TOG.furthest(BOOKS()[S.book])}));
const onServer = async () => (await s.maya.state()).circles[0].members.find(m => m.id === s.maya.me.id).pos;
const spot = (se, o) => p.evaluate(([se, o]) => { const b = BOOKS()[S.book]; return (b.lens.slice(0, se).reduce((a, x) => a + x, 0) + o) / b.lens.reduce((a, x) => a + x, 0); }, [se, o]);
const put = async (friend, se, o) => friend.do({do: 'place', c: s.circle, s: se, o, f: await spot(se, o)});
const refresh = async () => { await p.evaluate(() => TOG.refresh()); await wait(500); };
const turn = async (page, dir = 1) => { await page.touchscreen.tap(dir > 0 ? s.w * .95 : s.w * .05, s.h / 2); await page.waitForTimeout(700); };
const button = (action, who) => `#body [data-a=${action}][data-id="${who.me.id}"]`;

await s.read(s.q.four);
await turn(p);
const start = await place();
await until(() => TOG.T.circles.length);
await wait(4500);
ok((await onServer())?.s === start.s, 'a page I turn is my place');

// ---------- the top bar, the slider and the page ----------
await put(s.leo, start.s, start.o + 5);
await refresh();
await chrome();
eq(await p.getAttribute('#top .al-top', 'aria-label'), 'Reading with Leo and Ana', 'the faces say who I read with');
ok(await p.evaluate(() => document.querySelector('#tt').getBoundingClientRect().width >= 120), 'the title keeps 120 px');
eq(await p.evaluate(() => [...document.querySelectorAll('#scrub .al-dot')].map(e => e.textContent)), ['L', 'A'], 'both are on the slider');
eq(await p.evaluate(() => getComputedStyle(document.querySelector('.al-dots')).pointerEvents), 'none', 'the dots never catch the finger');
eq(await p.getAttribute('.al-mark', 'aria-label'), 'Leo is on this page', 'a small face says Leo is on this page');
await put(s.leo, start.s + 1, 10);
await refresh();
ok(!await shows('.al-mark'), 'the face goes when Leo is elsewhere');

// ---------- Contents ----------
await s.tap('[data-a=toc]');
await until(() => document.querySelector('#body .al-at .fc'));
eq(await p.evaluate(() => [...document.querySelectorAll('#body .al-at')].filter(e => e.children.length).length), 1, 'Contents marks one chapter on this part');
await p.evaluate(() => closeSheet());
await wait(500);

// ---------- the sheet ----------
await openSheet();
const rows = await p.evaluate(() => [...document.querySelectorAll('.al-row')].map(e => e.textContent.replace(/\s+/g, ' ').trim()));
eq(rows.length, 3, 'one row each');
ok(/^You/.test(rows[0]), 'my row comes first');
ok(/Ana Ruiz\s*Further on, \d+%/.test(rows[2]), 'a chapter ahead of me is not named');
ok(rows[1].includes('Reading now'), 'someone who just moved is reading now');

await s.tap('[data-a=alShow]');
await until(() => document.querySelector('[data-a=alShow]').getAttribute('aria-pressed') === 'false');
await wait(1000);
eq(await onServer(), null, 'hiding my place takes it off the server');
await s.tap('[data-a=alShow]');
await wait(4800);
ok(await onServer(), 'showing it again sends it without a page turn');

// ---------- going to a person who is further on ----------
const before = {here: await place(), own: await own(), server: await onServer()};
await s.tap(button('alGo', s.ana));
await wait(600);
ok(/Ana is \d+% further on\. Going there may show/.test(await text('#body .al-ask')), 'it asks before going further');
await s.tap('[data-a=alStay]');
await wait(600);
eq(await place(), before.here, 'Stay here stays');
await openSheet();
await s.tap(button('alGo', s.ana));
await wait(600);
await s.tap('[data-a=alSure]');
await until(() => S.ret && !document.querySelector('#pill').hidden);
await wait(600);
ok((await place()).s > before.here.s, 'Go anyway goes to her chapter');
await wait(4500);
eq(await own(), before.own, 'a look moves neither my place nor my furthest');
eq((await onServer()).o, before.server.o, 'and the others still see me where I was');
await s.tap('#pill');
await until(() => !S.ret);
await wait(600);
eq((await place()).o, before.here.o, 'Back returns to my page');

// ---------- reading along with a second screen ----------
const leo = (await s.screen(PEOPLE.leo)).p;
await until(() => TOG.T.circles.length, null, leo);
await leo.evaluate(async () => { const b = await TOG.copy(TOG.T.circles[0]); await A.open({dataset: {id: b.id}, matches: () => false, querySelector: () => null}); });
await leo.waitForTimeout(1500);
await leo.evaluate(() => closeSheet());
const mayas = await place();
await leo.evaluate(o => go(pageOf(o)), mayas.o); // Leo starts on the page Maya is on
await turn(leo);
await leo.waitForTimeout(4500);
await refresh();
const mine = await own();
await openSheet();
await s.tap(button('alWith', s.leo));
await wait(800);
if (await shows('[data-a=alSure]')) await s.tap('[data-a=alSure]');
await until(() => !document.querySelector('.al-bar').hidden);
eq(await text('.al-bar p'), 'Reading along with Leo', 'the bar says whom I follow');
ok(await shows('.al-ring'), 'a ring goes round the page');

const followed = async () => {
  const at = await leo.evaluate(() => ({s: S.s, o: S.anchor}));
  await until(([se, o]) => S.s === se && pageOf(o) >= S.page && pageOf(o) <= lastOn(), [at.s, at.o]);
};
const first = await place();
await turn(leo);
await turn(leo);
await followed();
ok((await place()).o > first.o, 'my page follows Leo’s page turns');
eq(await own(), mine, 'reading along moves neither my place nor my furthest');

await turn(p);
eq(await text('#toast span'), 'You’re on your own page again', 'my own turn ends it');
ok(!await shows('.al-bar') && !await shows('.al-ring'), 'bar and ring go');
ok(await shows('#pill'), 'the way back is still there');
await s.tap('#pill');
await until(() => !S.ret);

// ---------- the other ways it ends ----------
const along = async () => {
  await openSheet();
  await s.tap(button('alWith', s.leo));
  await wait(800);
  if (await shows('[data-a=alSure]')) await s.tap('[data-a=alSure]');
  await until(() => !document.querySelector('.al-bar').hidden);
};
await along();
await s.tap('.al-bar button');
ok(!await shows('.al-bar'), 'Stop ends it');
await s.tap('#pill');
await until(() => !S.ret);
await along();
await s.leo.do({do: 'hide', c: s.circle, on: true});
await refresh();
await until(() => document.querySelector('.al-bar').hidden);
eq(await text('#toast span'), 'Leo hid their place', 'it ends when Leo hides his place');
await s.leo.do({do: 'hide', c: s.circle, on: false});
await s.tap('#pill');
await until(() => !S.ret);

// ---------- the end of a chapter ----------
await put(s.leo, start.s + 1, 10);
await refresh();
await p.evaluate(() => open('end', 'half'));
await wait(800);
ok(/Leo and Ana have been here\. 2 comments in this chapter$/.test(await text('.al-end')), 'one line says who was here');
const firstNote = await p.evaluate(() => TOG.roots(TOG.T.circles[0].id, S.s)[0].id);
eq(await p.getAttribute('.al-end', 'data-a') + ' ' + await p.getAttribute('.al-end', 'data-id'), 'maOpen ' + firstNote, 'it opens the chapter’s first thread');
await p.evaluate(() => closeSheet());

// ---------- from outside the book ----------
// The Friends screen and a shared book's sheet use this same button.
await chrome();
await s.tap('[data-a=leave]');
await until(() => S.view === 'lib');
await wait(400);
await s.tap('#tabs [data-v=pals]');
await p.evaluate(([c, id]) => document.querySelector('#pals').insertAdjacentHTML('afterbegin', `<button class="quiet" id="go" data-a="alGo" data-c="${c}" data-id="${id}">Go there</button>`), [s.circle, s.leo.me.id]);
await s.tap('#go');
await wait(600);
if (await shows('[data-a=alSure]')) await s.tap('[data-a=alSure]');
await until(() => S.view === 'reader' && S.ret && !document.querySelector('#pill').hidden);
eq(await text('#pill'), 'Back to Friends', 'from Friends the way back leads there');
await s.tap('#pill');
await until(() => S.view === 'pals');
ok(true, 'and it does');

eq(s.errs, [], 'no errors on either screen');
console.log(`${count} checks passed`);
await s.close();
