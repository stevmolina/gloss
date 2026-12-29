// PDFs as books: the layout rules on made-up pages, then the real app with PDFs printed here from the public-domain samples.
// Usage: PW=.../playwright-core/index.mjs EXE=.../chrome node test/pdf.mjs [port]
// OLD=<dist folder of an earlier build> also checks that the earlier app receives a PDF book by sync.
import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import crypto from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import {unzipSync, strFromU8} from 'fflate';
import {flowPdf} from '../web/pdf-flow.js';

const ok = n => console.log('ok   ' + n);

/* ---------- the layout rules, in node ---------- */

const line = (str, y, {x = 50, w, size = 10, ...more} = {}) => ({str, x, y, w: w ?? (str.length > 45 ? 300 : str.length * 5), size, font: 'f', ...more});
const page = (...items) => ({w: 400, h: 600, items});
const raw = (pages, more) => ({pages, outline: [], meta: {title: 'A Made Up Book', author: 'Nobody Real'}, scan: false, ...more});
const text = r => r.sections.join('').replace(/<[^>]+>/g, '\n');
const full = 'the river ran on past the old mill and the low fields there,';
const filled = (from, n) => Array.from({length: n}, (_, i) => line(full, from + i * 14));
const head = (n, ...items) => page(line(n % 2 ? 'THE MADE UP BOOK' : 'NOBODY REAL', 20, {x: 150, w: 100}), ...items, line(String(n), 580, {x: 200, w: 5}));

