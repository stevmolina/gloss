// Run after node build.mjs. Only isolated sample accounts and a local stand-in.
import {spawn} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import http from "node:http";
const requests=[];
const fake=http.createServer(async(req,res)=>{
  let body=""; for await(const part of req) body+=part;
  const {messages,response_format}=JSON.parse(body);
  let content="Sample";
  if(response_format?.json_schema.schema.properties.claims){
    const data=JSON.parse(messages[1].content); requests.push(data);
    const claims=[{claim:"The guests would trust the same demonstration more from Filby.",number:1,quote:"we should have shown him far less scepticism"},{claim:"The writer longs for a friend to share success and disappointment.",number:2,quote:"there will be none to participate my joy"}];
    if(data.question==="What is the price?") claims[0].quote="unrelated to the text";
    if(data.question==="Unsupported") claims.length=0;
    content=JSON.stringify({claims});
  }
  res.end("data: "+JSON.stringify({choices:[{delta:{content}}]})+"\n\ndata: [DONE]\n\n");
});
fake.listen(18736,'127.0.0.1');fake.unref();
process.env.URL_='http://localhost:18735';
const {phone}=await import('./lib.mjs');
const server=spawn(process.execPath,['server.mjs'],{env:{PATH:process.env.PATH,
  PORT:'18735',AI_BASE:'http://127.0.0.1:18736',PASSWORD:'correct horse battery',
  DATA:mkdtempSync(join(tmpdir(),'gloss-selected-'))}});
try {
await new Promise((ok,fail)=>{server.stdout.once('data',ok);server.once('exit',()=>fail(Error('Server failed')))});

for (const size of ['std','se','pad','padL']) {
  const film = size==='std' && process.env.FILM;
  const {p,b,c,wait,shot,tap,errs,over} = await phone(size,{dsf:1,ctx:{reducedMotion:'reduce',...(film ? {recordVideo:{dir:'test/shots',size:{width:394,height:852}}}:{})}});
  try {
    p.setDefaultTimeout(4000);
    if(size!=='std'){
      await p.evaluate(()=>sync.run());
      await p.waitForFunction(()=>kept().length===2 && kept().every(k=>BOOKS()[k.b] && !BOOKS()[k.b].away),null,{timeout:15000});
    } else for (const [n,start] of [[2,'I have no friend'],[0,'Had Filby shown']]) {
      await p.evaluate(n=>A.sample({dataset:{n}}),n);
      await wait(300);
      await p.evaluate(async start=>{
        closeSheet();
        const i=(await dbx.secsOf(S.book,BOOKS()[S.book].lens.length)).findIndex(s=>s.text.includes(start));
        if(i<0) throw Error(start);
        await goSec(i);
        const a=text().indexOf(start), z=text().indexOf('.',a)+1;
        light(a,z); open('pass','compact'); await A.lens({dataset:{k:'highlight'}});
        closeSheet(); A.leave();
      },start);
    }
    await p.evaluate(async()=>{await sync.run();await sync.run()});
    await p.waitForFunction(()=>!sync.st.busy && !sync.waiting() && !sync.st.up && Object.values(BOOKS()).every(b=>b.file),null,{timeout:15000});
    await p.evaluate(()=>view('kept'));
    await wait(400);
    const hold=async name=>{await wait(film?(name==='answer'?3200:1700):150);await shot(name+'-'+size)};
    const saved=await p.evaluate(()=>kept().slice().reverse());
    const places=()=>p.evaluate(()=>Object.values(BOOKS()).map(b=>b.pos));
    const before=await places(), count=requests.length;
    await hold('kept');
    await tap('.keptMore'); await tap('[data-a=askKept]');
    await tap('.picks label:first-child');
    await p.fill('.selected [type=search]','frankenstein');
    await tap('.picks label:last-child');
    await p.fill('.selected [type=search]','');
    await p.fill('.selected textarea','What does each speaker want from others?');
    await hold('choose');
    assert.equal(requests.length,count);
    await tap('#sendStudy');
    await p.waitForSelector('.selected .next');
    assert.deepEqual(requests.at(-1).passages,saved.map((k,i)=>({number:i+1,text:k.text})));
    await hold('answer');
    for(const i of [0,1]){
      await p.locator('.selected .next').nth(i).tap();
      await p.waitForSelector('#pill');
      assert.deepEqual(await p.evaluate(()=>[S.book,S.s,...S.sel]),[saved[i].b,saved[i].s,saved[i].a,saved[i].z]);
      await hold('cite'+i);
      await tap('#pill');
      await p.waitForSelector('.selected .next');
      assert.deepEqual(await places(),before);
    }
    await tap('.selected .btn');
    await hold('question');
    await tap('dialog:not(.selected) .btn');
    await hold('reveal');
    await tap('dialog:not(.selected) .quiet');
    await tap('.selected .quiet');
    assert.equal(requests.length,count+1);
    for(const q of ['Unsupported','What is the price?']){
      await p.fill('.selected textarea',q);
      await tap('#sendStudy');
      await p.waitForSelector('[role=status]:has-text("verify")');
      assert.equal(await p.locator('.selected .next').count(),0);
    }
    await hold('unsupported');
    assert(await p.evaluate(()=>{
      const r=document.querySelector('.selected [role=status]').getBoundingClientRect();
      return r.bottom<=document.querySelector('.selected').getBoundingClientRect().bottom+1;
    }));
    await p.evaluate(()=>sync.run());
    await p.waitForFunction(()=>!sync.st.busy && !sync.waiting());
    await c.setOffline(true);
    await tap('#sendStudy');
    await p.waitForSelector('[role=status]:has-text("offline")');
    await tap('#recall'); await tap('dialog:not(.selected) .btn');
    assert.deepEqual(await p.locator('dialog:not(.selected) blockquote').allTextContents(),saved.map(k=>k.text));
    await tap('dialog:not(.selected) .quiet');
    await c.setOffline(false);
    await p.evaluate(()=>{kept()[0].a++});
    await tap('#sendStudy');
    await p.waitForSelector('[role=status]:has-text("changed")');
    assert.equal(requests.length,count+3);
    assert.deepEqual(await over(),[]);
    await p.evaluate(()=>sync.out());
    await p.waitForSelector('dialog.selected',{state:'detached'});
    assert.deepEqual(errs,[]);
    console.log(size,'passed');
  } finally {await c.close();await b.close()}
}
} finally {server.kill();fake.close()}
