import {phone} from './lib.mjs';
import assert from 'node:assert/strict';
const name = import.meta.url.split('/').pop().split('.')[0];
for (const size of ['std','pad','padL']) {
  const film = size==='std' && process.env.FILM;
  const {p,b,c,wait,shot,tap,errs} = await phone(size,{dsf:1,ctx:{reducedMotion:'reduce',...(film ? {recordVideo:{dir:'test/shots',size:{width:394,height:852}}}:{})}});
  const hold = async label => { await wait(film ? 1800 : 350); if (label) await shot(label+'-'+size); };
  try {
    p.setDefaultTimeout(4500);
    await p.setInputFiles('#file',new URL('../samples/time-machine.epub',import.meta.url).pathname);
    await p.waitForFunction(()=>window.S?.view==='reader' && S.pages>0);
    await p.evaluate(async()=>{
      const i = (await dbx.secsOf(S.book,BOOKS()[S.book].lens.length)).findIndex(s=>s.text.includes('Had Filby shown'));
      await goSec(i);
      go(pageOf(text().indexOf('Had Filby shown')+60),false);
    });
    if (size!=='std') await p.evaluate(()=>{look('ink','night'); S.fs=25});
    await p.evaluate(()=>open('toc','full'));
    await hold('before');
    await tap('.fbar [data-k=st]');
    await tap('[data-a=study]');
    await hold('after');
    await tap('[data-a=practice][data-cards][data-whole="1"]');
    await p.waitForSelector('[data-a=flip]');
    await hold();
    await tap('[data-a=flip]');
    await hold('answer');
    assert.match(await p.innerText('.qsrc'),/Filby/);
    await tap('[data-a=rateCard]:not([data-got])');
    await hold();
    await c.setOffline(true);
    await p.evaluate(()=>open('quiz','full',{whole:true}));
    await tap('[data-a=ans][data-n="0"]');
    await hold();
    await tap('.qsrc');
    await hold();
    assert.ok(await p.evaluate(()=>text().includes('Filby')));
    assert.deepEqual(errs.filter(e=>!/ERR_INTERNET/.test(e)),[]);
    console.log(name,size,'passed');
  } catch(e) { console.log((await p.innerText('#body')).slice(-300),errs); throw e; }
  finally {await c.close(); if (film) await p.video().saveAs('test/shots/'+name+'.webm'); await b.close()}
}
