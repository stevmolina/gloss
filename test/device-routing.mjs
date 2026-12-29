import assert from 'node:assert/strict';
globalThis.__APP__ = true;
globalThis.__SERVER__ = 'https://example.test';
const {Who, K} = await import('../web/where.js');
const {plan} = await import('../web/plan.js');
const {planSheet} = await import('../web/plan-sheet.js');
const sheet = planSheet(() => {});
assert.equal(K.on, false);
plan.bound = JSON.stringify([__SERVER__, null]);
assert.equal(K.on, true);
assert.match(sheet.html(), /Signed in/); assert.match(sheet.html(), />Usage<\/button>/); assert.match(sheet.html(), />Sign out<\/button>/);
assert.match(sheet.html(), /Gloss sends your question and the part of the book it is about to ChatGPT\./);
Who.user = {acct:'other'};
assert.equal(K.on, false);
plan.occupied = true;
assert.doesNotMatch(sheet.html(), /data-a="unplan"|data-a="addplan"/);
assert.match(sheet.html(), /ChatGPT is signed in with another account on this device\. Sign out there first\./);
// Signed out of ChatGPT, everybody in the app gets the one button, the owner too.
plan.occupied = false; plan.bound = null;
for (const owner of [false, true]) { Who.user = {acct:'other', owner}; assert.match(sheet.html(), /data-a="addplan" aria-label="Sign in to ChatGPT">Sign in<\/button>/); assert.match(sheet.html(), /Use your own ChatGPT for answers\./); }
// An owner whose answers already come from ChatGPT is signed in.
Who.user.answers = 'ChatGPT connected · Gemini backup';
assert.match(sheet.html(), /Signed in/); assert.doesNotMatch(sheet.html(), /data-a="addplan"|data-a="unplan"/);
Who.user = {acct:'other', owner: true};
Who.user.owner = true;
assert.equal(K.on, true);
globalThis.__APP__ = false;
Who.user = null;
assert.equal(K.on, false);
assert.match(sheet.html(), /Sign in to ChatGPT in the Gloss app on your iPhone or iPad\./); assert.doesNotMatch(sheet.html(), /<button/);
console.log('Guest, other library, owner and web routing passed.');

// Every learning task can be answered by the reader's own plan, on the device, and none of it goes to a server.
globalThis.__APP__ = true;
plan.bound = JSON.stringify([__SERVER__, null]);
globalThis.localStorage ??= {getItem: () => null, setItem() {}, removeItem() {}}; globalThis.indexedDB = {open: () => { const r = {}; queueMicrotask(() => r.onsuccess()); return r; }}; // Nothing is stored here.
const {call} = await import('../web/ai.js');
const sent = [];
globalThis.fetch = () => assert.fail('nothing goes to a server');
plan.run = async (name, x) => { sent.push(x); return {text: x.schema ? '{"ok":true}' : 'Text'}; };
for (const task of ['guide','chapterdraw','map','term','library','draw','scene']) assert.deepEqual(await call(task, {title:'Book', text:'Chapter', passage:'Words', q:'Why?', passages:[]}), {ok:true}, task);
for (const task of ['digest','custom','customchapter']) assert.equal(await call(task, {title:'Book', text:'Chapter', passage:'Words', name:'Mine', instruction:'Do it'}), 'Text', task);
assert.equal(sent.length, 10);
for (const {instructions, input} of sent) assert.ok(instructions.length > 100 && input.length > 100 && !/undefined|\[object/.test(instructions + input));
console.log('Learning tasks on the device passed.');

// The owner's words go to the ChatGPT on this device when it is signed in. Sound stays with the server, and so does everything when that ChatGPT can't answer.
Who.user = {acct:'owner', owner: true}; plan.bound = JSON.stringify([__SERVER__, 'owner']);
const asked = [], server = [];
const signedIn = () => { plan.bound = JSON.stringify([__SERVER__, 'owner']); };
globalThis.fetch = async (url, o) => { server.push(JSON.parse(o.body).task); return new Response('From the server', {headers: {'content-type': 'text/plain'}}); };
plan.run = async (name, x) => { asked.push(x); return {text: 'From the device'}; };
assert.equal(await call('explain', {title:'Book', passage:'Words'}), 'From the device');
assert.equal(server.length, 0);
await call('transcribe', {audio:'AA=='}); await call('narrate', {text:'Words'});
assert.deepEqual(server, ['transcribe', 'narrate']); assert.equal(asked.length, 1);
for (const code of ['limit', 'reconnect', 'unsupported', 'unavailable', undefined]) {
  signedIn(); server.length = 0; plan.run = async () => { throw Object.assign(new Error('x'), {code}); };
  assert.equal(await call('explain', {title:'Book', passage:'Words'}), 'From the server', code); assert.deepEqual(server, ['explain']);
}
for (const code of ['declined', 'cancelled', 'busy', 'storage']) {
  server.length = 0; plan.run = async () => { throw Object.assign(new Error('x'), {code}); };
  await assert.rejects(call('explain', {title:'Book', passage:'Words'}), {code}); assert.equal(server.length, 0, code);
}
const stop = new AbortController(); server.length = 0;
plan.run = async () => { stop.abort(); throw Object.assign(new Error('x'), {code:'unavailable'}); };
await assert.rejects(call('explain', {title:'Book', passage:'Words'}, undefined, stop.signal), {name:'AbortError'}); assert.equal(server.length, 0);
// Somebody else's answers never move to the server.
Who.user = {acct:'guest'}; plan.bound = JSON.stringify([__SERVER__, 'guest']); plan.run = async () => { throw Object.assign(new Error('x'), {code:'limit'}); };
await assert.rejects(call('explain', {title:'Book', passage:'Words'}), {code:'limit'}); assert.equal(server.length, 0);
await assert.rejects(call('transcribe', {audio:'AA=='}), /Type your question to use ChatGPT\./);
console.log('The owner routing passed.');

// No message says how Gloss is built.
globalThis.window ??= {}; globalThis.navigator ??= {}; // me.js reads these when it loads.
const {AiError} = await import('../web/ai.js'), {planMessage} = await import('../web/plan.js'), {words} = await import('../web/me.js');
const codes = ['net','password','slow','expired','cancelled','failed','unverified','closed','storage','space','offline','owner','key','out','none','daily','busy','task','odd','declined','invalid','limit','reconnect','unsupported','audio','unavailable','else'];
for (const c of codes) for (const text of [words(c), new AiError(c).message, planMessage(c)]) assert.doesNotMatch(text, /script|README|server|Gemini|Kokoro|token|API|key\b|\.mjs|\bupdate|\bowner|\bplan\b|\b(re)?connect\b|access/i, `${c}: ${text}`);
console.log(`${codes.length * 3} messages say nothing technical.`);
