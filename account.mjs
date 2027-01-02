// Accounts, and what keeps one person's devices the same. Reading works without any of it.
// Reading together (together.mjs) shares the database and is reached through here.
// Everything is in DATA: one SQLite file, and one file per uploaded book. During a deploy two servers share both for a moment.
import {provider} from './chatgpt.mjs'; import {together} from './together.mjs';
import {DatabaseSync} from 'node:sqlite'; import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import {pipeline} from 'node:stream/promises';

const MIN = 6e4, DAY = 864e5, MB = 1048576, STEP = 4 * MB, IDLE = 180 * DAY, GOOGLE = 'https://accounts.google.com';
const sha = s => crypto.createHash('sha256').update(s).digest('hex'), secret = () => crypto.randomBytes(32).toString('base64url'), s256 = s => crypto.createHash('sha256').update(s).digest('base64url'), same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(String(a)).digest(), crypto.createHash('sha256').update(String(b)).digest());
const list = s => (s || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean), whole = (v, d, n) => { const x = v === undefined ? d : +v; if (!Number.isFinite(x) || x < 0) throw new Error(`${n} must be a number`); return x; };

// What can be kept in step. A book's own things (place, bookmarks, answers, chapter summaries) start with the book's id and go when the book goes. Kept notes stay.
// The server adds one kind itself: `file` says that a book's file has arrived.
// `meta` is one fact a person added about a book (its state, its own title, a shelf), so that two devices never write over each other's different facts.
// Kinds that came later are named in /api/me: an app holds these changes back from a server that would refuse them.
const NEWER = ['meta'];
const B = '[0-9a-f]{16}', KIND = {book: `^${B}$`, pos: `^${B}$`, mark: `^${B}/\\d{1,6}\\.\\d{1,9}$`, sum: `^${B}/\\d{1,6}$`, ans: `^${B}/[\\w./-]{1,120}$`, kept: '^[\\w-]{8,64}$', set: '^[a-zA-Z]{1,20}$', meta: `^${B}/(state|title|author|cover|in\\.${B})$`}; for (const k in KIND) KIND[k] = new RegExp(KIND[k]);
const OWN = new Set(['pos', 'mark', 'sum', 'ans', 'file', 'meta']), BIG = {book: 1.5 * MB}, MOST = 3e5, ROW = 200; // What a row takes besides what is in it. A mark for something deleted is a row too.
const bad = (code, status = 400, more) => Object.assign(new Error(code), {code, status, more});