{
  const r = flowPdf(raw([
    head(1, line('CHAPTER I', 80, {x: 160, w: 80, size: 16}), line('The morning was cold and the road was long for all of us,', 110, {x: 62, w: 288}), ...filled(124, 8), line('a well-known pig-headed man said that the pep-', 236)),
    head(2, line('tone was gone and no one could say where it went at all then.', 50), line('He left.', 64, {w: 40}), line('A new paragraph starts here and it is pig-headed to doubt it,', 78, {x: 62, w: 288}), ...filled(92, 10), line('and the sentence carries on over the', 232)),
    head(3, line('page with no break at all, which is well-known to be hard.', 50), ...filled(64, 8), line('The end of this one.', 176, {w: 100}), line('CHAPTER II', 240, {x: 160, w: 80, size: 16}), line('Another chapter begins with a peptone and a pig on the hill,', 270, {x: 62, w: 288}), ...filled(284, 10)),
    ...[4, 5, 6, 7].map(n => head(n, ...filled(50, 12))),
  ]), 'x.pdf');
  assert.equal(r.bad, ''); const t = text(r);
  assert.doesNotMatch(t, /THE MADE UP BOOK|NOBODY REAL|\n\d+\n/, 'running heads and page numbers are gone');
  assert.match(t, /peptone was gone/, 'a word cut at a line end is whole again'); assert.match(t, /carries on over the page with no break/, 'a paragraph goes on over the page');
  assert.match(t, /He left\.\s*\nA new paragraph/, 'a short last line ends a paragraph');
  assert.deepEqual(r.toc.map(c => c.t), ['CHAPTER I', 'CHAPTER II']); assert.equal(r.sections.length, 2); assert.equal(r.t, 'A Made Up Book');
  ok('heads and page numbers go, paragraphs cross pages, headings make chapters');
}
{
  const half = (x, word) => Array.from({length: 12}, (_, i) => line(`${word} column line ${i} goes on and on,`, 60 + i * 14, {x, w: 160}));
  const two = flowPdf(raw([{w: 400, h: 600, items: [...half(30, 'left'), ...half(210, 'right')]}, {w: 400, h: 600, items: [...half(30, 'third'), ...half(210, 'fourth')]}]), 'x.pdf');
  const t = text(two); assert.ok(t.indexOf('left column line 11') < t.indexOf('right column line 0'), 'the left column is read first');
  const notes = flowPdf(raw([page(...filled(60, 10), line('and the claim went', 200), line('1', 196, {x: 145, w: 4, size: 6}), line('1 A small note at the foot of the page.', 560, {size: 7, w: 200})), page(line('on to the next page as one sentence.', 60, {w: 200}), ...filled(74, 10))]), 'x.pdf');
  assert.match(notes.sections[0].replace(/<[^>]+>/g, ''), /and the claim went ?1 on to the next page/, 'a footnote does not cut the sentence'); assert.match(notes.sections.at(-1), /<sup>1<\/sup>/); assert.match(notes.sections.at(-1), /A small note at the foot of the page\.<\/small><\/p>$/);
  const cap = flowPdf(raw([page(line('O', 84, {x: 50, w: 20, size: 32}), line('nce there was a mill by the river and it was very old,', 62, {x: 74, w: 276}), line('and the people of the town went there with their corn,', 76, {x: 74, w: 276}), ...filled(90, 12))]), 'x.pdf');
  assert.match(text(cap), /Once there was a mill/);
  ok('two columns read in order, footnotes leave the sentence whole, a large first letter rejoins its word');
}
{
  const prose = page(...filled(60, 20));
  assert.equal(flowPdf(raw([page(), page(), page(), prose]), 'x.pdf').bad, 'pictures');
  assert.equal(flowPdf(raw([prose], {scan: true}), 'x.pdf').bad, 'pictures');
  assert.equal(flowPdf(raw([page(...filled(60, 4))]), 'x.pdf').bad, 'short');
  assert.equal(flowPdf(raw([page(...filled(60, 20), line('e\ue061 words are broken all over \ue061is page of the book,', 400))]), 'x.pdf').bad, 'letters');
  assert.equal(flowPdf(raw([page(...Array.from({length: 30}, (_, i) => line(`x = ${i} + y - 4 × z`, 60 + i * 14)), ...filled(500, 6), ...filled(590, 6))]), 'x.pdf').bad, 'shapes');
  assert.equal(flowPdf(raw([page(...Array.from({length: 30}, (_, i) => line(`Oaths of office ............ ${i}`, 60 + i * 14)))]), 'x.pdf').bad, 'shapes');
  ok('pictures of pages, damaged letters, formulas and tables are turned away');
}
{
  // Code in a font that does not say it is one: every letter is as wide as the next. It keeps its lines and its steps.
  const even = (str, y, x = 60) => ({str, x, y, w: str.length * 6, size: 10, font: 'plain'});
  const r = flowPdf(raw([page(...filled(60, 10), even('open the-', 220), even('gate {', 234), even('walk();', 248, 82), even('rest();', 262, 82), even('}', 276), ...filled(310, 8)), page(...filled(60, 20), ...['open {', 'look();', 'wait();', 'close();', 'done'].map((c, i) => even(c, 360 + i * 14)))]), 'x.pdf');
  assert.match(r.sections[0], /<pre>open the-\ngate \{\n {4}walk\(\);\n {4}rest\(\);\n\}<\/pre>/);
  // The note number stands on a line of its own height, a little above its note.
  const n = flowPdf(raw([page(...filled(60, 10), line('and the claim went', 200), line('1', 540, {x: 60, w: 3, size: 6.6}), line('A small note at the foot of the page.', 544.5, {x: 90, size: 8, w: 200})), page(line('on to the next page as one sentence.', 60), ...filled(74, 10))]), 'x.pdf');
  assert.match(text(n), /and the claim went on to the next page/);
  const h = flowPdf(raw([page(...filled(60, 10), line('They sat a long time after the good dinner and in that after-', 200), line('dinner quiet they spoke of the dinner.', 214, {w: 180}), ...filled(240, 10))]), 'x.pdf');
  assert.match(text(h), /after-dinner quiet/);
  assert.equal(flowPdf(raw([page(...filled(60, 20))], {meta: {title: 'A Made Up Book', author: 'nreal'}}), 'x.pdf').a, '', 'a login name is not an author');
  ok('code keeps its lines, a note number above its note belongs to it, and two whole words keep their hyphen');
}
{
  const cut = 'the claim that was made in the first of the long reports was that the';
  const torn = Array.from({length: 6}, () => page(...Array.from({length: 12}, (_, i) => line(cut, 60 + i * 40, {w: 300}))));
  assert.equal(flowPdf(raw(torn), 'x.pdf').bad, 'shapes'); ok('a file whose paragraphs all break off is turned away');
}

/* ---------- PDFs to add to the real app ---------- */

