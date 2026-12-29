import {phone} from './lib.mjs';
import assert from 'node:assert/strict';
import {schedule} from '../web/review.js';
for (const size of process.env.FILM ? ['std'] : ['se','std','pad','padL']) {
  const film = !!process.env.FILM;
  const {p,b,c,tap,wait,shot,errs} = await phone(size,{wk:!!process.env.WK,q:'',dsf:1,ctx:{reducedMotion:'reduce',
    ...(film ? {recordVideo:{dir:'test/shots',size:{width:394,height:852}}}:{})}});
  const capture = async label => {
    await wait(film ? 1500 : 160);
    assert.ok(await p.evaluate(()=>document.querySelector('#kept').scrollWidth<=innerWidth+1));
    await shot('focus-'+label+'-'+size);
  };
  try {
    p.setDefaultTimeout(5000);
    await tap('[data-v=kept]');
    assert.match(await p.innerText('#kept'),/Nothing here/);
    await tap('[data-v=lib]');
    await p.setInputFiles('#file',new URL('../samples/time-machine.epub',import.meta.url).pathname);
    await p.waitForFunction(()=>window.S?.view==='reader' && S.pages>0);
    await c.setOffline(true);
    let ai = 0;
    p.on('request',r=>{if(r.url().includes('/api/ai')) ai++});
    const k = await p.evaluate(async()=>{
      const b=BOOKS()[S.book], sections=await dbx.secsOf(S.book,b.lens.length);
      const s=sections.findIndex(x=>x.text.includes('Had Filby shown'));
      const t=sections[s].text, a=t.indexOf('Had Filby shown'), z=t.indexOf('scepticism.',a)+11;
      const start=t.indexOf('The fact is, the Time Traveller'),end=t.indexOf(':',start);
      const item={id:crypto.randomUUID(),b:b.id,t:b.t,s,a,z,text:t.slice(a,z),when:Date.now(),note:'Who gets believed? #Trust'};
      kept().push(item,{...item,id:crypto.randomUUID(),a:start,z:end,text:t.slice(start,end),note:'First impressions #trust',when:item.when-1},
        {...item,id:crypto.randomUUID(),b:'0123456789abcdef',t:'Another book',note:'Elsewhere #ideas',when:item.when-2});
      if(innerWidth>700) look('ink','night');
      view('kept');
      return item;
    });
    const key=k.b+'/review/kept-'+k.id;
    await p.evaluate(([key,v])=>dbx.put('ans',key,v),[key,schedule({s:k.s,kept:k.id,quote:k.text,q:'Who could have convinced the guests?',options:['Filby'],answer:0,why:''},false)]);
    const state=()=>p.evaluate(async key=>[await dbx.get('ans',key),BOOKS()[S.book].pos,S.s,S.anchor],key);
    const before=await state();
    const search=p.locator('.focusTools input'), practice='.practiceAll';
    await capture('list');
    await search.fill('BELIEVED scepticism');
    assert.equal(await p.locator('.item').count(),1);
    await capture('search');
    await search.fill('unmatched');
    assert.ok(await p.isDisabled(practice));
    await search.fill('');
    await tap('.keptMore');
    await p.selectOption('[name=book]',k.b);
    await tap('[data-tag=ideas]');
    assert.ok(await p.isDisabled(practice));
    await tap('[data-tag=trust]');
    assert.equal(await p.locator('.item').count(),2);
    await capture('topic');
    await tap(practice);
    await p.waitForSelector('.practice h3');
    assert.match(await p.innerText('.practice'),/Who could/);
    assert.doesNotMatch(await p.innerText('.practice'),/Filby/);
    await capture('question');
    await tap('[data-a=reveal]');
    await tap('.practice summary');
    assert.equal(await p.textContent('.practice mark'),k.text);
    assert.equal(await p.locator('[data-a=grade]').count(),0);
    await p.locator('.practice mark').scrollIntoViewIfNeeded();
    await capture('source');
    await tap('[data-a=nextPractice]');
    await p.waitForSelector('.practice h3');
    assert.match(await p.innerText('.practice'),/Complete the passage/);
    await capture('second');
    await tap('[data-a=reveal]');
    await tap('.practice [data-a=close]');
    assert.equal(await p.locator('.item').count(),2);
    await capture('return');
    await tap('.focusTools .clear');
    await tap('[data-tag=ideas]');
    await tap(practice);
    await p.waitForFunction(()=>!S.kind);
    if (size === 'padL') {
      await tap('.focusTools .clear');
      await tap('.focusResults>.item');
      await tap('.note .cbar [data-k=say]');
      await p.fill('.note textarea','New #Café');
      await tap('.note .cform .btn');
      await tap('[data-tag="café"]');
      assert.equal(await p.locator('.item').count(),1);
    }
    assert.deepEqual(await state(),before);
    assert.equal(ai,0);
    assert.deepEqual(errs,[]);
    console.log(size,'passed');
  } finally {await c.close();if(film) await p.video().saveAs('test/shots/focus.webm');await b.close()}
}
