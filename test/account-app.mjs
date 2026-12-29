// The browser half of test/account.mjs: the delete screens, what stays on the device, the download, and the two pages.
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import {DatabaseSync} from 'node:sqlite'; import {unzipSync, zipSync, strToU8, strFromU8} from 'fflate';

// A small book with everything the reader keeps: lists, quotes, tables, preformatted text, breaks, pictures, notes that link and a contents list.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
function sampleBook() {
  const x = body => strToU8(`<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body>${body}</body></html>`);
  const long = 'The road went on past the mill and the old bridge, and nobody who walked it could say where it ended. '.repeat(14);
  return zipSync({
    mimetype: [strToU8('application/epub+zip'), {level: 0}],
    'META-INF/container.xml': strToU8('<container><rootfiles><rootfile full-path="OEBPS/b.opf"/></rootfiles></container>'),
    'OEBPS/b.opf': strToU8('<package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>Roads &amp; Rivers: a “Guide”?</dc:title><dc:creator>A. Writer</dc:creator><dc:language>en</dc:language></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="b" href="b.xhtml" media-type="application/xhtml+xml"/><item id="p" href="p.png" media-type="image/png"/><item id="n" href="n.xhtml" media-type="application/xhtml+xml" properties="nav"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>'),
    'OEBPS/n.xhtml': x('<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><ol><li><a href="a.xhtml">One</a><ol><li><a href="a.xhtml#mid">The middle</a></li></ol></li><li><a href="b.xhtml#end">Two</a></li></ol></nav>'),
    'OEBPS/a.xhtml': x(`<h1>One</h1><p>${long}</p><p id="mid">A <em>line</em><br/>then <strong>another</strong> one<a href="b.xhtml#end">1</a> &amp; &lt;more&gt;.</p><blockquote><p>Quoted words.</p>Loose words in a quote.</blockquote><ul><li>first</li><li>second</li></ul><ol start="3"><li>third</li></ol><pre>\n\n  kept   spaces\n  and lines</pre><table><tr><th>Name</th><th>Miles</th></tr><tr id="row"><td>Mill <em>road</em></td><td>3</td></tr></table><hr/><figure><img src="p.png" alt="A dot"/><figcaption>The dot.</figcaption></figure><dl><dt>Ford</dt><dd>A shallow crossing.</dd></dl><p>Look: <img src="p.png" alt="inline"/> here.</p><h3>Small head</h3><h5 id="last">Smaller</h5><p>Then <a href="https://example.com/x?a=1&amp;b=2">outside</a>.</p><span id="tail"></span>`),
    'OEBPS/b.xhtml': x(`<h2>Two</h2><p>${long}</p><p>See <a href="a.xhtml#mid">the middle</a>. <span id="end">The end.</span></p>`),
    'OEBPS/p.png': PNG
  });
}

