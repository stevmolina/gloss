// The same basics in Safari's engine. Usage: node webkit.mjs
import {phone} from './lib.mjs'; const P = await phone('std', {wk: 1}), {p, wait, tap, errs, shot, over, idle} = P, out = [], ok = (n, c, x = '') => out.push((c ? 'ok   ' : 'FAIL ') + n + (x !== '' ? ' ' + JSON.stringify(x) : ''));
await tap('[data-a=sample][data-n="0"]'); await p.waitForFunction(() => S.view === 'reader' && S.pages > 0, null, {timeout: 20000}); await wait(1500); await p.evaluate(() => closeSheet()); await wait(450);
ok('opens a book', await p.evaluate(() => S.pages > 1 && text().length > 1000)); await shot('w1'); const n = await p.evaluate(() => S.page); await p.evaluate(() => go(S.page + 1)); await wait(500); ok('turns a page', await p.evaluate(n => S.page === n + 1, n)); await shot('w2');
// Real pointer events at a real word: the hold must select a whole sentence.
const xy = await p.evaluate(() => { const o = [...Array(4000).keys()].map(k => k * 7).find(k => pageOf(k) === S.page && k > 200 && pageOf(k + 200) === S.page), r = rects(o + 120, o + 123)[0]; return [r.left + r.width / 2, r.top + r.height / 2]; });
await p.mouse.move(...xy); await p.mouse.down(); await wait(560); await p.mouse.up(); await wait(600);
ok('hold selects a sentence', await p.evaluate(() => S.kind === 'pass' && S.sel && text().slice(...S.sel)), await p.evaluate(() => S.sel && text().slice(...S.sel).slice(0, 90))); await shot('w3');
if (await p.$('[data-k=explain]')) { await tap('[data-k=explain]'); await idle(); ok('explains', (await p.evaluate(() => document.querySelector('#body').innerText.length)) > 120); await shot('w4'); }
const o = await over(); ok('fits', !o.length, o); ok('highlight styles work', await p.evaluate(() => !!CSS.highlights)); await p.reload(); await wait(1200); ok('book is still there', await p.evaluate(() => Object.keys(BOOKS()).length === 1)); const real = errs.filter(e => !/interactive-widget/.test(e)); ok('no errors', !real.length, real); console.log(out.join('\n')); await P.b.close();