const {chromium} = (m => m.default ?? m)(await import(process.env.PW || 'playwright-core')), port = +process.argv[2] || 8610, U = `http://localhost:${port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-pdf-')), wait = ms => new Promise(r => setTimeout(r, ms)), at = f => path.join(dir, f);
const run = (f, a, env) => spawn(process.execPath, [f, ...a], {env: {...process.env, ...env}, stdio: ['ignore', 'ignore', 'inherit']});
const kids = [run('test/fake-ai.mjs', ['30', 'demo'], {PORT: port + 1}), run('server.mjs', [], {PORT: port, DATA: at('data'), AI_BASE: `http://localhost:${port + 1}`, AI_KEY: 'none', PASSWORD: 'correct horse battery', PULSE: '20'})];
for (let i = 0; i < 80; i++) { if (await fetch(U + '/health').then(r => r.ok, () => false)) break; await wait(100); }
const browser = await chromium.launch({executablePath: process.env.EXE, args: ['--no-sandbox', '--disable-dev-shm-usage']});

// Paragraphs of a public-domain novel.
const novel = Object.entries(unzipSync(fs.readFileSync('samples/time-machine.epub'))).filter(([k]) => /\.x?html$/.test(k)).sort(([a], [b]) => a.localeCompare(b, 'en', {numeric: true})).flatMap(([, v]) => [...strFromU8(v).matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map(m => m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim())).filter(p => p.length > 80 && !/Gutenberg/.test(p));
const long = novel.slice(40, 70).join(' '); // One paragraph longer than a page, so it has to cross page breaks.
const chapter = (n, ps) => `<h2>Chapter ${n}</h2>` + ps.map(p => `<p>${p}</p>`).join('');
const sheet = body => `<!doctype html><meta charset="utf-8"><title>The Machine Printed</title><style>body{font:11pt/1.4 Georgia,serif;margin:0}h2{text-align:center;break-before:page}p{margin:0;text-indent:1.4em;text-align:justify}img{display:block;width:100%;break-after:page}</style>${body}`;
const printer = await browser.newPage();
async function print(name, body) {
  await printer.setContent(sheet(body));
  const small = t => `<div style="font-size:8pt;width:100%;text-align:center">${t}</div>`;
  fs.writeFileSync(at(name), await printer.pdf({width: '5.5in', height: '8.5in', margin: {top: '.7in', bottom: '.7in', left: '.6in', right: '.6in'}, outline: true, tagged: true, displayHeaderFooter: true, headerTemplate: small('THE MACHINE PRINTED'), footerTemplate: small('<span class="pageNumber"></span>')}));
}
await print('book.pdf', chapter('I', novel.slice(0, 20)) + chapter('II', [long]) + chapter('III', novel.slice(70, 90)));
await print('big.pdf', Array.from({length: 36}, (_, i) => chapter(i + 1, Array.from({length: 5}, () => novel.slice(i * 3, i * 3 + 9)).flat())).join(''));
await print('formulas.pdf', Array.from({length: 120}, (_, i) => `<p>f(x) = x² + ${i}x − 4 ≤ ∑ a</p>`).join(''));
await printer.setContent(sheet(chapter('I', novel.slice(0, 12)))); await printer.setViewportSize({width: 500, height: 700});
const shot = (await printer.screenshot()).toString('base64');
await print('scan.pdf', `<img src="data:image/png;base64,${shot}">`.repeat(5));
fs.writeFileSync(at('torn.pdf'), '%PDF-1.7\nnothing of a PDF follows');

// A locked PDF, by hand: the standard 40-bit lock with the password "secret".
function locked() {
  const PAD = Buffer.from('28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a', 'hex');
  const md5 = (...b) => crypto.createHash('md5').update(Buffer.concat(b)).digest(), pad = s => Buffer.concat([Buffer.from(s), PAD]).subarray(0, 32);
  const rc4 = (key, data) => { const s = [...Array(256).keys()]; for (let i = 0, j = 0; i < 256; i++) { j = (j + s[i] + key[i % key.length]) & 255; [s[i], s[j]] = [s[j], s[i]]; } let i = 0, j = 0; return Buffer.from(data.map(c => { i = (i + 1) & 255; j = (j + s[i]) & 255; [s[i], s[j]] = [s[j], s[i]]; return c ^ s[(s[i] + s[j]) & 255]; })); };
  const id = md5(Buffer.from('a made up file')), P = Buffer.from([252, 255, 255, 255]), O = rc4(md5(pad('owner')).subarray(0, 5), pad('secret')), key = md5(pad('secret'), O, P, id).subarray(0, 5);
  const stream = rc4(md5(key, Buffer.from([4, 0, 0, 0, 0])).subarray(0, 10), Buffer.from('BT /F1 12 Tf 50 700 Td (Locked away) Tj ET'));
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>>>>>>>', Buffer.concat([Buffer.from(`<</Length ${stream.length}>>stream\n`), stream, Buffer.from('\nendstream')]), `<</Filter/Standard/V 1/R 2/P -4/O<${O.toString('hex')}>/U<${rc4(key, PAD).toString('hex')}>>>`];
  let out = Buffer.from('%PDF-1.4\n'); const spots = objects.map((o, i) => { const here = out.length; out = Buffer.concat([out, Buffer.from(`${i + 1} 0 obj\n`), Buffer.from(o), Buffer.from('\nendobj\n')]); return here; });
  return Buffer.concat([out, Buffer.from(`xref\n0 6\n0000000000 65535 f \n${spots.map(s => String(s).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size 6/Root 1 0 R/Encrypt 5 0 R/ID[<${id.toString('hex')}><${id.toString('hex')}>]>>\nstartxref\n${out.length}\n%%EOF`)]);
}
fs.writeFileSync(at('locked.pdf'), locked());
await printer.close();

/* ---------- the real app ---------- */

const TYPES = {html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json', woff2: 'font/woff2', epub: 'application/epub+zip', png: 'image/png'};
async function device({w = 393, h = 852, old} = {}) {
  const c = await browser.newContext({viewport: {width: w, height: h}, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block'}), p = await c.newPage(), errs = [], fetched = []; p.setDefaultTimeout(40000);
  p.on('pageerror', e => errs.push(e.message)); p.on('request', r => fetched.push(new URL(r.url()).pathname));
  if (old) await c.route('**/*', r => { const f = path.join(old, new URL(r.request().url()).pathname.replace(/\/$/, '/index.html')); return fs.existsSync(f) ? r.fulfill({body: fs.readFileSync(f), contentType: TYPES[f.split('.').pop()] || 'application/octet-stream'}) : r.continue(); });
  assert.ok((await c.request.post(U + '/auth/password', {headers: {origin: U, 'x-gloss': '1'}, data: {password: 'correct horse battery'}})).ok());
  await p.goto(U); await p.waitForFunction(() => window.S?.view && window.Who?.user);
  const d = {c, p, errs, fetched, ev: (f, a) => p.evaluate(f, a),
    add: f => p.setInputFiles('#file', at(f)), titles: () => p.evaluate(() => Object.values(BOOKS()).map(b => b.t)),
    reading: () => p.waitForFunction(() => S.view === 'reader' && S.pages > 0),
    calm: async () => { await p.evaluate(async () => { await sync.run(); await sync.run(); }); await p.waitForFunction(() => !sync.st.busy && !sync.waiting() && !sync.st.up && !Object.keys(sync.st.down).length && Object.values(BOOKS()).every(b => !b.away && b.file)); },
    open: async id => { await p.evaluate(async id => { await A.open({dataset: {id}, matches: () => false, querySelector: () => null}); if (S.kind) closeSheet(); }, id); await wait(300); },
    fits: () => p.evaluate(() => [...document.querySelectorAll('#sheet.open *,#top *,#bar *,#lib *')].filter(e => e.getClientRects().length && !e.closest('.shelf,svg,.rng,pre')).every(e => { const r = e.getBoundingClientRect(); return !r.width || (r.right <= innerWidth + 1 && r.left >= -1); }))};
  return d;
}

try {
  const a = await device();
  assert.ok(!a.fetched.some(f => f.startsWith('/pdf/')), 'nothing for PDFs is fetched before one is added');
  await a.ev(() => open('add', 'half')); assert.match(await a.p.textContent('#body'), /Any ebook file \(EPUB\) or PDF with real text/); await a.ev(() => closeSheet());
  for (const [file, words] of [['locked.pdf', /PDF is locked\. Open it where you got it/], ['scan.pdf', /pictures of pages.*Try the EPUB/], ['formulas.pdf', /tables or formulas.*Try the EPUB/], ['torn.pdf', /didn’t open.*Try the EPUB/]]) {
    await a.add(file); await a.p.waitForFunction(re => new RegExp(re).test(document.querySelector('#toast').textContent), words.source).catch(async e => { throw new Error(file + ' said: ' + await a.p.textContent('#toast') + ' ' + a.errs); }); assert.deepEqual(await a.titles(), [], file);
  }
  assert.equal((await a.ev(() => dbx.all('books'))).length, 0, 'nothing reached the shelf');
  ok('a locked file, a scan, formulas and a torn file each say what to do, and add nothing');

  await a.add('book.pdf'); await a.reading();
  const book = await a.ev(() => { const b = BOOKS()[S.book]; return {id: b.id, t: b.t, toc: b.toc.map(c => c.t), start: b.start}; });
  assert.equal(book.t, 'The Machine Printed'); assert.deepEqual(book.toc, ['Chapter I', 'Chapter II', 'Chapter III']);
  await a.ev(() => open('toc', 'full')); assert.equal(await a.p.locator('[data-a=chap]').count(), 3); assert.ok(await a.fits()); await a.ev(() => closeSheet());
  await a.ev(() => goSec(1)); await wait(300);
  const two = await a.ev(() => text()); assert.ok(two.includes(long), 'a paragraph over several pages is one, with no heads or numbers inside'); assert.doesNotMatch(two, /THE MACHINE PRINTED/);
  const marked = await a.ev(async long => { const o = text().indexOf(long), mid = o + Math.floor(long.length / 2); go(pageOf(mid), false); const s = sents()[sentAt(mid)]; light(s.a, s.z); S.lens = null; open('pass', 'compact'); await A.lens({dataset: {k: 'highlight'}}); return kept().at(-1)?.text || ''; }, long);
  assert.ok(marked.length > 10 && long.includes(marked), marked);
  ok('a PDF opens as a book: chapters in Contents, text joined across pages, and a highlight in the middle of it');

  await a.ev(() => { closeSheet(); A.leave(); }); await a.add('book.pdf'); await a.reading(); assert.equal((await a.titles()).length, 1); ok('the same file twice is one book');

  // A long book, while watching for the page to stop answering.
  await a.ev(() => { A.leave(); window.gap = 0; let t = performance.now(); window.tick = setInterval(() => { const n = performance.now(); window.gap = Math.max(window.gap, n - t); t = n; }, 20); });
  const began = Date.now(); await a.add('big.pdf'); await a.p.waitForFunction(() => Object.keys(BOOKS()).length === 2 && S.view === 'reader' && S.pages > 0, null, {timeout: 90000});
  const took = Date.now() - began, gap = await a.ev(() => { clearInterval(tick); return Math.round(window.gap); }), pages = (fs.readFileSync(at('big.pdf'), 'latin1').match(/\/Type\s*\/Page\b/g) || []).length;
  assert.ok(pages > 300, 'pages: ' + pages); assert.ok(took < 45000, 'took ' + took); assert.ok(gap < 1500, 'longest pause ' + gap);
  ok(`a book of ${pages} pages opens in ${(took / 1000).toFixed(1)} s, longest pause ${gap} ms`);

  await a.ev(() => { closeSheet(); A.leave(); }); await a.calm();
  for (const size of [{w: 820, h: 1180}, {w: 1180, h: 820}]) {
    const b = await device(size); await b.calm(); await b.open(book.id); await b.reading();
    assert.ok(!b.fetched.some(f => f.startsWith('/pdf/')), 'the other device needs nothing for PDFs');
    assert.deepEqual(await b.ev(() => BOOKS()[S.book].toc.map(c => c.t)), book.toc); await b.ev(() => goSec(1)); await wait(300); assert.ok((await b.ev(() => text())).includes(long));
    assert.equal(await b.ev(() => kept().length), 1); await b.ev(() => open('toc', 'full')); await wait(200); assert.ok(await b.fits()); assert.deepEqual(b.errs, []); await b.c.close();
  }
  ok('a second device, iPad upright and on its side, gets the book and the highlight by sync');
  if (process.env.OLD) {
    const o = await device({old: path.resolve(process.env.OLD)}); await o.calm(); await o.open(book.id); await o.reading(); await o.ev(() => goSec(1)); await wait(300);
    assert.ok((await o.ev(() => text())).includes(long)); assert.deepEqual(await o.ev(() => BOOKS()[S.book].toc.map(c => c.t)), book.toc); assert.equal(await o.ev(() => kept().length), 1); assert.deepEqual(o.errs, []); await o.c.close();
    ok('the earlier app gets the same book by sync');
  }
  assert.deepEqual(a.errs, []); ok('no script errors');
} finally {
  await browser.close(); for (const k of kids) k.kill(); await wait(200); fs.rmSync(dir, {recursive: true, force: true});
}
