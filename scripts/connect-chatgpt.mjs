// Run on the computer with the browser. No token is written to this computer.
import {spawnSync} from 'node:child_process';
import {randomUUID, randomBytes, createHash, createPublicKey, verify} from 'node:crypto';
import {createServer} from 'node:http';
import fs from 'node:fs';
import {homedir} from 'node:os';
import {atomic, issuer, resource, exchange, record} from '../chatgpt.mjs';

function remote(action, input = '') {
  const [, , host, container] = process.argv;
  if (!/^[a-zA-Z0-9_][a-zA-Z0-9_.@-]*$/.test(host || '') || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(container || '')) throw Error();
  const args = ['docker', 'exec', '-i', container, 'node', 'chatgpt.mjs', action];
  const result = spawnSync(...(host === 'local' ? ['docker', args.slice(1)] : ['ssh', ['-T', host, ...args]]),
    {input, encoding: 'utf8', timeout: 30000});
  if (result.status !== 0) throw Error();
  return result.stdout;
}

async function json(url, headers) {
  const r = await fetch(url, {headers, redirect: 'error', signal: AbortSignal.timeout(10000)});
  if (!r.ok) throw Error();
  return r.json();
}

export async function identity(jwt, client, nonce) {
  const [header, payload, signature, extra] = jwt.split('.');
  const decode = s => JSON.parse(Buffer.from(s, 'base64url'));
  const {kid, alg} = decode(header);
  if (extra !== undefined || !kid || alg !== 'RS256') throw Error();
  const config = await json(issuer + '/.well-known/openid-configuration');
  if (config.issuer !== issuer || new URL(config.jwks_uri).protocol !== 'https:') throw Error();
  const {keys} = await json(config.jwks_uri);
  const key = keys.find(k => k.kid === kid && k.kty === 'RSA');
  if (!key || !verify('RSA-SHA256', Buffer.from(header + '.' + payload),
    createPublicKey({key, format: 'jwk'}), Buffer.from(signature, 'base64url'))) throw Error();
  const claims = decode(payload);
  if (claims.iss !== issuer || ![claims.aud].flat().includes(client) || (claims.azp && claims.azp !== client)
    || !(claims.exp > Date.now()/1000) || claims.nonce !== nonce || !claims.sub) throw Error();
  return claims.sub;
}

async function connect() {
  const old = JSON.parse(remote('prepare'));
  const dir = homedir() + '/.config/gloss';
  fs.mkdirSync(dir, {recursive: true, mode: 0o700});
  const host = dir + '/host.json';
  if (!fs.existsSync(host)) atomic(host, 'urn:uuid:' + randomUUID());
  const random = () => randomBytes(32).toString('base64url');
  const state = random(), nonce = random(), code_verifier = random();
  const server = createServer();
  try {
    await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
    const origin = 'http://127.0.0.1:' + server.address().port;
    const redirect_uri = origin + '/auth/callback';
    const params = new URLSearchParams({
      ...(old.client_id ? {client_id: old.client_id} : {client_id: 'dynamic_agent_client', agent_name_hint: 'Gloss'}),
      ext_agent_host_id: JSON.parse(fs.readFileSync(host)), response_type: 'code', redirect_uri, resource,
      state, nonce, scope: 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct',
      code_challenge_method: 'S256', code_challenge: createHash('sha256').update(code_verifier).digest('base64url')
    });
    let taken = false;
    await new Promise((ok, fail) => {
      const timer = setTimeout(fail, 180000);
      timer.unref();
      server.on('request', async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Referrer-Policy', 'no-referrer');
        const url = new URL(origin + req.url), q = url.searchParams;
        if (taken || req.method !== 'GET' || req.headers.host !== new URL(origin).host ||
          url.pathname !== '/auth/callback' || q.get('state') !== state) return res.writeHead(400).end();
        taken = true;
        try {
          const client_id = q.get('client_id') || old.client_id, code = q.get('code');
          if (q.has('error') || !code || !client_id || client_id === 'dynamic_agent_client' ||
            (old.client_id && client_id !== old.client_id)) throw Error();
          const tokens = await exchange({grant_type: 'authorization_code', client_id, code, code_verifier, redirect_uri});
          const subject = await identity(tokens.id_token, client_id, nonce);
          const saved = record({subject, client_id, id_token: tokens.id_token}, tokens);
          const {models} = await json(resource + '/models', {authorization: 'Bearer ' + saved.access_token});
          const visible = models.filter(m => m.visibility === 'list');
          const model = visible.find(m => m.slug === process.argv[4]) || (!process.argv[4] && visible.find(m => m.slug.endsWith('-sol')));
          if (!model) throw Error();
          remote('import', JSON.stringify({...saved, model: model.slug}));
          res.writeHead(200, {'content-type': 'text/plain; charset=utf-8'}).end('Gloss connected. Eligible owner requests use your ChatGPT plan. Manage limits in ChatGPT Settings → Usage. Gemini covers unavailable answers.');
          ok();
        } catch { res.writeHead(400).end('Connection failed. Check ChatGPT permissions.'); fail(); }
      });
      const opened = spawnSync(process.platform === 'darwin' ? 'open' : 'xdg-open',
        [issuer + '/api/accounts/authorize?' + params], {stdio: 'ignore', timeout: 10000});
      if (opened.status !== 0) fail();
    });
  } finally { server.close(); }
}

if (import.meta.main) connect().catch(() => {
  console.error('Connection failed. Check Docker access, browser consent and model availability.');
  process.exitCode = 1;
});
