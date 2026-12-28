import {phone} from './lib.mjs';
import assert from 'node:assert/strict';
for (const size of process.env.FILM ? ['std'] : ['std','pad','padL']) {
  const film = size==='std' && process.env.FILM;
  const {p,b,c,wait,shot,tap,errs} = await phone(size,{dsf:1,ctx:{reducedMotion:'reduce',...(film ? {recordVideo:{dir:'test/shots',size:{width:394,height:852}}}:{})}});
  const hold = () => wait(film ? 1650 : 100);
  try {
    p.setDefaultTimeout(4500);
    await p.setInputFiles('#file',new URL('../samples/time-machine.epub',import.meta.url).pathname);
    await p.waitForFunction(()=>window.S?.view==='reader' && S.pages>0);
    await p.evaluate(async()=>{
      const i = (await dbx.secsOf(S.book,BOOKS()[S.book].lens.length)).findIndex(s=>s.text.includes('Had Filby shown'));
      if (i < 0) throw Error('Missing fixture passage');
      await goSec(i);
      go(pageOf(text().indexOf('Had Filby shown')+60),false);
      open('quiz','full');
    });
    await tap('[data-a=ans][data-n="1"]');
    await hold();
    await tap('[data-a=ans][data-n="0"]');
    await tap('[data-a=nextq]');
    assert.equal(await p.evaluate(async()=> (await dbx.under('ans',S.book+'/review/')).length),0);
    await tap('[data-a=saveMisses]');
    await p.getByText('Saved for tomorrow').waitFor();
    await p.evaluate(()=>{closeSheet();A.leave()});
    await wait(400);
    const pos = await p.evaluate(()=>JSON.stringify(Object.values(BOOKS())[0].pos));
    assert.equal(await p.locator('[data-a=review]').count(),0);
    await hold(); await shot('before-'+size);
    await p.clock.setFixedTime(new Date(Date.now()+86400000));
    await p.reload();
    await p.waitForSelector('[data-a=review]');
    await c.setOffline(true);
    await wait(450);
    await hold(); await shot('after-'+size);
    await tap('[data-a=review]');
    assert.equal(await p.locator('.practice .opts').count(),0);
    await wait(350);
    await hold(); await shot('question-'+size);
    await tap('[data-a=choices]');
    await hold(); await shot('choices-'+size);
    await tap('.practice .opts button');
    assert.match(await p.innerText('.practice blockquote'),/Filby/);
    await hold(); await shot('answer-'+size);
    await tap('[data-a=grade][data-got]');
    await hold(); await wait(350);
    assert.equal(await p.locator('[data-a=review]').count(),0);
    assert.equal(await p.evaluate(()=>JSON.stringify(Object.values(BOOKS())[0].pos)),pos);
    console.log(size,'passed',errs);
  } finally {await c.close(); if (film) await p.video().saveAs('test/shots/review.webm'); await b.close()}
}
