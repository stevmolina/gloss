// Three example readers on a real local server, for the checks and the screenshots of reading together. Build first.
// Maya is the one on screen. Leo and Ana act through the same server calls that their own Gloss would make.
// Usage: const s = await stage({size: 'std', look: 'clear', theme: 'paper'}); … await s.close();
// Or look around by hand: node test/together-stage.mjs (stays open and prints the address).
import {spawn} from 'node:child_process'; import crypto from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import {createRequire} from 'node:module'; import {pathToFileURL} from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..'), wait = ms => new Promise(r => setTimeout(r, ms));
const PW = process.env.PW || '/data/OpenBot/Agents/agent-ff296961-5d98-4b25-9c62-33411bad8457/gloss-reader-mockup/tools/node_modules/playwright-core/index.mjs';
// The newest browser that Playwright has put on this computer.
const CACHE = '/data/.cache/ms-playwright', newest = () => fs.readdirSync(CACHE).filter(d => d.startsWith('chromium_headless_shell-')).sort((a, b) => b.split('-')[1] - a.split('-')[1]).flatMap(d => ['chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell'].map(f => path.join(CACHE, d, f))).find(f => fs.existsSync(f));
const EXE = process.env.EXE || newest();
export const SIZES = {se: [375, 667], std: [393, 852], max: [440, 956], pad: [820, 1180], padL: [1180, 820], desk: [1280, 800]};
export const PEOPLE = {
  maya: {email: 'maya@example.com', name: 'Maya Torres', handle: 'maya', bio: 'Slow reader, fast talker.', tint: 0},
  leo: {email: 'leo@example.com', name: 'Leo Hart', handle: 'leo.reads', bio: 'Science fiction first, everything else after.', tint: 1},
  ana: {email: 'ana@example.com', name: 'Ana Ruiz', handle: 'ana', bio: 'I underline too much.', tint: 2}
};

// What a friend's Gloss would send.
class Friend {
  constructor(base, google) { Object.assign(this, {base, google, jar: {}}); }
  async go(p, o = {}) {
    const r = await fetch(p.startsWith('http') ? p : this.base + p, {redirect: 'manual', ...o, headers: {'x-gloss': '1', origin: this.base, cookie: Object.entries(this.jar).map(x => x.join('=')).join('; '), ...o.headers}});
    for (const c of r.headers.getSetCookie()) { const [, n, v] = c.match(/^([^=]+)=([^;]*)/); this.jar[n] = v; }
    return r;
  }
  async signIn(who, q = '') {
    await fetch(this.google + '/as', {method: 'POST', body: JSON.stringify({email: who.email, sub: who.email, name: who.name, email_verified: true})});
    const a = await this.go('/auth/google' + q), g = await fetch(a.headers.get('location'), {redirect: 'manual'});
    await this.go(g.headers.get('location')); return this;
  }
  async post(p, b) { const r = await this.go(p, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(b)}); return r.json(); }
  async do(...ops) { const {done, error} = await this.post('/api/together/do', {ops}); if (error) throw new Error(error); for (const d of done) if (d.error) throw new Error(`${ops[done.indexOf(d)].do}: ${d.error}`); return done.at(-1); }
  state(have = {}) { return this.post('/api/together', {have, log: 0}); }
}

