// Reading together: profiles, friends, shared books, comments. The rules are in docs/TOGETHER.md.
// It lives in the accounts' database and only adds tables of its own, so a server from before it can share the file during a deploy.
import crypto from 'node:crypto';

const MIN = 6e4, DAY = 864e5, WEEK = 7 * DAY;
const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', GID = new RegExp(`^GL-[${LETTERS}]{4}-[${LETTERS}]{4}$`);
const HANDLE = /^[a-z0-9][a-z0-9_.]{2,19}$/, RESERVED = new Set(['gloss', 'admin', 'support', 'help', 'owner', 'system', 'root', 'me', 'everyone']);
const BOOK = /^[0-9a-f]{16}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMOJI = ['❤️', '😂', '😮', '🤔', '👏', '💯'];
const MOST = {friends: 200, asks: 50, circles: 100, members: 12, notes: 5000, rows: 10000, mine: 20000, invites: 20, uses: 10, events: 200, reports: 200, bytes: 20e6};
const PAGE = {notes: 1000, bytes: 2e6}; // One answer carries no more than this; the next one goes on from there.
const PIC = 300 * 1024, DOWNLOAD = 1048576;
const OPS = 300, LOOKUPS = 20; // Per account and minute. Lookups are the ones that could be used to guess.

const sha = s => crypto.createHash('sha256').update(s).digest('hex');
// A refusal of one thing. It becomes {error: code} for that op.
const no = (code, status = 400) => Object.assign(new Error(code), {code, status});

// ---------- checking what came in ----------
// Control characters and direction overrides can make text look like something else. Line breaks stay where they make sense.
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
function text(v, max, code, {min = 0, lines = false} = {}) {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string' || v.length > max * 2) throw no(code);
  let s = v.replace(/\r\n?/g, '\n').replace(CONTROL, '').toWellFormed();
  if (!lines) s = s.replace(/[\n\t]+/g, ' ');
  s = s.trim();
  if (s.length < min || s.length > max) throw no(code);
  return s;
}
const int = (v, max, code) => { if (!Number.isInteger(v) || v < 0 || v > max) throw no(code); return v; };
const flag = (v, code) => { if (typeof v !== 'boolean') throw no(code); return v; };
const match = (v, re, code) => { if (typeof v !== 'string' || !re.test(v)) throw no(code); return v; };

const isJpeg = b => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const isPng = b => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));

