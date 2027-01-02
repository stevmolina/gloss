// The client state of reading together (web/together.js), without a browser: `node test/together-core.mjs`.
// The device's database, the server and the page are small fakes.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import path from 'node:path';

// ---------- fakes ----------
const disk = new Map(); // the device's database: it stays across reloads
const copyOf = v => v === undefined ? v : structuredClone(v);
globalThis.__store = {
  get: async (n, k) => copyOf(disk.get(n + '|' + k)),
  put: async (n, k, v) => { disk.set(n + '|' + k, structuredClone(v)); },
  del: async (n, k) => { disk.delete(n + '|' + k); },
  under: async (n, p) => [...disk].filter(([k]) => k.startsWith(n + '|' + p)).map(([k, v]) => [k.slice(n.length + 1 + p.length), copyOf(v)])
};
const kv = k => disk.get('kv|' + k);

const server = {down: false, sent: [], asked: [], pics: 0, refuse: {}, pull: {}};
const json = (body, status = 200) => ({ok: status < 300, status, json: async () => structuredClone(body)});
globalThis.fetch = async (url, o = {}) => {
  if (server.down) throw new TypeError('offline');
  if (url.startsWith('/api/pic/')) { server.pics++; return url.endsWith('GL-BAD') ? json({}, 404) : {ok: true, blob: async () => new Blob(['x'])}; }
  if (url.startsWith('/api/together/book/')) return json({error: 'none'}, 404);
  const body = JSON.parse(o.body);
  if (url === '/api/together/do') {
    server.sent.push(body.ops);
    return json({done: body.ops.map(op => server.refuse[op.do] ? {error: server.refuse[op.do]} : {ok: 1})});
  }
  server.asked.push(body);
  return json(server.pull);
};
const page = {hidden: false, documentElement: {}, addEventListener() {}, createElement: () => ({})};
globalThis.document = page;
let observed;
globalThis.MutationObserver = class { constructor(f) { observed = f; } observe() {} };
console.warn = () => {};

const fakes = {
  './store.js': 'const s = globalThis.__store; export const get = s.get, put = s.put, del = s.del, under = s.under;',
  './pack.js': 'export const unpack = x => x;',
  './plan.js': 'export const plan = {connected: false};'
};
const out = (await build({
  bundle: true, write: false, format: 'esm', define: {__APP__: 'false', __SERVER__: '""'},
  stdin: {contents: "export * from './web/together.js'; export {Who} from './web/where.js';", resolveDir: path.resolve(import.meta.dirname, '..')},
  plugins: [{name: 'fakes', setup(b) {
    b.onResolve({filter: /\/(store|pack|plan)\.js$/}, a => ({path: a.path, namespace: 'fake'}));
    b.onLoad({filter: /.*/, namespace: 'fake'}, a => ({contents: fakes[a.path]}));
  }}]
})).outputFiles[0].text;

const settle = () => new Promise(r => setTimeout(r, 20));
const toasts = [];
let loads = 0;
// A new copy of the module is a reload of the app.
async function open(user) {
  const m = await import('data:text/javascript,' + encodeURIComponent(`//${++loads}\n` + out));
  m.Who.user = user;
  m.start({toast: t => toasts.push(t), books: () => ({}), add: async () => {}});
  await settle();
  return m;
}
let count = 0;
const check = (name, f) => { f(); count++; console.log('ok', name); };

// ---------- the server's side ----------
const me = {id: 'GL-ME', name: 'Steven Molina', tint: 1, pic: ''};
const ana = {id: 'GL-ANA', name: 'Ana <b> Ruiz', tint: 2, pic: 'v1'};
const circle = {id: 'c1', book: 'b1', t: 'Book', made: 1, quiet: false, members: [{...me, state: 'in', hidden: false, pos: null}, {...ana, state: 'in', hidden: false, pos: null}]};
const note = (id, more) => ({id, c: 'c1', by: 'GL-ANA', y: 'note', s: 0, a: 10, z: 14, text: 'word', pre: '', post: '', txt: 'hi', up: '', at: 1000, ed: 0, gone: 0, re: {}, rev: 1, ...more});
const answer = (more = {}) => ({now: Date.now(), me, friends: [ana], asks: {in: [], out: []}, blocked: [], circles: [circle], notes: [], log: [], seen: 0, server: {invites: true}, ...more});
const user = {acct: 'acct-one', together: true};

