// Profiles, my picture, adding friends and blocking, through the real interface. Build first.
import assert from 'node:assert/strict';
import path from 'node:path';
import {stage} from './together-stage.mjs';

const s = await stage({port: +(process.env.AT || 8910)}), {p} = s;
let passed = 0;
const ok = (value, what) => { assert.ok(value, what); passed++; console.log('ok', passed, what); };
const text = q => p.locator(q).first().innerText();
const until = (f, arg) => p.waitForFunction(f, arg, {timeout: 10000});
const says = async (q, words) => { await until(([q, w]) => document.querySelector(q)?.textContent.includes(w), [q, words]); return true; };
const mine = async () => (await s.maya.state()).me;
const server = async (f, what) => {
  for (let i = 0; i < 60; i++) { if (await f()) return ok(true, what); await s.wait(100); }
  ok(false, what);
};
const openSheet = (kind, arg = {}) => p.evaluate(([k, a]) => open(k, 'half', a), [kind, arg]);
const close = () => p.evaluate(() => closeSheet());
const tap = q => p.locator(q).first().tap();

try {
  await s.c.grantPermissions(['clipboard-read', 'clipboard-write'], {origin: s.base});
  const clipboard = () => p.evaluate(() => navigator.clipboard.readText());

  // ---------- from Profile to my profile ----------
  await tap('#lib .mee');
  ok(await says('.who', '@maya') && await says('.who', 'maya@example.com'), 'Profile shows my alias and keeps the email');
  ok(await p.locator('.rows-me [data-k=sync]').count() === 1, 'Sync has a row of its own');
  await until(() => document.querySelector('.mee img'));
  ok(true, 'the corner button shows my picture');
  await tap('[data-a=peYou]');
  ok(await p.inputValue('#pe-name') === 'Maya Torres', 'my profile opens with my name');

  // ---------- fields save by themselves ----------
  await p.fill('#pe-name', 'Maya T');
  await s.leo.do({do: 'profile', bio: 'Changed elsewhere.'});
  await p.evaluate(() => TOG.refresh());
  ok(await p.inputValue('#pe-name') === 'Maya T', 'news from the server never takes away what is being typed');
  await p.press('#pe-name', 'Enter');
  ok(await says('#pe-msg-name', 'Saved'), 'Done saves the name and says so');
  await server(async () => (await mine()).name === 'Maya T', 'the server has the name');

  await p.fill('#pe-handle', 'leo.reads');
  ok(await says('#pe-msg-handle', 'Taken'), 'an alias of someone else is Taken');
  await p.fill('#pe-handle', 'ab');
  ok(await says('#pe-msg-handle', '3 to 20'), 'a short alias says the rule');
  await p.fill('#pe-handle', 'maya.t');
  ok(await says('#pe-msg-handle', 'Free'), 'a free alias is Free');
  await tap('#pe-bio');
  await server(async () => (await mine()).handle === 'maya.t', 'leaving the field saves the alias');

  await p.fill('#pe-bio', 'Reads at night.');
  await close();
  await server(async () => (await mine()).bio === 'Reads at night.', 'closing the sheet saves the field being typed in');

  await openSheet('you');
  await tap('[data-a=peTint][data-n="3"]');
  ok(await p.getAttribute('[data-a=peTint][data-n="3"]', 'aria-pressed') === 'true', 'the chosen colour is marked');
  await server(async () => (await mine()).tint === 3, 'the colour is saved');
  await tap('[data-a=peShow]');
  await server(async () => (await mine()).showPlace === false, 'the switch turns off my place in new books');

  await tap('[data-a=peCopy]');
  ok(await clipboard() === (await mine()).id, 'Copy puts the Gloss ID on the clipboard');
  await tap('[data-a=peShare]');
  let myLink = '';
  for (let i = 0; i < 60 && !myLink.includes('?join='); i++) { await s.wait(100); myLink = await clipboard(); }
  ok(myLink.startsWith(s.base + '/?join='), 'without a share sheet, Share copies an invite link');

  // ---------- my picture ----------
  const was = (await mine()).pic;
  await tap('[data-a=pePic]');
  await p.setInputFiles('[data-c=pefile]', path.join(import.meta.dirname, 'faces/leo.jpg'));
  await p.locator('.pe-zoom').fill('2');
  const pixels = () => p.evaluate(() => document.querySelector('.pe-stage').toDataURL());
  const before = await pixels(), box = await p.locator('.pe-stage').boundingBox();
  await p.mouse.move(box.x + 100, box.y + 100); await p.mouse.down();
  await p.mouse.move(box.x + 160, box.y + 130, {steps: 4}); await p.mouse.up();
  ok(await pixels() !== before && await p.locator('#sheet.open .pe-stage').count() === 1, 'dragging moves the photo, not the sheet');
  await tap('[data-a=peUse]');
  await server(async () => { const m = await mine(); return m.picFrom === 'own' && m.pic !== was; }, 'the cropped photo is my picture');
  const size = await p.evaluate(async () => {
    const r = await fetch('/api/pic/' + TOG.T.me.id, {headers: {'x-gloss': '1'}, cache: 'reload'}), blob = await r.blob(), img = await createImageBitmap(blob);
    return [img.width, img.height, blob.size, blob.type];
  });
  ok(size[0] === 320 && size[1] === 320 && size[2] < 300 * 1024 && size[3] === 'image/jpeg', 'it is a 320 px JPEG under 300 KB');
  await tap('[data-a=pePic]');
  await tap('[data-a=peFrom][data-n=none]');
  await server(async () => (await mine()).picFrom === 'none', 'Use initials takes the picture away');

  // ---------- adding a friend ----------
  const zed = await new s.Friend(s.base, s.google).signIn({email: 'zed@example.com', name: 'Zed'});
  await zed.do({do: 'profile', name: '<img src=x onerror=alert(1)>', handle: 'zed.reads'});
  zed.me = (await zed.state()).me;
  await close(); await openSheet('addfriend');
  const find = async q => { await p.fill('.pe-find input', q); await tap('.pe-find button'); };
  await find('nobody.at.all');
  ok(await says('#body', 'Nobody was found'), 'an unknown alias is said in plain words');
  await find(zed.me.id);
  await p.waitForSelector('.pe-card');
  ok(await p.locator('.pe-card img[src=x]').count() === 0 && (await text('.pe-card b')).startsWith('<img'), 'a Gloss ID finds a person, and their name stays text');
  await tap('.pe-card [data-a=peAdd]');
  ok(await says('.pe-card', 'Asked'), 'after Add friend the card says Asked');
  await server(async () => (await zed.state()).asks.in.length === 1, 'they have the request');

  // A link from someone, pasted where an alias goes.
  const kim = await new s.Friend(s.base, s.google).signIn({email: 'kim@example.com', name: 'Kim Po'});
  const {code} = await kim.do({do: 'invite'});
  await find(`${s.base}/?join=${code}`);
  ok(await says('#toast', 'You and Kim Po are friends now'), 'a pasted invite link makes us friends');

  // ---------- requests and rows for the Friends tab ----------
  const lou = await new s.Friend(s.base, s.google).signIn({email: 'lou@example.com', name: 'Lou Ng'});
  await lou.do({do: 'ask', id: s.maya.me.id});
  await close();
  await p.evaluate(async () => { await TOG.refresh(); view('pals'); document.querySelector('#pals').innerHTML = PEOPLE.asksHtml() + PEOPLE.friendsHtml(); });
  ok(await p.locator('#pals .pe-sent').count() === 1 && await p.locator('#pals .pe-row').count() === 3, 'the rows list friends and the request I sent');
  await tap('#pals [data-a=peAccept]');
  await server(async () => (await lou.state()).friends.length === 1, 'Accept in the row makes us friends');

  // ---------- a person ----------
  await p.evaluate(() => { document.querySelector('#pals').innerHTML = PEOPLE.friendsHtml(); });
  await tap(`#pals [data-id="${s.leo.me.id}"]`);
  ok(await says('#body', 'You read together') && await says('.pe-book', 'The Time Machine'), 'a friend shows the book we share');
  await tap('[data-a=peMore]');
  await tap('[data-a=peStep][data-n=report]');
  await tap('[data-a=peWhy][data-n="0"]');
  await p.fill('.pe-note', 'Too many links');
  await tap('[data-f=pereport] .quiet');
  ok(await says('.pe-done', 'Report sent'), 'a report with a reason and a line is sent');

  await tap('[data-a=peMore]');
  await tap('[data-a=peStep][data-n=block]');
  ok(await says('.pe-what', 'no longer see each other') && (await mine()) && (await s.leo.state()).friends.length === 1, 'the first tap only says what a block does');
  await tap('[data-a=peBlock]');
  await server(async () => (await s.maya.state()).blocked.length === 1, 'the second tap blocks');

  await close(); await openSheet('you');
  await tap('[data-a=peBlocked]');
  ok(await says('#body', 'Leo Hart'), 'Blocked people lists them');
  await tap('[data-a=peUnblock]');
  ok(await says('#body', 'Nobody is blocked'), 'Unblock takes them off the list');

  await close(); await openSheet('person', {id: s.ana.me.id});
  await tap('[data-a=peMore]'); await tap('[data-a=peStep][data-n=remove]'); await tap('[data-a=peRemove]');
  await server(async () => (await s.ana.state()).friends.length === 0, 'Remove friend ends the friendship');
  ok(await says('.pe-main', 'Add friend'), 'and the screen offers to add them again');

  ok(s.errs.length === 0, 'no errors in the page: ' + s.errs.join(' | '));

  // ---------- without a connection ----------
  await close(); await openSheet('you');
  await s.c.setOffline(true);
  await p.fill('#pe-name', 'Nobody Hears');
  await p.press('#pe-name', 'Enter');
  ok(await says('#pe-msg-name', 'You need a connection') && await p.inputValue('#pe-name') === 'Nobody Hears', 'offline, it says so and keeps what was typed');
  console.log(`${passed} checks passed`);
} catch (e) {
  console.error(e.message, s.errs);
  process.exitCode = 1;
} finally {
  await s.close();
}
