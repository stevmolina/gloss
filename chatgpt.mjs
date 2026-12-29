import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';

const folder = path.join(process.env.DATA || './data', '.chatgpt');
const file = path.join(folder, 'registration.json');
const permission = 'chatgpt.tokens.use.direct';
export const resource = 'https://api.openai.com/v1';
export const issuer = 'https://auth.openai.com';

export function atomic(name, value) {
  const temp = name + '.' + randomUUID();
  fs.writeFileSync(temp, JSON.stringify(value), {mode: 0o600, flag: 'wx', flush: true});
  fs.renameSync(temp, name);
}

// A deployment can briefly run two servers. SQLite releases the lock even after a crash.
async function exclusive(fn) {
  const db = new DatabaseSync(path.join(folder, 'lock.sqlite'));
  try {
    db.exec('BEGIN IMMEDIATE');
    return await fn();
  } finally { db.close(); }
}

function read() {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.mode & 0o077 || stat.uid !== process.getuid()) throw Error();
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function record(previous, tokens) {
  const {access_token, refresh_token, expires_in, scope = previous.scope} = tokens;
  if (!access_token || !refresh_token || !(expires_in > 0) || !scope?.split(' ').includes(permission)) throw Error();
  return {...previous, access_token, refresh_token, scope, expires: Date.now() + expires_in * 1000};
}

export async function exchange(fields) {
  const response = await fetch(issuer + '/api/accounts/oauth/token', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(4000),
    body: new URLSearchParams({...fields, resource})
  });
  if (!response.ok) {
    const {error} = await response.json().catch(() => ({})) || {};
    const terminal = ['invalid_grant', 'invalid_refresh_token', 'token_expired', 'refresh_token_expired',
      'refresh_token_invalidated', 'refresh_token_reused'].includes(error?.code || error);
    throw Object.assign(Error(), {terminal, status: response.status, code: error?.code || error});
  }
  return response.json();
}

let renewal, retryAt = 0, slowAt = 0;
async function credentials() {
  const current = read();
  if (!current.refresh_token) throw Error();
  if (current.expires > Date.now() + 60000) return current;
  renewal ??= exclusive(async () => {
    const saved = read();
    if (saved.expires > Date.now() + 60000) return saved;
    if (!saved.refresh_token) throw Error();
    let tokens;
    try {
      tokens = await exchange({grant_type: 'refresh_token', client_id: saved.client_id, refresh_token: saved.refresh_token});
    } catch (error) {
      if (error.terminal) atomic(file, {client_id: saved.client_id, subject: saved.subject});
      throw error;
    }
    const next = record(saved, tokens);
    atomic(file, next);
    return next;
  }).finally(() => { renewal = undefined; });
  return renewal;
}

function allowed(user) {
  return user?.owner && (user.email || !process.env.OWNERS?.trim()) && fs.existsSync(file);
}

export function provider(user) {
  if (!allowed(user)) return user?.owner ? 'Gemini · ChatGPT disconnected' : 'Gemini';
  try {
    const saved = read();
    if (!saved.refresh_token) return 'Gemini · Reconnect ChatGPT';
    if (retryAt > Date.now() || !saved.scope.split(' ').includes(permission)) return 'Gemini · ChatGPT unavailable';
    return process.env.CHATGPT_FAST !== '0' ? 'ChatGPT connected · Gemini backup' : 'ChatGPT connected · Gemini for quick answers';
  } catch { return 'Gemini · ChatGPT unavailable'; }
}

// Keep deltas private until completion. A failed stream must never splice two answers together.
// Only an answer in levels is passed on as it comes: there the server marks where each try begins.
async function complete(body, on) {
  let buffer = '', text = '';
  for await (const part of body.pipeThrough(new TextDecoderStream())) {
    buffer += part;
    if (buffer.length + text.length > 2000000) throw Error();
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const event = JSON.parse(line.slice(5));
      if (event.type === 'response.output_text.delta') { text += event.delta; if (event.delta) on?.(event.delta); }
      if (event.type === 'response.completed' && event.response?.status === 'completed' && text.trim()) return text;
      if (['error', 'response.failed', 'response.incomplete'].includes(event.type)) throw Object.assign(Error(), {code: (event.error || event.response?.error || event).code || event.response?.incomplete_details?.reason});
    }
  }
  throw Object.assign(Error(), {code: 'incomplete'});
}

// Says why ChatGPT did not answer: the task, the status and a code. Never a message, because it can repeat what was sent.
const plain = code => typeof code === 'string' && /^[\w.-]{1,60}$/.test(code) ? code : 'none';
const report = (task, since, status, code) => console.log(task, 'ChatGPT failed', Date.now() - since + 'ms', status || 'no status', plain(code));

// A task with `wait` is a long one, such as a guide to a whole chapter. When it runs out of time, only long ones pause: that says nothing about short answers.
export async function planAnswer(user, task, params, gone, on) {
  const now = Date.now();
  if (!allowed(user) || task.audio || (task.fast && process.env.CHATGPT_FAST === '0') || now < retryAt || (task.wait && now < slowAt)) return;
  const limit = AbortSignal.timeout(task.wait || (task.fast ? 8000 : 15000));
  const signal = AbortSignal.any([gone, limit]);
  let accepted = false, status;
  try {
    const saved = await credentials();
    if (!saved.scope.split(' ').includes(permission)) return report(params.task, now, status, 'no_permission');
    const [instructions, input] = task.make(params);
    const response = await fetch(resource + '/responses', {
      method: 'POST', redirect: 'error', signal,
      headers: {authorization: 'Bearer ' + saved.access_token, 'content-type': 'application/json'},
      body: JSON.stringify({model: saved.model, instructions, input: [{role: 'user', content: input}], store: false, stream: true,
        // Some fields are optional, and a strict schema doesn't allow that.
        ...(task.schema && {text: {format: {type: 'json_schema', name: 'reply', strict: false, schema: task.schema}}})})
    });
    status = response.status;
    if (!response.ok) {
      const {error} = await response.json().catch(() => ({})) || {};
      if (response.status === 401) await exclusive(() => {
        const latest = read();
        if (latest.access_token === saved.access_token) atomic(file, {...latest, expires: 0});
      });
      throw Object.assign(Error(), {code: error?.code || error?.type});
    }
    accepted = true;
    const text = await complete(response.body, on);
    return task.schema ? JSON.parse(text) : text;
  } catch (error) {
    if (gone.aborted) return;
    report(params.task, now, status || error.status, limit.aborted ? 'timeout' : error instanceof SyntaxError ? 'bad_json' : error.code || error.cause?.code);
    if (task.wait && (accepted || limit.aborted)) slowAt = Date.now() + 60000;
    else retryAt = Date.now() + 60000;
  }
}

// Only invoked by docker exec. Never expose a credential import route over HTTP.
if (import.meta.main) {
  try {
    fs.mkdirSync(folder, {recursive: true, mode: 0o700});
    await exclusive(() => {
      const host = path.join(folder, 'host.json');
      if (!fs.existsSync(host)) atomic(host, 'urn:uuid:' + randomUUID());
      const old = fs.existsSync(file) && read();
      if (process.argv[2] === 'prepare') console.log(JSON.stringify({client_id: old?.client_id}));
      else if (process.argv[2] === 'import') {
        const next = JSON.parse(fs.readFileSync(0, 'utf8'));
        if (old && (old.client_id !== next.client_id || old.subject !== next.subject)) throw Error();
        atomic(file, next);
      } else throw Error();
    });
  } catch { console.error('Could not update ChatGPT connection.'); process.exitCode = 1; }
}
