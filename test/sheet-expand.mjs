// Expanded and tall sheets grow their content and anchor primary actions at the bottom.
// Usage: node test/sheet-expand.mjs
import {phone} from './lib.mjs';
import assert from 'node:assert/strict';

const dead = p => p.evaluate(() => {
  const bd = document.querySelector('#body');
  const br = bd.getBoundingClientRect();
  const leaves = [...bd.querySelectorAll('button, input, textarea, pre, p, li, details')].filter(e => e.offsetHeight > 0 && getComputedStyle(e).visibility !== 'hidden');
  const maxBot = leaves.length ? Math.max(...leaves.map(e => e.getBoundingClientRect().bottom)) : br.top;
  return Math.round(br.bottom - maxBot);
});

for (const size of ['std', 'se', 'pad', 'padL']) {
  const {p, b, c, wait, tap, over, errs} = await phone(size, {dsf: 1, ctx: {reducedMotion: 'reduce'}});
  try {
    p.setDefaultTimeout(5000);
    await p.setInputFiles('#file', new URL('../samples/time-machine.epub', import.meta.url).pathname);
    await p.waitForFunction(() => window.S?.view === 'reader' && S.pages > 0, null, {timeout: 15000});
    await p.evaluate(async () => {
      const secs = await dbx.secsOf(S.book, BOOKS()[S.book].lens.length);
      const i = secs.findIndex(s => s.text.includes('Had Filby shown'));
      await goSec(i);
      const idx = text().indexOf('Had Filby shown');
      go(pageOf(idx + 60), false);
      const s = sents()[sentAt(idx)];
      light(s.a, s.z);
      open('pass', 'compact');
    });
    const hSel = size === 'std' || size === 'se' ? '.lens.h' : '#act .lens.h';
    if (await p.getAttribute(hSel, 'aria-pressed') !== 'true') {
      await tap(hSel);
      await wait(200);
    }

    // 1. Connect preserves AI connection view when expanding to full screen.
    await tap(size === 'std' || size === 'se' ? '[data-a=lens][data-k=connect]' : '#act [data-a=lens][data-k=connect]');
    await p.waitForSelector('[data-a=explainLink]');
    await tap('[data-a=explainLink]');
    await p.waitForSelector('[data-a=source]');
    await tap('#ex');
    await wait(300);
    assert.ok(await p.locator('[data-a=source]').count() > 0, size + ': connect AI view lost on expand');
    const bigqSize = await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.bigq')).fontSize));
    assert.ok(bigqSize <= 21, size + ': bigq highlight too large (' + bigqSize + 'px)');
    assert.deepEqual(await over(), [], size + ': connect AI screen overflow');

    // 2. Flashcards front & flipped anchor actions to the bottom in full screen.
    await p.evaluate(() => { closeSheet(); open('quiz', 'full', {cards: true}); });
    await p.waitForSelector('[data-a=flip]');
    await tap('#ex');
    await wait(300);
    assert.ok(await dead(p) <= 70, size + ': flashcard front deadBottom=' + await dead(p));
    await tap('[data-a=flip]');
    await wait(250);
    assert.ok(await dead(p) <= 70, size + ': flashcard flipped deadBottom=' + await dead(p));
    assert.match(await p.innerText('.qsrc'), /Open in the book/);

    // 3. Quiz answered anchors Next/Finish button to the bottom.
    await p.evaluate(() => { closeSheet(); open('quiz', 'full', {cards: false}); });
    await p.waitForSelector('[data-a=ans]');
    await tap('#ex');
    await wait(300);
    await tap('[data-a=ans][data-n="0"]');
    await wait(250);
    assert.ok(await dead(p) <= 70, size + ': quiz answered deadBottom=' + await dead(p));

    // 4. Ask, Own words, Recap, End, Note anchor actions and expand textareas.
    await p.evaluate(() => { closeSheet(); open('ask', 'half'); });
    await p.waitForSelector('#x4 input');
    await tap('#ex');
    await wait(300);
    assert.ok(await dead(p) <= 70, size + ': ask screen deadBottom=' + await dead(p));

    await p.evaluate(() => { closeSheet(); open('own', 'full'); });
    await tap('#ex');
    await wait(300);
    const ownTa = await p.locator('#body textarea').boundingBox();
    assert.ok(ownTa.height > 260, size + ': own textarea did not expand (' + ownTa.height + ')');
    assert.ok(await dead(p) <= 70, size + ': own screen deadBottom=' + await dead(p));

    await p.evaluate(() => { closeSheet(); open('recap', 'half', {}); });
    await p.waitForFunction(() => !document.querySelector('#body .wait'));
    await tap('#ex');
    await wait(300);
    assert.ok(await dead(p) <= 70, size + ': recap screen deadBottom=' + await dead(p));

    await p.evaluate(() => { closeSheet(); open('end', 'half'); });
    await p.waitForFunction(() => !document.querySelector('#body .wait'));
    await tap('#ex');
    await wait(300);
    assert.ok(await dead(p) <= 70, size + ': end screen deadBottom=' + await dead(p));

    // 5. TOC keeps top visible when current chapter fits on screen.
    await p.evaluate(() => { closeSheet(); open('toc', 'half'); });
    await wait(600);
    const tocOk = await p.evaluate(() => {
      const bd = document.querySelector('#body'), cur = document.querySelector('.li.sel');
      const fits = cur.getBoundingClientRect().top - bd.getBoundingClientRect().top + bd.scrollTop + cur.offsetHeight < bd.clientHeight - 24;
      const r = cur.getBoundingClientRect(), br = bd.getBoundingClientRect();
      return fits ? bd.scrollTop === 0 : r.top >= br.top - 1 && r.bottom <= br.bottom + 1;
    });
    assert.ok(tocOk, size + ': toc scroll position');

    // 6. Kept: Item, MakeCard, Export, Review all expand cleanly.
    await p.evaluate(() => { closeSheet(); view('kept'); });
    await wait(250);
    if (size !== 'padL') {
      await tap('[data-a=item]');
      await tap('#ex');
      await wait(300);
      const itemTa = await p.locator('#body textarea').boundingBox();
      assert.ok(itemTa.height > 200, size + ': item textarea did not expand (' + itemTa.height + ')');
      assert.ok(await dead(p) <= 70, size + ': item screen deadBottom=' + await dead(p));
    }

    await p.evaluate(() => { closeSheet(); open('out', 'full'); });
    await tap('#ex');
    await wait(300);
    const preBox = await p.locator('#body pre').boundingBox();
    assert.ok(preBox.height > 240, size + ': export pre did not expand (' + preBox.height + ')');
    assert.ok(await dead(p) <= 70, size + ': export screen deadBottom=' + await dead(p));

    await p.evaluate(() => closeSheet());
    await wait(200);
    await tap('.focusTools .btn');
    await p.waitForSelector('[data-a=reveal]');
    await tap('#ex');
    await wait(300);
    assert.ok(await dead(p) <= 70, size + ': review front deadBottom=' + await dead(p));
    await tap('[data-a=reveal]');
    await wait(250);
    assert.ok(await dead(p) <= 70, size + ': review answer deadBottom=' + await dead(p));

    // 7. Saved prompts edit form expands its textarea in full screen.
    await p.evaluate(() => { closeSheet(); open('prompts', 'half', {edit: ''}); });
    await tap('#ex');
    await wait(300);
    const prTa = await p.locator('#body textarea').boundingBox();
    assert.ok(prTa.height > 200, size + ': prompt textarea did not expand (' + prTa.height + ')');
    assert.ok(await dead(p) <= 70, size + ': prompts edit deadBottom=' + await dead(p));

    assert.deepEqual(await over(), [], size + ': final overflow');
    assert.deepEqual(errs, [], size + ': page errors');
    console.log('sheet-expand', size, 'passed');
  } finally {
    await c.close();
    await b.close();
  }
}
