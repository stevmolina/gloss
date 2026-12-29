import {phone} from './lib.mjs';
import assert from 'node:assert/strict';
import {labelTask} from '../web/drill.js';
import {schedule,day,today} from '../web/review.js';
const viz = {kind:'steps',title:'Filby',caption:'Filby',items:['Filby','Shows the model','Less scepticism'].map(label=>({label,detail:'Filby',group:'Filby'}))};
assert.equal(labelTask(viz,'Filbyshire'),undefined);
assert.equal(labelTask({...viz,kind:'none'},'Filby'),undefined);
assert.equal(labelTask({...viz,kind:'web'},'Filby'),undefined);
assert.equal(labelTask({...viz,items:[...viz.items,{label:'Trust Filby'}]},'Filby'),undefined);
assert.doesNotMatch(labelTask(viz,'Had Filby shown').html,/filby/i);
let card = {q:'Why?',s:0,options:['A','B'],answer:0,quote:'Filby',why:'Reason'};
for (const gap of [1,3,7,14,30,30,1]) {
  card = schedule(card,gap !== 1);
  assert.equal(card.due,day(gap));
}
const id = '0123456789abcdef';
const due = {...card,last:day(-1),due:day()};
assert.equal(today([[id,{...due,retired:true}]],{[id]:{}}).length,0);
assert.equal(today(Array(5).fill([id,due]),{[id]:{}}).length,3);

for (const size of process.env.FILM ? ['std'] : ['se','pad','padL']) {
  const film = !!process.env.FILM;
  const {p,b,c,tap,wait,shot,errs} = await phone(size,{dsf:1,ctx:{reducedMotion:'reduce',...(film ? {recordVideo:{dir:'test/shots',size:{width:394,height:852}}}:{})}});
  const capture = async name => {
    await wait(film ? 1450 : 150);
    assert.ok(await p.evaluate(()=>{const d=document.querySelector('dialog');return !d || d.scrollWidth<=d.clientWidth+1}));
    await shot(name+'-'+size);
  };
  try {
    p.setDefaultTimeout(5000);
    await p.setInputFiles('#file',new URL('../samples/time-machine.epub',import.meta.url).pathname);
    await p.waitForFunction(()=>window.S?.view==='reader' && S.pages>0);
    await p.evaluate(async()=>{
      const i = (await dbx.secsOf(S.book,BOOKS()[S.book].lens.length)).findIndex(s=>s.text.includes('Had Filby shown'));
      await goSec(i);
      if (innerWidth > 700) {look('ink','night'); S.fs=25; layout(0)}
      go(pageOf(text().indexOf('Had Filby shown')+19),false);
    });
    await wait(450);
    let calls=0;
    p.on('request',r=>{if(r.url().includes('/api/ai')) calls++});
    await c.setOffline(true);
    const pos = await p.evaluate(async viz=>{
      const a=text().indexOf('Had Filby shown'), z=a+19;
      light(a,z); open('pass','compact');
      const k=S.book+'/'+S.s+'/'+a+'-'+z+'/'+(S.mine?S.lang:'');
      TH.set(k,{k,qa:[],viz});
      return JSON.stringify(BOOKS()[S.book].pos);
    },viz);
    await tap('[data-a=lens][data-k=visualize]');
    const practice = p.getByText('Practice a label');
    await tap('[data-id="v.whole"]');
    await practice.waitFor();
    await capture('diagram');
    await practice.tap();
    const modal = p.locator('dialog[open]');
    await modal.waitFor();
    if (!film) await p.addStyleTag({content:'dialog.drill{font-size:24px}'});
    assert.doesNotMatch(await modal.innerHTML(),/filby/i);
    assert.doesNotMatch(await modal.ariaSnapshot(),/filby/i);
    await capture('recall');
    await tap('dialog .btn');
    assert.match(await modal.innerText(),/Filby/);
    await capture('label');
    await tap('dialog .quiet');
    await p.evaluate(async()=>{
      closeSheet();
      const a=text().indexOf('Had Filby shown'), z=text().indexOf('scepticism.',a)+11;
      const start=text().indexOf('The fact is, the Time Traveller'), end=text().indexOf(':',start);
      if(start<0 || end> a || z<a) throw Error('Fixture mismatch');
      light(a,z); open('pass','compact');
      await A.lens({dataset:{k:'highlight'}});
      const k=kept()[0];
      k.link={b:k.b,s:k.s,a:start,z:end,text:text().slice(start,end),t:k.t,why:'The same evidence gets a different reception because the guests trust Filby more.'};
      closeSheet(); view('kept');
    });
    await tap('.item');
    await capture('kept');
    await tap('[data-a=contrast]');
    assert.doesNotMatch(await modal.innerText(),/different reception/);
    await capture('compare');
    await tap('dialog .btn');
    assert.match(await modal.innerText(),/different reception/);
    await capture('connection');
    for (const summary of await modal.locator('summary').all()) await summary.tap();
    assert.equal(await modal.locator('mark:visible').count(),2);
    await capture('sources');
    await tap('dialog .quiet');
    assert.equal(await p.evaluate(()=>JSON.stringify(Object.values(BOOKS())[0].pos)),pos);
    await p.evaluate(()=>kept()[0].link.a++);
    await tap('[data-a=contrast]');
    await wait(250);
    assert.equal(await modal.count(),0);
    assert.equal(calls,0);
    assert.deepEqual(errs.filter(x => !/ERR_INTERNET/.test(x)),[]);
    console.log(size,'passed');
  } finally {await c.close(); if (film) await p.video().saveAs('test/shots/drill.webm'); await b.close()}
}
