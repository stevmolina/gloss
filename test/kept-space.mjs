// Real sample text with local test highlights, notes and links. No AI or live library.
// Run after the web build with the same PW and EXE as atlas.mjs. Optional SHOTS, FILM and OLD.
import assert from 'node:assert/strict';
import {device, wait, finish, ok} from './stand.mjs';
import {around, plan} from '../web/atlas.js';
import {separate} from '../web/placement.js';

const dir = process.env.SHOTS, old = process.env.OLD;
const film = process.env.FILM && dir;
async function check(w,h) {
  const size = w === 820 ? 'ipad' : 'iphone';
  const d = await device({w,h,old,film: w===820 && film});
  const {p,ev,tap,c} = d;
  const shot = async name => {
    await wait(film ? 1250 : 240);
    if (dir) await p.screenshot({path:dir+'/'+size+'-'+(old ? 'before-' : '')+name+'.png'});
    assert.ok(await ev(()=>document.querySelector('#kept').scrollWidth<=innerWidth+1));
  };
  await d.calm();
  if (!await ev(()=>kept().length)) {
    for (const i of [0,2,1]) { await d.sample(i); await ev(()=>A.leave()); await wait(350); }
    await d.calm();
    await ev(async()=>{
      const rows=[];
      for (const [art, starts] of [
        ['time',['The fact is, the Time Traveller','That is the germ','Had Filby shown']],
        ['frank',['I am already far north','You will rejoice']],
        ['med',['From my brother Severus','From Alexander the Grammarian']]
      ]) {
        const book=Object.values(BOOKS()).find(b=>b.art===art);
        const secs=await dbx.secsOf(book.id,book.lens.length);
        for (const start of starts) {
          const s=secs.findIndex(x=>x.text.includes(start));
          if (s<0) throw Error(start);
          const text=secs[s].text, a=text.indexOf(start), z=Math.min(text.indexOf('.',a)+1,a+240);
          rows.push({id:crypto.randomUUID(),b:book.id,t:book.t,s,a,z,text:text.slice(a,z).replaceAll('\n',' '),when:Date.now()-rows.length*3600000});
        }
      }
      rows[0].note='Who gets believed? #trust';
      rows[3].note='A journey begins. #discovery';
      rows[1].note='#discovery';
      for (const [a,b,why] of [[0,2,'The same story, a different teller.'],[1,3,'A new way to travel.'],[4,3,'The first letter home.'],[5,0,'What makes someone trustworthy?']]) {
        const {b:id,t,s,a:start,z,text}=rows[b];
        rows[a].link={b:id,t,s,a:start,z,text,why};
      }
      for (const row of rows) {
        kept().push(row);
        await dbx.many([['kept',row.id,row],...sync.row('kept',row.id)]);
      }
    });
    await d.calm();
  } else await d.calm();
  await ev(()=>view('kept'));
  await shot('list');
  if (!old) {
    assert.equal(await p.locator('.focusResults>.item').count(),7);
    assert.equal(await p.locator('.focusMore:visible').count(),0);
    await p.fill('.focusTools input','frankenstein');
    assert.equal(await p.locator('.item').count(),2);
    await shot('search');
    await tap('.focusTools .clear'); await tap('[data-tag=trust]');
    assert.equal(await p.locator('.item').count(),1);
    await tap('.keptMore');
    for (const sel of ['[data-a=askKept]','[data-a=past]','.practiceAll','.exportAll','.importAll','select'])
      assert.ok(await p.isVisible('.focusMore '+sel));
    await shot('more');
    await tap('.keptMore'); await tap('.focusTools .clear');
  }
  await tap('[data-a=graphShow]'); await shot('graph');
  if (old) { await c.close(); return; }
  assert.ok(await ev(()=>MAP.plan.passages.every(n=>{
    const [x,y]=MAP.map.where(n.key);
    return MAP.map.at(x+35,y)===n;
  })), 'each sample passage still has a card, not just a dot');
  assert.ok(await ev(()=>MAP.plan.books.every((b,i,books)=>{
    const cy=b.y+b.offset;
    return books.slice(i+1).every(other=>
      Math.hypot(b.x-other.x,cy-other.y-other.offset)>=b.r+other.r+60);
  })), 'the sample book circles have clear space between them');
  const state = () => ev(()=>MAP.plan.ordered.map(n=>[n.key,n.x,n.y]));
  const spot = key => ev(k=>{
    const r=document.querySelector('#kept canvas').getBoundingClientRect();
    const [x,y]=MAP.map.where(k); return [x+r.left,y+r.top];
  },key);
  const stable=async()=>{ await wait(60); await p.waitForFunction(()=>!MAP.map.moving); };
  const zoom = async () => { await tap('[data-a=mapZoom][data-n="1.8"]'); await stable(); };
  const choose = () => ev(()=>MAP.plan.passages.filter(n=>{
    const [x,y]=MAP.map.where(n.key), e=document.querySelector('#kept canvas');
    return x>20 && x<e.clientWidth-20 && y>20 && y<e.clientHeight-20 && MAP.map.at(x,y)===n;
  }).sort((a,b)=>b.links.length-a.links.length).map(n=>n.key));
  if (await ev(()=>MAP.map.state().k<.48)) await zoom();
  const keys=await choose();
  assert.ok(keys.length>=2, JSON.stringify(keys));
  const [a,b]=keys;
  await p.touchscreen.tap(...await spot(a)); await stable();
  assert.equal(await ev(()=>MAP.map.sel?.key),a);
  assert.ok(await ev(()=>!S.kind),'a touch selects without opening the sheet');
  assert.equal(await p.locator('.gCard .btn:visible').count(),1);
  await shot('trace');
  await tap('[data-a=mapShut]'); await tap('[data-a=mapFit]'); await stable();
  const before=await state(), [x,y]=await spot(a), [tx,ty]=await spot(b);
  if (w===820) {
    await p.mouse.move(x,y); await p.mouse.down();
    for(let i=1;i<=26;i++){ await p.mouse.move(x+(tx-x)*i/26,y+(ty-y)*i/26); await wait(26); }
    await p.mouse.up();
  } else {
    const session=await c.newCDPSession(p);
    for(let i=0;i<=12;i++) await session.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x:x+(tx-x)*i/12,y:y+(ty-y)*i/12}]});
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  await stable(); await shot('drop');
  const after=await state(), get=(rows,key)=>rows.find(r=>r[0]===key).slice(1);
  assert.notDeepEqual(get(before,b),get(after,b),'neighbour moves');
  assert.ok(get(after,a).every((v,i)=>Math.abs(v-get(before,b)[i])<4),'free drop');
  assert.equal(await p.locator('.gCard:visible').count(),0);
  assert.deepEqual(await state(),after,'no idle drift');
  await tap('[data-a=graphList]'); await tap('[data-a=graphShow]'); await stable();
  assert.deepEqual(await state(),after,'reopening restores placement');
  await zoom(); await shot('zoom');
  await tap('[data-a=mapFit]'); await stable(); await tap('[data-a=graphList]');
  await shot('return');
  await d.load(); await d.calm(); await ev(()=>view('kept')); await tap('[data-a=graphShow]'); await stable();
  assert.deepEqual(await state(),after,'placement survives page reload');
  assert.ok(await ev(async()=>Who.user.acct && (await dbx.get('kv','atlas-v1:'+Who.user.acct))?.length &&
    !(await dbx.get('kv','atlas-v1:'))), 'the signed-in layout stays separate from the guest layout');
  await tap('[data-a=mapReset]'); await stable();
  assert.deepEqual(await state(),before,'reset returns to book order');
  assert.deepEqual(d.errs,[]);
  await c.close();
  if (p.video()) await p.video().saveAs(dir+'/kept.webm');
  ok(size+' list, search, tags, More, trace, drop, re-open, zoom, reload, reset');
}
try {
  const items=Array.from({length:350},(_,i)=>({id:String(i),b:'book',a:i,z:i+1,s:0,text:'Text '+i}));
  const m=plan(items,{}), first=m.passages[0];
  assert.equal(around(first).size,2);
  assert.equal(m.roads.length,0);
  for (const n of m.passages.slice(1,12)) [n.x,n.y]=[first.x,first.y];
  separate(m.ordered,first);
  for (const [i,n] of m.passages.entries()) for (const other of m.passages.slice(i+1))
    assert.ok(Math.abs(n.x-other.x)>=216 || Math.abs(n.y-other.y)>=144);
  ok('crowded drop leaves no overlaps or invented connections');
  await check(820,1180);
  if (!film) await check(393,852);
  await finish();
} catch (e) { await finish(e); }
