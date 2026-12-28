import {phone} from './lib.mjs'; const P = await phone('std'), {p, wait, tap, shot, errs, idle, hold, find} = P;
await shot('01-empty'); await tap('[data-a=sample][data-n="1"]'); await wait(3500); await shot('02-open'); console.log(await p.evaluate(() => { const b = Object.values(BOOKS())[0]; return {t: b.t, n: b.lens, toc: b.toc.slice(0, 16), s: S.s, pages: S.pages, kind: S.kind}; }));
await tap('[data-a=recap]').catch(e => console.log('no intro')); await idle(); await shot('03-intro'); await tap('#body [data-a=close]').catch(() => {}); await wait(500);
const ix = await p.evaluate(() => { const b = Object.values(BOOKS())[0]; return b.toc.findIndex(c => /FIFTH|BOOK FIVE|V\b/i.test(c.t)); }); console.log('ix', ix);
await p.evaluate(async i => { const b = Object.values(BOOKS())[0], c = b.toc[i]; await goSec(c.s); layout(c.o); }, Math.max(ix, 3)); await wait(500); await shot('04-page');
const o = await p.evaluate(() => { const s = sents().find(x => x.a >= S.anchor + 300 && x.z - x.a > 80 && x.z - x.a < 260); return text().slice(s.a, s.z); }); console.log(o); const [x, y] = await find(o.slice(0, 30)); await hold(x, y); await wait(600); await shot('05-hold');
await tap('[data-k=explain]'); await idle(); await shot('06-explain'); await tap('[data-k=visualize]'); await idle(); await shot('07-viz'); await tap('[data-k=translate]'); await idle(); await shot('08-tr'); await tap('[data-k=connect]'); await idle(); await shot('09-con');
console.log('errs', errs, await P.over()); await P.b.close();
