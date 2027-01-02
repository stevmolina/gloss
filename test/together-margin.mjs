// Reading together on the page: markers, lines, threads and writing a comment. Build first.
// node test/together-margin.mjs
import {stage} from './together-stage.mjs';

const s = await stage({port: +(process.env.AT || 8930)}), p = s.p;
let passed = 0;
const check = (ok, what) => {
  if (!ok) throw new Error('FAILED: ' + what);
  console.log('ok', ++passed, what);
};
const pause = (ms = 700) => p.waitForTimeout(ms);
const run = (f, a) => p.evaluate(f, a);
const count = q => p.locator(q).count();
const text = q => p.locator(q).first().innerText();
const label = () => run(() => [...document.querySelectorAll('.ma-mk')].map(e => e.getAttribute('aria-label')));
const lines = () => run(() => [0, 1, 2, 3, 4, 5].reduce((n, i) => n + CSS.highlights.get('g-f' + i).size, 0));
const seenBy = async f => (await f.state()).notes;
const close = async () => { await run(() => closeSheet()); await pause(); };
const refresh = async () => { await run(() => TOG.refresh()); await pause(400); };
// What along.js does on every page turn.
const moved = () => run(() => {
  const end = sents().filter(x => pageOf(x.a) <= lastOn()).at(-1).z - 1;
  TOG.moved(BOOKS()[S.book], {s: S.s, o: S.anchor}, .01, end);
  layout();
});
const centre = async q => { const b = await p.locator(q).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const touch = async (x, y) => { await p.touchscreen.tap(x, y); await pause(); };
// A whole sentence on the page that nobody has written about.
const pickSentence = nth => run(nth => {
  const free = sents().filter(x => pageOf(x.a) === S.page && pageOf(x.z - 1) === S.page && x.z - x.a > 30 && x.a > sents()[0].a);
  pickSent(free[nth].a);
}, nth);

try {
  await s.read(s.q.four);
  await moved();
  await pause();

  // ---------- the page ----------
  check((await label()).join() === '2 comments, new', 'one marker for the paragraph, with its count, marked as new');
  const [mx, my] = await centre('.ma-mk');
  const words = await run(() => Math.max(...rects(0, text().length).filter(r => r.left >= 0 && r.left < innerWidth).map(r => r.right)));
  check(mx - 11 >= words && mx + 11 <= s.w, 'the marker is in the right margin, clear of the words');
  const box = await p.locator('.ma-mk').boundingBox();
  check(box.width >= 44 && box.height >= 44, 'the marker is 44 px to touch');
  check(await lines() === 1, 'the commented words are underlined, and nothing ahead of me is');

  const page = await run(() => S.page);
  await touch(mx, my - 60);
  check(await run(() => S.page) === page + 1 && !await run(() => S.kind), 'a tap in the margin away from the marker turns the page');
  await touch(30, my);
  check(await run(() => S.page) === page, 'and turns back');

  // ---------- the thread ----------
  await touch(mx, my);
  check(await run(() => S.kind) === 'thread', 'a tap on the marker opens the thread and turns no page');
  check(/Did you buy it/.test(await text('.ma-list')) && /chess player/.test(await text('.ma-re')), 'the comment and the reply under it are there');
  check((await label()).join() === '2 comments', 'opening it takes the new mark away');

  await p.tap('.ma-th [data-a=maPick]');
  check(await count('.ma-pick [data-e]') === 6, 'React shows the six emoji in place');
  await p.tap('.ma-pick [data-e="❤️"]');
  await pause(1200);
  check(await p.getAttribute('.ma-acts [data-e="❤️"]', 'aria-pressed') === 'true', 'my reaction is a chip marked as mine');
  check((await seenBy(s.leo)).find(n => n.id === s.n1).re['❤️']?.length === 1, 'and Leo gets it');

  await p.fill('.ma-foot input', 'Bought it at once.');
  await s.reply(s.leo, s.n1, 'Then you are faster than me.');
  await refresh();
  check(await p.inputValue('.ma-foot input') === 'Bought it at once.' && /faster than me/.test(await text('.ma-re')), 'a reply that arrives while I type is shown and my words stay');
  await p.press('.ma-foot input', 'Enter');
  await pause(1200);
  check((await seenBy(s.leo)).some(n => n.txt === 'Bought it at once.' && n.up === s.n1), 'my reply reaches Leo');
  check(await p.inputValue('.ma-foot input') === '', 'and the field is empty again');

  const own = '.ma-re .ma-c:has-text("Bought it at once")';
  await p.tap(`${own} [data-a=maMore]`);
  await p.tap('[data-a=maEdit]');
  await p.fill('.ma-edit textarea', 'Bought it the same day.');
  await p.tap('.ma-edit button:has-text("Save")');
  await pause(1200);
  check((await seenBy(s.leo)).some(n => n.txt === 'Bought it the same day.' && n.ed), 'I can edit my own');
  const mine = '.ma-re .ma-c:has-text("same day")';
  await p.tap(`${mine} [data-a=maMore]`);
  await p.tap('[data-a=maDrop]');
  check(await count(mine) === 1 && /Tap again/.test(await text('.ma-menu')), 'removing takes a second tap');
  await p.tap('[data-a=maDrop]');
  await pause(1200);
  check(await count(mine) === 0, 'and then it is gone');

  await p.tap('.ma-th [data-a=maMore]');
  check(await count('[data-a=maReport]') === 1 && await count('[data-a=maDrop]') === 0, 'for others there is Report only');
  await p.tap('[data-a=maReport]');
  await pause(1200);
  check(/Reported/.test(await text('#toast')), 'a report is sent');

  await s.c.setOffline(true);
  await p.fill('.ma-foot input', 'Written on the train.');
  await p.press('.ma-foot input', 'Enter');
  await pause(1500);
  check(/Sends when you’re online/.test(await text('.ma-re')), 'without a connection a reply says it waits');
  await s.c.setOffline(false);
  await pause(2500);
  check(!/Sends when/.test(await text('.ma-re')), 'and is sent when the connection is back');
  await close();

  const words4 = await run(q => { const a = text().replace(/\n/g, ' ').indexOf(q), r = rects(a, a + q.length)[0]; return [Math.min(r.left + r.width / 2, innerWidth * .8), r.top + r.height / 2]; }, s.q.four);
  await touch(...words4);
  check(await run(() => S.kind) === 'thread', 'a tap on the underlined words opens their thread');
  await close();

  await p.focus('.ma-mk');
  await p.keyboard.press('Enter');
  await pause();
  check(await run(() => S.kind) === 'thread', 'the marker opens from the keyboard too');
  await close();

  // ---------- writing ----------
  await pickSentence(0);
  await pause();
  check(await count('.lenses.six [data-a=maNew]:visible') === 1, 'a shared book has Comment as the sixth action');
  await p.tap('[data-a=maNew]:visible');
  await pause();
  check(await run(() => document.activeElement?.tagName) === 'TEXTAREA', 'the box has the focus');
  check(/Leo and Ana will see this/.test(await text('.ma-see')) && await p.isVisible('[data-a=maLine]'), 'it says who will see it, and offers the line alone');
  await p.fill('.ma-new textarea', '<img src=x onerror=alert(1)> Read this twice.');
  check(!await p.isVisible('[data-a=maLine]'), 'the line alone is gone once something is typed');
  await p.tap('.ma-new .btn');
  await pause(1200);
  check(!await run(() => S.kind) && /Shared with Leo and Ana/.test(await text('#toast')), 'the sheet closes and says with whom it was shared');
  check(await lines() === 2 && (await label()).includes('1 comment'), 'my comment has its line and marker at once');
  check((await seenBy(s.ana)).some(n => n.y === 'note' && /Read this twice/.test(n.txt) && n.text), 'Ana gets it with the quoted words');

  await pickSentence(1);
  await pause();
  await p.tap('[data-a=maNew]:visible');
  await p.tap('[data-a=maLine]');
  await pause(1200);
  check(await lines() === 3 && (await label()).length === 2, 'a line alone is underlined and has no marker');

  // ---------- what arrives while reading ----------
  const before = (await label()).join();
  const late = await s.note(s.ana, 'Filby became pensive.', 'Poor Filby.');
  await refresh();
  check((await label()).join() === before && await lines() === 3, 'a new comment waits for the next page turn');
  const here = await run(() => S.page);
  await run(() => go(S.page + 1));
  check(await run(() => document.querySelector('#rim').classList.contains('ma-away')), 'markers stay away while the page slides');
  await pause();
  await run(h => go(h), here);
  await pause();
  check(await lines() === 4, 'and is there after it');

  await s.reply(s.leo, late, 'Which part?');
  await s.ana.do({do: 'drop', id: late});
  await refresh();
  await run(id => open('thread', 'half', {id}), late);
  await pause();
  check(/Removed/.test(await text('.ma-list')) && /Which part/.test(await text('.ma-re')), 'a removed comment with replies says Removed');
  await close();

  // ---------- from a highlight ----------
  await pickSentence(2);
  await pause();
  await p.tap('.lens.h:visible');
  await pause(400);
  await p.tap('[data-a=copen]:visible');
  await pause();
  check(/Share this line with Leo and Ana/.test(await text('.cmore')), 'the card of my highlight offers to share the line');
  await p.tap('[data-a=maShare]');
  await pause(1200);
  check(/Shared with Leo and Ana/.test(await text('.cmore')) && (await seenBy(s.leo)).filter(n => n.y === 'line' && n.by === s.maya.me.id).length === 2, 'and shares it once');
  await close();

  // ---------- from elsewhere ----------
  await run(() => { closeSheet(); view('lib'); });
  await run(id => A.maOpen({dataset: {id}}), s.n3);
  await pause(1500);
  check(await run(() => S.view === 'reader' && S.kind === 'thread') && /feel sorry/.test(await text('.ma-list')), 'opening a comment ahead from elsewhere goes to it and shows it');
  await close();
  const odd = await s.note(s.leo, s.q.four, 'Where did this go?', {text: 'words that are not in this copy', pre: '', post: ''});
  await refresh();
  await run(id => A.maOpen({dataset: {id}}), odd);
  await pause(1500);
  check(/This copy of the book is a little different/.test(await text('.ma-list')) && /Where did this go/.test(await text('.ma-list')), 'words this copy does not have are still readable');
  await close();

  // ---------- two pages, off, and books that are not shared ----------
  await s.read(s.q.four);
  await p.setViewportSize({width: 1180, height: 820});
  await pause(1200);
  await moved();
  await pause();
  const sides = await run(() => [...document.querySelectorAll('.ma-mk')].map(e => { const x = e.getBoundingClientRect().left + 22; return x < 80 || x > innerWidth - 80 || Math.abs(x - innerWidth / 2) < 80; }));
  check(sides.length > 0 && sides.every(Boolean), 'with two pages the markers are in the margins');
  await run(() => A.maHide());
  await pause(300);
  check(await count('.ma-mk') === 0 && await lines() === 0, 'switched off, there are no markers and no lines');
  await run(() => A.maHide());
  await pause(300);
  check(await count('.ma-mk') > 0 && await lines() > 0, 'and on again they come back');

  await run(() => view('lib'));
  await run(async () => { const b = Object.values(BOOKS()).find(b => /Meditations/.test(b.t)); await A.open({dataset: {id: b.id}, matches: () => false, querySelector: () => null}); });
  await pause(1500);
  await run(() => { closeSheet(); pickSent(sents()[1].a); });
  await pause();
  check(await count('[data-a=maNew]') === 0 && await count('.ma-mk') === 0, 'a book that is not shared has nothing of this');

  const errors = s.errs.filter(e => !/ERR_INTERNET_DISCONNECTED/.test(e));
  check(!errors.length, 'no errors on the page: ' + errors.join('; '));
  console.log(`together-margin: ${passed} checks passed`);
} finally {
  await s.close();
}
