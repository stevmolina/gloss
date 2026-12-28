// Simulator only. No provider traffic or persisted keys. Bind strictly to IPv4 loopback.
import {pathToFileURL} from 'node:url';
import http from 'node:http';
import {generateKeyPairSync, randomUUID, sign, createHash} from 'node:crypto';
import {once} from 'node:events';

export async function fake(port = 0) {
  const {publicKey, privateKey} = generateKeyPairSync('rsa', {modulusLength: 2048});
  const jwk = {...publicKey.export({format: 'jwk'}), kid: 'fixture', alg: 'RS256', use: 'sig'};
  const enc = x => Buffer.from(JSON.stringify(x)).toString('base64url');
  const client = 'oaiapp_fixture', resource = 'https://api.openai.com/v1';
  const codes = new Map(), sessions = new Map(), access = new Set();
  const counts = {fresh: 0, renewed: 0, replies: 0, revoked: 0};
  let mode = 'ok', host;
  const server = http.createServer(async (req, res) => {
    const {pathname, searchParams: q} = new URL(req.url, origin);
    const json = (obj, status = 200) => res.writeHead(status, {'Content-Type':'application/json'}).end(JSON.stringify(obj));
    const reject = () => json({error: 'invalid_grant'}, 400);
    let body = '';
    for await (const chunk of req) body += chunk;
    const f = new URLSearchParams(body);
    if (pathname === '/mode' && req.method === 'POST') { mode = body; return json(counts); }
    if (pathname === '/counts') return json(counts);
    if (pathname === '/.well-known/openid-configuration') return json({issuer: origin, jwks_uri: origin+'/.well-known/jwks.json', revocation_endpoint: origin+'/api/accounts/oauth/revoke'});
    if (pathname === '/.well-known/jwks.json') return json({keys: [jwk]});
    if (pathname === '/api/accounts/authorize') {
      const first = q.get('client_id') === 'dynamic_agent_client';
      if (first ? q.get('agent_name_hint') !== 'Gloss' : q.get('client_id') !== client || q.has('agent_name_hint')) return reject();
      if (!q.get('ext_agent_host_id') || host && host !== q.get('ext_agent_host_id')) return reject();
      host = q.get('ext_agent_host_id');
      const redirect = q.get('redirect_uri');
      if (!/^http:\/\/127\.0\.0\.1:\d+\/auth\/callback$/.test(redirect) || q.get('resource') !== resource ||
          q.get('response_type') !== 'code' || !q.get('nonce') || !q.get('state') || q.get('code_challenge_method') !== 'S256') return reject();
      const back = new URL(redirect);
      back.searchParams.set('state', q.get('state'));
      if (mode === 'decline') back.searchParams.set('error', 'access_denied');
      else {
        const code = randomUUID();
        codes.set(code,q);
        back.searchParams.set('code', code);
        if (first) back.searchParams.set('client_id', client);
      }
      return res.writeHead(302,{location: back.href}).end();
    }
    if (pathname === '/api/accounts/oauth/revoke') {
      if (f.get('client_id') !== client || !sessions.delete(f.get('token'))) return reject();
      counts.revoked++; return res.end();
    }
    if (pathname === '/api/accounts/oauth/token') {
      if (f.get('client_id') !== client || f.get('resource') !== resource || f.has('client_secret')) return reject();
      let id_token, scope;
      if (f.get('grant_type') === 'authorization_code') {
        const saved = codes.get(f.get('code'));
        codes.delete(f.get('code'));
        if (!saved || saved.get('redirect_uri') !== f.get('redirect_uri') ||
          createHash('sha256').update(f.get('code_verifier') || '').digest('base64url') !== saved.get('code_challenge')) return reject();
        const payload = {iss: origin, sub:'fixture', aud:client, nonce: mode === 'wrongNonce' ? 'wrong' : saved.get('nonce'), exp: Math.floor(Date.now()/1000)+3600};
        const raw = enc({kid:'fixture',alg:'RS256'})+'.'+enc(payload);
        id_token = raw+'.'+sign('RSA-SHA256', Buffer.from(raw), privateKey).toString('base64url');
        scope = mode === 'noScope' ? 'openid email' : saved.get('scope');
        counts.fresh++;
      } else {
        if (f.get('grant_type') !== 'refresh_token' || f.has('scope')) return reject();
        scope = sessions.get(f.get('refresh_token'));
        sessions.delete(f.get('refresh_token'));
        if (!scope || mode === 'revoked') return reject();
        counts.renewed++;
      }
      const refresh_token = randomUUID(), access_token = randomUUID();
      sessions.set(refresh_token,scope); access.add(access_token);
      return json({refresh_token, access_token, id_token, scope, token_type:'Bearer', expires_in: mode === 'short' ? 1 : 3600});
    }
    if (!access.has(req.headers.authorization?.slice(7))) return json({error:'unauthorized'},401);
    if (pathname === '/v1/models') return json({models:[{slug:'fixture-sol', visibility:'list', display_name:'Test model'}]});
    if (pathname !== '/v1/responses') return reject();
    if (mode === 'limit') return json({error:{code:'subscription_sharing_usage_limit_exceeded'}},429);
    if (mode === 'revoked') return json({error:{code:'subscription_sharing_invalid_user'}},401);
    const b = JSON.parse(body);
    if (b.model !== 'fixture-sol' || b.store !== false || b.stream !== true || !Array.isArray(b.input) ||
        !b.instructions || b.input.some(x=>x.role==='system') || 'temperature' in b || 'max_output_tokens' in b) return reject();
    counts.replies++;
    res.writeHead(200,{'Content-Type':'text/event-stream'});
    const event = data => res.write('data: '+JSON.stringify(data)+'\n\n');
    event({type:'response.output_text.delta',delta:'The guests doubt the messenger. '});
    event({type:'response.output_text.delta',delta:'They know the Time Traveller likes tricks.'});
    event({type:'response.completed',response:{status:'completed'}});
    res.end();
  });
  server.listen(port,'127.0.0.1');
  await once(server,'listening');
  const origin = 'http://127.0.0.1:'+server.address().port;
  return {server,origin};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await fake(19191);
