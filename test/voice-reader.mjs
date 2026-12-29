import assert from 'node:assert/strict';
const {chromium} = await import(process.env.PW || 'playwright-core');
const browser = await chromium.launch({executablePath:process.env.EXE, args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
try {
  const c = await browser.newContext({reducedMotion:'reduce'});
  const url = process.env.URL_ || 'http://localhost:8080';
  assert.equal((await c.request.post(url + '/auth/password',{headers:{origin:url,'x-gloss':'1'},data:{password:'correct horse battery'}})).status(),200);
  const question = 'How does Filby react? ' + Date.now();
  const p = await c.newPage(), requests = [], dictation = [];
  await p.route('**/api/ai', async route => {
    const body = route.request().postDataJSON();
    if (body?.task === 'transcribe') {dictation.push(body); return route.fulfill({json:{text:question}});}
    if (body?.task !== 'narrate') return route.fulfill({body:'He is skeptical.', contentType:'text/plain'});
    requests.push(body);
    const audio = Buffer.alloc(24000 * 2 * 6).toString('base64');
    await route.fulfill({json:{audio}});
  });
  const errors = [];
  p.on('pageerror',error=>errors.push(error));
  await p.goto(url + '/');
  async function openSample() {
    await p.setInputFiles('#file', new URL('../samples/time-machine.epub',import.meta.url).pathname);
    await p.waitForFunction(()=>S.view === 'reader' && S.pages > 0);
    await p.evaluate(async () => {
      const sections = await dbx.secsOf(S.book, BOOKS()[S.book].lens.length);
      await goSec(sections.findIndex(s => s.text.includes('Had Filby shown')));
      go(0, false);
    });
  }
  await openSample();
  assert.equal(await p.evaluate(()=>S.voice),'');
  await p.evaluate(()=>{closeSheet(); go(0,false); A.listen()});
  await p.waitForFunction(()=>S.play?.source);
  assert.ok(requests[0].text.length <= 500 && requests[0].lang === 'en');
  await p.waitForFunction(()=>S.play?.clip && S.play.i > S.play.clip.chunk.first);
  const start = await p.evaluate(()=>{ A.pp(); return S.play.i; });
  assert.ok(await p.evaluate(()=>S.play.saved.offset > 0));
  assert.equal(await p.evaluate(()=>!!S.play.source),false);
  const count = requests.filter(x=>x.text === requests[0].text).length;
  if (process.env.OFFLINE_VOICE) {
    await p.waitForFunction(async () => {
      const c = await caches.open('voice-v1');
      return (await c.keys()).some(r => r.url.endsWith('/us_silver.json'));
    }, null, {timeout:90000});
  }
  await c.setOffline(true);
  await p.evaluate(()=>A.pp());
  await p.waitForFunction(()=>S.play?.source);
  assert.equal(requests.filter(x=>x.text === requests[0].text).length,count);
  assert.ok(await p.evaluate(i=>S.play.i >= i && S.play.clip.chunk.first < i, start));
  await p.evaluate(()=>A.stop());
  assert.equal(await p.evaluate(()=>S.play),null);
  await c.setOffline(false);
  await p.evaluate(()=>A.listen());
  await p.waitForFunction(()=>S.play?.source);
  await p.evaluate(()=>A.pp());
  const reply = p.waitForRequest(r => r.url().endsWith('/api/ai') && r.method() === 'POST' && r.postDataJSON()?.text === 'He is skeptical.', {timeout:12000});
  const chosen = await p.evaluate(()=>{const sentence = sents().find(s=>s.z-s.a>20); light(sentence.a,sentence.z); open('ask','half'); return text().slice(sentence.a,sentence.z);});
  await p.evaluate(()=>{
    const start = MediaRecorder.prototype.start;
    MediaRecorder.prototype.start = function(...args) {
      this.addEventListener('dataavailable', e => {if (e.data.size) window.micReady = true;});
      start.apply(this,args);
    };
  });
  await p.waitForSelector('.askf .mic', {timeout:5000}); await p.evaluate(()=>document.querySelector('.askf .mic').click());
  await p.waitForFunction(()=>window.micReady,null,{timeout:5000}); await p.evaluate(()=>document.querySelector('.wave [data-a=mic]').click());
  await p.waitForFunction(q=>S.t?.qa.some(x=>x.q === q && x.done),question,{timeout:7000});
  assert.equal(dictation[0].passage,chosen.slice(0,800));
  assert.equal(dictation[0].lang,'en');
  assert.equal((await reply).postDataJSON().task, 'narrate');
  await p.evaluate(()=>A.stop());
  assert.ok(dictation[0].audio.length);
  await p.evaluate(async () => {
    closeSheet();
    const key = S.book + '/recap/' + S.s + '/' + S.anchor + '/' + (S.mine ? S.lang : '');
    await dbx.put('ans',key,'The guests doubt the experiment.');
    A.recapnow();
  });
  const recap = p.waitForRequest(r => r.url().endsWith('/api/ai') && r.method() === 'POST' && r.postDataJSON()?.text === 'The guests doubt the experiment.', {timeout:8000});
  await p.locator('[data-a=hear]').click({timeout:5000});
  assert.equal((await recap).postDataJSON().task, 'narrate');
  await p.locator('[data-a=hear]').click();
  await p.evaluate(()=>closeSheet());
  assert.deepEqual(errors,[]);
  if (process.env.OFFLINE_VOICE) {
    await p.evaluate(() => navigator.serviceWorker.ready);
    for (const offline of [true]) {
      await c.setOffline(offline);
      for (const language of ['en','es']) {
        const samples = await p.evaluate(language => new Promise((resolve, reject) => {
          const worker = new Worker('/voice/v1/reader.js', {type:'module'});
          const timeout = setTimeout(() => { worker.terminate(); reject(Error('Speech timeout')); }, 90000);
          worker.onmessage = e => {
            clearTimeout(timeout);
            resolve(e.data?.some(x => Math.abs(x) > .03) ? e.data.length : 0);
            worker.terminate();
          };
          worker.onerror = reject;
          worker.postMessage({language, text: language === 'en' ? 'A little light fell on the mountain.' : 'La montaña estaba llena de flores.'});
        }), language);
        assert.ok(samples > 24000);
        console.log({language, offline, samples});
      }
    }
  }
  await c.setOffline(false);
  await p.evaluate(async () => {
    await dbx.put('kv','set',{voice:'previous system voice'});
  });
  await p.reload();
  await p.waitForFunction(()=>S.view === 'lib' && Object.keys(BOOKS()).length);
  assert.equal(await p.evaluate(()=>S.voice),'');
  await openSample();
  await p.evaluate(()=>{closeSheet(); A.me(); A.pd({dataset:{k:'reading'}});});
  await p.locator('[data-c=voice]').selectOption('device');
  await p.waitForFunction(async () => (await dbx.get('kv','set'))?.voiceChosen);
  await p.reload();
  await p.waitForFunction(()=>S.view === 'lib' && Object.keys(BOOKS()).length);
  assert.equal(await p.evaluate(()=>S.voice),'device');
  console.log('Automatic selected on upgrade. Explicit device override retained. Recap and voice answer requested narration.');
  console.log('Narration starts, stops on pause, resumes from cache offline and stops cleanly. Dictation sends the selected sentence and displays the answer.');
} finally {await browser.close();}
