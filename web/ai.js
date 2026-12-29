import {plan, planMessage} from './plan.js';
import * as db from './store.js'; import {partial} from './levels.js';
import {api, K, Who} from './where.js'; export {K};
export class AiError extends Error { constructor(code) { super({offline: 'You’re offline. You can keep reading; answers need a connection.', owner: 'Answers aren’t available for this account. You can still read and sync.', key: 'Sign in to get answers.', out: 'You’ve been signed out. Sign in again and answers work.', none: 'Answers aren’t available right now.', daily: 'That’s today’s limit for answers. It starts again tomorrow.', slow: 'Too many tries. Wait a few minutes.', busy: 'The companion is busy right now.', task: 'This isn’t available right now.', odd: 'That answer didn’t come out right.'}[code] || 'That didn’t work.'); this.code = code; } }
export async function call(task, p = {}, onText, signal) {
  if (!K.on) throw new AiError(Who.user ? 'owner' : 'key'); if (navigator.onLine === false) throw new AiError('offline'); let r;
  // In the app, the ChatGPT on this device answers: always for a reader, and for the owner while it is signed in.
  const owner = Who.user?.owner === true;
  if (__APP__ && (!owner || plan.connected)) {
    const {TASKS} = await import('../prompts.mjs');
    const t = TASKS[task];
    if (!owner && t.audio) throw new Error(planMessage('audio'));
    // Sound, to be written down or read aloud, stays with the owner's server.
    if (!owner || t && !t.audio) {
      const [instructions, input] = t.make(p);
      signal?.throwIfAborted();
      try {
        const {text} = await plan.run('answer', {instructions, input, schema:t.schema});
        signal?.throwIfAborted();
        if (t.schema) return JSON.parse(text);
        onText?.(text);
        return text;
      } catch (e) {
        signal?.throwIfAborted();
        // The owner has somewhere else to ask, so it is asked without a word.
        if (!owner || !['limit', 'reconnect', 'unsupported', 'unavailable'].includes(e.code || 'unavailable')) throw Object.assign(new Error(planMessage(e.code)), {code:e.code});
      }
    }
  }
  try { r = await api('/api/ai', {method: 'POST', signal, headers: {'content-type': 'application/json'}, body: JSON.stringify({task, ...p})}); } catch (e) { if (signal?.aborted) throw e; throw new AiError('offline'); }
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new AiError(r.status === 401 ? Who.user ? 'out' : 'key' : j.error || 'busy'); }
  const type = r.headers.get('content-type') || '';
  // An answer in levels comes piece by piece. A record mark means that a new try begins, and only the last one counts.
  if (type.includes('json-seq')) {
    const now = () => s.slice(s.lastIndexOf('\x1e') + 1).trim().replace(/^```(json)?|```$/g, ''), rd = r.body.getReader(), d = new TextDecoder(); let s = '', shown = 0;
    try { for (;;) { const {done, value} = await rd.read(); if (done) break; s += d.decode(value, {stream: true}); if (onText && Date.now() - shown > 60) { shown = Date.now(); const v = partial(now()); if (v) onText(v); } } } catch (e) { if (signal?.aborted) throw e; throw new AiError('busy'); }
    let j; try { j = JSON.parse(now()); } catch { throw new AiError('busy'); } if (typeof j?.error === 'string') throw new AiError(j.error); return j;
  }
  if (type.includes('json')) { let j; try { j = await r.json(); } catch (e) { if (signal?.aborted) throw e; throw new AiError('busy'); } if (typeof j?.error === 'string') throw new AiError(j.error); return j; }
  const rd = r.body.getReader(), d = new TextDecoder(); let s = ''; try { for (;;) { const {done, value} = await rd.read(); if (done) break; s += d.decode(value, {stream: true}); onText?.(s); } } catch (e) { if (signal?.aborted) throw e; throw new AiError('busy'); } return s;
}

// Asks for an answer in levels. `read` turns what came into something to show, also while half of it is here.
// A server from before levels knows only the `older` request, and `old` turns that answer into the same thing.
export async function inLevels(task, p, {read, on, older, old}) {
  const show = f => on && (r => { const v = f(r); if (v) on(v); });
  try { return read(await call(task, p, show(read))); } catch (e) { if (e.code !== 'task') throw e; return old(await call(older, p, show(old))); }
}

