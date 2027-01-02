// Reading together, on the server alone: profiles, friends, shared books, comments, and who may see what (docs/TOGETHER.md).
// It starts its own servers and a stand-in Google. The app must be built (`dist`). Usage: node test/together.mjs
import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import crypto from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import {DatabaseSync} from 'node:sqlite';

const PORT = +(process.env.AT || 8750), APP = 'capacitor://localhost', ROOT = path.resolve(import.meta.dirname, '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-together-'));
const FAKE = `http://localhost:${PORT}`, wait = ms => new Promise(r => setTimeout(r, ms)), sha = b => crypto.createHash('sha256').update(b).digest('hex'), s256 = s => crypto.createHash('sha256').update(s).digest('base64url');
let count = 0; const ok = (name, value = true, more) => { assert.ok(value, name + (more === undefined ? '' : ' ' + JSON.stringify(more))); count++; console.log('ok   ' + name); };
const kids = [], run = (a, env = {}) => { const k = spawn(process.execPath, a, {cwd: ROOT, env: {PATH: process.env.PATH, ...env}}); k.log = ''; for (const s of [k.stdout, k.stderr]) s.on('data', d => k.log += d); kids.push(k); return k; };
const ENV = {AI_KEY: 'none', AI_BASE: 'http://localhost:1', GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret', TEST_GOOGLE: FAKE, OWNERS: 'home@example.com', PASSWORD: 'correct horse battery'};
async function serve(port, DATA, env = {}) {
  const k = run(['server.mjs'], {...ENV, PORT: port, PUBLIC_URL: `http://localhost:${port}`, DATA, ...env});
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${port}/health`)).ok) return k; } catch {} await wait(100); }
  throw new Error('no server on ' + port + ' ' + k.log);
}
const stop = k => new Promise(r => { k.on('exit', r); k.kill('SIGTERM'); });
const as = o => fetch(FAKE + '/as', {method: 'POST', body: JSON.stringify({email_verified: true, sub: o.email, name: 'Someone', ...o})});
const sql = (dir, s, ...a) => { const db = new DatabaseSync(path.join(dir, 'gloss.db'), {timeout: 8000}); try { return db.prepare(s).all(...a); } finally { db.close(); } };

// A browser, or the app when it holds a token.
class Device {
  constructor(port, o = {}) { this.u = 'http://localhost:' + port; this.jar = {}; Object.assign(this, o); }
  headers(more = {}) { return {...(this.token ? {authorization: 'Bearer ' + this.token, origin: APP} : {'x-gloss': '1', origin: this.u}), ...(!this.token && Object.keys(this.jar).length ? {cookie: Object.entries(this.jar).map(x => x.join('=')).join('; ')} : {}), ...more}; }
  async go(p, o = {}) { const r = await fetch(p.startsWith('http') ? p : this.u + p, {redirect: 'manual', ...o, headers: this.headers(o.headers)}); for (const c of r.headers.getSetCookie()) { const [, n, v] = c.match(/^([^=]+)=([^;]*)/); /Max-Age=0/.test(c) ? delete this.jar[n] : this.jar[n] = v; } return r; }
  async post(p, b, o = {}) { const r = await this.go(p, {method: 'POST', body: JSON.stringify(b), ...o}); return {status: r.status, ...await r.json().catch(() => ({}))}; }
  async me() { return (await (await this.go('/api/me')).json()); }
  async google(who, q = '') { await as(who); const a = await this.go('/auth/google' + q), g = await fetch(a.headers.get('location'), {redirect: 'manual'}); return (await this.go(g.headers.get('location'))).headers.get('location'); }
  state(have = {}) { return this.post('/api/together', {have, log: 0}); }
  async ops(...ops) { const r = await this.post('/api/together/do', {ops}); assert.equal(r.status, 200, JSON.stringify(r)); return r.done; }
  async op(name, more = {}) { return (await this.ops({do: name, ...more}))[0]; }
  async get(p) { const r = await this.go(p); return {status: r.status, type: r.headers.get('content-type'), cache: r.headers.get('cache-control'), cors: r.headers.get('access-control-allow-origin'), body: Buffer.from(await r.arrayBuffer())}; }
}
async function signIn(port, email, name, more = {}) {
  const d = new Device(port); assert.equal(await d.google({email, name, ...more}), '/?signedin=1', email);
  d.email = email; d.id = (await d.state()).me.id; return d;
}
const uuid = () => crypto.randomUUID(), comment = (c, more = {}) => ({do: 'note', c, id: uuid(), y: 'note', s: 1, a: 10, z: 20, text: 'the quoted words', pre: 'before ', post: ' after', txt: 'What I think', at: Date.now(), ...more});
const BOOK = sha('a book').slice(0, 16), shared = {do: 'share', book: BOOK, t: 'A Book', a: 'An Author', d: 'About it', lang: 'en', file: false};

async function main() {
  run(['test/fake-google.mjs', String(PORT)]); await wait(400);
  const DATA = path.join(TMP, 'data'), S = await serve(PORT + 1, DATA, {SIGNUPS: 'open'}), P = PORT + 1;

  // ---- who may not ----
  const anon = new Device(P);
  let r = await anon.state(); ok('signed out gets nothing', r.status === 401 && r.error === 'out', r);
  ok('nor may do anything', (await anon.post('/api/together/do', {ops: [{do: 'profile'}]})).status === 401);
  ok('nor see a picture or a book', (await anon.get('/api/pic/GL-2222-2222')).status === 401 && (await anon.get('/api/together/book/x')).status === 401);

  // ---- profiles ----
  const ana = await signIn(P, 'ana@example.com', 'Ana Gómez', {picture: true}), ben = await signIn(P, 'ben@example.com', 'Ben'), cal = await signIn(P, 'cal@example.com', 'Cal'), eve = await signIn(P, 'eve@example.com', 'Ana Gómez');
  ok('the account says it has reading together', (await ana.me()).user.together === 1 && !('invited' in await ana.me()) && (await ana.me()).signups === true);
  let A = await ana.state();
  ok('a profile is made on first use', /^GL-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/.test(A.me.id) && A.me.name === 'Ana Gómez' && A.me.handle === 'ana.gomez' && A.me.tint >= 0 && A.me.tint <= 5 && A.me.showPlace === true, A.me);
  ok('a taken handle gets another', (await eve.state()).me.handle !== 'ana.gomez');
  for (let i = 0; i < 50 && !(A = await ana.state()).me.google; i++) await wait(100);
  ok('the Google picture is copied here', A.me.google && A.me.picFrom === 'google' && A.me.pic, A.me);
  r = await ana.get('/api/pic/' + ana.id); ok('and served from here, for this person only', r.status === 200 && r.type === 'image/jpeg' && r.cache === 'private, max-age=86400' && r.body[0] === 0xff, r);
  ok('a stranger gets no picture', (await ben.get('/api/pic/' + ana.id)).status === 404);
  for (const [what, picture] of [['a big one', FAKE + '/picture/big'], ['one that is not a picture', FAKE + '/picture/text'], ['a redirect', FAKE + '/picture/away'], ['another host', 'http://127.0.0.1:' + PORT + '/picture/me=s96-c'], ['a plain http Google', 'http://lh3.googleusercontent.com/a']]) {
    const d = await signIn(P, what.replaceAll(' ', '.') + '@example.com', 'Pic', {picture}); await wait(250); ok(`${what} is not taken`, !(await d.state()).me.google);
  }

  r = await ana.op('profile', {name: '  Ana\u0000\u202e G. ', handle: '@Ana_G', bio: 'Reads\nat night', tint: 3});
  ok('a profile can be changed, and control characters go', r.ok && r.me.name === 'Ana G.' && r.me.handle === 'ana_g' && r.me.bio === 'Reads at night' && r.me.tint === 3, r);
  for (const [op, error] of [[{handle: 'admin'}, 'handle'], [{handle: 'ab'}, 'handle'], [{handle: '_abc'}, 'handle'], [{name: ''}, 'name'], [{name: 'x'.repeat(61)}, 'name'], [{bio: 'x'.repeat(161)}, 'bio'], [{tint: 9}, 'tint'], [{showPlace: 'yes'}, 'showPlace']]) assert.equal((await ana.op('profile', op)).error, error, JSON.stringify(op));
  ok('wrong names, handles, bios and colours are refused');
  ok('a handle in use is taken', (await ben.op('profile', {handle: 'ana_g', name: 'Other'})).error === 'taken' && (await ben.state()).me.name === 'Ben');
  r = await ben.op('handle', {handle: 'ana_g'}); ok('and said to be', r.ok === true && r.free === false, r);
  ok('a free one too', (await ben.op('handle', {handle: 'benreads'})).free === true);

  const jpeg = Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex');
  ok('an own picture must really be a JPEG', (await ben.op('pic', {data: Buffer.from('<svg/>').toString('base64')})).error === 'pic');
  ok('and small', (await ben.op('pic', {data: Buffer.concat([jpeg, Buffer.alloc(310000)]).toString('base64')})).error === 'pic');
  r = await ben.op('pic', {data: jpeg.toString('base64')}); ok('a JPEG is taken', r.me?.picFrom === 'own' && r.me.pic, r);
  ok('a Google picture that is not there cannot be chosen', (await ben.op('pic', {from: 'google'})).error === 'none');
  r = await ana.op('pic', {from: 'none'}); ok('a person can have no picture', r.me.picFrom === 'none' && r.me.pic === '');
  await ana.google({email: 'ana@example.com', picture: true}); await wait(300); r = await ana.state(); ok('and signing in again does not change that choice', r.me.picFrom === 'none' && r.me.google, r.me);
  await ana.op('pic', {from: 'google'});

  // ---- finding and friends ----
  r = await ben.op('find', {q: '@ana_g'}); ok('a person is found by the exact alias', r.person.id === ana.id && r.is === 'none' && r.person.pic === '', r);
  ok('or by the Gloss ID', (await ben.op('find', {q: ana.id.toLowerCase()})).person?.handle === 'ana_g');
  ok('not by a part or by name or email', (await ben.op('find', {q: 'ana'})).error === 'nobody' && (await ben.op('find', {q: 'Ana G.'})).error === 'nobody' && (await ben.op('find', {q: 'ana@example.com'})).error === 'nobody');
  ok('a stranger cannot be shared with', (await ana.op('share', {...shared, people: [ben.id]})).error === 'friend');
  ok('and nothing was made', (await ana.state()).circles.length === 0);
  await ben.op('ask', {id: ana.id}); await ben.op('ask', {id: ana.id});
  A = await ana.state(); ok('asking twice asks once', A.asks.in.length === 1 && A.log.filter(e => e.y === 'asked').length === 1 && A.asks.in[0].id === ben.id, A);
  ok('the asker sees it waiting', (await ben.state()).asks.out[0]?.id === ana.id);
  ok('someone who asked me may be seen', (await ana.get('/api/pic/' + ben.id)).status === 200 && (await ben.get('/api/pic/' + ana.id)).status === 200);
  ok('saying yes without being asked is refused', (await cal.op('answer', {id: ana.id, yes: true})).error === 'none');
  await ana.op('answer', {id: ben.id, yes: true}); ok('saying yes twice is fine', (await ana.op('answer', {id: ben.id, yes: true})).ok);
  ok('they are friends', (await ana.state()).friends[0]?.id === ben.id && (await ben.state()).friends[0]?.id === ana.id && (await ben.state()).log[0].y === 'friend');
  await ana.op('ask', {id: cal.id}); await cal.op('ask', {id: ana.id}); ok('asking back accepts', (await cal.state()).friends[0]?.id === ana.id);

  // ---- a book read together ----
  const file = crypto.randomBytes(3000);
  await ana.post('/api/sync', {since: 0, changes: [{k: 'book', id: BOOK, base: 0, t: Date.now(), add: 1, v: {t: 'A Book'}}]});
  await ana.post('/api/book/' + BOOK, {sha: sha(file), size: file.length}); await ana.go(`/api/book/${BOOK}?sha=${sha(file)}&at=0`, {method: 'PUT', body: file});
  const c = (await ana.op('share', {...shared, people: [ben.id]})).c; ok('a book is shared', c);
  ok('sharing it again adds to the same circle', (await ana.op('share', {...shared, people: [ben.id, cal.id]})).c === c && (await ana.state()).circles.length === 1);
  const first = comment(c); await ana.ops(first, {do: 'place', c, s: 2, o: 5, f: 0.4});

  let B = await ben.state(), seen = B.circles[0];
  ok('asked: the book, who invites, and names', seen.t === 'A Book' && seen.by === ana.id && seen.members.length === 3 && seen.members.find(m => m.id === ben.id).state === 'asked', seen);
  ok('but no comments and no places', B.notes.length === 0 && seen.members.every(m => m.pos === null), B);
  ok('and no email anywhere', !JSON.stringify(B).includes('@example.com') && !JSON.stringify(A).includes('@example.com'));
  ok('asked cannot write, react or send a place', (await ben.op('note', comment(c))).error === 'none' && (await ben.op('react', {id: first.id, e: '❤️', on: true})).error === 'none' && (await ben.op('place', {c, s: 1, o: 1, f: 0})).error === 'none');
  ok('the file is not given while it is off', (await ben.get('/api/together/book/' + c)).status === 404);
  ok('only its owner switches it on', (await ben.op('file', {c, on: true})).error === 'none');
  await ana.op('file', {c, on: true});
  r = await ben.get('/api/together/book/' + c); ok('then someone asked may download it', r.status === 200 && r.body.equals(file), r.status);
  ok('a stranger may not', (await eve.get('/api/together/book/' + c)).status === 404);
  ok('and is not told the circle exists', (await eve.op('note', comment(c))).error === 'none' && (await eve.op('stop', {c})).error === 'none' && (await eve.op('invite', {c})).error === 'none' && (await eve.state()).circles.length === 0 && (await eve.state()).notes.length === 0);
  ok('nor gets a picture of anyone in it', (await eve.get('/api/pic/' + ana.id)).status === 404);

  await ben.op('accept', {c, showPlace: true}); await cal.op('accept', {c, showPlace: false}); ok('accepting twice is fine', (await cal.op('accept', {c, showPlace: true})).ok);
  B = await ben.state(); ok('joined: the comments and the places', B.notes.length === 1 && B.notes[0].txt === 'What I think' && B.notes[0].by === ana.id && B.circles[0].members.find(m => m.id === ana.id).pos.f === 0.4, B);
  ok('the choice to hide is kept', B.circles[0].members.find(m => m.id === cal.id).hidden === true);
  await cal.op('place', {c, s: 9, o: 9, f: 0.9}); ok('a hidden place is never sent', (await ben.state()).circles[0].members.find(m => m.id === cal.id).pos === null && sql(DATA, 'SELECT 1 FROM tog_members WHERE s = 9').length === 0);
  await ben.op('place', {c, s: 1, o: 1, f: 0.1}); await ben.op('place', {c, s: 3, o: 7, f: 0.5});
  ok('only the latest place is kept', (await ana.state()).circles[0].members.find(m => m.id === ben.id).pos.s === 3 && sql(DATA, 'SELECT count(*) n FROM tog_members WHERE s IS NOT NULL')[0].n === 2);
  await ben.op('hide', {c, on: true}); ok('hiding takes it away at once', (await ana.state()).circles[0].members.find(m => m.id === ben.id).pos === null); await ben.op('hide', {c, on: false});

  // ---- comments ----
  const line = comment(c, {y: 'line', txt: '', a: 30, z: 40}), reply = comment(c, {y: 'reply', up: first.id, txt: 'Yes <b>and</b>\u0007\nmore'});
  r = await ben.ops(line, reply, reply, {do: 'react', id: first.id, e: '❤️', on: true}, {do: 'react', id: first.id, e: '❤️', on: true}); ok('a line, a reply and a reaction, each twice without harm', r.every(x => x.ok), r);
  A = await ana.state(); const got = A.notes.find(n => n.id === reply.id);
  const bare = {do: 'note', c, id: uuid(), y: 'reply', up: first.id, txt: 'No place of my own', at: Date.now()}; r = await ben.op('note', bare); const placed = (await ana.state()).notes.find(n => n.id === bare.id);
  ok('a reply without a place takes its root’s', r.ok && placed.s === first.s && placed.a === first.a && placed.z === first.z && placed.text === '' && placed.pre === '' && placed.post === '', placed);
  await ben.op('drop', {id: bare.id});
  ok('text is kept as text, without control characters', got.txt === 'Yes <b>and</b>\nmore', got);
  ok('nothing is doubled', A.notes.length === 3 && A.notes.find(n => n.id === first.id).re['❤️'].length === 1);
  ok('activity: joined, line, reply, react', ['joined', 'line', 'reply', 'react'].every(y => A.log.some(e => e.y === y)), A.log.map(e => e.y));
  ok('no news about my own doing, and never any text', A.log.every(e => e.by !== ana.id && !('txt' in e) && !('text' in e)));
  ok('a reply is news to the thread, not to everyone', !(await cal.state()).log.some(e => e.y === 'reply'));
  for (const bad of [{id: 'x'}, {y: 'nope'}, {s: -1}, {a: 1.5}, {z: 1}, {text: 'x'.repeat(1001)}, {pre: 'x'.repeat(33)}, {txt: 'x'.repeat(4001)}, {txt: ''}, {y: 'line', text: ''}, {y: 'reply', up: uuid()}, {y: 'reply', up: reply.id}]) assert.ok((await ben.op('note', comment(c, bad))).error, JSON.stringify(bad).slice(0, 60));
  ok('every field is checked');
  ok('so are emoji, places and the op itself', (await ben.op('react', {id: first.id, e: '💩', on: true})).error === 'e' && (await ben.op('place', {c, s: 1, o: 1, f: 2})).error === 'f' && (await ben.op('nothing')).error === 'do' && (await ben.op('constructor')).error === 'do');
  ok('ops come 1 to 50 at a time', (await ben.post('/api/together/do', {ops: []})).error === 'ops' && (await ben.post('/api/together/do', {ops: Array(51).fill({do: 'seen', n: 0})})).error === 'ops');
  ok('another person’s note id is not written over', (await ben.op('note', comment(c, {id: first.id, txt: 'mine now'}))).error === 'id' && (await ana.state()).notes.find(n => n.id === first.id).txt === 'What I think');
  ok('nobody edits another’s words', (await ben.op('edit', {id: first.id, txt: 'changed'})).error === 'owner');
  ok('nor drops them, except the owner of the circle', (await cal.op('drop', {id: line.id})).error === 'owner');
  ok('a stranger can do neither', (await eve.op('edit', {id: first.id, txt: 'x'})).error === 'none' && (await eve.op('drop', {id: first.id})).error === 'none' && (await eve.op('react', {id: first.id, e: '❤️', on: true})).error === 'none');

  // ---- only what changed ----
  B = await ben.state(); const have = {[c]: Math.max(...B.notes.map(n => n.rev))};
  ok('with what it has, a device gets nothing again', (await ben.state(have)).notes.length === 0);
  await ana.op('edit', {id: first.id, txt: 'What I think now'}); r = (await ben.state(have)).notes; ok('an edit comes by itself', r.length === 1 && r[0].ed && r[0].txt === 'What I think now' && r[0].rev > have[c], r);
  await ana.op('drop', {id: line.id}); ok('dropping twice is fine', (await ana.op('drop', {id: line.id})).ok);
  r = (await ben.state({[c]: r[0].rev})).notes; ok('a deletion comes as gone, with nothing in it', r.length === 1 && r[0].gone === 1 && !r[0].txt && !r[0].text && !r[0].pre && !Object.keys(r[0].re).length, r);
  ok('and its activity goes', !(await ana.state()).log.some(e => e.note === line.id));
  await ben.op('quiet', {c, on: true}); ok('a circle can be quiet', (await ben.state()).circles[0].quiet === true && (await ana.state()).circles[0].quiet === false);
  const top = (await ana.state()).log[0].n; await ana.op('seen', {n: top}); await ana.op('seen', {n: 1}); ok('what was read stays read', (await ana.state()).seen === top);
  await ben.op('place', {c, s: 9, o: 0, f: 1}); await ben.op('place', {c, s: 9, o: 1, f: 1}); ok('finishing is said once', (await ana.state()).log.filter(e => e.y === 'finished').length === 1);
  sql(DATA, "WITH RECURSIVE k(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM k WHERE i < 1200) INSERT INTO tog_notes(id, c, user, y, s, a, z, text, pre, post, txt, at, rev) SELECT printf('00000000-0000-4000-8000-%012d', i), c, user, 'note', 1, 1, 2, '', '', '', 'filler', at, 0 FROM k, (SELECT * FROM tog_notes LIMIT 1)");
  sql(DATA, 'UPDATE tog_notes SET rev = rowid + 1000'); sql(DATA, 'UPDATE tog_rev SET n = (SELECT max(rev) FROM tog_notes)');
  const total = sql(DATA, 'SELECT count(*) n FROM tog_notes')[0].n, ids = new Set(); let at = 0, pages = 0;
  do { r = await cal.state({[c]: at}); r.notes.forEach(n => ids.add(n.id)); at = Math.max(at, ...r.notes.map(n => n.rev)); pages++; } while (r.more);
  ok('many comments come in parts, each one once', total > 1000 && pages > 1 && ids.size === total, [total, pages, ids.size]);
  r = await (await signIn(P, 'late@example.com', 'Late')).state(); ok('a newcomer has nothing yet', r.notes.length === 0);

  // ---- the app, with a token ----
  const verifier = crypto.randomBytes(32).toString('base64url'), link = await new Device(P).google({email: 'ben@example.com'}, '?app=1&c=' + s256(verifier));
  const token = (await (await fetch(ana.u + '/auth/app', {method: 'POST', headers: {origin: APP}, body: JSON.stringify({code: new URL(link).searchParams.get('code'), verifier})})).json()).token, app = new Device(P, {token});
  r = await app.go('/api/together', {method: 'POST', body: '{}'}); ok('the app reads with its token', r.status === 200 && r.headers.get('access-control-allow-origin') === APP && (await r.json()).me.id === ben.id);
  r = await app.get('/api/pic/' + ana.id); ok('and gets pictures', r.status === 200 && r.cors === APP, r);
  r = await app.get('/api/together/book/' + c); ok('and the shared book', r.status === 200 && r.cors === APP && r.body.equals(file), r.status);
  r = await app.go('/api/together/do', {method: 'OPTIONS'}); ok('the app may ask first', r.status === 204 && r.headers.get('access-control-allow-headers').includes('authorization'));
  ok('another site may not use my cookie', (await ana.post('/api/together', {}, {headers: {origin: 'https://evil.example'}})).status === 401 && (await ana.post('/api/together/do', {ops: [{do: 'stop', c}]}, {headers: {origin: 'https://evil.example'}})).status === 401);
  ok('nor read the answers', !(await ana.go('/api/pic/' + ana.id, {headers: {origin: 'https://evil.example'}})).headers.get('access-control-allow-origin'));

  // ---- reports ----
  await ben.op('report', {note: first.id, why: 'rude'}); ok('a report is kept, once', (await ben.op('report', {note: first.id, why: 'rude'})).ok && sql(DATA, 'SELECT * FROM reports').length === 1 && sql(DATA, 'SELECT note FROM reports')[0].note === first.id);
  ok('only about what the reporter can see', (await eve.op('report', {note: first.id, why: 'x'})).error === 'none' && (await eve.op('report', {c, why: 'x'})).error === 'none' && (await eve.op('report', {why: 'x'})).error === 'none');
  ok('the log has one line without the words', /^report \d+$/m.test(S.log) && !S.log.includes('rude') && !S.log.includes('What I think'));

  // ---- leaving, removing ----
  ok('the owner cannot leave by mistake', (await ana.op('leave', {c})).error === 'owner');
  ok('only the owner removes', (await ben.op('remove', {c, id: cal.id})).error === 'owner' && (await ben.op('add', {c, people: []})).error === 'owner' && (await ben.op('invite', {c})).error === 'owner');
  await ana.op('remove', {c, id: cal.id}); ok('removing twice is fine', (await ana.op('remove', {c, id: cal.id})).ok);
  r = await cal.state(); ok('removed: access ends at once', !r.circles.length && !r.notes.length && !r.log.some(e => e.c) && (await cal.get('/api/together/book/' + c)).status === 404 && (await cal.op('note', comment(c))).error === 'none' && (await cal.get('/api/pic/' + ben.id)).status === 404);
  await ana.op('add', {c, people: [cal.id]}); await cal.op('accept', {c}); const kept = comment(c, {txt: 'cal was here'}); await cal.op('note', kept);
  await cal.op('leave', {c, notes: 'drop'}); ok('leaving twice is fine', (await cal.op('leave', {c, notes: 'drop'})).ok);
  r = sql(DATA, 'SELECT gone, txt FROM tog_notes WHERE id = ?', kept.id)[0]; ok('and takes the words along when asked', r.gone === 1 && r.txt === '' && !(await cal.state()).circles.length, r);
  await ana.op('add', {c, people: [cal.id]}); await cal.op('accept', {c}); const stays = comment(c, {txt: 'stays'}); await cal.op('note', stays); await cal.op('leave', {c, notes: 'keep'});
  ok('or leaves them', sql(DATA, 'SELECT txt FROM tog_notes WHERE id = ?', stays.id)[0].txt === 'stays');
  await ana.op('add', {c, people: [cal.id]}); await cal.op('decline', {c}); ok('declining works, twice', (await cal.op('decline', {c})).ok && !(await cal.state()).circles.length);

  // ---- unfriending and blocking ----
  await ana.op('unfriend', {id: cal.id}); ok('unfriending removes both sides', !(await cal.state()).friends.length && (await cal.get('/api/pic/' + ana.id)).status === 404 && (await ana.op('unfriend', {id: cal.id})).ok);
  await cal.op('ask', {id: ana.id}); await ana.op('answer', {id: cal.id, yes: true});
  await ana.op('add', {c, people: [cal.id]}); await cal.op('accept', {c});
  await ben.op('ask', {id: cal.id}); await cal.op('answer', {id: ben.id, yes: true});
  const bens = comment(c, {txt: 'from ben'}); await ben.op('note', bens); await ben.op('react', {id: first.id, e: '👏', on: true});
  let C = await cal.state(); const calHave = {[c]: Math.max(...C.notes.map(n => n.rev))};
  await cal.op('block', {id: ben.id}); ok('blocking twice is fine', (await cal.op('block', {id: ben.id})).ok);
  C = await cal.state(calHave); const masked = C.notes.find(n => n.id === bens.id);
  ok('in a third person’s circle the blocked one’s words are taken back', masked?.gone === 1 && !masked.txt && !masked.text && masked.by === '', masked);
  ok('with their name, place, reactions and activity', !C.circles[0].members.some(m => m.id === ben.id) && !(await cal.state()).notes.some(n => Object.values(n.re).flat().includes(ben.id)) && !C.log.some(e => e.by === ben.id) && !C.friends.some(p => p.id === ben.id) && C.blocked[0].id === ben.id);
  ok('it works both ways', !(await ben.state()).circles[0].members.some(m => m.id === cal.id) && !(await ben.state()).friends.some(p => p.id === cal.id));
  ok('no picture, no finding, no asking', (await ben.get('/api/pic/' + cal.id)).status === 404 && (await cal.get('/api/pic/' + ben.id)).status === 404 && (await ben.op('find', {q: cal.id})).error === 'nobody' && (await ben.op('ask', {id: cal.id})).error === 'nobody');
  ok('and no answering the other’s comments', (await cal.op('react', {id: bens.id, e: '❤️', on: true})).error === 'none');
  ok('but the comment can still be reported', (await cal.op('report', {note: bens.id, why: 'unkind'})).ok);
  await cal.op('unblock', {id: ben.id}); ok('unblocking brings the words back', (await cal.state(calHave)).notes.find(n => n.id === bens.id)?.txt === 'from ben');
  await ben.op('block', {id: ana.id});
  B = await ben.state(); ok('blocking the owner leaves their circle', !B.circles.length && !B.notes.length && (await ben.get('/api/together/book/' + c)).status === 404 && (await app.get('/api/together/book/' + c)).status === 404);
  ok('and the owner no longer has them', !(await ana.state()).circles[0].members.some(m => m.id === ben.id) && !(await ana.state()).friends.some(p => p.id === ben.id));
  await ben.op('unblock', {id: ana.id}); await ben.op('ask', {id: ana.id}); await ana.op('answer', {id: ben.id, yes: true});

  // ---- invite links ----
  ok('a wrong code has expired', (await eve.op('join', {code: 'x'.repeat(22)})).error === 'expired' && (await anon.get('/api/invite/' + 'x'.repeat(22))).status === 404);
  const inv = await ana.op('invite', {c}); ok('an invite has a long code and a week', inv.code.length >= 16 && Math.abs(inv.until - Date.now() - 7 * 864e5) < 6e4 && !sql(DATA, 'SELECT * FROM tog_invites').some(x => x.hash === inv.code), inv);
  r = await (await anon.go('/api/invite/' + inv.code)).json(); ok('without signing in it says who and what, no more', r.by.name === 'Ana G.' && r.by.handle === 'ana_g' && r.book.t === 'A Book' && Object.keys(r.by).join() === 'name,handle,tint' && Object.keys(r.book).join() === 't,a', r);
  r = await eve.op('join', {code: inv.code}); ok('joining befriends and asks into the book', r.c === c && r.by.id === ana.id && (await eve.state()).circles[0].members.find(m => m.id === eve.id).state === 'asked' && (await eve.state()).friends[0].id === ana.id, r);
  ok('twice is the same', (await eve.op('join', {code: inv.code})).c === c && sql(DATA, 'SELECT uses FROM tog_invites')[0].uses === 1);
  await ana.op('unfriend', {id: eve.id}); await ana.op('remove', {c, id: eve.id}); ok('an old link does not undo a removal', (await eve.op('join', {code: inv.code})).error === 'expired' && !(await eve.state()).circles.length);
  // Someone added by name never used the link, and it must not bring them back either.
  await ana.op('ask', {id: eve.id}); await eve.op('answer', {id: ana.id, yes: true}); const live = await ana.op('invite', {c});
  await ana.op('add', {c, people: [eve.id]}); ok('added by name', (await eve.state()).circles.some(x => x.id === c)); await ana.op('remove', {c, id: eve.id});
  ok('a link that still works does not let a removed person back in', !(await eve.op('join', {code: live.code})).c && !(await eve.state()).circles.some(x => x.id === c));
  await ana.op('unfriend', {id: eve.id}); await ana.op('uninvite', {code: live.code});
  const late = await signIn(P, 'late@example.com', 'Late');
  sql(DATA, 'UPDATE tog_invites SET uses = 10'); ok('ten uses and it is full', (await late.op('join', {code: inv.code})).error === 'full');
  sql(DATA, 'UPDATE tog_invites SET uses = 0, made = ?', Date.now() - 8 * 864e5); ok('after a week it has expired', (await late.op('join', {code: inv.code})).error === 'expired' && (await anon.get('/api/invite/' + inv.code)).status === 404);
  const inv2 = await ana.op('invite'); await ben.op('uninvite', {code: inv2.code}); ok('only its maker takes a link back', (await anon.get('/api/invite/' + inv2.code)).status === 200); await ana.op('uninvite', {code: inv2.code}); ok('and then it is gone', (await anon.get('/api/invite/' + inv2.code)).status === 404);

  // ---- the owner's library ----
  const owner = await signIn(P, 'home@example.com', 'Home'), pw = new Device(P); await pw.post('/auth/password', {password: 'correct horse battery'});
  ok('the owner’s sign-ins and the password share one profile', (await pw.state()).me.id === owner.id);

  // ---- too fast ----
  const fast = await signIn(P, 'fast@example.com', 'Fast'); let list = await fast.ops(...Array(30).fill({do: 'find', q: 'nobodyhere'}));
  ok('guessing is slowed', list.filter(x => x.error === 'nobody').length === 20 && list.at(-1).error === 'slow', list.map(x => x.error));
  ok('and so is joining', (await fast.op('join', {code: 'y'.repeat(22)})).error === 'slow');
  for (let i = 0; i < 7; i++) list = await fast.ops(...Array(50).fill({do: 'seen', n: 0}));
  ok('and a flood of anything', list.every(x => x.error === 'slow'));

  // ---- deleting an account ----
  const uid = (await ben.me()).user.acct.slice(17);
  await ana.op('add', {c, people: [ben.id]}); await ben.op('accept', {c}); const last = comment(c, {txt: 'ben’s last words'}); await ben.ops(last, {do: 'react', id: first.id, e: '🤔', on: true}, {do: 'report', note: first.id, why: 'again'});
  const anaHave = {[c]: Math.max(...sql(DATA, 'SELECT rev FROM tog_notes').map(x => x.rev))};
  ok('an account is deleted', (await ben.post('/api/account/delete', {confirm: (await ben.me()).user.acct})).ok);
  const tables = sql(DATA, "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%'").map(x => x.name);
  ok('nothing names it any more, pictures included', tables.every(t => !sql(DATA, `SELECT * FROM ${t}`).some(row => Object.values(row).includes(uid))));
  ok('nor are its words left anywhere', !JSON.stringify(sql(DATA, 'SELECT * FROM tog_notes')).includes('last words'));
  A = await ana.state(anaHave); ok('others drop what it wrote', A.notes.find(n => n.id === last.id)?.gone === 1 && !A.friends.some(p => p.id === ben.id) && !A.circles[0].members.some(m => m.id === ben.id) && !A.log.some(e => e.by === ben.id), A);
  ok('and its picture is gone', (await ana.get('/api/pic/' + ben.id)).status === 404);
  ok('the circle’s owner can stop it, twice', (await cal.op('stop', {c})).error === 'owner' && (await ana.op('stop', {c})).ok && (await ana.op('stop', {c})).ok);
  ok('then it is over for all', !(await ana.state()).circles.length && !(await cal.state()).circles.length && !(await cal.state()).notes.length && !sql(DATA, 'SELECT 1 FROM tog_notes').length);
  const c2 = (await cal.op('share', {...shared, people: [ana.id]})).c; ok('a circle goes with its owner’s account', c2 && (await cal.post('/api/account/delete', {confirm: (await cal.me()).user.acct})).ok && !(await ana.state()).circles.length);

  // ---- an account deleted by a server from before this ----
  sql(DATA, 'DELETE FROM users WHERE id = (SELECT user FROM tog_profiles WHERE gid = ?)', eve.id); await stop(S);
  const S2 = await serve(P, DATA, {SIGNUPS: 'open'}); ok('tidy removes what an older server left behind', !sql(DATA, 'SELECT 1 FROM tog_profiles WHERE gid = ?', eve.id).length);
  ok('the old server’s table of sign-ins is unchanged', sql(DATA, 'PRAGMA table_info(flows)').length === 6);

  // ---- a database from before ----
  await stop(S2); for (const t of tables.filter(t => t.startsWith('tog_') || t === 'reports')) sql(DATA, 'DROP TABLE ' + t);
  await serve(P, DATA, {SIGNUPS: 'open'}); r = await ana.state(); ok('an older database opens and gains the tables', r.status === 200 && r.me.id && !r.circles.length && (await ana.post('/api/sync', {since: 0, changes: []})).items.length > 0, r);

  // ---- signing up ----
  for (const [i, mode] of ['off', 'open', 'invited'].entries()) {
    const port = PORT + 2 + i, dir = path.join(TMP, mode); await serve(port, dir, {SIGNUPS: mode});
    const host = await signIn(port, 'home@example.com', 'Host'), code = (await host.op('invite')).code, q = '?invite=' + code, new_ = (email, more = '') => new Device(port).google({email, name: 'New'}, more);
    const m = await host.me(), s = await host.state();
    ok(`${mode}: the server says how one signs up`, m.signups === (mode === 'open') && (m.invited === true) === (mode === 'invited') && s.server.invites === (mode !== 'off'), m);
    ok(`${mode}: without an invite`, await new_('a@example.com') === (mode === 'open' ? '/?signedin=1' : '/?signin=closed'));
    ok(`${mode}: with a wrong one`, await new_('b@example.com', '?invite=' + 'z'.repeat(22)) === (mode === 'open' ? '/?signedin=1' : '/?signin=closed'));
    const d = new Device(port), to = await d.google({email: 'c@example.com', name: 'New'}, q); ok(`${mode}: with a working one`, to === (mode === 'off' ? '/?signin=closed' : '/?signedin=1'), to);
    if (mode !== 'invited') continue;
    r = await d.op('join', {code}); ok('and then joins with it, counted once', r.by.id === host.id && sql(dir, 'SELECT uses FROM tog_invites')[0].uses === 1, r);
    ok('who has a library comes back without one', await new_('c@example.com') === '/?signedin=1');
    const back = await new Device(port).google({email: 'd@example.com'}, q + '&app=1&c=' + s256('v'.repeat(43))); ok('the app can sign up with one too', back.startsWith('gloss://signed-in?code='), back);
    sql(dir, 'UPDATE tog_invites SET uses = 10'); ok('a used-up one makes no more accounts', await new_('e@example.com', q) === '/?signin=closed');
    ok('nothing waits from finished sign-ins', !sql(dir, 'SELECT 1 FROM tog_flows').length);
  }
}
try { await main(); console.log(`together ${count}/${count} passed`); }
catch (e) { console.log('FAIL', e.message, e.stack.split('\n').filter(l => l.includes('test/together')).join('\n')); console.log(`together stopped after ${count}`); process.exitCode = 1; for (const k of kids) if (/error|TypeError/i.test(k.log)) console.log(k.log.slice(-1500)); }
finally { for (const k of kids) k.kill(); fs.rmSync(TMP, {recursive: true, force: true}); }