export function accounts({env, app: APP, head, cors}) {
  const DATA = env.DATA || './data', BOOKS = path.join(DATA, 'books'), URL_ = (env.PUBLIC_URL || `http://localhost:${env.PORT || 8080}`).replace(/\/+$/, ''), OWNERS = new Set(list(env.OWNERS)), OPEN = env.SIGNUPS === 'open', INVITED = env.SIGNUPS === 'invited', PW = env.PASSWORD || '', ROOM = whole(env.USER_STORAGE_MB, 500, 'USER_STORAGE_MB') * MB;
  if (env.SIGNUPS && !/^(off|open|invited)$/.test(env.SIGNUPS)) throw new Error('SIGNUPS must be off, open or invited'); if (PW && PW.length < 10) throw new Error('PASSWORD is too short. Use 10 characters or more.');
  if (!env.GOOGLE_CLIENT_ID !== !env.GOOGLE_CLIENT_SECRET) throw new Error('Google sign-in needs both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET');
  // The tests have their own small Google. It is only ever this same machine, and never in production, whatever the settings say.
  const FAKE = env.TEST_GOOGLE || ''; if (FAKE && (env.NODE_ENV === 'production' || !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(FAKE))) throw new Error('TEST_GOOGLE is only for tests on this machine');
  const G = env.GOOGLE_CLIENT_ID ? {id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET, iss: FAKE || GOOGLE, ask: FAKE ? FAKE + '/auth' : GOOGLE + '/o/oauth2/v2/auth', token: FAKE ? FAKE + '/token' : 'https://oauth2.googleapis.com/token'} : null;
  if (G && !OWNERS.size && !OPEN) console.log('Google sign-in is on, but OWNERS is empty and SIGNUPS is off, so nobody can use it');

  fs.mkdirSync(BOOKS, {recursive: true}); const db = new DatabaseSync(path.join(DATA, 'gloss.db'), {timeout: 8000});
  for (let i = 0; ; i++) try { db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL'); break; } catch (e) { if (i > 40) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100); }
  const qs = new Map(), q = s => { let x = qs.get(s); if (!x) qs.set(s, x = db.prepare(s)); return x; }, tx = f => { db.exec('BEGIN IMMEDIATE'); try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };
  tx(() => { db.exec(`CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, sub TEXT UNIQUE, email TEXT, name TEXT, rev INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user TEXT NOT NULL, proof TEXT NOT NULL, email TEXT, name TEXT, made INTEGER NOT NULL, seen INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS flows(hash TEXT PRIMARY KEY, cookie TEXT NOT NULL, verifier TEXT NOT NULL, nonce TEXT NOT NULL, app TEXT, made INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS codes(hash TEXT PRIMARY KEY, app TEXT NOT NULL, who TEXT NOT NULL, made INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS items(user TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, rev INTEGER NOT NULL, t INTEGER NOT NULL, v TEXT, PRIMARY KEY(user, kind, id)); CREATE UNIQUE INDEX IF NOT EXISTS items_rev ON items(user, rev);
    CREATE TABLE IF NOT EXISTS files(user TEXT NOT NULL, id TEXT NOT NULL, sha TEXT NOT NULL, size INTEGER NOT NULL, made INTEGER NOT NULL, PRIMARY KEY(user, id));
    CREATE TABLE IF NOT EXISTS parts(user TEXT NOT NULL, id TEXT NOT NULL, sha TEXT NOT NULL, size INTEGER NOT NULL, made INTEGER NOT NULL, PRIMARY KEY(user, id, sha));
    CREATE TABLE IF NOT EXISTS devices(user TEXT NOT NULL, dev TEXT NOT NULL, n INTEGER NOT NULL, tick TEXT NOT NULL, seen INTEGER NOT NULL, PRIMARY KEY(user, dev));
    CREATE TABLE IF NOT EXISTS uses(day TEXT NOT NULL, who TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(day, who))`);
    for (const k of ['instance', 'salt']) q('INSERT OR IGNORE INTO meta VALUES(?, ?)').run(k, secret());
    // Before accounts, today's count was in a small file.
    try { const u = JSON.parse(fs.readFileSync(path.join(DATA, 'use.json'))); if (/^\d{4}-\d\d-\d\d$/.test(u.day)) q('INSERT OR IGNORE INTO uses VALUES(?, \'\', ?)').run(u.day, u.n | 0); } catch {} });
  const meta = k => q('SELECT v FROM meta WHERE k = ?').get(k).v, INSTANCE = meta('instance'), pwProof = PW && 'password:' + crypto.scryptSync(PW, meta('salt'), 24).toString('hex');

  // ---------- who is asking ----------
  const SECURE = !URL_.startsWith('http:'), secure = req => SECURE || req.headers['x-forwarded-proto'] === 'https', NAME = req => secure(req) ? '__Host-gloss' : 'gloss';
  const cookie = (req, n, v, age) => `${n}=${v}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Lax${secure(req) ? '; Secure' : ''}`, cookies = req => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).map(x => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)]));
  // A cookie travels by itself, so anything that changes something must also come from our own page.
  const ours = req => { const o = req.headers.origin; if (!req.headers['x-gloss']) return false; if (!o) return !req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin'; try { return o === URL_ || new URL(o).host === req.headers.host; } catch { return false; } };
  function who(req) {
    const h = req.headers.authorization, b = h?.startsWith('Bearer ') && h.slice(7); let t = b; if (!t) { if (req.headers.origin === APP || !/^(GET|HEAD)$/.test(req.method) && !ours(req)) return null; t = cookies(req)[NAME(req)]; } if (!t || t.length > 200) return null;
    const hash = sha(t), s = q('SELECT * FROM sessions WHERE hash = ?').get(hash), now = Date.now(); if (!s || now - s.seen > IDLE) return null; const owner = s.user === 'owner';
    // Taking an email out of OWNERS, or changing the password, ends the sessions that came in with it.
    if (owner && s.proof !== pwProof && !(s.proof === 'google' && OWNERS.has(s.email))) { q('DELETE FROM sessions WHERE hash = ?').run(hash); return null; }
    if (now - s.seen > DAY / 2) q('UPDATE sessions SET seen = ? WHERE hash = ?').run(now, hash); return {id: s.user, owner, email: s.email, name: s.name, hash, token: b ? null : t};
  }
  function session(w) { const t = secret(), now = Date.now(); q('INSERT INTO sessions VALUES(?, ?, ?, ?, ?, ?, ?)').run(sha(t), w.user, w.proof, w.email || null, w.name || null, now, now); return t; }
  const stored = u => q(`SELECT (SELECT coalesce(sum(size), 0) FROM files WHERE user = ?1) + (SELECT coalesce(sum(octet_length(v)), 0) + count(*) * ${ROW} FROM items WHERE user = ?1) n`).get(u).n, pending = (u, id, s) => q('SELECT coalesce(sum(size), 0) n FROM parts WHERE user = ? AND NOT (id = ? AND sha = ?)').get(u, id, s).n;
  const account = id => INSTANCE.slice(0, 16) + '.' + id;
  const me = u => ({gloss: 1, kinds: NEWER, methods: {google: !!G, password: !!PW}, signups: OPEN, ...(INVITED ? {invited: true} : {}), user: u && {together: 1, acct: account(u.id), name: u.name || '', email: u.email || '', owner: u.owner, ai: u.owner, ...(u.owner && {answers: provider(u)}), stored: stored(u.id), ...(u.owner ? {} : {room: ROOM})}});

  // ---------- signing in ----------
  function person({email, name, sub, invite}) {
    if (OWNERS.has(email)) { q('INSERT OR IGNORE INTO users(id, made) VALUES(\'owner\', ?)').run(Date.now()); return {user: 'owner', proof: 'google', email, name}; }
    const u = q('SELECT id FROM users WHERE sub = ?').get(sub); // A new person needs open sign-ups, or an invite that still works.
    const welcome = !u && !OPEN && INVITED ? tog.welcome(invite) : null; if (!u && !OPEN && !welcome) return null; const id = u?.id || crypto.randomUUID(); q('INSERT INTO users(id, sub, email, name, made) VALUES(?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET email = excluded.email, name = excluded.name').run(id, sub, email, name, Date.now()); welcome?.(id); return {user: id, proof: 'google', email, name};
  }
  const go = (res, to, set) => { res.writeHead(302, {...head, location: to, 'cache-control': 'no-store', ...(set ? {'set-cookie': set} : {})}); res.end(); }, back = (res, app, how, set) => go(res, app ? 'gloss://signed-in?' + how : '/?' + how.replace(/^error=/, 'signin='), set);
  function toGoogle(req, res, u) {
    if (!G) throw bad('google', 404); const app = u.searchParams.get('app') === '1' ? u.searchParams.get('c') || '' : null; if (app !== null && !/^[\w-]{43}$/.test(app)) throw bad('app');
    const state = secret(), verifier = secret(), nonce = secret(), c = secret(); q('INSERT INTO flows VALUES(?, ?, ?, ?, ?, ?)').run(sha(state), sha(c), verifier, nonce, app, Date.now()); if (INVITED) tog.startFlow(sha(state), u.searchParams.get('invite'));
    go(res, `${G.ask}?${new URLSearchParams({client_id: G.id, redirect_uri: URL_ + '/auth/google/callback', response_type: 'code', scope: 'openid email profile', state, nonce, code_challenge: s256(verifier), code_challenge_method: 'S256', prompt: 'select_account'})}`, cookie(req, 'gloss_flow', c, 600));
  }
  async function fromGoogle(req, res, u) {
    if (!G) throw bad('google', 404); const p = u.searchParams, c = cookies(req).gloss_flow, f = q('DELETE FROM flows WHERE hash = ? RETURNING *').get(sha(p.get('state') || '')), invite = tog.takeFlow(sha(p.get('state') || '')), app = f?.app, off = cookie(req, 'gloss_flow', '', 0);
    // The answer must belong to a sign-in that this same browser started a moment ago, and it counts once.
    if (!f || !c || !same(sha(c), f.cookie) || Date.now() - f.made > 10 * MIN) return back(res, app, 'error=expired', off); if (p.get('error') || !p.get('code')) return back(res, app, p.get('error') === 'access_denied' ? 'error=cancelled' : 'error=failed', off);
    let id; try { const r = await fetch(G.token, {method: 'POST', signal: AbortSignal.timeout(10000), body: new URLSearchParams({grant_type: 'authorization_code', code: p.get('code'), client_id: G.id, client_secret: G.secret, redirect_uri: URL_ + '/auth/google/callback', code_verifier: f.verifier})}); if (!r.ok) throw new Error('token ' + r.status); id = JSON.parse(Buffer.from((await r.json()).id_token.split('.')[1], 'base64url')); } catch (e) { console.log('sign-in failed', e.message); return back(res, app, 'error=failed', off); }
    // The token came straight from Google over a private line, so the line vouches for it. What it says is still checked.
    if (![G.iss, G.iss.replace('https://', '')].includes(id.iss) || id.aud !== G.id || !(id.exp * 1000 > Date.now() - MIN) || id.nonce !== f.nonce || !id.sub) return back(res, app, 'error=failed', off); if (id.email_verified !== true || !id.email) return back(res, app, 'error=unverified', off);
    const w = tx(() => person({email: String(id.email).toLowerCase(), name: String(id.name || '').slice(0, 100), sub: String(id.sub), invite})); if (!w) return back(res, app, 'error=closed', off);
    if (app) { const code = secret(); q('INSERT INTO codes VALUES(?, ?, ?, ?)').run(sha(code), app, JSON.stringify(w), Date.now()); back(res, app, 'code=' + code, off); }
    else back(res, app, 'signedin=1', [off, cookie(req, NAME(req), session(w), 34560000)]);
    // After the answer is on its way, so a slow picture never holds up a sign-in.
    tog.picture(w.user, id.picture).catch(e => console.log('picture', e.name));
  }
  // The app trades its code here. Without the verifier that only the app holds, the code is worth nothing, and one try uses it up.
  function forApp(p) { const c = q('DELETE FROM codes WHERE hash = ? RETURNING *').get(sha(String(p.code || ''))); if (!c || Date.now() - c.made > 2 * MIN || !same(s256(String(p.verifier || '')), c.app)) throw bad('expired', 401); const w = JSON.parse(c.who); return tx(() => { if (!exists(w.user)) throw bad('expired', 401); return session(w); }); }
  const tries = new Map(); let all = 0; setInterval(() => { tries.clear(); all = 0; }, 10 * MIN).unref();
  function password(p, ip) { if (!PW) throw bad('password', 404); if ((tries.get(ip) || 0) >= (all < 200 ? 10 : 1)) throw bad('slow', 429); if (!same(String(p.password || ''), PW)) { tries.set(ip, (tries.get(ip) || 0) + 1); all++; throw bad('password', 401); } q('INSERT OR IGNORE INTO users(id, made) VALUES(\'owner\', ?)').run(Date.now()); return session({user: 'owner', proof: pwProof}); }

  // ---------- deleting an account ----------
  // One library is shared by every owner sign-in and the server password, so no sign-in can erase it. Whoever runs the server can: see the README.
  const exists = u => !!q('SELECT 1 FROM users WHERE id = ?').get(u);
  // Everything that carries the account's id goes, whatever its kind, in one step. The files on disk go after it.
  function erase(u) {
    const files = tx(() => {
      const list = q("SELECT id FROM files WHERE user = ?1 UNION SELECT id FROM parts WHERE user = ?1 UNION SELECT id FROM items WHERE user = ?1 AND kind = 'book'").all(u).map(r => disk(u, r.id));
      list.push(...q('SELECT id, sha FROM parts WHERE user = ?').all(u).map(p => disk(u, p.id, p.sha)));
      tog.erase(u);
      for (const t of ['items', 'files', 'parts', 'devices', 'sessions']) q(`DELETE FROM ${t} WHERE user = ?`).run(u);
      q("DELETE FROM codes WHERE json_extract(who, '$.user') = ?").run(u); q('DELETE FROM uses WHERE who = ?').run(u); q('DELETE FROM users WHERE id = ?').run(u);
      return list;
    });
    // The account is gone by now. A file that will not go has no owner, and tidy removes it later.
    for (const f of files) try { fs.rmSync(f, {force: true}); } catch (e) { console.log('delete', e.code); }
  }

  // ---------- keeping devices the same ----------
  const item = (u, k, id) => q('SELECT rev, t, v FROM items WHERE user = ? AND kind = ? AND id = ?').get(u, k, id), show = (k, id, x) => ({k, id, rev: x.rev, t: x.t, v: x.v === null ? null : JSON.parse(x.v)});
  const write = (u, k, id, t, v) => { const {rev} = q('UPDATE users SET rev = rev + 1 WHERE id = ? RETURNING rev').get(u); q('INSERT INTO items VALUES(?, ?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET rev = excluded.rev, t = excluded.t, v = excluded.v').run(u, k, id, rev, t, v); return rev; };
  const disk = (u, id, part) => path.join(BOOKS, sha(JSON.stringify([u, id, part || ''])) + (part ? '.part' : '')), gone = l => l.forEach(f => fs.rm(f, {force: true}, () => {}));
  function change(u, c, now, left, trash) {
    const {k, id} = c || {}; if (!Object.hasOwn(KIND, k) || typeof id !== 'string' || !KIND[k].test(id)) return {bad: 1}; let v = null; if (c.v != null) { if (typeof c.v !== 'object') return {bad: 1}; v = JSON.stringify(c.v); if (v.length > (BIG[k] || MOST)) return {bad: 1}; }
    const old = item(u, k, id), del = v === null, saw = !!old && c.base === old.rev; let t = Math.min(Math.max(0, Math.round(+c.t) || 0), now);
    if (OWN.has(k) && item(u, 'book', id.slice(0, 16))?.v === null) return {gone: 1};
    if (!old) { if (del) return {rev: 0}; }
    // Someone who had seen the last change always counts. Otherwise the newest one does, and a deletion only gives way to a book that is added again (1) or that comes from a device new to this account (2).
    // A fact about a book is taken back and given again as often as the person likes, so there the newest one counts, deletion or not.
    else if (old.v === null ? del || !(saw || c.add === 2 || (c.add === 1 || k === 'meta') && t > old.t) : !del && k === 'book' || !(saw || t > old.t)) return {lost: show(k, id, old)};
    const more = (v ? Buffer.byteLength(v) : 0) - (old?.v ? Buffer.byteLength(old.v) : 0) + (old ? 0 : ROW); if (!del && more > 0 && more > left.n) return {full: 1}; left.n -= more; if (saw) t = Math.max(t, old.t + 1);
    // A server from before `meta` leaves those rows behind when it removes a book. A book that is added again starts clean.
    if (k === 'book' && !del && old?.v === null) q('DELETE FROM items WHERE user = ? AND kind = \'meta\' AND id >= ? AND id < ?').run(u, id + '/', id + '0');
    if (del && k === 'book') { for (const o of OWN) q('DELETE FROM items WHERE user = ? AND kind = ? AND (id = ? OR id >= ? AND id < ?)').run(u, o, id, id + '/', id + '0'); trash.push(disk(u, id), ...q('DELETE FROM parts WHERE user = ? AND id = ? RETURNING sha').all(u, id).map(p => disk(u, id, p.sha))); q('DELETE FROM files WHERE user = ? AND id = ?').run(u, id); }
    return {rev: write(u, k, id, t, v)};
  }
  // Each device brings back the ticket from its last visit. A ticket that is newer than what is written here means that this server came back from an older copy, whatever has happened since. A device then sends everything it has.
  function visit(u, dev, had, since, moved) {
    const row = q('SELECT n, tick FROM devices WHERE user = ? AND dev = ?').get(u, dev), n = parseInt(had, 10) || 0; if (since > q('SELECT rev FROM users WHERE id = ?').get(u).rev || n > (row?.n || 0) || n && n === row.n && had !== row.tick) return {restored: true}; if (row && !moved) return {tick: row.tick};
    const next = (row?.n || 0) + 1, tick = next + '.' + crypto.randomBytes(6).toString('hex'); q('INSERT INTO devices VALUES(?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET n = excluded.n, tick = excluded.tick, seen = excluded.seen').run(u, dev, next, tick, Date.now()); if (!row) q('DELETE FROM devices WHERE user = ? AND dev NOT IN (SELECT dev FROM devices WHERE user = ? ORDER BY seen DESC LIMIT 200)').run(u, u); return {tick};
  }
  function sync(u, p) {
    const cs = p.changes || [], since = +p.since || 0, now = Date.now(), trash = [], off = Number.isFinite(p.now) ? now - p.now : 0;
    // `off` is how far the device's clock is from ours.
    if (!Array.isArray(cs) || cs.length > 500) throw bad('changes'); const rev = () => q('SELECT rev FROM users WHERE id = ?').get(u.id).rev, v = typeof p.dev === 'string' && /^[\w-]{8,64}$/.test(p.dev) ? tx(() => visit(u.id, p.dev, p.tick, since, cs.length || rev() > since)) : since > rev() ? {restored: true} : {}; if (v.restored) return {now, done: [], items: [], more: false, rev: rev(), restored: true};
    const done = cs.length ? tx(() => { const left = {n: u.owner ? Infinity : ROOM - stored(u.id)}; return cs.map(c => ({k: c?.k, id: c?.id, ...change(u.id, c && typeof c === 'object' ? {...c, t: +c.t + off} : null, now, left, trash)})); }) : []; gone(trash);
    const own = new Set(done.map(d => d.rev)), items = []; let size = 0, more = false; // What this device just sent comes back as a number only.
    for (const r of q('SELECT kind, id, rev, t, v FROM items WHERE user = ? AND rev > ? ORDER BY rev').iterate(u.id, since)) { if (items.length >= 1000 || size > 2 * MB) { more = true; break; } if (own.has(r.rev)) { items.push({k: r.kind, id: r.id, rev: r.rev}); continue; } size += r.v?.length || 0; items.push(show(r.kind, r.id, r)); }
    return {now, done, items, more, rev: rev(), tick: v.tick};
  }

  // ---------- book files ----------
  const setFile = (u, id, f) => write(u, 'file', id, Date.now(), f && JSON.stringify(f)), sizeOf = f => { try { return fs.statSync(f).size; } catch { return 0; } };
  function begin(u, id, p) {
    if (!item(u.id, 'book', id)?.v) throw bad('gone', 404); if (q('SELECT 1 FROM files WHERE user = ? AND id = ?').get(u.id, id)) return {have: true}; if (!/^[0-9a-f]{64}$/.test(p.sha) || !Number.isInteger(p.size) || p.size < 1 || p.size > 2048 * MB) throw bad('size');
    tx(() => { if (!u.owner && stored(u.id) + pending(u.id, id, p.sha) + p.size > ROOM) throw bad('storage', 413); q('INSERT OR IGNORE INTO parts VALUES(?, ?, ?, ?, ?)').run(u.id, id, p.sha, p.size, Date.now()); }); const f = disk(u.id, id, p.sha); if (sizeOf(f) > p.size) fs.rmSync(f, {force: true}); return {at: sizeOf(f), step: STEP};
  }
  async function piece(u, id, s, at, b) {
    const p = q('SELECT size FROM parts WHERE user = ? AND id = ? AND sha = ?').get(u.id, id, s); if (!p) throw bad('start', 409); const f = disk(u.id, id, s), have = sizeOf(f); if (at !== have) throw bad('at', 409, {at: have}); if (!b.length && have < p.size || at + b.length > p.size) throw bad('size');
    const h = await fs.promises.open(f, fs.constants.O_RDWR | fs.constants.O_CREAT, 0o600); try { await h.write(b, 0, b.length, at); await h.datasync(); } finally { await h.close(); }
    if (!exists(u.id)) { fs.rmSync(f, {force: true}); throw bad('out', 401); } // Deleted while this piece was written.
    if (at + b.length < p.size) return {at: at + b.length};
    const x = crypto.createHash('sha256'); await pipeline(fs.createReadStream(f), x); if (x.digest('hex') !== s) { gone([f]); throw bad('damaged', 422); }
    const rev = tx(() => { if (!item(u.id, 'book', id)?.v) return 0; fs.renameSync(f, disk(u.id, id)); q('INSERT INTO files VALUES(?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET sha = excluded.sha, size = excluded.size').run(u.id, id, s, p.size, Date.now()); trashParts(u.id, id); return setFile(u.id, id, {sha: s, size: p.size}); }); if (!rev) { gone([f]); throw bad('gone', 404); } return {have: true, rev};
  }
  const trashParts = (u, id) => gone(q('DELETE FROM parts WHERE user = ? AND id = ? RETURNING sha').all(u, id).map(p => disk(u, id, p.sha)));
  async function give(req, res, u, id) {
    const r = q('SELECT sha, size FROM files WHERE user = ? AND id = ?').get(u.id, id); if (!r) throw bad('none', 404); let h; try { h = await fs.promises.open(disk(u.id, id)); } catch (e) { if (e.code !== 'ENOENT') throw e; /* The file is lost, so a device that still has the book sends it again. */ tx(() => { q('DELETE FROM files WHERE user = ? AND id = ?').run(u.id, id); setFile(u.id, id, null); }); throw bad('none', 404); }
    res.writeHead(200, {...head, ...cors(req), 'content-type': 'application/octet-stream', 'content-length': r.size, 'cache-control': 'private, no-store'}); await pipeline(h.createReadStream(), res).catch(() => {});
  }

  function tidy() {
    const now = Date.now(); q('DELETE FROM flows WHERE made < ?').run(now - 10 * MIN); q('DELETE FROM codes WHERE made < ?').run(now - 2 * MIN); q('DELETE FROM sessions WHERE seen < ?').run(now - IDLE); q('DELETE FROM uses WHERE day < ?').run(new Date(now - 40 * DAY).toISOString().slice(0, 10)); q('DELETE FROM parts WHERE made < ?').run(now - 3 * DAY);
    const keep = new Set([...q('SELECT user, id FROM files').all().map(f => disk(f.user, f.id)), ...q('SELECT user, id, sha FROM parts').all().map(p => disk(p.user, p.id, p.sha))]); for (const f of fs.readdirSync(BOOKS)) { const p = path.join(BOOKS, f); try { if (!keep.has(p) && now - fs.statSync(p).mtimeMs > DAY) fs.rmSync(p, {force: true}); } catch {} }
  }
  async function read(req, max) { let n = 0; const parts = []; for await (const c of req) { n += c.length; if (n > max) throw bad('big', 413); parts.push(c); } return Buffer.concat(parts); }
  const json = async (req, max = 1e5) => { let j; try { j = JSON.parse(await read(req, max)); } catch (e) { throw e.status ? e : bad('json'); } if (!j || typeof j !== 'object') throw bad('json'); return j; };
  const tog = together({db, q, tx, env, head, cors, exists, read, json, give, signups: env.SIGNUPS || 'off', fake: FAKE});

  const clean = () => { try { tidy(); tog.tidy(); } catch (e) { console.log('tidy', e.message); } }; clean(); setInterval(clean, 60 * MIN).unref();

  // True when the address was one of ours.
  async function handle(req, res, u, ip) {
    const p = u.pathname, m = req.method, book = p.match(/^\/api\/book\/([0-9a-f]{16})$/); if (!p.startsWith('/auth/') && p !== '/api/me' && p !== '/api/sync' && p !== '/api/account/delete' && !book && !tog.owns(p)) return false;
    const say = (o, set) => { res.writeHead(200, {...head, ...cors(req), 'content-type': 'application/json', 'cache-control': 'no-store', ...(set ? {'set-cookie': set} : {})}); res.end(JSON.stringify(o)); };
    let w;
    try {
      if (m === 'OPTIONS') { const c = cors(req); res.writeHead(204, {...head, ...c, ...(c.vary ? {'access-control-allow-methods': 'GET, POST, PUT', 'access-control-allow-headers': 'content-type, authorization, x-gloss', 'access-control-max-age': '86400'} : {})}); res.end(); return true; }
      if (p === '/auth/google' && m === 'GET') return toGoogle(req, res, u), true; if (p === '/auth/google/callback' && m === 'GET') return await fromGoogle(req, res, u), true;
      if (p === '/api/me' && m === 'GET') { const w = who(req); say(me(w), w?.token ? cookie(req, NAME(req), w.token, 34560000) : null); return true; }
      if (p === '/auth/password' || p === '/auth/app') { if (m !== 'POST') throw bad('method', 405); const native = req.headers.origin === APP; if (!native && !ours(req)) throw bad('origin', 403); if (p === '/auth/app' && !native) throw bad('origin', 403); const j = await json(req), t = p === '/auth/app' ? forApp(j) : password(j, ip); native ? say({token: t}) : say({ok: true}, cookie(req, NAME(req), t, 34560000)); return true; }
      if (p.startsWith('/api/invite/')) { say(tog.preview(req, p)); return true; }
      w = who(req);
      if (p === '/auth/out' && m === 'POST') { if (w) q('DELETE FROM sessions WHERE hash = ?').run(w.hash); say({ok: true}, req.headers.origin === APP || !ours(req) ? null : cookie(req, NAME(req), '', 0)); return true; }
      if (p.startsWith('/auth/')) throw bad('none', 404); if (!w) throw bad('out', 401);
      if (p === '/api/account/delete') {
        const native = req.headers.origin === APP; if (m !== 'POST') throw bad('method', 405); if (!native && !ours(req)) throw bad('origin', 403); if (w.owner) throw bad('shared', 403);
        if ((await json(req)).confirm !== account(w.id)) throw bad('confirm'); erase(w.id); say({ok: true}, native ? null : cookie(req, NAME(req), '', 0)); return true;
      }
      if (tog.owns(p)) { await tog.handle(req, res, p, w, say); return true; }
      if (p === '/api/sync') { if (m !== 'POST') throw bad('method', 405); say(sync(w, await json(req, 8 * MB))); return true; }
      if (m === 'GET') await give(req, res, w, book[1]); else if (m === 'POST') say(begin(w, book[1], await json(req))); else if (m === 'PUT') say(await piece(w, book[1], u.searchParams.get('sha') || '', +u.searchParams.get('at'), await read(req, STEP))); else throw bad('method', 405);
    } catch (e) {
      // Whatever a request was doing when its account was deleted, the answer is that it is signed out.
      if (w && !exists(w.id)) e = bad('out', 401);
      const full = e.code === 'ENOSPC' || /database or disk is full/.test(e.message); if (!e.status && !full) console.log('error', p, e.message); if (res.headersSent) { res.destroy(); return true; } req.resume(); if (p.startsWith('/auth/google')) go(res, '/?signin=failed'); else { res.writeHead(full ? 507 : e.status || 500, {...head, ...cors(req), 'content-type': 'application/json', 'cache-control': 'no-store'}); res.end(JSON.stringify({error: full ? 'space' : e.status ? e.code : 'failed', ...e.more})); } }
    return true;
  }
  return {handle, who, close: () => db.close(), on: !!(G || PW)};
}
