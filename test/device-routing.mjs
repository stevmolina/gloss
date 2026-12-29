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
assert.match(sheet.html(), /Disconnect/);
Who.user = {acct:'other'};
assert.equal(K.on, false);
plan.occupied = true;
assert.doesNotMatch(sheet.html(), /data-a="unplan"|data-a="addplan"/);
Who.user.owner = true;
assert.equal(K.on, true);
globalThis.__APP__ = false;
Who.user = null;
assert.equal(K.on, false);
assert.match(sheet.html(), /Use the Gloss app/);
console.log('Guest, other library, owner and web routing passed.');

// Every learning task can be answered by the reader's own plan, on the device, and none of it goes to a server.
globalThis.__APP__ = true;
plan.bound = JSON.stringify([__SERVER__, null]);
globalThis.localStorage ??= {getItem: () => null, setItem() {}, removeItem() {}}; globalThis.indexedDB = {open: () => { const r = {}; queueMicrotask(() => r.onsuccess()); return r; }}; // Nothing is stored here.
const {call} = await import('../web/ai.js');
const sent = [];
globalThis.fetch = () => assert.fail('nothing goes to a server');
plan.run = async (name, x) => { sent.push(x); return {text: x.schema ? '{"ok":true}' : 'Text'}; };
for (const task of ['guide','chapterdraw','map','term','library','draw']) assert.deepEqual(await call(task, {title:'Book', text:'Chapter', passage:'Words', q:'Why?', passages:[]}), {ok:true}, task);
for (const task of ['digest','custom','customchapter']) assert.equal(await call(task, {title:'Book', text:'Chapter', passage:'Words', name:'Mine', instruction:'Do it'}), 'Text', task);
assert.equal(sent.length, 9);
for (const {instructions, input} of sent) assert.ok(instructions.length > 100 && input.length > 100 && !/undefined|\[object/.test(instructions + input));
console.log('Learning tasks on the device passed.');