// ---------- quiet without the feature ----------
let T = await open({acct: 'acct-one'});
T.queue({do: 'note', c: 'c1'});
await T.refresh();
check('off when the server does not know the feature', () => {
  assert.equal(T.T.on, false);
  assert.equal(server.asked.length + server.sent.length + T.T.notes.size, 0);
});

// ---------- merge ----------
server.pull = answer({notes: [note('n1')], log: [{n: 3, y: 'note', c: 'c1', by: 'GL-ANA', at: 1}]});
T = await open(user);
let calls = 0;
T.listen(() => calls++);
check('loads the server state', () => {
  assert.equal(T.T.notes.get('n1').txt, 'hi');
  assert.equal(T.circleOf('b1').id, 'c1');
  assert.equal(T.unread(), 1);
  assert.equal(T.others(T.circleOf('b1'))[0].id, 'GL-ANA');
});
server.pull = answer({log: server.pull.log});
await T.refresh();
check('no listener calls when nothing changed', () => assert.equal(calls, 0));
check('asks only for notes above the revision it has', () => assert.deepEqual(server.asked.at(-1).have, {c1: 1}));
server.pull = answer({notes: [note('n1', {txt: 'newer', rev: 4})]});
await T.refresh();
server.pull = answer({notes: [note('n1', {txt: 'older', rev: 2})]});
await T.refresh();
check('merges by id and rev', () => { assert.equal(T.T.notes.get('n1').txt, 'newer'); assert.equal(T.T.notes.size, 1); });
server.pull = answer();

// ---------- the queue ----------
server.down = true;
const id = T.queue({do: 'note', c: 'c1', y: 'note', s: 1, a: 0, z: 4, text: 'word', txt: 'mine'});
check('a new comment shows at once and waits', () => {
  const n = T.T.notes.get(id);
  assert.equal(n.by, 'GL-ME'); assert.equal(n.wait, 1); assert.ok(n.at > 0);
});
T.queue({do: 'edit', id: 'n1', txt: 'my edit'});
T.queue({do: 'place', c: 'c1', s: 1, o: 1, f: .1});
T.queue({do: 'place', c: 'c1', s: 1, o: 9, f: .2});
await settle();
check('the queue is saved, with only the newest place', () => {
  const ops = kv('tog:queue').ops.map(x => x.op);
  assert.deepEqual(ops.map(o => o.do), ['note', 'edit', 'place']);
  assert.equal(ops[2].o, 9);
});
check('offline is said', () => assert.equal(T.T.offline, true));

T = await open(user); // reload, still offline
check('comments, people and the queue survive a reload', () => {
  assert.equal(T.T.notes.get(id).wait, 1);
  assert.equal(T.T.notes.get('n1').txt, 'my edit');
  assert.equal(T.person('GL-ANA').tint, 2);
});
server.down = false;
server.refuse = {note: 'rate', edit: 'rate', place: 'rate', quiet: 'rate'};
await T.refresh();
T.queue({do: 'quiet', c: 'c1', on: false});
await settle();
check('what has to wait stays queued, and a refresh keeps it on screen', () => {
  assert.equal(T.T.notes.get('n1').txt, 'my edit');
  assert.ok(kv('tog:queue').ops.length >= 3);
});
server.refuse = {};
server.sent = [];
T.queue({do: 'react', id: 'n1', e: '👏', on: true});
await settle();
check('sends everything in order once it can', () => {
  assert.deepEqual(server.sent[0].map(o => o.do), ['note', 'edit', 'place', 'quiet', 'react']);
  assert.equal(server.sent[0][2].at, undefined);
  assert.equal(kv('tog:queue').ops.length, 0);
  assert.equal(T.T.notes.get(id).wait, undefined);
  assert.deepEqual(T.T.notes.get('n1').re['👏'], ['GL-ME']);
});