export function together({db, q, tx, env, head, cors, exists, read, json, give, signups, fake}) {
  tx(() => db.exec(`
    CREATE TABLE IF NOT EXISTS tog_profiles(user TEXT PRIMARY KEY, gid TEXT NOT NULL UNIQUE, handle TEXT NOT NULL UNIQUE, name TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '', tint INTEGER NOT NULL, show INTEGER NOT NULL DEFAULT 1, picfrom TEXT, seen INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS tog_pics(user TEXT NOT NULL, kind TEXT NOT NULL, v TEXT NOT NULL, data BLOB NOT NULL, PRIMARY KEY(user, kind));
    CREATE TABLE IF NOT EXISTS tog_friends(a TEXT NOT NULL, b TEXT NOT NULL, made INTEGER NOT NULL, PRIMARY KEY(a, b));
    CREATE TABLE IF NOT EXISTS tog_asks(a TEXT NOT NULL, b TEXT NOT NULL, made INTEGER NOT NULL, PRIMARY KEY(a, b));
    CREATE TABLE IF NOT EXISTS tog_blocks(a TEXT NOT NULL, b TEXT NOT NULL, made INTEGER NOT NULL, PRIMARY KEY(a, b));
    CREATE TABLE IF NOT EXISTS tog_circles(id TEXT PRIMARY KEY, owner TEXT NOT NULL, book TEXT NOT NULL, t TEXT NOT NULL, a TEXT NOT NULL, d TEXT NOT NULL, lang TEXT NOT NULL, file INTEGER NOT NULL, made INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS tog_members(c TEXT NOT NULL, user TEXT NOT NULL, state TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, quiet INTEGER NOT NULL DEFAULT 0, s INTEGER, o INTEGER, f REAL, at INTEGER, done INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL, PRIMARY KEY(c, user));
    CREATE INDEX IF NOT EXISTS tog_members_user ON tog_members(user);
    CREATE TABLE IF NOT EXISTS tog_notes(id TEXT PRIMARY KEY, c TEXT NOT NULL, user TEXT NOT NULL, y TEXT NOT NULL, s INTEGER NOT NULL, a INTEGER NOT NULL, z INTEGER NOT NULL, text TEXT NOT NULL, pre TEXT NOT NULL, post TEXT NOT NULL, txt TEXT NOT NULL, up TEXT, at INTEGER NOT NULL, ed INTEGER, gone INTEGER NOT NULL DEFAULT 0, rev INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS tog_notes_rev ON tog_notes(c, rev);
    CREATE INDEX IF NOT EXISTS tog_notes_user ON tog_notes(user);
    CREATE TABLE IF NOT EXISTS tog_reacts(note TEXT NOT NULL, user TEXT NOT NULL, e TEXT NOT NULL, PRIMARY KEY(note, user, e));
    CREATE TABLE IF NOT EXISTS tog_rev(k INTEGER PRIMARY KEY, n INTEGER NOT NULL);
    INSERT OR IGNORE INTO tog_rev VALUES(1, 0);
    CREATE TABLE IF NOT EXISTS tog_events(n INTEGER PRIMARY KEY AUTOINCREMENT, user TEXT NOT NULL, at INTEGER NOT NULL, y TEXT NOT NULL, by TEXT NOT NULL, c TEXT, note TEXT);
    CREATE INDEX IF NOT EXISTS tog_events_user ON tog_events(user, n);
    CREATE TABLE IF NOT EXISTS tog_invites(hash TEXT PRIMARY KEY, user TEXT NOT NULL, c TEXT, made INTEGER NOT NULL, uses INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS tog_uses(hash TEXT NOT NULL, user TEXT NOT NULL, joined INTEGER NOT NULL, PRIMARY KEY(hash, user));
    CREATE TABLE IF NOT EXISTS tog_flows(flow TEXT PRIMARY KEY, invite TEXT NOT NULL, made INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY AUTOINCREMENT, made INTEGER NOT NULL, by TEXT NOT NULL, person TEXT, note TEXT, c TEXT, why TEXT NOT NULL)`));

  // ---------- people ----------
  const profile = u => q('SELECT * FROM tog_profiles WHERE user = ?').get(u);
  const byGid = id => (typeof id === 'string' && q('SELECT * FROM tog_profiles WHERE gid = ?').get(id)) || null;
  const isFriend = (a, b) => !!q('SELECT 1 FROM tog_friends WHERE a = ? AND b = ?').get(a, b);
  const asked = (a, b) => !!q('SELECT 1 FROM tog_asks WHERE a = ? AND b = ?').get(a, b);
  const blockedBy = (a, b) => !!q('SELECT 1 FROM tog_blocks WHERE a = ? AND b = ?').get(a, b);
  // A block hides each from the other, whoever made it.
  const apart = (a, b) => blockedBy(a, b) || blockedBy(b, a);

  const handleFree = (handle, u) => !q('SELECT 1 FROM tog_profiles WHERE handle = ? AND user != ?').get(handle, u);
  const allowed = handle => HANDLE.test(handle) && !RESERVED.has(handle);
  function freeHandle(name) {
    let base = name.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').replace(/\s+/g, '.').replace(/[^a-z0-9_.]/g, '').replace(/^[_.]+/, '').slice(0, 14);
    if (base.length < 3) base = 'reader';
    for (let i = 0; ; i++) {
      const h = i ? base + crypto.randomInt(10, i < 20 ? 1000 : 1000000) : base;
      if (allowed(h) && handleFree(h, '')) return h;
    }
  }
  function freeGid() {
    const four = () => Array.from({length: 4}, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
    for (;;) { const id = `GL-${four()}-${four()}`; if (!byGid(id)) return id; }
  }
  // Made the first time the person uses any of this. Call inside a transaction.
  function ensure(w) {
    const old = profile(w.id), known = (w.name || '').replace(CONTROL, '').toWellFormed().replace(/\s+/g, ' ').trim().slice(0, 60).toWellFormed();
    // Someone who came in with the password first has no name until they connect Google. A name or alias they chose stays.
    if (old && known && known !== 'Reader' && old.name === 'Reader') {
      q('UPDATE tog_profiles SET name = ?, handle = ? WHERE user = ?').run(known, /^reader\d*$/.test(old.handle) ? freeHandle(known) : old.handle, w.id);
      return profile(w.id);
    }
    if (old) return old;
    const first = known || 'Reader';
    const gid = freeGid(), tint = [...gid].reduce((n, c) => n + c.charCodeAt(0), 0) % 6;
    q('INSERT INTO tog_profiles(user, gid, handle, name, tint, made) VALUES(?, ?, ?, ?, ?, ?)').run(w.id, gid, freeHandle(first), first, tint, Date.now());
    return profile(w.id);
  }

  // ---------- pictures ----------
  const picVersion = (u, kind) => q('SELECT v FROM tog_pics WHERE user = ? AND kind = ?').get(u, kind)?.v || '';
  // Until the person chooses, the Google picture is used when there is one.
  const picFrom = p => p.picfrom || (picVersion(p.user, 'google') ? 'google' : 'none');
  const picOf = p => { const from = picFrom(p); return from === 'none' ? '' : picVersion(p.user, from); };
  const savePic = (u, kind, data) => q('INSERT INTO tog_pics VALUES(?, ?, ?, ?) ON CONFLICT DO UPDATE SET v = excluded.v, data = excluded.data').run(u, kind, sha(data).slice(0, 12), data);

  // Who may see whose picture. Strangers get none.
  function mayPicture(me, other) {
    if (me === other) return true;
    if (apart(me, other)) return false;
    return isFriend(me, other) || asked(me, other) || asked(other, me) ||
      !!q('SELECT 1 FROM tog_members x JOIN tog_members y ON x.c = y.c WHERE x.user = ? AND y.user = ?').get(me, other);
  }

  const person = p => ({id: p.gid, handle: p.handle, name: p.name, bio: p.bio, tint: p.tint, pic: picOf(p)});
  const personOf = u => person(profile(u));
  const meOf = u => { const p = profile(u); return {...person(p), picFrom: picFrom(p), google: !!picVersion(u, 'google'), showPlace: !!p.show}; };

  // Google's own picture, copied here so that no other device ever asks Google for it.
  function pictureAddress(claim) {
    const u = URL.parse(String(claim || ''));
    if (!u || u.username || u.password) return null;
    const google = u.protocol === 'https:' && !u.port && u.hostname.endsWith('.googleusercontent.com');
    if (!google && !(fake && u.origin === fake)) return null;
    return u.href.replace(/=s96-c$/, '=s256-c');
  }
  async function picture(user, claim) {
    const url = pictureAddress(claim);
    if (!url) return;
    const r = await fetch(url, {redirect: 'error', signal: AbortSignal.timeout(5000)});
    if (!r.ok) { await r.body?.cancel(); return; }
    const parts = [];
    let size = 0;
    for await (const chunk of r.body) {
      size += chunk.length;
      if (size > DOWNLOAD) return;
      parts.push(chunk);
    }
    const data = Buffer.concat(parts);
    if (data.length > PIC || !isJpeg(data) && !isPng(data)) return;
    // The account may have been deleted while the picture was on its way.
    tx(() => { if (exists(user)) savePic(user, 'google', data); });
  }

  // ---------- activity ----------
  function event(user, y, by, c = null, note = null) {
    if (user === by || apart(user, by)) return;
    // The same thing done again (a reaction taken back and given again) is one line, not many.
    q('DELETE FROM tog_events WHERE user = ? AND y = ? AND by = ? AND c IS ? AND note IS ?').run(user, y, by, c, note);
    q('INSERT INTO tog_events(user, at, y, by, c, note) VALUES(?, ?, ?, ?, ?, ?)').run(user, Date.now(), y, by, c, note);
    q('DELETE FROM tog_events WHERE user = ? AND n <= (SELECT n FROM tog_events WHERE user = ? ORDER BY n DESC LIMIT 1 OFFSET ?)').run(user, user, MOST.events);
  }

  // ---------- circles ----------
  const circle = id => (typeof id === 'string' && q('SELECT * FROM tog_circles WHERE id = ?').get(id)) || null;
  const member = (c, u) => (typeof c === 'string' && q('SELECT * FROM tog_members WHERE c = ? AND user = ?').get(c, u)) || null;
  // The circle and my place in it. To anyone else a circle does not exist.
  function inside(u, c, states = ['in']) {
    const m = member(c, u);
    if (!m || !states.includes(m.state)) throw no('none', 404);
    return {m, circle: circle(c)};
  }
  function owned(u, c) {
    const x = inside(u, c);
    if (x.circle.owner !== u) throw no('owner', 403);
    return x.circle;
  }
  const others = (c, u) => q("SELECT user FROM tog_members WHERE c = ? AND state = 'in' AND user != ?").all(c, u).map(r => r.user);
  const count = (sql, ...a) => q(sql).get(...a).n;
  const circlesOf = u => count('SELECT count(*) n FROM tog_members WHERE user = ?', u);
  const membersOf = c => count('SELECT count(*) n FROM tog_members WHERE c = ?', c);

  const nextRev = () => q('UPDATE tog_rev SET n = n + 1 WHERE k = 1 RETURNING n').get().n;
  const touch = id => q('UPDATE tog_notes SET rev = ? WHERE id = ?').run(nextRev(), id);
  // A dropped note keeps its place, so that replies have something to hang from, and nothing it said.
  function dropNote(id) {
    q("UPDATE tog_notes SET gone = 1, text = '', pre = '', post = '', txt = '', rev = ? WHERE id = ?").run(nextRev(), id);
    q('DELETE FROM tog_reacts WHERE note = ?').run(id);
    q('DELETE FROM tog_events WHERE note = ?').run(id);
  }

  // Someone leaves or is removed. What they wrote stays unless they take it with them.
  function part(c, u, drop) {
    if (drop) {
      for (const n of q('SELECT id FROM tog_notes WHERE c = ? AND user = ? AND gone = 0').all(c, u)) dropNote(n.id);
      for (const r of q('SELECT DISTINCT r.note FROM tog_reacts r JOIN tog_notes n ON n.id = r.note WHERE n.c = ? AND r.user = ?').all(c, u)) {
        q('DELETE FROM tog_reacts WHERE note = ? AND user = ?').run(r.note, u);
        touch(r.note);
      }
      q('DELETE FROM tog_events WHERE c = ? AND by = ?').run(c, u);
    }
    q('DELETE FROM tog_members WHERE c = ? AND user = ?').run(c, u);
    q('DELETE FROM tog_events WHERE c = ? AND user = ?').run(c, u);
  }
  function endCircle(c) {
    q('DELETE FROM tog_reacts WHERE note IN (SELECT id FROM tog_notes WHERE c = ?)').run(c);
    q('DELETE FROM tog_uses WHERE hash IN (SELECT hash FROM tog_invites WHERE c = ?)').run(c);
    for (const t of ['tog_notes', 'tog_members', 'tog_events', 'tog_invites']) q(`DELETE FROM ${t} WHERE c = ?`).run(c);
    q('DELETE FROM tog_circles WHERE id = ?').run(c);
  }

  // Put friends into a circle of mine. All of them or none.
  function addPeople(u, c, people) {
    if (!Array.isArray(people) || people.length >= MOST.members) throw no(Array.isArray(people) ? 'full' : 'people');
    for (const id of people) {
      const p = byGid(id);
      if (!p || !isFriend(u, p.user)) throw no('friend');
      if (member(c, p.user)) continue;
      if (membersOf(c) >= MOST.members || circlesOf(p.user) >= MOST.circles) throw no('full');
      q("INSERT INTO tog_members(c, user, state, made) VALUES(?, ?, 'asked', ?)").run(c, p.user, Date.now());
      event(p.user, 'shared', u, c);
    }
  }

  // ---------- friends ----------
  const friendCount = u => count('SELECT count(*) n FROM tog_friends WHERE a = ?', u);
  function befriend(me, other) {
    if (isFriend(me, other)) return;
    if (friendCount(me) >= MOST.friends || friendCount(other) >= MOST.friends) throw no('full');
    const add = q('INSERT INTO tog_friends VALUES(?, ?, ?)');
    add.run(me, other, Date.now());
    add.run(other, me, Date.now());
    q('DELETE FROM tog_asks WHERE a = ? AND b = ? OR a = ? AND b = ?').run(me, other, other, me);
    q("DELETE FROM tog_events WHERE y = 'asked' AND (user = ? AND by = ? OR user = ? AND by = ?)").run(me, other, other, me);
    event(other, 'friend', me);
  }
  function unlink(a, b) {
    q('DELETE FROM tog_friends WHERE a = ? AND b = ? OR a = ? AND b = ?').run(a, b, b, a);
    q('DELETE FROM tog_asks WHERE a = ? AND b = ? OR a = ? AND b = ?').run(a, b, b, a);
    q("DELETE FROM tog_events WHERE y IN ('asked', 'friend') AND (user = ? AND by = ? OR user = ? AND by = ?)").run(a, b, b, a);
  }
  // In circles that both are still in, each one's notes are sent again: masked after a block, whole after it is lifted.
  function resend(a, b) {
    const both = 'SELECT x.c FROM tog_members x JOIN tog_members y ON x.c = y.c WHERE x.user = ?1 AND y.user = ?2';
    for (const n of q(`SELECT id FROM tog_notes n WHERE c IN (${both}) AND (user IN (?1, ?2) OR EXISTS(SELECT 1 FROM tog_reacts r WHERE r.note = n.id AND r.user IN (?1, ?2)))`).all(a, b)) touch(n.id);
  }

  // ---------- invites ----------
  const invite = code => {
    if (typeof code !== 'string' || !/^[\w-]{16,64}$/.test(code)) return null;
    const i = q('SELECT * FROM tog_invites WHERE hash = ?').get(sha(code));
    return i && Date.now() - i.made < WEEK && exists(i.user) ? i : null;
  };
  const useOf = (hash, u) => q('SELECT joined FROM tog_uses WHERE hash = ? AND user = ?').get(hash, u);
  // The counter only goes up, so deleting and making accounts again does not free a use.
  function use(i, u, joined) {
    if (!useOf(i.hash, u)) q('UPDATE tog_invites SET uses = uses + 1 WHERE hash = ?').run(i.hash);
    q('INSERT INTO tog_uses VALUES(?, ?, ?) ON CONFLICT DO UPDATE SET joined = max(joined, excluded.joined)').run(i.hash, u, joined);
  }

  // Signing up with an invite: the code waits beside the sign-in that is under way, never in the old flows table.
  function startFlow(flow, code) {
    if (code) q('INSERT INTO tog_flows VALUES(?, ?, ?)').run(flow, sha(code.slice(0, 64)), Date.now());
  }
  const takeFlow = flow => q('DELETE FROM tog_flows WHERE flow = ? RETURNING invite').get(flow)?.invite || null;
  // May this new person have an account? Returns what to call once it is made.
  function welcome(hash) {
    const i = hash && q('SELECT * FROM tog_invites WHERE hash = ?').get(hash);
    if (!i || Date.now() - i.made >= WEEK || i.uses >= MOST.uses || !exists(i.user)) return null;
    return u => use(i, u, 0);
  }

  function join(u, code) {
    const i = invite(code);
    if (!i) throw no('expired');
    const by = i.user, used = useOf(i.hash, u), c = i.c && circle(i.c)?.owner === by ? i.c : null;
    const answer = () => ({...(c && member(c, u) ? {c} : {}), by: personOf(by)});
    if (apart(u, by)) throw no('expired');
    if (by === u) return answer();
    // Sent again: nothing is redone, so a link never undoes an unfriending or a removal.
    if (used?.joined) { if (!isFriend(u, by)) throw no('expired'); return answer(); }
    if (!used && i.uses >= MOST.uses) throw no('full');
    befriend(by, u);
    event(by, 'friend', u);
    if (c && !member(c, u)) {
      if (membersOf(c) >= MOST.members || circlesOf(u) >= MOST.circles) throw no('full');
      q("INSERT INTO tog_members(c, user, state, made) VALUES(?, ?, 'asked', ?)").run(c, u, Date.now());
    }
    use(i, u, 1);
    return answer();
  }

  // ---------- notes ----------
  const noteRow = id => q('SELECT * FROM tog_notes WHERE id = ?').get(id);
  // A note I may act on: it is there, I am in its circle, and its writer is not hidden from me.
  function reachable(u, id) {
    const n = noteRow(match(id, UUID, 'id').toLowerCase());
    if (!n || member(n.c, u)?.state !== 'in' || apart(u, n.user)) throw no('none', 404);
    return n;
  }

  function addNote(u, op) {
    const id = match(op.id, UUID, 'id').toLowerCase(), c = op.c;
    inside(u, c);
    const old = noteRow(id);
    if (old) {
      // Sent twice is fine. An id that is someone else's is never written over.
      if (old.user !== u || old.c !== c) throw no('id', 409);
      return;
    }
    const y = op.y;
    if (!['note', 'line', 'reply'].includes(y)) throw no('y');
    let up = null, parent = null;
    if (y === 'reply') {
      parent = reachable(u, op.up);
      if (parent.c !== c || parent.y === 'reply') throw no('up');
      up = parent.id;
    }
    // A reply may come without a place of its own. It gets its root's, so that it can be sorted and held back like it.
    const from = parent && op.s === undefined && op.a === undefined && op.z === undefined ? parent : op;
    const s = int(from.s, 1e6, 's'), a = int(from.a, 1e9, 'a'), z = int(from.z, 1e9, 'z');
    if (z < a) throw no('z');
    const quote = text(op.text, 1000, 'text', {min: y === 'line' ? 1 : 0, lines: true});
    const pre = text(op.pre, 32, 'pre'), post = text(op.post, 32, 'post');
    const txt = y === 'line' ? '' : text(op.txt, 4000, 'txt', {min: 1, lines: true});
    const at = Number.isFinite(op.at) && op.at > 0 ? Math.min(Math.round(op.at), Date.now()) : Date.now();
    if (count('SELECT count(*) n FROM tog_notes WHERE c = ? AND gone = 0', c) >= MOST.notes || count('SELECT count(*) n FROM tog_notes WHERE c = ?', c) >= MOST.rows || count('SELECT count(*) n FROM tog_notes WHERE user = ?', u) >= MOST.mine) throw no('full');
    // What one person writes takes room on the server, as their books do.
    if (count('SELECT coalesce(sum(octet_length(txt) + octet_length(text)), 0) n FROM tog_notes WHERE user = ?', u) >= MOST.bytes) throw no('full');
    q('INSERT INTO tog_notes(id, c, user, y, s, a, z, text, pre, post, txt, up, at, rev) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, c, u, y, s, a, z, quote, pre, post, txt, up, at, nextRev());
    const here = others(c, u);
    if (!parent) { for (const x of here) event(x, y, u, c, id); return; }
    // A reply is news to the writer of the passage and to those who have answered there.
    const thread = new Set([parent.user, ...q('SELECT user FROM tog_notes WHERE up = ? AND gone = 0').all(up).map(r => r.user)]);
    for (const x of here) if (thread.has(x)) event(x, 'reply', u, c, id);
  }

  // ---------- the ops ----------
  const DO = {
    profile(w, op) {
      const set = {};
      if (op.name !== undefined) set.name = text(op.name, 60, 'name', {min: 1});
      if (op.handle !== undefined) {
        const h = typeof op.handle === 'string' ? op.handle.trim().replace(/^@/, '').toLowerCase() : '';
        if (!allowed(h)) throw no('handle');
        if (!handleFree(h, w.id)) throw no('taken');
        set.handle = h;
      }
      if (op.bio !== undefined) set.bio = text(op.bio, 160, 'bio');
      if (op.tint !== undefined) set.tint = int(op.tint, 5, 'tint');
      if (op.showPlace !== undefined) set.show = +flag(op.showPlace, 'showPlace');
      for (const [k, v] of Object.entries(set)) q(`UPDATE tog_profiles SET ${k} = ? WHERE user = ?`).run(v, w.id);
      return {me: meOf(w.id)};
    },
    handle(w, op) {
      const h = typeof op.handle === 'string' ? op.handle.trim().replace(/^@/, '').toLowerCase() : '';
      return {ok: allowed(h), free: allowed(h) && handleFree(h, w.id)};
    },
    pic(w, op) {
      let from = op.from;
      if (op.data !== undefined) {
        if (typeof op.data !== 'string' || op.data.length > PIC * 4 / 3 + 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(op.data)) throw no('pic');
        const data = Buffer.from(op.data, 'base64');
        if (data.length > PIC || !isJpeg(data)) throw no('pic');
        savePic(w.id, 'own', data);
        from = 'own';
      } else if (from === 'google') {
        if (!picVersion(w.id, 'google')) throw no('none', 404);
      } else if (from !== 'none') throw no('pic');
      if (from !== 'own') q("DELETE FROM tog_pics WHERE user = ? AND kind = 'own'").run(w.id);
      q('UPDATE tog_profiles SET picfrom = ? WHERE user = ?').run(from, w.id);
      return {me: meOf(w.id)};
    },

    find(w, op) {
      const s = typeof op.q === 'string' ? op.q.trim().slice(0, 40) : '';
      const p = GID.test(s.toUpperCase()) ? byGid(s.toUpperCase()) : q('SELECT * FROM tog_profiles WHERE handle = ?').get(s.replace(/^@/, '').toLowerCase());
      if (!p || apart(w.id, p.user)) throw no('nobody', 404);
      const is = p.user === w.id ? 'me' : isFriend(w.id, p.user) ? 'friend' : asked(w.id, p.user) ? 'asked' : asked(p.user, w.id) ? 'asks' : 'none';
      // A stranger gets no picture, so no version of one either.
      return {person: {...person(p), ...(mayPicture(w.id, p.user) ? {} : {pic: ''})}, is};
    },
    ask(w, op) {
      const p = byGid(op.id);
      if (!p || apart(w.id, p.user)) throw no('nobody', 404);
      if (p.user === w.id) throw no('me');
      if (isFriend(w.id, p.user)) return;
      if (asked(p.user, w.id)) return befriend(w.id, p.user);
      if (asked(w.id, p.user)) return;
      if (count('SELECT count(*) n FROM tog_asks WHERE a = ?', w.id) >= MOST.asks || friendCount(w.id) >= MOST.friends) throw no('full');
      q('INSERT INTO tog_asks VALUES(?, ?, ?)').run(w.id, p.user, Date.now());
      event(p.user, 'asked', w.id);
    },
    answer(w, op) {
      const p = byGid(op.id), yes = flag(op.yes, 'yes');
      if (!p) throw no('nobody', 404);
      if (!yes) {
        q('DELETE FROM tog_asks WHERE a = ? AND b = ?').run(p.user, w.id);
        q("DELETE FROM tog_events WHERE y = 'asked' AND user = ? AND by = ?").run(w.id, p.user);
      } else if (!isFriend(w.id, p.user)) {
        if (!asked(p.user, w.id)) throw no('none', 404);
        befriend(w.id, p.user);
      }
    },
    unfriend(w, op) {
      const p = byGid(op.id);
      if (p) unlink(w.id, p.user);
    },
    block(w, op) {
      const p = byGid(op.id);
      if (!p) throw no('nobody', 404);
      if (p.user === w.id) throw no('me');
      if (blockedBy(w.id, p.user)) return;
      if (count('SELECT count(*) n FROM tog_blocks WHERE a = ?', w.id) >= 1000) throw no('full');
      q('INSERT INTO tog_blocks VALUES(?, ?, ?)').run(w.id, p.user, Date.now());
      unlink(w.id, p.user);
      q('DELETE FROM tog_events WHERE user = ? AND by = ? OR user = ? AND by = ?').run(w.id, p.user, p.user, w.id);
      // Each leaves the other's circles. In a third person's circle both stay, and are hidden from each other.
      for (const [owner, guest] of [[w.id, p.user], [p.user, w.id]]) {
        for (const r of q('SELECT id FROM tog_circles WHERE owner = ?').all(owner)) if (member(r.id, guest)) part(r.id, guest, false);
      }
      resend(w.id, p.user);
      // What the removed one wrote in my circle is sent to me again, masked.
      for (const n of q('SELECT n.id FROM tog_notes n JOIN tog_circles c ON c.id = n.c WHERE c.owner = ?1 AND n.user = ?2 OR c.owner = ?2 AND n.user = ?1').all(w.id, p.user)) touch(n.id);
    },
    unblock(w, op) {
      const p = byGid(op.id);
      if (!p || !blockedBy(w.id, p.user)) return;
      q('DELETE FROM tog_blocks WHERE a = ? AND b = ?').run(w.id, p.user);
      resend(w.id, p.user);
      for (const n of q('SELECT n.id FROM tog_notes n JOIN tog_members m ON m.c = n.c WHERE m.user = ?1 AND n.user = ?2 OR m.user = ?2 AND n.user = ?1').all(w.id, p.user)) touch(n.id);
    },

    invite(w, op) {
      const c = op.c === undefined || op.c === null ? null : owned(w.id, op.c).id;
      q('DELETE FROM tog_invites WHERE user = ? AND made <= ?').run(w.id, Date.now() - WEEK);
      if (count('SELECT count(*) n FROM tog_invites WHERE user = ?', w.id) >= MOST.invites) throw no('full');
      const code = crypto.randomBytes(16).toString('base64url'), made = Date.now();
      q('INSERT INTO tog_invites(hash, user, c, made) VALUES(?, ?, ?, ?)').run(sha(code), w.id, c, made);
      return {code, until: made + WEEK};
    },
    uninvite(w, op) {
      const i = invite(op.code);
      if (!i || i.user !== w.id) return;
      q('DELETE FROM tog_invites WHERE hash = ?').run(i.hash);
      q('DELETE FROM tog_uses WHERE hash = ?').run(i.hash);
    },
    join(w, op) { return join(w.id, op.code); },

    share(w, op) {
      const book = match(op.book, BOOK, 'book');
      const about = [text(op.t, 400, 't', {min: 1}), text(op.a, 300, 'a'), text(op.d, 4000, 'd', {lines: true}), text(op.lang, 24, 'lang')];
      const file = +flag(op.file, 'file');
      let c = q('SELECT id FROM tog_circles WHERE owner = ? AND book = ?').get(w.id, book)?.id;
      if (c) q('UPDATE tog_circles SET file = ? WHERE id = ?').run(file, c);
      else {
        if (circlesOf(w.id) >= MOST.circles) throw no('full');
        c = crypto.randomUUID();
        q('INSERT INTO tog_circles(id, owner, book, t, a, d, lang, file, made) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)').run(c, w.id, book, ...about, file, Date.now());
        q("INSERT INTO tog_members(c, user, state, hidden, made) VALUES(?, ?, 'in', ?, ?)").run(c, w.id, +!profile(w.id).show, Date.now());
      }
      addPeople(w.id, c, op.people);
      return {c};
    },
    add(w, op) { addPeople(w.id, owned(w.id, op.c).id, op.people); },
    file(w, op) { q('UPDATE tog_circles SET file = ? WHERE id = ?').run(+flag(op.on, 'on'), owned(w.id, op.c).id); },

    accept(w, op) {
      const {m, circle: c} = inside(w.id, op.c, ['in', 'asked']);
      if (m.state === 'in') return;
      const show = op.showPlace === undefined ? !!profile(w.id).show : flag(op.showPlace, 'showPlace');
      q("UPDATE tog_members SET state = 'in', hidden = ? WHERE c = ? AND user = ?").run(+!show, c.id, w.id);
      for (const x of others(c.id, w.id)) event(x, 'joined', w.id, c.id);
    },
    decline(w, op) {
      if (member(op.c, w.id)?.state === 'asked') part(op.c, w.id, false);
    },
    leave(w, op) {
      if (op.notes !== undefined && !['keep', 'drop'].includes(op.notes)) throw no('notes');
      const c = circle(op.c);
      if (!c) return;
      // The owner ends a circle with `stop`, so that nobody ends it for everyone by mistake.
      if (c.owner === w.id) throw no('owner', 403);
      part(c.id, w.id, op.notes === 'drop');
    },
    remove(w, op) {
      const c = owned(w.id, op.c).id, p = byGid(op.id);
      if (!p || p.user === w.id || !member(c, p.user)) return;
      part(c, p.user, false);
      // A link to this book that still works must not let them back in.
      q('INSERT INTO tog_uses SELECT hash, ?, 1 FROM tog_invites WHERE c = ? ON CONFLICT DO UPDATE SET joined = 1').run(p.user, c);
    },
    stop(w, op) {
      if (!circle(op.c)) return;
      endCircle(owned(w.id, op.c).id);
    },

    place(w, op) {
      const {m} = inside(w.id, op.c);
      const s = int(op.s, 1e6, 's'), o = int(op.o, 1e9, 'o'), f = op.f;
      if (typeof f !== 'number' || !(f >= 0 && f <= 1)) throw no('f');
      // A hidden place is not even kept.
      if (m.hidden) return;
      q('UPDATE tog_members SET s = ?, o = ?, f = ?, at = ? WHERE c = ? AND user = ?').run(s, o, f, Date.now(), op.c, w.id);
      if (f < 0.99 || m.done) return;
      q('UPDATE tog_members SET done = 1 WHERE c = ? AND user = ?').run(op.c, w.id);
      for (const x of others(op.c, w.id)) event(x, 'finished', w.id, op.c);
    },
    hide(w, op) {
      inside(w.id, op.c);
      const on = flag(op.on, 'on');
      q('UPDATE tog_members SET hidden = ? WHERE c = ? AND user = ?').run(+on, op.c, w.id);
      if (on) q('UPDATE tog_members SET s = NULL, o = NULL, f = NULL, at = NULL WHERE c = ? AND user = ?').run(op.c, w.id);
    },
    quiet(w, op) {
      inside(w.id, op.c);
      q('UPDATE tog_members SET quiet = ? WHERE c = ? AND user = ?').run(+flag(op.on, 'on'), op.c, w.id);
    },

    note(w, op) { addNote(w.id, op); },
    edit(w, op) {
      const n = reachable(w.id, op.id);
      if (n.user !== w.id) throw no('owner', 403);
      if (n.gone || n.y === 'line') throw no('none', 404);
      const txt = text(op.txt, 4000, 'txt', {min: 1, lines: true});
      if (txt !== n.txt) q('UPDATE tog_notes SET txt = ?, ed = ?, rev = ? WHERE id = ?').run(txt, Date.now(), nextRev(), n.id);
    },
    drop(w, op) {
      const id = match(op.id, UUID, 'id').toLowerCase(), n = noteRow(id);
      if (!n || member(n.c, w.id)?.state !== 'in') throw no('none', 404);
      if (n.user !== w.id && circle(n.c).owner !== w.id) throw no('owner', 403);
      if (!n.gone) dropNote(n.id);
    },
    react(w, op) {
      const n = reachable(w.id, op.id), on = flag(op.on, 'on');
      if (!EMOJI.includes(op.e)) throw no('e');
      if (n.gone) throw no('none', 404);
      const {changes} = on ? q('INSERT OR IGNORE INTO tog_reacts VALUES(?, ?, ?)').run(n.id, w.id, op.e) : q('DELETE FROM tog_reacts WHERE note = ? AND user = ? AND e = ?').run(n.id, w.id, op.e);
      if (!changes) return;
      touch(n.id);
      if (on && member(n.c, n.user)?.state === 'in') event(n.user, 'react', w.id, n.c, n.id);
    },
    seen(w, op) {
      const n = int(op.n, Number.MAX_SAFE_INTEGER, 'n');
      const top = q('SELECT coalesce(max(n), 0) n FROM tog_events WHERE user = ?').get(w.id).n;
      q('UPDATE tog_profiles SET seen = max(seen, ?) WHERE user = ?').run(Math.min(n, top), w.id);
    },
    report(w, op) {
      const why = text(op.why, 500, 'why', {min: 1, lines: true});
      let about = null, note = null, c = null;
      // A comment or a circle only by someone in it. A block does not stop a report: people often block first.
      if (op.note !== undefined) {
        const n = noteRow(match(op.note, UUID, 'note').toLowerCase());
        if (!n || member(n.c, w.id)?.state !== 'in') throw no('none', 404);
        note = n.id; c = n.c; about = n.user;
      }
      if (op.c !== undefined) c = inside(w.id, op.c, ['in', 'asked']).circle.id;
      if (op.id !== undefined) { const p = byGid(op.id); if (!p) throw no('nobody', 404); about = p.user; }
      if (!about && !c) throw no('none', 404);
      if (q('SELECT 1 FROM reports WHERE by = ? AND person IS ? AND note IS ? AND c IS ? AND why = ?').get(w.id, about, note, c, why)) return;
      if (count('SELECT count(*) n FROM reports WHERE by = ?', w.id) >= MOST.reports) throw no('full');
      const {lastInsertRowid} = q('INSERT INTO reports(made, by, person, note, c, why) VALUES(?, ?, ?, ?, ?, ?)').run(Date.now(), w.id, about, note, c, why);
      console.log('report', Number(lastInsertRowid)); // No names and no text in the log.
    }
  };

  // In memory and per server: enough to stop guessing and runaway clients.
  const rates = new Map();
  setInterval(() => rates.clear(), MIN).unref();
  function limit(u, name) {
    const r = rates.get(u) || {ops: 0, lookups: 0};
    rates.set(u, r);
    if (++r.ops > OPS || ['find', 'join', 'handle'].includes(name) && ++r.lookups > LOOKUPS) throw no('slow', 429);
  }

  function run(w, ops) {
    if (!Array.isArray(ops) || !ops.length || ops.length > 50) throw no('ops');
    return ops.map(op => {
      try {
        const name = op?.do;
        if (typeof name !== 'string' || !Object.hasOwn(DO, name)) throw no('do');
        limit(w.id, name);
        // Each op by itself: all of it happens or none of it.
        return tx(() => {
          // The account may have been deleted while the request arrived; nothing of it may come back.
          if (!exists(w.id)) throw Object.assign(no('out', 401), {whole: true});
          ensure(w);
          return {ok: 1, ...DO[name](w, op)};
        });
      } catch (e) {
        if (!e.status || e.whole) throw e;
        return {error: e.code};
      }
    });
  }

  // ---------- the whole picture for one person ----------
  function memberOf(viewer, m, mineState) {
    const show = mineState === 'in' && !m.hidden && m.state === 'in' && m.at !== null;
    return {...personOf(m.user), state: m.state, hidden: !!m.hidden, pos: show ? {s: m.s, o: m.o, f: m.f, at: m.at} : null};
  }
  function circlesFor(u) {
    return q('SELECT c.*, m.state mine, m.quiet FROM tog_members m JOIN tog_circles c ON c.id = m.c WHERE m.user = ? ORDER BY c.made').all(u).map(c => ({
      id: c.id, book: c.book, t: c.t, a: c.a, d: c.d, lang: c.lang, by: profile(c.owner).gid, made: c.made, file: !!c.file, quiet: !!c.quiet,
      members: q('SELECT * FROM tog_members WHERE c = ? ORDER BY made, rowid').all(c.id).filter(m => !apart(u, m.user)).map(m => memberOf(u, m, c.mine))
    }));
  }
  function noteFor(u, n) {
    const base = {id: n.id, c: n.c, y: n.y, s: n.s, a: n.a, z: n.z, up: n.up, at: n.at, ed: n.ed, rev: n.rev};
    // A hidden writer's note only says that something was there.
    if (apart(u, n.user)) return {...base, by: '', text: '', pre: '', post: '', txt: '', re: {}, gone: 1};
    const re = {};
    for (const r of q('SELECT r.user, r.e, p.gid FROM tog_reacts r JOIN tog_profiles p ON p.user = r.user WHERE r.note = ? ORDER BY r.rowid').all(n.id)) {
      if (!apart(u, r.user)) (re[r.e] ||= []).push(r.gid);
    }
    return {...base, by: profile(n.user)?.gid || '', text: n.text, pre: n.pre, post: n.post, txt: n.txt, re, gone: n.gone};
  }
  // Notes above what the device has, oldest change first, so that a cut list is continued by asking again.
  function notesFor(u, have) {
    const rows = [];
    for (const {c} of q("SELECT c FROM tog_members WHERE user = ? AND state = 'in'").all(u)) {
      const since = Number.isSafeInteger(have?.[c]) && have[c] > 0 ? have[c] : 0;
      rows.push(...q('SELECT id, rev FROM tog_notes WHERE c = ? AND rev > ? ORDER BY rev LIMIT ?').all(c, since, PAGE.notes + 1));
    }
    rows.sort((a, b) => a.rev - b.rev);
    const notes = [];
    let size = 0;
    for (const r of rows) {
      if (notes.length >= PAGE.notes || size > PAGE.bytes) return {notes, more: true};
      const n = noteFor(u, noteRow(r.id));
      size += n.txt.length + n.text.length + 300;
      notes.push(n);
    }
    return {notes, more: false};
  }
  const people = (sql, u) => q(sql).all(u).filter(r => !apart(u, r.user)).map(r => personOf(r.user));

  function state(w, p) {
    return tx(() => {
      if (!exists(w.id)) throw no('out', 401);
      const u = w.id, mine = ensure(w);
      const log = q('SELECT * FROM tog_events WHERE user = ? ORDER BY n DESC LIMIT 60').all(u)
        .filter(e => !apart(u, e.by) && (!e.c || member(e.c, u)))
        .map(e => ({n: e.n, at: e.at, y: e.y, by: profile(e.by).gid, ...(e.c ? {c: e.c} : {}), ...(e.note ? {note: e.note} : {})}));
      return {
        now: Date.now(), me: meOf(u),
        friends: people('SELECT b user FROM tog_friends WHERE a = ? ORDER BY made', u),
        asks: {in: people('SELECT a user FROM tog_asks WHERE b = ? ORDER BY made', u), out: people('SELECT b user FROM tog_asks WHERE a = ? ORDER BY made', u)},
        // Only enough to know whom to unblock.
        blocked: q('SELECT b FROM tog_blocks WHERE a = ? ORDER BY made').all(u).map(r => ({...personOf(r.b), bio: '', pic: ''})),
        circles: circlesFor(u), ...notesFor(u, p.have), log, seen: mine.seen, server: {invites: signups !== 'off'}
      };
    });
  }

  // ---------- the addresses ----------
  const owns = p => p === '/api/together' || p === '/api/together/do' || p.startsWith('/api/together/book/') || p.startsWith('/api/pic/') || p.startsWith('/api/invite/');

  // Without signing in: what a link is for.
  function preview(req, p) {
    const i = invite(p.slice('/api/invite/'.length));
    if (req.method !== 'GET' || !i || i.uses >= MOST.uses) throw no('none', 404);
    const by = profile(i.user), c = i.c && circle(i.c);
    return {by: {name: by.name, handle: by.handle, tint: by.tint}, book: c ? {t: c.t, a: c.a} : null};
  }

  // `w` is the signed-in person. Answers are sent with `say`.
  async function handle(req, res, p, w, say) {
    const m = req.method;
    if (p === '/api/together' || p === '/api/together/do') {
      if (m !== 'POST') throw no('method', 405);
      const body = await json(req, 1048576);
      return say(p === '/api/together' ? state(w, body) : {done: run(w, body.ops)});
    }
    if (m !== 'GET') throw no('method', 405);
    if (p.startsWith('/api/pic/')) {
      const them = byGid(p.slice('/api/pic/'.length));
      const from = them && mayPicture(w.id, them.user) ? picFrom(them) : 'none';
      const pic = from !== 'none' && q('SELECT data FROM tog_pics WHERE user = ? AND kind = ?').get(them.user, from);
      if (!pic) throw no('none', 404);
      const data = Buffer.from(pic.data);
      res.writeHead(200, {...head, ...cors(req), 'content-type': isPng(data) ? 'image/png' : 'image/jpeg', 'content-length': data.length, 'cache-control': 'private, max-age=86400'});
      return res.end(data);
    }
    const id = p.slice('/api/together/book/'.length), c = circle(id), mine = c && member(id, w.id);
    if (!mine || !c.file || apart(w.id, c.owner)) throw no('none', 404);
    await give(req, res, {id: c.owner}, c.book);
  }

  // ---------- deleting and tidying ----------
  // Everything of one person, inside the transaction that deletes the account.
  function erase(u) {
    for (const c of q('SELECT id FROM tog_circles WHERE owner = ?').all(u)) endCircle(c.id);
    // What they wrote in other people's circles stays only as a mark, with no name and no words, so that devices drop it.
    for (const n of q('SELECT id FROM tog_notes WHERE user = ?').all(u)) {
      dropNote(n.id);
      q("UPDATE tog_notes SET user = '' WHERE id = ?").run(n.id);
    }
    for (const r of q('SELECT note FROM tog_reacts WHERE user = ?').all(u)) touch(r.note);
    q('DELETE FROM tog_uses WHERE hash IN (SELECT hash FROM tog_invites WHERE user = ?)').run(u);
    for (const t of ['tog_profiles', 'tog_pics', 'tog_reacts', 'tog_members', 'tog_invites', 'tog_uses']) q(`DELETE FROM ${t} WHERE user = ?`).run(u);
    for (const t of ['tog_friends', 'tog_asks', 'tog_blocks']) q(`DELETE FROM ${t} WHERE a = ?1 OR b = ?1`).run(u);
    q('DELETE FROM tog_events WHERE user = ?1 OR by = ?1').run(u);
    q('DELETE FROM reports WHERE by = ?1 OR person = ?1').run(u);
  }

  function tidy() {
    const now = Date.now();
    q('DELETE FROM tog_flows WHERE made < ?').run(now - 10 * MIN);
    tx(() => {
      q('DELETE FROM tog_invites WHERE made < ?').run(now - WEEK);
      q('DELETE FROM tog_uses WHERE hash NOT IN (SELECT hash FROM tog_invites)').run();
      // A server from before this one deletes accounts without knowing about these tables.
      const lost = q(`SELECT user FROM (SELECT user FROM tog_profiles UNION SELECT user FROM tog_pics UNION SELECT user FROM tog_members) WHERE user NOT IN (SELECT id FROM users)`).all();
      for (const {user} of lost) erase(user);
    });
  }

  return {owns, preview, handle, erase, tidy, picture, startFlow, takeFlow, welcome};
}