// ---------- finding related passages, on the device ----------
const STOP = new Set('the and for that with this from have not but his her they was were are you had him she which their been who what when there would could should will than then them these those into upon only very such some more most other any all one our out over also about because being does did has its it’s how why where while after before again same said says may might must shall thou thee thy hath doth unto que los las una por con para del como más pero sus este esta esto son ser fue hay muy sin sobre entre cuando todo'.split(' '));
const stem = w => w.length > 5 ? w.replace(/(ations?|ingly|edly|ness|ments?|ing|ies|ed|es|ly|s|’s|'s)$/, '') : w.replace(/(’s|'s|s)$/, '');
export const toks = s => (s.toLowerCase().match(/[\p{L}][\p{L}’']{2,}/gu) || []).filter(w => !STOP.has(w)).map(stem);
const cache = new Map(); export const forget = id => cache.delete(id);
export async function paras(b, upto) {
  let all = cache.get(b.id); if (!all) { all = []; const ss = await db.secsOf(b.id, b.lens.length); ss.forEach((s, n) => { let a = 0; for (const t of s.text.split('\n')) { if (t.length > 70) { const q = toks(t); all.push({b: b.id, s: n, a, z: a + t.length, text: t, q, set: new Set(q)}); } a += t.length + 1; } }); if (cache.size > 6) cache.delete(cache.keys().next().value); cache.set(b.id, all); }
  return upto ? all.filter(p => p.s < upto.s || p.s === upto.s && p.z <= upto.o) : all;
}
export function rank(list, query, n = 8, need = 1) {
  const q = [...new Set(query)], N = list.length || 1, idf = {}; for (const t of q) { let c = 0; for (const p of list) if (p.set.has(t)) c++; idf[t] = c ? Math.log(1 + (N - c + .5) / (c + .5)) : 0; }
  return list.map(p => { let s = 0, m = 0; for (const t of q) if (p.set.has(t)) { m++; const f = p.q.filter(x => x === t).length; s += idf[t] * f * 2.2 / (f + 1.2 * (.4 + .6 * p.q.length / 60)); } return {p, s: m >= need ? s : 0}; }).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, n).map(x => x.p);
}

// ---------- voice ----------
export async function recorder(onLevel) {
  const st = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}}), AC = window.AudioContext || window.webkitAudioContext, cx = new AC(); await cx.resume(); const an = cx.createAnalyser(); an.fftSize = 512; cx.createMediaStreamSource(st).connect(an);
  const mr = new MediaRecorder(st), ch = []; mr.ondataavailable = e => e.data.size && ch.push(e.data); mr.start(250); const buf = new Uint8Array(an.fftSize); let on = true, loud = 0, quiet = 0, last = performance.now(), auto; const t0 = last;
  const tick = () => { if (!on) return; an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128) / 128); onLevel(m); const n = performance.now(), dt = n - last; last = n; if (m > .09) { loud += dt; quiet = 0; } else quiet += dt; if ((loud > 350 && quiet > 1500) || n - t0 > 30000) auto?.(); else requestAnimationFrame(tick); }; tick();
  const end = () => { on = false; st.getTracks().forEach(t => t.stop()); };
  return {onSilence: f => auto = f, cancel() { end(); try { mr.stop(); } catch {} cx.close(); }, async stop() { end(); await new Promise(r => { mr.onstop = r; mr.stop(); }); const a = await cx.decodeAudioData(await new Blob(ch, {type: mr.mimeType}).arrayBuffer()), o = new OfflineAudioContext(1, Math.max(1, Math.ceil(a.duration * 16000)), 16000), s = o.createBufferSource(); s.buffer = a; s.connect(o.destination); s.start(); const pcm = (await o.startRendering()).getChannelData(0); cx.close(); return wav(pcm); }};
}
function wav(f) { const b = new DataView(new ArrayBuffer(44 + f.length * 2)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); b.setUint32(4, 36 + f.length * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 16000, true); b.setUint32(28, 32000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, f.length * 2, true); f.forEach((x, i) => b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true)); const u = new Uint8Array(b.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }
