// Account duties: deleting an account, downloading your data, and the privacy and support pages.
// The server rules run without a browser. The rest drives the real app (build first).
// Usage: node test/account.mjs server
//        PW=.../playwright-core/index.mjs EXE=.../chrome node test/account.mjs [all|app|server] [shots folder]
import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import crypto from 'node:crypto'; import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import {DatabaseSync} from 'node:sqlite';

const PORT = +(process.env.AT || 8700), APP = 'capacitor://localhost', ROOT = path.resolve(import.meta.dirname, '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-account-'));
const want = process.argv[2] || 'all', wait = ms => new Promise(r => setTimeout(r, ms)), sha = b => crypto.createHash('sha256').update(b).digest('hex'), s256 = s => crypto.createHash('sha256').update(s).digest('base64url');
let count = 0; const ok = (name, value = true, more) => { assert.ok(value, name + (more === undefined ? '' : ' ' + JSON.stringify(more))); count++; console.log('ok   ' + name); };
const kids = [], run = (a, env = {}) => { const k = spawn(process.execPath, a, {cwd: ROOT, env: {PATH: process.env.PATH, ...env}}); k.log = ''; for (const s of [k.stdout, k.stderr]) s.on('data', d => k.log += d); kids.push(k); return k; };
const up = async p => { for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${p}/health`)).ok) return; } catch {} await wait(100); } throw new Error('no server on ' + p); };
const ENV = {AI_BASE: `http://localhost:${PORT + 3}`, AI_KEY: 'none', GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret', TEST_GOOGLE: `http://localhost:${PORT + 2}`, OWNERS: 'home@example.com', SIGNUPS: 'open', PASSWORD: 'correct horse battery'};
const serve = async (port, DATA, env = {}) => { const k = run(['server.mjs'], {...ENV, PORT: port, PUBLIC_URL: `http://localhost:${PORT}`, DATA, ...env}); await up(port); return k; };
const as = email => fetch(`http://localhost:${PORT + 2}/as`, {method: 'POST', body: JSON.stringify({email, sub: email, name: 'Alex Reader', email_verified: true})});

// A browser or the app, as far as cookies and tokens go.
class Device {
  constructor(o = {}) { this.port = PORT; this.jar = {}; Object.assign(this, o); }
  get u() { return 'http://localhost:' + this.port; }
  headers(more = {}) { return {...(this.token ? {authorization: 'Bearer ' + this.token, origin: APP} : {'x-gloss': '1', origin: `http://localhost:${PORT}`}), ...(Object.keys(this.jar).length ? {cookie: Object.entries(this.jar).map(x => x.join('=')).join('; ')} : {}), ...more}; }
  async go(p, o = {}) { const r = await fetch(p.startsWith('http') ? p : this.u + p, {redirect: 'manual', ...o, headers: this.headers(o.headers)}); for (const c of r.headers.getSetCookie()) { const [, n, v] = c.match(/^([^=]+)=([^;]*)/); /Max-Age=0/.test(c) ? delete this.jar[n] : this.jar[n] = v; } return r; }
  async post(p, b, o = {}) { const r = await this.go(p, {method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b), ...o}); return {status: r.status, ...await r.json().catch(() => ({}))}; }
  async me() { return (await (await this.go('/api/me')).json()).user; }
  async google(email, q = '') { await as(email); const a = await this.go('/auth/google' + q), g = await fetch(a.headers.get('location'), {redirect: 'manual'}); return (await this.go(g.headers.get('location'))).headers.get('location'); }
  sync(changes = [], more = {}) { return this.post('/api/sync', {since: 0, changes, ...more}); }
  delete(confirm, o) { return this.post('/api/account/delete', {confirm}, o); }
  async send(id, buf, to = 1e9) { const s = sha(buf), b = await this.post('/api/book/' + id, {sha: s, size: buf.length}); let at = b.at, r = b; while (!r.have && at < Math.min(to, buf.length)) { const x = await this.go(`/api/book/${id}?sha=${s}&at=${at}`, {method: 'PUT', body: buf.subarray(at, Math.min(at + b.step, to))}); r = {status: x.status, ...await x.json()}; if (r.error) break; at = r.at; } return r; }
}
const ID = n => sha('book' + n).slice(0, 16), book = n => ({k: 'book', id: ID(n), base: 0, t: Date.now(), add: 1, v: {t: 'Book ' + n}}), note = (id, text) => ({k: 'kept', id, base: 0, t: Date.now(), v: {text, b: ID(1)}});
// A library with something of every kind: books with files, a half-sent file, a place, a note, a device.
async function fill(d, tag) {
  const r = await d.sync([book(1), book(2), note('note-' + tag + '-1', 'note of ' + tag), {k: 'pos', id: ID(1), base: 0, t: Date.now(), v: {s: 1, o: 2}}, {k: 'set', id: 'look', base: 0, t: Date.now(), v: {v: tag}}], {dev: 'device-' + tag});
  assert.ok(r.done?.every(x => x.rev), JSON.stringify(r));
  d.file = crypto.randomBytes(5000); assert.ok((await d.send(ID(1), d.file)).have);
  assert.equal((await d.send(ID(2), crypto.randomBytes(6e6), 4194304)).at, 4194304); // half sent
}
// Everything that is stored, table by table and file by file, so that two moments can be compared.
function stored(dir) {
  const db = new DatabaseSync(path.join(dir, 'gloss.db'), {timeout: 8000}), rows = [], files = {};
  for (const {name} of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%' ORDER BY name").all()) for (const r of db.prepare(`SELECT * FROM ${name}`).all()) rows.push(name + ' ' + JSON.stringify(r));
  db.close(); for (const f of fs.readdirSync(path.join(dir, 'books'))) files[f] = sha(fs.readFileSync(path.join(dir, 'books', f)));
  return {rows: rows.sort(), files};
}
const sql = (dir, s, ...a) => { const db = new DatabaseSync(path.join(dir, 'gloss.db'), {timeout: 8000}); try { return db.prepare(s).all(...a); } finally { db.close(); } };
const fileName = (u, id, part) => sha(JSON.stringify([u, id, part || ''])) + (part ? '.part' : '');
// A request whose body arrives in two halves, with something happening in between.
function slow(d, method, p, body, between) {
  return new Promise((done, fail) => {
    const b = Buffer.from(body), q = http.request(d.u + p, {method, headers: d.headers({'content-length': b.length})}, r => { let s = ''; r.on('data', x => s += x); r.on('end', () => done({status: r.statusCode, ...JSON.parse(s || '{}')})); });
    q.on('error', fail); q.write(b.subarray(0, b.length >> 1), async () => { await wait(150); await between(); q.end(b.subarray(b.length >> 1)); });
  });
}

async function server() {
  run(['test/fake-google.mjs', String(PORT + 2)]); run(['test/fake-ai.mjs', '20'], {PORT: PORT + 3});
  const DATA = path.join(TMP, 'data'), S = await serve(PORT, DATA); await serve(PORT + 1, DATA); await wait(300);
  // Three people and the shared owner library, signed in with Google and with the password.
  const alex = new Device(), alex2 = new Device(), sam = new Device(), owner = new Device(), pw = new Device();
  await alex.google('alex@example.com'); await alex2.google('alex@example.com'); await sam.google('sam@example.com'); await owner.google('home@example.com'); await pw.post('/auth/password', {password: 'correct horse battery'});
  const verifier = crypto.randomBytes(32).toString('base64url'), appSignIn = async () => new URL(await new Device().google('alex@example.com', '?app=1&c=' + s256(verifier))).searchParams.get('code');
  const trade = async code => (await fetch(alex.u + '/auth/app', {method: 'POST', headers: {origin: APP}, body: JSON.stringify({code, verifier})})).json();
  const app = new Device({token: (await trade(await appSignIn())).token}), waiting = await appSignIn();
  await fill(alex, 'alex'); await fill(sam, 'sam'); await fill(owner, 'owner');
  const acct = (await alex.me()).acct, uid = acct.slice(17), samAcct = (await sam.me()).acct, ownerAcct = (await owner.me()).acct;
  // Rows that the server makes itself, or that a later kind will make.
  sql(DATA, "INSERT INTO items VALUES(?, 'meta', ?, 900, 1, '{}')", uid, ID(1)); sql(DATA, "INSERT INTO uses VALUES('2999-01-01', ?, 4)", uid); sql(DATA, "INSERT INTO uses VALUES('2999-01-01', ?, 4)", samAcct.slice(17));

  // ---- who may not ----
  const before = stored(DATA), same = () => assert.deepEqual(stored(DATA), before);
  let r = await new Device().delete(acct); ok('signed out cannot delete anything', r.status === 401 && r.error === 'out', r);
  r = await alex.delete(acct, {headers: {origin: 'https://evil.example'}}); ok('another site cannot delete with my cookie', r.status === 401, r);
  r = await alex.delete(acct, {headers: {'x-gloss': ''}}); ok('nor a page without our mark', r.status === 401, r);
  r = await app.delete(acct, {headers: {origin: 'https://evil.example'}}); ok('nor another site that got hold of a token', r.status === 403, r);
  ok('a GET deletes nothing', (await alex.go('/api/account/delete')).status === 405);
  for (const [what, body] of [['no confirmation', {}], ['a wrong one', {confirm: 'yes'}], ['somebody else’s', {confirm: samAcct}], ['the bare id', {confirm: uid}], ['not JSON', 'x']]) { r = await alex.post('/api/account/delete', body); ok(`${what} is refused`, r.status === 400, r); }
  for (const [who, d] of [['an owner signed in with Google', owner], ['the server password', pw]]) for (const body of [{confirm: ownerAcct}, {confirm: acct}, 'x']) { r = await d.post('/api/account/delete', body); assert.deepEqual([r.status, r.error], [403, 'shared'], who); }
  ok('no sign-in can erase the shared owner library, whatever it sends'); same(); ok('and none of the refused requests changed anything');

  // ---- deleting one account ----
  const mine = before.rows.filter(x => x.includes(uid)), theirs = before.rows.filter(x => !x.includes(uid));
  for (const t of ['users', 'sessions', 'codes', 'items', 'files', 'parts', 'devices', 'uses']) assert.ok(mine.some(x => x.startsWith(t + ' ')), 'the test fills ' + t);
  const myFiles = [fileName(uid, ID(1)), fileName(uid, ID(2), sql(DATA, 'SELECT sha FROM parts WHERE user = ?', uid)[0].sha)];
  assert.ok(myFiles.every(f => before.files[f]));
  const done = await alex.go('/api/account/delete', {method: 'POST', body: JSON.stringify({confirm: acct})}); ok('a person can delete their own account', done.status === 200 && (await done.json()).ok); ok('and the browser forgets its cookie', !Object.keys(alex.jar).length);
  const after = stored(DATA);
  assert.deepEqual(after.rows.filter(x => x.includes(uid)), []); ok('nothing in any table names that account any more');
  assert.deepEqual(after.rows, theirs); ok('every other row is exactly as it was');
  for (const f of myFiles) delete before.files[f]; assert.deepEqual(after.files, before.files); ok('its files are gone from disk, and every other file is byte for byte the same');
  ok('the other person and the owner still have their books', sam.file.equals(Buffer.from(await (await sam.go('/api/book/' + ID(1))).arrayBuffer())) && owner.file.equals(Buffer.from(await (await owner.go('/api/book/' + ID(1))).arrayBuffer())));
  for (const [what, d] of [['another browser', alex2], ['the app', app], ['a second server', new Device({token: app.token, port: PORT + 1})]]) { r = await d.sync([note('note-late', 'late')]); ok(`${what} of theirs is signed out`, r.status === 401 && r.error === 'out' && !await d.me(), r); }
  ok('a sign-in that was waiting to be finished is refused', !(await trade(waiting)).token);
  // A second server may still hold such a code.
  sql(DATA, 'INSERT INTO codes VALUES(?, ?, ?, ?)', sha('left-over'), s256(verifier), JSON.stringify({user: uid, proof: 'google'}), Date.now());
  r = await trade('left-over'); ok('a code whose account is gone opens nothing', r.error === 'expired' && !r.token && !sql(DATA, 'SELECT 1 FROM sessions WHERE user = ?', uid).length, r);
  const again = new Device(); await again.google('alex@example.com'); r = await again.sync(); ok('signing in again starts a new, empty account', (await again.me()).acct !== acct && r.items.length === 0);

  // ---- things that were already under way ----
  async function victim(email, port = PORT) { const d = new Device(); await d.google(email); await d.sync([book(1), book(2)], {dev: 'device-victim'}); const acct = (await d.me()).acct, other = new Device({jar: {...d.jar}, port}); return {d, other, acct, uid: acct.slice(17), gone: async () => { const x = await d.delete(acct); assert.equal(x.status, 200, JSON.stringify(x)); }}; }
  const clean = (v, what) => { const s = stored(DATA); ok(`${what}: nothing of the account comes back`, !s.rows.some(x => x.includes(v.uid)), s.rows.filter(x => x.includes(v.uid))); };
  const quiet = () => ok('and the server takes it calmly', !/^error /m.test(S.log), S.log.slice(-600));
  for (const port of [PORT, PORT + 1]) {
    let v = await victim(`sync${port}@example.com`, port); r = await slow(v.other, 'POST', '/api/sync', JSON.stringify({since: 0, dev: 'device-other', changes: [book(3), note('note-slow', 'x')]}), v.gone); ok('a sync under way is told it is signed out', r.status === 401 && r.error === 'out', r); clean(v, 'sync');
    v = await victim(`begin${port}@example.com`, port); r = await slow(v.other, 'POST', '/api/book/' + ID(1), JSON.stringify({sha: sha('x'), size: 100}), v.gone); ok('so is an upload that was about to begin', r.status === 401, r); clean(v, 'starting an upload');
    v = await victim(`put${port}@example.com`, port); const buf = crypto.randomBytes(9000); await v.d.post('/api/book/' + ID(1), {sha: sha(buf), size: buf.length}); const n = Object.keys(stored(DATA).files).length; r = await slow(v.other, 'PUT', `/api/book/${ID(1)}?sha=${sha(buf)}&at=0`, buf, v.gone); ok('and a piece of a file on its way', r.status === 401, r); clean(v, 'uploading'); ok('and no file is made again', Object.keys(stored(DATA).files).length === n && !fs.existsSync(path.join(DATA, 'books', fileName(v.uid, ID(1)))));
  }
  quiet();
  // A download that is running while the account goes.
  const v = await victim('down@example.com'), big = crypto.randomBytes(12e6); await v.d.send(ID(1), big); const res = await v.other.go('/api/book/' + ID(1)); await v.gone(); const got = await res.arrayBuffer().catch(() => null); ok('a download under way ends without harm', !got || big.equals(Buffer.from(got))); ok('and the server is still there', (await fetch(alex.u + '/health')).ok); clean(v, 'downloading'); quiet();
  ok('the owner library still opens with the password', (await pw.sync()).items.some(i => i.k === 'kept'));
}

try {
  if (want !== 'app') await server();
  if (want !== 'server') await (await import('./account-app.mjs')).default({PORT: PORT + 10, TMP, ok, run, up, wait, ENV, shots: process.argv[3]});
  console.log(`account ${count}/${count} passed`);
} catch (e) { console.log(e.stack); for (const k of kids) if (k.log) console.log(k.log.slice(-800)); process.exitCode = 1; } finally { kids.forEach(k => k.kill('SIGKILL')); fs.rmSync(TMP, {recursive: true, force: true}); }
process.exit(process.exitCode || 0);
