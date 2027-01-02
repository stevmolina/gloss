// A mouse, as on a computer: dragging over words selects them, the other button offers the same actions, and a finger
// (test/reader.mjs) is as before. Usage, with the test server up: node test/mouse.mjs
import {phone} from './lib.mjs';
const P = await phone('desk', {q: '', dsf: 1}), {p, wait, errs} = P, out = [], ok = (n, c, x = '') => out.push((c ? 'ok   ' : 'FAIL ') + n + (c || x === '' ? '' : ' ' + JSON.stringify(x)));
const g = () => p.evaluate(() => ({k: S.kind, s: S.snap, page: S.page, sel: S.sel, act: !document.querySelector('#act').classList.contains('off'), chrome: S.chrome}));
const shut = async () => { await p.evaluate(() => { closeSheet(); }); await wait(350); };
await p.click('[data-a=sample][data-n="0"]'); await p.waitForFunction(() => S.view === 'reader' && S.pages > 0, null, {timeout: 20000}); await wait(1500); await shut();
await p.evaluate(async () => { const b = Object.values(BOOKS())[0]; await goSec(b.toc.find(c => c.s > 1).s + 2); }); await wait(500);
// Two places in one sentence that is on the screen.
const spot = () => p.evaluate(() => { const x = sents().find(x => x.z - x.a > 90 && pageOf(x.a) === S.page && pageOf(x.z) === S.page); const at = o => { const r = rects(o, o + 1)[0]; return [r.left + r.width / 2, r.top + r.height / 2]; }; return {s: x, a: at(x.a + 10), z: at(x.a + 60), words: text().slice(x.a, x.z)}; });
let t = await spot();
await p.mouse.move(...t.a); await wait(100); ok('the pointer over words is a text cursor', await p.evaluate(() => getComputedStyle(document.querySelector('#pager')).cursor === 'text'));
const page = (await g()).page;
await p.mouse.down(); await p.mouse.move(...t.z, {steps: 12}); await p.mouse.up(); await wait(500); let s = await g();
const words = await p.evaluate(() => S.sel && text().slice(...S.sel));
ok('a drag selects the words it passes over', s.sel && s.sel[0] >= t.s.a && s.sel[0] <= t.s.a + 10 && s.sel[1] >= t.s.a + 60 && s.sel[1] < t.s.z, [s.sel, t.s, words]);
ok('and does not turn the page', s.page === page, [page, s.page]);
ok('and shows the actions', s.k === 'pass' && s.s === 'compact' && s.act, s);
ok('the words are whole', words && !/^\s|\s$/.test(words) && (s.sel[0] === t.s.a || /\s|[“"'‘(—-]/.test(await p.evaluate(i => text()[i], s.sel[0] - 1))), words);
const copied = await p.evaluate(() => { const d = new DataTransfer(), e = new ClipboardEvent('copy', {clipboardData: d, cancelable: true}); dispatchEvent(e); return d.getData('text/plain'); });
ok('copying takes the selected words', copied === words.replace(/\n/g, ' '), [copied, words]);
await p.mouse.click(...t.z, {button: 'right'}); await wait(300); ok('the other button on the selection keeps it', JSON.stringify((await g()).sel) === JSON.stringify(s.sel));
await shut();
t = await spot(); await p.mouse.click(...t.a, {button: 'right'}); await wait(500); s = await g();
ok('the other button on a sentence selects it', s.sel && s.sel[0] === t.s.a && s.sel[1] === t.s.z, [s.sel, t.s]); ok('and shows the actions', s.k === 'pass' && s.act, s);
await p.click('#act [data-k=highlight]'); await wait(300); ok('highlight works from there', (await p.evaluate(() => kept().length)) === 1); await shut(); await p.evaluate(() => { document.querySelector('#toast').hidden = true; });
await p.evaluate(() => kept().length); t = await spot();
await p.mouse.move(...t.z); await p.mouse.down(); await wait(550); s = await g(); await p.mouse.up(); await wait(400);
ok('press and hold still selects the sentence', s.sel && s.sel[0] === t.s.a && s.sel[1] === t.s.z, [s.sel, t.s]); await shut();
// Beside the words a drag still turns the page.
const before = (await g()).page, margin = await p.evaluate(() => { const r = document.querySelector('#pager').getBoundingClientRect(); return {x: r.right - 8, y: r.top + r.height / 2}; });
await p.mouse.move(margin.x, margin.y); await p.mouse.down(); await p.mouse.move(margin.x - 420, margin.y, {steps: 8}); await p.mouse.up(); await wait(600); s = await g();
ok('a drag that starts in the margin turns the page', s.page > before && !s.sel, [before, s]);
await p.keyboard.press('ArrowLeft'); await wait(450); ok('arrow keys turn pages', (await g()).page === before);
await p.mouse.move(640, 400); await p.mouse.wheel(120, 0); await wait(600); ok('two fingers sideways turn pages', (await g()).page > before);
await p.mouse.click(640, 400); await wait(400); ok('a plain click still shows the controls', (await g()).chrome);
const real = errs.filter(e => !/Failed to load resource/.test(e)); ok('no errors', !real.length, real);
const f = out.filter(l => l.startsWith('FAIL')); console.log(out.join('\n')); console.log(`mouse ${out.length - f.length}/${out.length}`); await P.b.close(); process.exit(f.length ? 1 : 0);
