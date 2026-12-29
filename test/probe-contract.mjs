import {fake} from './device-openai.mjs';
import {randomBytes, createHash, createPublicKey, verify} from 'node:crypto';
import assert from 'node:assert/strict';
const {server,origin} = await fake();
const resource = 'https://api.openai.com/v1';
const rand = () => randomBytes(32).toString('base64url');
const post = (path, body) => fetch(origin + path,{method:'POST',body});
const mode = name => post('/mode',name);
const token = fields => post('/api/accounts/oauth/token',new URLSearchParams({resource, client_id:'oaiapp_fixture', ...fields}));
const verifier = rand(), nonce = rand(), state = rand(), redirect_uri = 'http://127.0.0.1:19000/auth/callback';
const query = new URLSearchParams({state, nonce, redirect_uri, agent_name_hint:'Gloss', client_id:'dynamic_agent_client',
  scope:'openid email profile offline_access resource.invoke chatgpt.tokens.use.direct', response_type:'code', resource,
  code_challenge_method:'S256', code_challenge:createHash('sha256').update(verifier).digest('base64url'), ext_agent_host_id:rand()});
async function authorize() {
  const r = await fetch(origin+'/api/accounts/authorize?'+query,{redirect:'manual'});
  assert.equal(r.status,302);
  const p = new URL(r.headers.get('location')).searchParams;
  assert.equal(p.get('state'),state);
  return p;
}
try {
  await mode('decline');
  assert.equal((await authorize()).get('error'),'access_denied');
  await mode('ok');
  const code = (await authorize()).get('code');
  const fields = {code,redirect_uri,code_verifier:verifier,grant_type:'authorization_code'};
  const first = await (await token(fields)).json();
  assert.equal((await token(fields)).status,400);
  const {keys} = await (await fetch(origin+'/.well-known/jwks.json')).json();
  const [a,b,c] = first.id_token.split('.');
  assert(verify('RSA-SHA256', Buffer.from(a+'.'+b), createPublicKey({key:keys[0],format:'jwk'}), Buffer.from(c,'base64url')));
  assert.equal(JSON.parse(Buffer.from(b,'base64url')).nonce,nonce);
  const refresh = refresh_token => token({grant_type:'refresh_token',refresh_token});
  const second = await (await refresh(first.refresh_token)).json();
  assert.equal((await refresh(first.refresh_token)).status,400);
  const answer = () => fetch(origin+'/v1/responses',{method:'POST',headers:{authorization:'Bearer '+second.access_token},
    body:JSON.stringify({input:[{role:'user',content:'example'}],instructions:'Explain',model:'fixture-sol',stream:true,store:false})});
  assert.match(await (await answer()).text(),/response.completed/);
  await mode('limit'); assert.equal((await answer()).status,429);
  await mode('revoked'); assert.equal((await answer()).status,401);
  assert.equal((await refresh(second.refresh_token)).status,400);
  console.log('Stand-in contract passed: consent, signature, nonce, one-use codes, rotation, completion, limit, revocation.');
} finally {server.close();}
