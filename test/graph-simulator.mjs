// Install sample data only in the unsigned simulator product. The production bundle stays byte-identical.
import {build} from 'esbuild';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const online = process.argv[3] === 'study';
const root = process.argv[2];
assert.ok(root.endsWith('/Debug-iphonesimulator/App.app/public'));
const page = readFileSync(root+'/index.html','utf8');
const src = page.match(/<script type="module" src="(\/a\/[a-f0-9]+\.js)"/)[1];
assert.deepEqual(readFileSync(root+src),readFileSync('dist-app'+src));
const {outputFiles} = await build({bundle:true,format:'esm',write:false,stdin:{resolveDir:process.cwd(),contents:`
import * as db from './web/store.js';
import {hashOf,parseEpub} from './web/epub.js';
if (!(await db.all('books')).length) {
  const buf = await (await fetch('/samples/time-machine.epub')).arrayBuffer();
  const id = await hashOf(buf), p = await parseEpub(buf);
  Object.assign(p.book,{id,added:Date.now(),t:'The Time Machine'});
  const s = p.secs.findIndex(x=>x.text.includes('Had Filby shown'));
  const t = p.secs[s].text;
  const a = t.indexOf('Had Filby shown'), z = t.indexOf('scepticism.',a)+11;
  const start = t.indexOf('The fact is, the Time Traveller'), end = t.indexOf(':',start);
  if (start<0 || end<=start || end>a || z<=a) throw Error('Sample changed');
  const item = {id:crypto.randomUUID(),b:id,t:p.book.t,s,a,z,text:t.slice(a,z),when:Date.now(),
    note:'Who gets believed?',link:{b:id,t:p.book.t,s,a:start,z:end,text:t.slice(start,end),
    why:'The guests would have trusted the same demonstration more if Filby had given it.'}};
  await db.addBook(id,p);
  await db.put('kept',item.id,item);
  if (${online}) {
    const other = {...item.link,id:crypto.randomUUID(),when:item.when-1000,note:'First impressions'};
    await db.put('kept',other.id,other);
  }
}
localStorage.setItem('readLocal','1');
const entry = ${JSON.stringify(src)};
await import(entry);
`}});
writeFileSync(root+'/fixture.js',outputFiles[0].contents);
writeFileSync(root+'/index.html',(online ? page : page.replace(/connect-src [^;]+;/,'connect-src \'self\';')).replace(src,'/fixture.js'));