// ---------- refusals ----------
server.refuse = {note: 'full', react: 'none'};
toasts.length = 0;
const bad = T.queue({do: 'note', c: 'c1', y: 'note', s: 0, a: 1, z: 2, text: 'x', txt: 'no room'});
T.queue({do: 'react', id: 'n1', e: '❤️', on: true});
await settle();
check('a refused op is undone and said in plain words', () => {
  assert.equal(T.T.notes.has(bad), false);
  assert.equal(T.T.notes.get('n1').re['❤️'], undefined);
  assert.equal(kv('tog:queue').ops.length, 0);
  assert.match(toasts[0], /comment wasn’t sent\. This is full/);
});
server.refuse = {handle: 'taken'};
await assert.rejects(T.act({do: 'handle', handle: 'x'}), e => e.code === 'taken');
server.down = true;
await assert.rejects(T.act({do: 'leave', c: 'c1'}), e => e.code === 'net');
server.down = false; server.refuse = {};
check('act throws with the code', () => assert.equal(T.words({code: 'taken'}), T.SAY.taken));
check('every error code of the contract has words, none shouts', () => {
  for (const c of ['handle', 'taken', 'name', 'nobody', 'expired', 'full', 'rate', 'net']) assert.ok(T.SAY[c] && !T.SAY[c].includes('!'));
});

// ---------- ahead, furthest, jumps ----------
const book = {id: 'b9', lens: Array(20).fill(1000)};
const later = note('n9', {s: 5, a: 100});
check('a comment past the furthest place is ahead', () => assert.equal(T.ahead(book, later), true));
check('my own is never ahead', () => assert.equal(T.ahead(book, {...later, by: 'GL-ME'}), false));
T.moved(book, {s: 0, o: 500}, .025);
T.moved(book, {s: 1, o: 0}, .05);
T.moved(book, {s: 0, o: 0}, 0);
check('furthest only grows', () => assert.deepEqual(T.furthest(book), {s: 1, o: 0}));
T.moved(book, {s: 9, o: 0}, .45);
T.moved(book, {s: 9, o: 0}, .45);
T.moved(book, {s: 9, o: 500}, .475);
check('a jump and one page is not reading', () => { assert.deepEqual(T.furthest(book), {s: 1, o: 0}); assert.equal(T.ahead(book, later), true); });
T.moved(book, {s: 10, o: 0}, .5);
check('two pages from there is', () => { assert.deepEqual(T.furthest(book), {s: 10, o: 0}); assert.equal(T.ahead(book, later), false); });
T.moved(book, {s: 19, o: 900}, .995);
T.moved(book, {s: 1, o: 0}, .05);
check('a look at the end does not open the book', () => assert.equal(T.ahead(book, note('e', {s: 15, a: 0})), true));
const done = {id: 'b8', lens: [1000, 1000], pos: {s: 1, o: 900}};
T.moved(done, {s: 1, o: 990}, .99);
check('a finished book is all open', () => assert.equal(T.ahead(done, note('z', {s: 1, a: 999})), false));
const far = note('far', {s: 18, a: 0});
T.reveal('far');
check('opened on purpose is not ahead, nor are its replies', () => { assert.equal(T.ahead(book, far), false); assert.equal(T.ahead(book, {...far, id: 'r', up: 'far'}), false); });
await settle();
T = await open(user);
check('the furthest place is kept on the device', () => assert.deepEqual(T.furthest(book), {s: 10, o: 0}));

