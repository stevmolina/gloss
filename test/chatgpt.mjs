// Run after the web build. Both providers and the token endpoint are loopback stand-ins.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import {createServer} from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {once} from 'node:events';
import {atomic, provider, planAnswer} from '../chatgpt.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-plan-'));
const folder = path.join(tmp, '.chatgpt'), file = path.join(folder, 'registration.json');
fs.mkdirSync(folder, {mode: 0o700});
const mock = createServer();
await new Promise(resolve => mock.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + mock.address().port;
const preload = path.join(tmp, 'local.mjs');
fs.writeFileSync(preload, `
  const send = global.fetch;
  global.fetch = (url, opts) => send('${base}' + new URL(url).pathname, opts);
`);
let mode, calls, renewals, gemini;
// The real provider is strict unless told otherwise: then every object in a schema must rule out other fields.
const closed = s => !s || typeof s !== 'object' || (s.type !== 'object' || s.additionalProperties === false) && Object.values(s).every(closed);
mock.on('request', async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  if (req.url === '/api/accounts/oauth/token') {
    renewals++;
    assert.equal(new URLSearchParams(body).get('refresh_token'), 'original');
    if (mode === 'renewal failed') return res.writeHead(400).end(JSON.stringify({error: 'invalid_grant'}));
    return res.end(JSON.stringify({access_token: 'fresh', refresh_token: 'next', expires_in: 3600}));
  }
  const data = JSON.parse(body);
  const event = x => res.write('data: ' + JSON.stringify(x) + '\n\n');
  if (req.url === '/chat/completions') {
    gemini++;
    assert.equal(req.headers.authorization, 'Bearer standin');
    // A model that starts a long answer and then says nothing more.
    if (mode === 'stalled') { const n = gemini; event({choices: [{delta: {content: n === 1 ? '{"kind":' : '{"kind":"none"}'}}]}); if (n === 1) return; return res.end(); }
    event({choices: [{delta: {content: 'Gemini'}}]});
    return res.end();
  }
  assert.equal(req.url, '/v1/responses');
  calls++;
  assert.equal(req.headers.authorization, 'Bearer ' + (renewals ? 'fresh' : 'active'));
  const refuse = body => res.writeHead(400, {'content-type': 'application/json'}).end(JSON.stringify(body)), format = data.text?.format;
  if (!Array.isArray(data.input)) return refuse({detail: 'Input must be a list'});
  if (format?.type === 'json_schema' && format.strict !== false && !closed(format.schema)) return refuse({error: {message: "Invalid schema for response_format 'reply': 'additionalProperties' is required to be supplied and to be false.", type: 'invalid_request_error', param: 'text.format.schema', code: 'invalid_json_schema'}});
  assert.deepEqual(Object.keys(data).sort(), ['input','instructions','model','store','stream', ...(format ? ['text'] : [])]);
  assert.equal(data.input.length, 1); assert.equal(data.input[0].role, 'user'); assert.equal(typeof data.input[0].content, 'string');
  assert.equal(data.store, false);
  assert.equal(data.stream, true);
  // A long task that gets no answer, and a short one next to it.
  if (mode === 'slow' && /whole chapter in short/.test(JSON.stringify(data.input))) { event({type: 'response.output_text.delta', delta: 'Half'}); return; }
  if (mode === 'limit') return res.writeHead(429).end(JSON.stringify({error: {code: 'usage_limit_reached', message: 'About A little learning'}}));
  if (mode === 'unauthorized') return res.writeHead(401).end();
  event({type: 'response.output_text.delta', delta: format ? '{"kind":"none"}' : 'ChatGPT'});
  if (mode === 'failed') event({type: 'response.failed', response: {error: {code: 'server_error', message: 'About A little learning'}}});
  else if (mode !== 'truncated') event({type: 'response.completed', response: {status: 'completed'}});
  res.end();
});
try {
  assert.equal(provider({owner: false}), 'Gemini');
  assert.equal(await planAnswer({owner: false}, {}, {}), undefined);
  for (mode of ['success','failed','truncated','limit','unauthorized','expired','renewal failed','password excluded','quick']) {
    calls = renewals = gemini = 0;
    const expired = ['expired','renewal failed'].includes(mode);
    atomic(file, {access_token: 'active', refresh_token: 'original', expires: expired ? 0 : Date.now()+3600000,
      client_id: 'example', scope: 'chatgpt.tokens.use.direct', model: 'test'});
    const url = 'http://localhost:18674', password = 'stand-in only';
    const child = spawn(process.execPath, ['--import', preload, 'server.mjs'], {env: {
      DATA: tmp, PORT: '18674', PASSWORD: password, ACCESS: 'code', AI_KEY: 'standin', AI_BASE: base,
      CHATGPT_FAST: mode === 'quick' ? '0' : '1', OWNERS: mode === 'password excluded' ? 'test@example.org' : ''
    }});
    let log = ''; for (const s of [child.stdout, child.stderr]) s.on('data', x => log += x);
    try {
      await Promise.race([once(child.stdout,'data'), once(child,'exit').then(() => { throw Error('Server did not start'); })]);
      const post = (p, body, headers = {}) => fetch(url+p, {method: 'POST', headers: {origin: url, 'x-gloss': '1', ...headers}, body: JSON.stringify(body)});
      const login = await post('/auth/password', {password});
      const cookie = login.headers.get('set-cookie').split(';')[0];
      const ask = headers => post('/api/ai', {task: 'explain', passage: 'A little learning'}, headers).then(r => r.text());
      assert.equal((await post('/api/ai', {task: 'explain'}, {'x-gloss-key': 'code'})).status, 401);
      assert.equal(gemini, 0);
      assert.equal(calls + renewals, 0);
      const n = mode === 'expired' ? 3 : 1;
      const success = ['success','expired'].includes(mode);
      const answers = await Promise.all(Array.from({length: n}, () => ask({cookie})));
      assert.deepEqual(answers, Array(n).fill(success ? 'ChatGPT' : 'Gemini'));
      assert.equal(renewals, Number(expired));
      assert.equal(calls, ['renewal failed','password excluded','quick'].includes(mode) ? 0 : n);
      assert.equal(gemini, success ? 0 : 1);
      if (mode === 'renewal failed') assert.deepEqual(JSON.parse(fs.readFileSync(file)), {client_id: 'example'});
      if (mode === 'expired') {
        assert.equal(JSON.parse(fs.readFileSync(file)).refresh_token, 'next');
        assert.equal(fs.statSync(file).mode & 0o777, 0o600);
      }
      if (mode === 'success') { assert.deepEqual(await (await post('/api/ai', {task: 'visualize', passage: 'A little learning'}, {cookie})).json(), {kind: 'none'}); assert.equal(gemini, 0, 'an answer with a schema comes from ChatGPT too'); }
      // Why it failed is in the log, and nothing of the reader, the book or the sign-in.
      const why = {failed: 'server_error', truncated: 'incomplete', limit: '429 usage_limit_reached', unauthorized: '401 none', 'renewal failed': '400 invalid_grant'}[mode];
      assert.deepEqual(log.split('\n').filter(l => /ChatGPT failed/.test(l)).map(l => l.replace(/ \d+ms/, '')), why ? ['explain ChatGPT failed ' + (/^\d/.test(why) ? why : '200 ' + why)] : []);
      assert.doesNotMatch(log, /little learning|active|original|fresh|Bearer/);
      console.log('ok', mode);
    } finally { if (child.exitCode === null) { child.kill(); await once(child, 'exit'); } }
  }
  // One slow chapter guide says nothing about short answers: only long tasks pause. A refusal still pauses everything.
  atomic(file, {access_token: 'active', refresh_token: 'original', expires: Date.now()+3600000, client_id: 'example', scope: 'chatgpt.tokens.use.direct', model: 'test'});
  const {TASKS} = await import('../prompts.mjs'), gone = new AbortController().signal, real = global.fetch;
  process.env.DATA = tmp; process.env.CHATGPT_FAST = '1';
  global.fetch = (url, opts) => real(base + new URL(url).pathname, opts);
  const plan = (await import('../chatgpt.mjs?long')).planAnswer, owner = {owner: true, id: 1}, short = {task: 'explain', passage: 'A little learning'}, long = {task: 'digest', text: 'A chapter'};
  try {
    for (const [name, t] of Object.entries(TASKS)) if (t.wait) assert.ok(t.wait >= 20000 && t.wait <= 45000, name);
    for (const name of ['explain','ask','visualize','quiz','summary']) assert.equal(TASKS[name].wait, undefined, name + ' is not a long task');
    mode = 'success'; calls = renewals = 0;
    const timeout = AbortSignal.timeout, limits = []; AbortSignal.timeout = ms => { limits.push(ms); return timeout.call(AbortSignal, ms); };
    try { for (const [name, t] of Object.entries(TASKS)) if (!t.audio) { limits.length = 0; const r = await plan(owner, t, {...long, task: name, passage: 'A little learning', passages: [], q: 'Why?'}, gone); assert.deepEqual(r, t.schema ? {kind: 'none'} : 'ChatGPT', name); assert.equal(limits[0], t.wait || (t.fast ? 8000 : 15000), name); } } finally { AbortSignal.timeout = timeout; }
    console.log('ok every task is accepted, with its limit');
    assert.equal(await plan(owner, TASKS.digest, long, gone), 'ChatGPT');
    mode = 'slow'; const t0 = Date.now();
    assert.equal(await plan(owner, {...TASKS.digest, wait: 300}, long, gone), undefined); assert.ok(Date.now() - t0 < 2000);
    assert.equal(await plan(owner, TASKS.explain, short, gone), 'ChatGPT', 'a short answer still comes from ChatGPT');
    const n = calls; assert.equal(await plan(owner, TASKS.digest, long, gone), undefined); assert.equal(calls, n, 'another long one goes straight to the other model');
    mode = 'limit'; assert.equal(await plan(owner, TASKS.explain, short, gone), undefined);
    const m = calls; mode = 'success'; assert.equal(await plan(owner, TASKS.explain, short, gone), undefined); assert.equal(calls, m, 'a refusal pauses all of them');
    console.log('ok slow long task');
  } finally { global.fetch = real; }
  // On the server a long answer that stops halfway is given up, and the next model answers.
  mode = 'stalled'; gemini = 0; fs.rmSync(file, {force: true});
  const child = spawn(process.execPath, ['--import', preload, 'server.mjs'], {env: {DATA: tmp, PORT: '18674', PASSWORD: 'stand-in only', AI_KEY: 'standin', AI_BASE: base, LONG: '400', PULSE: '50'}});
  try {
    await once(child.stdout, 'data'); const url = 'http://localhost:18674', post = (p, body, headers = {}) => fetch(url + p, {method: 'POST', headers: {origin: url, 'x-gloss': '1', ...headers}, body: JSON.stringify(body)});
    const cookie = (await post('/auth/password', {password: 'stand-in only'})).headers.get('set-cookie').split(';')[0], raw = await (await post('/api/ai', {task: 'chapterdraw', text: 'A chapter'}, {cookie})).text();
    assert.match(raw, /^ +\{/, 'spaces kept the line open'); assert.deepEqual(JSON.parse(raw), {kind: 'none'}); assert.equal(gemini, 2); console.log('ok stalled long task');
  } finally { child.kill(); await once(child, 'exit'); }
} finally { mock.close(); fs.rmSync(tmp, {recursive: true, force: true}); }