export default async function app({PORT, TMP, ok, run, up, wait, ENV, shots}) {
  const {chromium} = (m => m.default ?? m)(await import(process.env.PW || 'playwright-core'));
  const U = `http://localhost:${PORT}`, DATA = path.join(TMP, 'app');
  run(['test/fake-google.mjs', String(PORT + 1)]); run(['test/fake-ai.mjs', '20'], {PORT: PORT + 2});
  run(['server.mjs'], {...ENV, PORT, DATA, PUBLIC_URL: U, AI_BASE: `http://localhost:${PORT + 2}`, TEST_GOOGLE: `http://localhost:${PORT + 1}`}); await up(PORT);
  const browser = await chromium.launch({executablePath: process.env.EXE, args: ['--no-sandbox', '--disable-dev-shm-usage']}), errors = [];
  if (shots) fs.mkdirSync(shots, {recursive: true});
  const sql = (s, ...a) => { const db = new DatabaseSync(path.join(DATA, 'gloss.db'), {timeout: 8000}); try { return db.prepare(s).all(...a); } finally { db.close(); } };

  async function device({w = 393, h = 852, dark = false, look = 'clear'} = {}) {
    const c = await browser.newContext({viewport: {width: w, height: h}, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block', acceptDownloads: true, deviceScaleFactor: shots ? 2 : 1, colorScheme: dark ? 'dark' : 'light'}), p = await c.newPage();
    p.setDefaultTimeout(10000); p.on('pageerror', e => errors.push(e.message));
    const d = {c, p, ev: (f, a) => p.evaluate(f, a)};
    d.ready = () => p.waitForFunction(() => window.S?.view && window.sync?.st.info, null, {timeout: 15000});
    d.tap = async s => { await p.click(s); await wait(300); };
    d.body = () => p.evaluate(() => document.querySelector('#body').textContent.replace(/\s+/g, ' '));
    d.close = async () => { await p.evaluate(() => S.kind && closeSheet()); await wait(100); };
    d.profile = async () => { await d.close(); await d.tap('.mee:visible'); await p.waitForSelector('#sheet.open #me'); };
    d.page = async k => { await d.profile(); await d.tap(`#me [data-a=pd][data-k=${k}]`); };
    d.google = async email => { await fetch(`http://localhost:${PORT + 1}/as`, {method: 'POST', body: JSON.stringify({sub: email, name: 'Alex Reader', email, email_verified: true})}); await d.profile(); await p.click('#me .goog'); await p.waitForFunction(() => window.S?.view && window.Who?.user, null, {timeout: 15000}); await d.ready(); await d.close(); };
    d.calm = async () => { await p.evaluate(async () => { await sync.run(); await sync.run(); }); await p.waitForFunction(() => !sync.st.busy && !sync.waiting() && !sync.st.up && !Object.keys(sync.st.down).length && (!Who.user || Object.values(BOOKS()).every(b => b.off || (b.away ? !b.file : b.file))), null, {timeout: 30000}); };
    d.sample = async n => { await p.evaluate(n => A.sample({dataset: {n}}), String(n)); await p.waitForFunction(() => S.view === 'reader' && S.pages > 0, null, {timeout: 20000}); await wait(300); await d.close(); const id = await d.ev(() => S.book); await d.lib(); return id; };
    d.add = async buf => d.ev(async a => { const before = Object.keys(BOOKS()); await addFiles([{name: 'x.epub', arrayBuffer: async () => new Uint8Array(a).buffer}]); return Object.keys(BOOKS()).find(k => !before.includes(k)); }, [...buf]).then(async id => { await wait(200); await d.lib(); return id; });
    d.lib = async () => { await d.close(); await p.evaluate(() => S.view === 'reader' ? A.leave() : view('lib')); await wait(200); };
    d.highlight = async id => { await d.ev(async id => { await A.open({dataset: {id}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet(); const s = sents().filter(s => s.z - s.a > 40)[1]; light(s.a, s.z); open('pass', 'compact'); await A.lens({dataset: {k: 'highlight'}}); closeSheet(); }, id); await wait(300); await d.lib(); };
    // What this device has stored: every key of every store.
    d.db = () => p.evaluate(() => localStorage.getItem('db') || 'gloss');
    d.stored = async name => p.evaluate(async name => { const db = await new Promise(ok => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); }), out = {}; for (const n of db.objectStoreNames) out[n] = await new Promise(ok => { const r = db.transaction(n).objectStore(n).getAllKeys(); r.onsuccess = () => ok(r.result.map(String)); }); db.close(); return out; }, name || await d.db());
    d.restarted = async act => { await p.evaluate(() => { window.before = 1; }); await act(); await p.waitForFunction(() => !window.before && window.S?.view && window.sync, null, {timeout: 20000}); await d.ready(); };
    d.toast = () => p.waitForFunction(() => !document.querySelector('#toast').hidden && document.querySelector('#toast').textContent).then(h => h.jsonValue());
    d.shot = async name => { if (shots) { await wait(350); await p.screenshot({path: path.join(shots, name + '.png')}); } };
    await p.goto(U); await d.ready(); await p.click('[data-a=nome]');
    if (look !== 'clear' || dark) await d.ev(([l, t]) => window.look(l, t), [look, dark ? 'night' : 'paper']);
    return d;
  }
  const TECH = /script|README|server|Gemini|Kokoro|token|API|database|endpoint|key\b|\.mjs/i;
  const plain = async (d, where) => { const t = await d.body(); assert.ok(!TECH.test(t), where + ' says ' + t.match(TECH)?.[0]); };
  const toScreen2 = async d => { await d.profile(); await d.tap('#me [data-a=delaccount]'); await d.tap('#body [data-a=delnext]'); };
  const uidOf = async d => (await d.ev(() => sync.st.acct.id)).slice(17);
  const gone = uid => ['users', 'sessions', 'items', 'files', 'parts', 'devices'].every(t => !sql(`SELECT 1 FROM ${t} WHERE ${t === 'users' ? 'id' : 'user'} = ?`, uid).length);

  try {
    // ---- the owner library ----
    const o = await device(); await o.google('home@example.com'); await o.profile();
    ok('the shared library has no delete button', !await o.p.$('#me [data-a=delaccount]'));
    ok('and says why, without a word about how it is run', /This library is shared with other sign-ins, so it can’t be deleted from here\./.test(await o.body())); await plain(o, 'the owner’s Profile'); await o.shot('owner-phone-light');
    await o.ev(() => open('me', 'half', {p: 'delete'})); await wait(200); ok('there is no way to the delete screens', !await o.p.$('#body [data-a=delnext]'));
    const ownerBook = await o.sample(0); await o.calm();

    // ---- keep the books ----
    const a = await device(); await a.google('alex@example.com'); const book = await a.sample(0); await a.highlight(book);
    await a.ev(async id => { await sync.setMeta(id + '/title', {v: 'My own title'}); await sync.setMeta(await meta.shelfId(id, 'Summer'), {v: 'Summer'}); }, book); await a.calm();
    const a2 = await device({w: 820, h: 1180}); await a2.google('alex@example.com'); await a2.calm();
    const uid = await uidOf(a);
    await a.profile(); ok('Delete account is the last thing in Profile', await a.ev(() => document.querySelector('#me').lastElementChild.dataset.a === 'delaccount' && document.querySelector('#me [data-a=delaccount]').offsetHeight >= 44)); await a.shot('profile-phone-light');
    await a.tap('#me [data-a=delaccount]'); let t = await a.body();
    ok('the first screen says what goes, and offers the download', /deletes your books and notes.*signs you out on every device/.test(t) && /Download my data first/.test(t) && /What about the books on this device\?/.test(t)); await plain(a, 'screen one');
    ok('keeping is the default', await a.ev(() => document.querySelector('[data-a=keepbooks][data-n="1"]').getAttribute('aria-pressed') === 'true')); await a.shot('delete-1-phone-light');
    await a.tap('#body [data-a=takeout]'); ok('the download opens from here', /Download my data/.test(await a.body())); await a.tap('[data-a=pback]'); ok('and comes back', !!await a.p.$('#body [data-a=delnext]'));
    const first = await a.p.locator('#body [data-a=delnext]').boundingBox(); await a.tap('#body [data-a=delnext]'); const second = await a.p.locator('#body [data-a=delgo]').boundingBox();
    ok('the second screen shows who, and a button somewhere else', /Delete for good\?.*alex@example\.com/.test(await a.body()) && (second.y + second.height <= first.y || second.y >= first.y + first.height), [first, second]); await plain(a, 'screen two'); await a.shot('delete-2-phone-light');
    await a.tap('#body [data-a=delno]'); ok('Keep my account goes back to Profile', !!await a.p.$('#me [data-a=delaccount]'));
    const before = await a.stored(), acct = await a.ev(() => dbx.get('kv', 'acct').then(x => x.id));
    await toScreen2(a); await a.c.setOffline(true); await a.tap('#body [data-a=delgo]'); ok('without a connection it says so', /You need a connection/.test(await a.body())); await a.shot('delete-offline-phone-light'); await a.c.setOffline(false);
    await a.p.route('**/api/account/delete', r => r.abort()); await a.tap('#body [data-a=delgo]'); await a.p.waitForFunction(() => /Couldn’t reach/.test(document.querySelector('#body').textContent)); await a.p.unroute('**/api/account/delete');
    assert.deepEqual(await a.stored(), before); ok('when the account can’t be reached, nothing on the device changes', await a.ev(id => Who.user && sync.st.acct.id === id, acct) && !gone(uid));
    await a.ev(id => dbx.put('kv', 'qm:meta/' + id + '/author', {t: 1, base: 0, add: 1, by: 'x', n: 'x.1'}), book); // A change that was never sent.
    await a.restarted(() => a.p.click('#body [data-a=delgo]'));
    ok('then it is deleted', gone(uid)); ok('and it says so', /Your account is deleted\. Your books and notes are still on this device/.test(await a.toast())); await a.shot('deleted-keep-phone-light');
    let s = await a.stored(); ok('the books and notes stayed', s.books.includes(book) && s.secs.length && s.kept.length === 1 && await a.ev(() => Object.keys(BOOKS()).length === 1 && !Who.user));
    ok('and are the first thing on screen', await a.p.isVisible('#lib .hero')); ok('as a plain library on this device', !s.kv.some(k => k === 'acct' || /^(q|qm|r):/.test(k)), s.kv);
    const own = () => a.ev(id => BOOKS()[id].t === 'My own title' && meta.onShelves(id).join() === 'Summer', book); ok('with the shelves and titles the person gave them', await own());
    await a2.ev(() => sync.run()); await a2.p.waitForFunction(() => !Who.user); ok('the other device is signed out and keeps its copy', await a2.ev(b => !!BOOKS()[b] && !BOOKS()[b].away && kept().length === 1, book));
    await a.google('alex@example.com'); await a.calm(); const uid2 = await uidOf(a); ok('signing in again takes the books into the new account', uid2 !== uid && sql('SELECT id FROM files WHERE user = ?', uid2).some(f => f.id === book) && sql("SELECT 1 FROM items WHERE user = ? AND kind = 'kept'", uid2).length === 1);
    ok('with their shelves and titles', await own() && sql("SELECT 1 FROM items WHERE user = ? AND kind = 'meta' AND v IS NOT NULL", uid2).length === 2, sql("SELECT id FROM items WHERE user = ? AND kind = 'meta'", uid2));

    // ---- remove the books: on a second library of this device ----
    await a.profile(); await a.tap('#me [data-a=out2]'); await a.restarted(async () => { await fetch(`http://localhost:${PORT + 1}/as`, {method: 'POST', body: JSON.stringify({sub: 'sam@example.com', name: 'Sam', email: 'sam@example.com', email_verified: true})}); await a.profile(); await a.p.click('#me .goog'); }); await a.p.waitForFunction(() => window.Who?.user); await a.close();
    ok('a second account here has a library of its own', (await a.db()) !== 'gloss'); const samDb = await a.db(), samBook = await a.add(sampleBook()); await a.highlight(samBook); await a.calm();
    const firstLibrary = await a.stored('gloss'), samUid = await uidOf(a), others = sql('SELECT * FROM items WHERE user != ? ORDER BY user, kind, id', samUid);
    const dark = await device({w: 1180, h: 820, dark: true}); await dark.google('sam@example.com'); await dark.calm(); await toScreen2(dark); await dark.tap('[data-a=pback]'); await dark.tap('#body [data-a=keepbooks][data-n="0"]'); await dark.shot('delete-1-ipad-dark'); await dark.tap('#body [data-a=delnext]'); await dark.shot('delete-2-ipad-dark');
    await a.profile(); await a.tap('#me [data-a=delaccount]'); await a.tap('#body [data-a=keepbooks][data-n="0"]'); ok('Remove them can be chosen', /removed from this device too/.test(await a.body())); await a.shot('delete-1-remove-phone-light'); await a.tap('#body [data-a=delnext]'); ok('and the second screen says so', /are removed too/.test(await a.body()));
    await a.ev(() => localStorage.setItem('gloss-comfort', JSON.stringify({...JSON.parse(localStorage.getItem('gloss-comfort') || '{}'), pace: {en: [900]}})));
    await a.restarted(() => a.p.click('#body [data-a=delgo]'));
    ok('it says the books are gone', /your books are removed from this device/.test(await a.toast())); s = await a.stored(samDb);
    ok('every store of that library is empty', ['books', 'secs', 'imgs', 'kept', 'ans'].every(n => !s[n].length) && !s.kv.some(k => k === 'acct' || /^((q|qm|r):|voice\/|meta:)/.test(k)), s);
    ok('and what this device had learned about reading', await a.ev(() => !JSON.parse(localStorage.getItem('gloss-comfort') || '{}').pace));
    ok('and the account is gone', gone(samUid)); assert.deepEqual(sql('SELECT * FROM items WHERE user != ? ORDER BY user, kind, id', samUid), others); ok('no other account changed');
    assert.deepEqual(await a.stored('gloss'), firstLibrary); ok('the other library on this device was not touched');
    ok('the app starts as new, on the welcome screen', !!await a.p.$('#lib [data-a=nome]')); await a.tap('[data-a=nome]');
    await a.restarted(async () => { await fetch(`http://localhost:${PORT + 1}/as`, {method: 'POST', body: JSON.stringify({sub: 'alex@example.com', name: 'Alex', email: 'alex@example.com', email_verified: true})}); await a.profile(); await a.p.click('#me .goog'); }); await a.p.waitForFunction(() => window.Who?.user);
    ok('its owner finds it again', (await a.db()) === 'gloss' && await a.ev(b => !!BOOKS()[b], book));

    // ---- the answer gets lost after the account was deleted ----
    for (const restart of [false, true]) {
      const d = await device(); await d.google(`lost${+restart}@example.com`); const b = await d.sample(1); await d.calm(); const u = await uidOf(d);
      await toScreen2(d); if (!restart) await d.tap('[data-a=pback]'), await d.tap('#body [data-a=keepbooks][data-n="0"]'), await d.tap('#body [data-a=delnext]');
      await d.p.route('**/api/account/delete', async r => { await r.fetch(); await r.abort(); }); await d.tap('#body [data-a=delgo]'); await d.p.waitForFunction(() => /Couldn’t reach/.test(document.querySelector('#body').textContent)); await d.p.unroute('**/api/account/delete'); assert.ok(gone(u));
      await d.restarted(() => restart ? d.p.reload().catch(() => {}) : d.p.click('#body [data-a=delgo]'));
      if (restart) await d.p.waitForFunction(async () => !await dbx.get('kv', 'acct'));
      ok(`a lost answer ends well ${restart ? 'after a restart' : 'on the next try'}`, /You’re signed out, most likely because your account is already deleted/.test(await d.toast()));
      s = await d.stored(); ok('and removes nothing, whatever was chosen', s.books.includes(b) && !s.kv.includes('acct') && await d.ev(() => !Who.user));
    }
    // Signed out for another reason: nothing is deleted or removed.
    { const d = await device(); await d.google('out@example.com'); await d.sample(1); await d.calm(); const u = await uidOf(d); await toScreen2(d); await d.c.clearCookies(); await d.tap('#body [data-a=delgo]'); await d.p.waitForFunction(() => !Who.user);
      ok('signed out already: it says so and deletes nothing', /nothing was deleted from here/.test(await d.toast()) && !gone(u) && (await d.stored()).books.length === 1); }

    // ---- download my data ----
    const e = await device(); await e.google('down@example.com'); const made = await e.add(sampleBook()), far = await e.sample(0); await e.highlight(made); await e.calm();
    await e.ev(async id => { await sync.setMeta(id + '/title', {v: 'Roads, my copy'}); await sync.setMeta(await meta.shelfId(id, 'Walking'), {v: 'Walking'}); }, made);
    const textOf = (d, id) => d.ev(async id => ({secs: await dbx.secsOf(id, 999), book: await dbx.get('books', id).then(b => ({t: b.t, a: b.a, toc: b.toc}))}), id);
    const original = {[made]: await textOf(e, made), [far]: await textOf(e, far)};
    await e.ev(id => sync.remove(id, false), far); await e.lib(); ok('one book is only in the account', await e.ev(id => BOOKS()[id].away, far));
    await e.page('data'); ok('Data has Download my data', /Download my data/.test(await e.body())); await e.shot('data-phone-light');
    // Without a connection the rest still comes.
    await e.c.setOffline(true); await e.tap('#body [data-a=takeout]'); await e.p.waitForSelector('#body [data-a=savefile]');
    ok('offline, it names the book it couldn’t add and gives the rest', /1 book couldn’t be added: The Time Machine/.test(await e.body()) && !!await e.p.$('#body [data-a=retake]')); await plain(e, 'a partial download'); await e.shot('download-missing-phone-light');
    const grab = async () => { const [dl] = await Promise.all([e.p.waitForEvent('download'), e.p.click('#body [data-a=savefile]')]); return {name: dl.suggestedFilename(), z: unzipSync(fs.readFileSync(await dl.path()))}; };
    let got = await grab(); ok('the file has what is here', Object.keys(got.z).filter(n => n.endsWith('.epub')).length === 1);
    await e.c.setOffline(false);
    let release; const held = new Promise(r => release = r); await e.p.route('**/api/book/*', async r => { await held; await r.continue(); });
    await e.p.click('#body [data-a=retake]'); await e.p.waitForFunction(() => /Adding book 2 of 2/.test(document.querySelector('#body').textContent)); ok('it shows how far it is'); await e.shot('download-progress-phone-light'); release();
    await e.p.waitForSelector('#body [data-a=savefile]'); await e.p.unroute('**/api/book/*'); await e.shot('download-ready-phone-light');
    got = await grab(); const names = Object.keys(got.z).sort();
    ok('one zip with the notes, the data and every book', /^gloss-data-\d{4}-\d\d-\d\d\.zip$/.test(got.name) && names.join('|') === 'books/Roads, my copy.epub|books/The Time Machine.epub|gloss-data.json|notes.md', names);
    ok('a book fetched for the file is not kept on the device', await e.ev(id => BOOKS()[id].away, far));
    const raw = strFromU8(got.z['gloss-data.json']), data = JSON.parse(raw), secret = await e.ev(() => sync.st.acct.id);
    ok('the data has books, places, notes, settings and what was written about a book', data.books.length === 2 && data.kept.length === 1 && data.settings && Object.entries(data.details).some(([k, v]) => k.startsWith(made + '/in.') && v.v === 'Walking') && data.books.every(b => b.file && b.id));
    ok('and nothing that signs anybody in', !raw.includes(secret) && !raw.includes(secret.slice(17)) && !(await e.c.cookies()).some(c => raw.includes(c.value)) && !/"(token|acct|cursor|session|dev|tick)"/i.test(raw));
    ok('the notes are Markdown', strFromU8(got.z['notes.md']).startsWith('# '));
    const fresh = await device();
    for (const [id, name] of [[made, 'books/Roads, my copy.epub'], [far, 'books/The Time Machine.epub']]) {
      const nid = await fresh.add(got.z[name]); assert.ok(nid, 'Gloss opens ' + name);
      const back = await textOf(fresh, nid), was = original[id];
      assert.deepEqual(back.secs.map(s => s.text), was.secs.map(s => s.text)); ok(`${name}: opened again, the text is the same`);
      assert.deepEqual(back.book, id === made ? {...was.book, t: 'Roads, my copy'} : was.book); ok(`${name}: and the title, the author and the contents`);
      const strip = h => h.replace(/data-src="[^"]*"/g, 'data-src').replace(/data-h="[^"]*"/g, 'data-h');
      assert.deepEqual(back.secs.map(s => strip(s.html)), was.secs.map(s => strip(s.html))); ok(`${name}: and every paragraph is the same kind`);
      for (const [i, s] of was.secs.entries()) for (const [k, at] of Object.entries(s.ids)) assert.equal(back.secs[i].ids[k], at, `${name} ${k}`); ok(`${name}: and what links point at is where it was`);
    }
    await e.ev(() => look('ink', 'night')); await e.p.setViewportSize({width: 820, height: 1180}); await wait(400); await e.shot('download-ready-ipad-dark');
    await e.profile(); await e.tap('#me [data-a=pd][data-k=about]'); ok('About links to Help and Privacy', await e.ev(() => [...document.querySelectorAll('#body a.li')].map(a => a.getAttribute('href') + a.target + a.offsetHeight).every(x => /^\/(support|privacy)_blank\d\d/.test(x)) && document.querySelectorAll('#body a.li').length === 2)); await plain(e, 'About'); await e.shot('about-ipad-dark');

    // ---- the two pages, also with scripts off and with the app already installed ----
    for (const [p, title] of [['/privacy', 'Privacy'], ['/support', 'Help']]) for (const [size, w, h] of [['phone', 393, 852], ['ipad', 820, 1180]]) for (const scheme of ['light', 'dark']) {
      const c = await browser.newContext({viewport: {width: w, height: h}, javaScriptEnabled: false, colorScheme: scheme, deviceScaleFactor: shots ? 2 : 1}), g = await c.newPage(), res = await g.goto(U + p);
      assert.equal(res.status(), 200, p); assert.equal(await g.textContent('h1'), title); assert.ok(await g.evaluate(() => document.documentElement.scrollWidth <= innerWidth), p + ' sideways'); if (shots) await g.screenshot({path: path.join(shots, `${p.slice(1)}-${size}-${scheme}.png`), fullPage: true}); await c.close();
    }
    ok('both pages read without scripts, phone and iPad, light and dark, with nothing sideways');
    { const c = await browser.newContext(), g = await c.newPage(); await g.goto(U); await g.evaluate(() => navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready)); await g.waitForFunction(() => navigator.serviceWorker.controller, null, {timeout: 20000});
      for (const [p, title] of [['/privacy', 'Privacy'], ['/support', 'Help']]) { await g.goto(U + p); assert.equal(await g.textContent('h1'), title, p); } await g.goto(U + '/anything'); ok('the installed app lets both pages through, and still answers other addresses', !!await g.$('#dev')); await c.close(); }
    assert.deepEqual(errors, []); ok('no script errors');
  } finally { await browser.close(); }
}