export async function stage({size = 'std', look = 'clear', theme = 'paper', seed = true, signups = 'open', port = +(process.env.AT || 8900), dsf = 2, video} = {}) {
  const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-stage-')), base = `http://localhost:${port}`, google = `http://localhost:${port + 1}`, kids = [];
  process.on('exit', () => kids.forEach(k => k.kill())); // also when a check fails half way
  if (await fetch(base + '/health').then(() => true, () => false)) throw new Error(`Something else answers on ${port}`);
  const run = (a, env = {}) => { const k = spawn(process.execPath, a, {cwd: ROOT, env: {PATH: process.env.PATH, ...env}}); k.log = ''; for (const s of [k.stdout, k.stderr]) s.on('data', d => k.log += d); kids.push(k); return k; };
  run(['test/fake-google.mjs', port + 1]);
  const server = run(['server.mjs'], {PORT: port, DATA, AI_KEY: 'none', AI_BASE: `http://localhost:${port + 2}`, GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret', TEST_GOOGLE: google, SIGNUPS: signups, PUBLIC_URL: base});
  for (let i = 0; ; i++) { try { if ((await fetch(base + '/health')).ok) break; } catch {} if (i > 100) throw new Error(server.log); await wait(100); }
  const {chromium} = await import(pathToFileURL(createRequire(import.meta.url).resolve(PW))), [w, h] = SIZES[size], touch = size !== 'desk';
  const b = await chromium.launch({executablePath: EXE}), errs = [];

  // One browser for one person. `context` gives Leo or Ana a screen of their own when a check needs both ends.
  async function screen(who, o = {}) {
    const c = await b.newContext({viewport: {width: w, height: h}, deviceScaleFactor: dsf, hasTouch: touch, isMobile: touch, ...(video ? {recordVideo: {dir: video, size: {width: w, height: h}}} : {}), ...o}), p = await c.newPage();
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/ERR_CONNECTION_REFUSED|status of 50/.test(m.text()) && errs.push(m.text()));
    await fetch(google + '/as', {method: 'POST', body: JSON.stringify({email: who.email, sub: who.email, name: who.name, email_verified: true})});
    await p.goto(base + '/auth/google'); await p.waitForFunction(() => window.Who?.user, null, {timeout: 15000});
    await p.evaluate(([l, t]) => look(l, t), [look, theme]); await p.evaluate(() => document.fonts.ready); return {c, p};
  }
  const friend = async (k, more) => { const f = await new Friend(base, google).signIn({...PEOPLE[k], ...more}); await f.do({do: 'profile', ...pick(PEOPLE[k], ['name', 'handle', 'bio', 'tint'])}); const pic = new URL(`./faces/${k}.jpg`, import.meta.url); if (fs.existsSync(pic)) await f.do({do: 'pic', data: fs.readFileSync(pic).toString('base64')}); f.me = (await f.state()).me; return f; };
  const pick = (o, l) => Object.fromEntries(l.map(k => [k, o[k]]));

  const {c, p} = await screen(PEOPLE.maya), s = {b, c, p, base, google, errs, server, screen, friend, Friend, wait, w, h, touch, DATA, shot: f => p.screenshot({path: f}), tap: q => touch ? p.tap(q) : p.click(q), async close() { await c.close(); await b.close(); for (const k of kids) k.kill(); fs.rmSync(DATA, {recursive: true, force: true}); }};
  // Maya's own calls, outside her browser, with the same account.
  s.maya = await friend('maya');
  if (!seed) return s;

  // Her book, and one more for the shelf.
  const add = async f => { const buf = [...fs.readFileSync(path.join(ROOT, 'samples', f + '.epub'))]; await p.evaluate(async ([buf, f]) => { await addFiles([new File([new Uint8Array(buf)], f + '.epub')]); await new Promise(r => setTimeout(r, 1500)); closeSheet(); view('lib'); }, [buf, f]); };
  await add('meditations'); await add('time-machine');
  s.book = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'samples/time-machine.epub'))).digest('hex').slice(0, 16);
  s.book = await p.evaluate(() => Object.values(BOOKS()).find(b => /Time Machine/.test(b.t)).id);
  await p.evaluate(() => sync.run()); await p.waitForFunction(id => BOOKS()[id].file, s.book, {timeout: 20000});

  s.leo = await friend('leo'); s.ana = await friend('ana');
  for (const f of [s.leo, s.ana]) { await f.do({do: 'ask', id: s.maya.me.id}); await s.maya.do({do: 'answer', id: f.me.id, yes: true}); }
  const info = await p.evaluate(id => { const b = BOOKS()[id]; return {t: b.t, a: b.a, d: b.d || '', lang: b.lang, lens: b.lens}; }, s.book); s.info = info;
  s.circle = (await s.maya.do({do: 'share', book: s.book, ...pick(info, ['t', 'a', 'd', 'lang']), file: true, people: [s.leo.me.id, s.ana.me.id]})).c;
  s.circle = s.circle.id || s.circle;
  for (const f of [s.leo, s.ana]) await f.do({do: 'accept', c: s.circle, showPlace: true});

  // Where a sentence of the book is, for comments that sit on real words.
  s.spot = q => p.evaluate(async ([id, q]) => { const secs = await dbx.secsOf(id, BOOKS()[id].lens.length); for (const [i, x] of secs.entries()) { const t = x.text.replace(/\n/g, ' '), a = t.indexOf(q); if (a >= 0) return {s: i, a, z: a + q.length, text: q, pre: t.slice(Math.max(0, a - 32), a), post: t.slice(a + q.length, a + q.length + 32)}; } throw new Error('not in the book: ' + q); }, [s.book, q]);
  s.note = async (f, q, txt, more = {}) => { const id = crypto.randomUUID(); await f.do({do: 'note', c: s.circle, id, y: txt ? 'note' : 'line', ...await s.spot(q), txt: txt || '', at: Date.now(), ...more}); return id; };
  s.reply = async (f, up, txt) => { const id = crypto.randomUUID(), root = (await f.state()).notes.find(n => n.id === up); await f.do({do: 'note', c: s.circle, id, y: 'reply', up, txt, s: root.s, a: root.a, z: root.z, at: Date.now()}); return id; };
  s.at = async (f, q) => { const x = await s.spot(q), total = info.lens.reduce((a, b) => a + b, 0), fr = (info.lens.slice(0, x.s).reduce((a, b) => a + b, 0) + x.a) / total; await f.do({do: 'place', c: s.circle, s: x.s, o: x.a, f: fr}); return {...x, f: fr}; };
  s.read = async q => { const x = await s.spot(q); await p.evaluate(async ([id, x]) => { const b = BOOKS()[id]; b.pos = {s: x.s, o: x.a}; closeSheet(); await A.open({dataset: {id}, matches: () => false, querySelector: () => null}); await new Promise(r => setTimeout(r, 900)); closeSheet(); }, [s.book, x]); await p.waitForTimeout(500); };

  const scientific = 'Scientific people', four = 'There are really four dimensions';
  s.q = {scientific, four};
  s.n1 = await s.note(s.leo, four, 'This one sentence is the whole book. Did you buy it straight away?');
  await s.reply(s.ana, s.n1, 'Not until the chess player. Then yes.');
  s.n2 = await s.note(s.ana, scientific, '');
  await s.maya.do({do: 'react', id: s.n1, e: '💯', on: true});
  // Ana is further on, and what she says there stays shut for Maya.
  s.n3 = await s.note(s.ana, 'Instinctively I loathed them.', 'I did not expect to feel sorry for them.');
  await s.at(s.leo, four); await s.at(s.ana, 'Instinctively I loathed them.');
  await p.evaluate(() => TOG.refresh()); await p.waitForTimeout(300);
  return s;
}

if (process.argv[1] === import.meta.filename) { const s = await stage({size: process.argv[2] || 'std'}); console.log('Maya is at', s.base, 'errors:', s.errs); process.stdin.resume(); }