// ---------- find ----------
const q = more => ({a: 4, z: 9, text: 'quick', pre: 'The ', post: ' brown', ...more});
check('find: exact offsets', () => assert.deepEqual(T.find(q(), 'The quick brown fox'), [4, 9]));
check('find: a newline counts as a space', () => assert.deepEqual(T.find(q({a: 0, z: 9, text: 'The quick'}), 'The\nquick brown'), [0, 9]));
check('find: by its surroundings', () => assert.deepEqual(T.find(q(), 'A quick one. Then: The quick brown fox'), [23, 28]));
check('find: the only quote', () => assert.deepEqual(T.find(q(), 'so quick!'), [3, 8]));
check('find: the nearest agreeing one', () => assert.deepEqual(T.find(q({pre: 'and then the ', post: ' end', a: 40, z: 45}), 'and then the quick fox. and then the quick dog'), [37, 42]));
check('find: none when nothing agrees', () => { assert.equal(T.find(q(), 'quick, quick'), null); assert.equal(T.find(q(), 'nothing'), null); });

// ---------- people ----------
const letters = name => T.face({name}).replace(/<[^>]*>/g, '');
check('initials', () => {
  assert.equal(letters('Steven Molina'), 'SM');
  assert.equal(letters('ana de la cruz'), 'AC');
  assert.equal(letters('Cher'), 'CH');
  assert.equal(letters('🦊 Fox'), '🦊F');
  assert.equal(letters('Ολγα'), 'ΟΛ');
  assert.equal(letters('𠮷野 家'), '𠮷家');
});
check('faces escape, are hidden from readers and count the rest', () => {
  assert.match(T.face({id: '"<x', pic: '1', name: '<b> <i>'}, 'big'), /data-pic="&quot;&lt;x\/1" aria-hidden="true">&lt;&lt;</);
  assert.match(T.faces([me, ana, me, ana, me], 3), /\+2/);
});
const element = key => { const el = {img: null, getAttribute: () => key, querySelector: () => el.img, querySelectorAll: () => [], matches: () => true, replaceChildren: x => { el.img = x; }, nodeType: 1}; return el; };
const a = element('GL-ANA/v1'), b = element('GL-ANA/v1'), c = element('GL-BAD/v1');
observed([{addedNodes: [a, b, c]}]); observed([{addedNodes: [c]}]);
await settle();
check('one request for each picture, and a failure leaves the initials', () => { assert.equal(server.pics, 2); assert.match(a.img.src, /^blob:/); assert.ok(b.img); assert.equal(c.img, null); });

// ---------- copy, unread, circles left ----------
toasts.length = 0;
assert.equal(await T.copy(circle), null);
check('a book that is not there is said', () => assert.match(toasts.at(-1), /isn’t available/));
server.pull = answer({notes: [note('n2', {rev: 9})]});
await T.refresh();
check('new until the thread was seen', () => { assert.equal(T.isNew(T.T.notes.get('n2')), true); T.sawThread('n2'); assert.equal(T.isNew(T.T.notes.get('n2')), false); });
server.pull = answer({circles: []});
await T.refresh();
check('comments of a circle I left are dropped', () => assert.equal(T.T.notes.size, 0));

// ---------- the account ----------
server.pull = answer({notes: [note('n1')]});
await T.refresh();
server.down = true;
T.queue({do: 'edit', id: 'n1', txt: 'never sent'});
await settle();
T.Who.user = {acct: 'acct-two', together: true};
T.who();
check('another account clears memory at once', () => { assert.equal(T.T.notes.size, 0); assert.equal(T.T.circles.length, 0); assert.equal(T.T.me, null); });
await settle();
check('and the saved state and queue', () => { assert.equal(kv('tog:state'), undefined); assert.equal(kv('tog:queue'), undefined); });
server.down = false;
T.refresh(); await settle();
T.Who.user = null; T.who();
await settle();
check('signing out leaves nothing', () => { assert.equal(T.T.on, false); assert.equal(T.T.friends.length, 0); assert.equal(kv('tog:state'), undefined); });

console.log(`\n${count} checks passed`);
process.exit(0);
