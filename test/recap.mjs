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
    await p.evaluate(async()=>{
      // Headless browsers have no voices. Verify delivery to the speech API and cancellation.
      speechSynthesis.speak = u => { window.spoken = u.text; };
      speechSynthesis.cancel = () => { window.cancelled = true; };
      const key = S.book + '/recap/' + S.s + '/' + S.anchor + '/' + (S.mine ? S.lang : '');
      await dbx.put('ans',key,'The Time Traveller shows his guests a small model. They doubt the demonstration because he has a reputation for clever tricks.');
      open('toc','full');
    });
    await hold('before');
    await c.setOffline(true);
    await tap('.fbar [data-k=st]');
    await tap('[data-a=recapnow]');
    await hold('after');
    await hold();
    await tap('[data-a=hear]');
    await hold('answer');
    assert.match(await p.innerText('#rc'),/Time Traveller/);
    assert.match(await p.innerText('#rc'),/reputation/);
    assert.match(await p.evaluate(()=>window.spoken),/shows his guests[^]*reputation for clever tricks/);
    assert.equal(await p.innerText('[data-a=hear]'),'Stop');
    await tap('[data-a=hear]');
    assert.ok(await p.evaluate(()=>window.cancelled));
    await hold();
    await p.evaluate(()=>closeSheet());
    await hold();
    assert.deepEqual(errs.filter(x=>!x.includes("ERR_INTERNET_DISCONNECTED")),[]); // This check goes offline on purpose.
    console.log(name,size,'passed');
  } catch(e) { console.log((await p.innerText('#body')).slice(-300),errs); throw e; }
  finally {await c.close(); if (film) await p.video().saveAs('test/shots/'+name+'.webm'); await b.close()}
}
