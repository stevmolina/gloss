// Run after node build.mjs. Both model requests stay on loopback.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp, rm} from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const data = await mkdtemp(path.join(os.tmpdir(), 'gloss-voice-'));
const audio = Buffer.from([0, 0, 3, 0, 2, 0]).toString('base64');
const calls = [];
let mode = 'ok';
const fake = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  calls.push({url: req.url, body: JSON.parse(Buffer.concat(chunks)), key: req.headers['x-goog-api-key']});
  if (req.url === '/chat/completions') {
    res.writeHead(200, {'content-type': 'text/event-stream'});
    return res.end('data: {"choices":[{"delta":{"content":"Where is Filby?"}}]}\n\ndata: [DONE]\n\n');
  }
  if (mode === 'quota') {
    res.writeHead(429);
    return res.end('private quota details');
  }
  res.writeHead(200, {'content-type': 'application/json'});
  res.end(JSON.stringify({status: mode === 'incomplete' ? 'incomplete' : 'completed',
    steps: [{type: 'model_output', content: [{type: 'audio', mime_type: 'audio/l16; rate=24000; channels=1', data: audio}]}]}));
}).listen(0);
await once(fake, 'listening');
const temporary = http.createServer().listen(0);
await once(temporary, 'listening');
const port = temporary.address().port;
await new Promise(resolve => temporary.close(resolve));
const origin = 'http://localhost:' + port;
const password = 'correct horse battery';
const app = spawn(process.execPath, ['server.mjs'], {cwd: new URL('..', import.meta.url), env: {
  PORT: String(port), DATA: data, PUBLIC_URL: origin, PASSWORD: password, AI_KEY: 'fake-key',
  AI_BASE: 'http://localhost:' + fake.address().port
}});
let errors = '';
app.stderr.setEncoding('utf8').on('data', s => errors += s);
const ready = new Promise((resolve, reject) => {
  app.stdout.once('data', resolve);
  app.once('exit', () => reject(new Error(errors || 'Gloss stopped')));
});
const exit = once(app, 'exit');
try {
  await ready;
  const headers = {origin, 'x-gloss': '1', 'content-type': 'application/json'};
  const post = (route, body, h = headers) => fetch(origin + route, {
    method: 'POST', headers: h, body: JSON.stringify(body)
  });
  const speech = {task: 'narrate', title: 'The Time Machine', text: 'Filby was curious.', before: 'The guest arrived.', lang: 'en'};
  assert.equal((await post('/api/ai', speech)).status, 401);
  assert.equal(calls.length, 0);
  const signIn = await post('/auth/password', {password});
  assert.equal(signIn.status, 200);
  headers.cookie = signIn.headers.get('set-cookie').split(';')[0];
  assert.equal((await post('/api/ai', {...speech, text: 'a'.repeat(551)})).status, 400);
  assert.equal(calls.length, 0);
  const narration = await post('/api/ai', speech);
  assert.equal(narration.status, 200);
  assert.equal(narration.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await narration.json(), {audio});
  const call = calls[0];
  assert.equal(call.url, '/v1beta/interactions');
  assert.equal(call.key, 'fake-key');
  assert.equal(call.body.model, 'gemini-3.8-flash-tts');
  assert.equal(call.body.store, false);
  assert.deepEqual(call.body.response_format, {type: 'audio', mime_type: 'audio/l16', sample_rate: 24000});
  const input = call.body.input[0].content[0];
  assert.equal(input.text, speech.text);
  assert.ok(input.annotations[0].style.includes(speech.before));
  mode = 'incomplete';
  assert.deepEqual(await (await post('/api/ai', speech)).json(), {error: 'busy'});
  mode = 'quota';
  const quota = await post('/api/ai', speech);
  assert.equal(quota.status, 429);
  assert.deepEqual(await quota.json(), {error: 'daily'});
  assert.equal(calls.length, 3);
  const transcription = await post('/api/ai', {...speech, task: 'transcribe', passage: 'Filby', audio});
  assert.deepEqual(await transcription.json(), {text: 'Where is Filby?'});
  const prompt = calls[3].body.messages;
  assert.match(prompt[0].content, /Preserve the language/);
  assert.match(prompt[1].content[0].text, /Filby/);
  assert.equal(prompt[1].content[1].input_audio.data, audio);
  console.log('Voice API passed owner access, input limits, narration, provider quota, and transcription context.');
} finally {
  app.kill();
  await exit;
  fake.close();
  await rm(data, {recursive: true, force: true});
}
