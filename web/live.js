// A live conversation about the book: the reader talks, the companion talks back, and either can interrupt.
// The sound goes straight between this device and the voice service, with a pass for one call that our server asks for. The key stays on the server.
const b64 = buf => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const loud = a => { let s = 0; for (const v of a) s += v * v; return Math.min(1, Math.sqrt(s / (a.length || 1)) / 32768 * 5); };

// What was said, from the pieces that arrive. A turn is what the reader said and the answer to it.
export function transcript() {
  let q = '', a = ''; const turns = [], tidy = s => s.replace(/\s+/g, ' ').trim();
  const close = () => { if (tidy(q) && tidy(a)) turns.push({q: tidy(q), a: tidy(a)}); if (tidy(a)) q = ''; a = ''; };
  return {said(t) { if (tidy(a)) close(); q += t; }, told(t) { a += t; }, close, turns, now: () => ({q: tidy(q), a: tidy(a)})};
}

// Has to start inside a tap, or the phone gives neither the microphone nor sound.
// `pass` gets {url, model} from our server, `look` answers a question from the pages that were read, and `on` hears about the state and the words.
export function call({pass, look, hello, on, worklet}) {
  const AC = window.AudioContext || window.webkitAudioContext, cx = new AC(), log = transcript(), playing = new Set(); let ws, mic, st, node, over = false, muted = false, next = 0, ready = false, lock, state = '', heardLevel = 0; const out = cx.createAnalyser(), wave = new Uint8Array(out.fftSize = 512); out.connect(cx.destination);
  const tell = s => { if (s !== state && !over) on.state?.(state = s); }, send = o => { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); };
  const quiet = () => { for (const s of playing) { s.onended = null; try { s.stop(); } catch {} } playing.clear(); next = 0; };
  const end = why => { if (over) return; log.close(); over = true; quiet(); st?.getTracks().forEach(t => t.stop()); node?.disconnect(); mic?.disconnect(); if (ws) { ws.onclose = null; try { ws.close(); } catch {} } cx.close().catch(() => {}); lock?.release?.().catch?.(() => {}); on.end?.(why, log.turns); };
  const play = data => {
    const raw = atob(data), n = raw.length >> 1, b = cx.createBuffer(1, n, 24000), f = b.getChannelData(0), v = new DataView(Uint8Array.from(raw, c => c.charCodeAt(0)).buffer); for (let i = 0; i < n; i++) f[i] = v.getInt16(i * 2, true) / 32768;
    const s = cx.createBufferSource(); s.buffer = b; s.connect(out); next = Math.max(next, cx.currentTime + .06); s.start(next); next += b.duration; playing.add(s); tell('speaking');
    s.onended = () => { playing.delete(s); if (!playing.size) tell('listening'); };
  };
  const heard = async m => {
    const c = m.serverContent; if (m.setupComplete) { ready = true; tell('listening'); if (hello) send({realtimeInput: {text: hello}}); }
    if (c?.interrupted) { quiet(); log.close(); tell('listening'); }
    if (c?.inputTranscription?.text) { log.said(c.inputTranscription.text); on.words?.(log.now()); }
    if (c?.outputTranscription?.text) { log.told(c.outputTranscription.text); on.words?.(log.now()); }
    for (const p of c?.modelTurn?.parts || []) if (p.inlineData?.data) play(p.inlineData.data);
    if (c?.turnComplete) log.close();
    if (m.toolCall) { tell('looking'); const l = await Promise.all((m.toolCall.functionCalls || []).map(async f => { let passages = []; try { passages = await look(String(f.args?.query || '')); } catch {} return {name: f.name, id: f.id, response: {passages}}; })); send({toolResponse: {functionResponses: l}}); }
    if (m.goAway) end('long');
  };
  tell('connecting'); (async () => { try {
    await Promise.all([cx.resume(), (async () => { st = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}}); })(), cx.audioWorklet.addModule(worklet)]); if (over) { st?.getTracks().forEach(t => t.stop()); return; }
    const {url, model} = await pass(); if (over) return; ws = new WebSocket(url); ws.binaryType = 'arraybuffer';
    ws.onopen = () => send({setup: {model}}); ws.onclose = () => end(ready ? 'lost' : 'busy');
    ws.onmessage = e => { let m; try { m = JSON.parse(typeof e.data === 'string' ? e.data : new TextDecoder().decode(e.data)); } catch { return; } heard(m); };
    mic = cx.createMediaStreamSource(st); node = new AudioWorkletNode(cx, 'mic', {numberOfInputs: 1, numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit'}); mic.connect(node);
    // While it is muted, silence is sent: the service ends a call that sends nothing.
    node.port.onmessage = e => { const a = new Int16Array(e.data); if (muted) a.fill(0); if (!ready || over) return; heardLevel = loud(a); send({realtimeInput: {audio: {data: b64(a.buffer), mimeType: 'audio/pcm;rate=16000'}}}); };
    st.getTracks()[0].onended = () => end('mic'); navigator.wakeLock?.request('screen').then(l => over ? l.release() : lock = l).catch(() => {}); setTimeout(() => { if (!ready) end('busy'); }, 15000);
  } catch (e) { end(/NotAllowed|Security/.test(e.name) ? 'denied' : /NotFound/.test(e.name) ? 'mic' : e.code === 'offline' ? 'offline' : 'busy'); } })();
  return {end: () => end('done'), mute(x) { muted = x; }, level() { if (state !== 'speaking') return ready ? heardLevel : 0; out.getByteTimeDomainData(wave); let m = 0; for (const v of wave) m = Math.max(m, Math.abs(v - 128) / 128); return Math.min(1, m * 1.6); }, get muted() { return muted; }, turns: log.turns};
}

// ---------- the screen ----------
// One circle that moves with the voices, what is being said, and two buttons. When the call ends, all of it is in the thread like any other question.
const SAYS = {connecting: 'Calling…', listening: 'Listening', looking: 'Looking in the book', speaking: 'Speaking', muted: 'You are muted'};
const WHY = {lost: 'The call was cut off.', busy: 'The call didn’t go through. Try again in a moment.', offline: 'You’re offline. A call needs a connection.', denied: 'The microphone is off for Gloss. Turn it on in your settings, or type instead.', mic: 'No microphone found. You can type instead.', long: 'That was a long call. Call again to go on.'};
export function setup({S, $, I, toast, start, ask, look, thread, save, hint, calm}) {
  let now = null; const icon = {mute: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z|M5.500 11a6.500 6.500 0 0 0 13 0|M12 17.500V21', end: 'M6 6l12 12|M18 6L6 18'};
  const state = () => { const l = $('#cs'); if (l && now) l.textContent = SAYS[now.muted && now.state === 'listening' ? 'muted' : now.state]; };
  // The words come faster than they are spoken, so the line shows the last of them.
  const words = ({q, a}) => { const y = $('#cy'), t = $('#ct'); if (y) y.textContent = q; if (t) { t.textContent = a; t.parentNode.scrollTop = 1e6; } };
  function show() {
    const dock = document.createElement('div');
    dock.className = 'call';
    dock.setAttribute('role', 'group');
    dock.setAttribute('aria-label', 'Live conversation');
    dock.innerHTML = `<div class="cw" id="captions" hidden><p id="cy" class="muted"></p><p id="ct"></p></div>
      <button data-a="callMute" aria-pressed="false">${I(icon.mute + '|M3 3l18 18')}<span>Mute</span></button>
      <button class="orb" data-a="captions" aria-label="Live captions" aria-expanded="false" aria-controls="captions"><i></i></button>
      <button data-a="callEnd" aria-label="End conversation">${I(icon.end)}</button>
      <p id="cs" role="status">${SAYS.connecting}</p>`;
    $('#reader').append(dock);
    $('.orb', dock).focus({preventScroll: true});
    begin();
  }
  function begin() {
    const me = now = {state: 'connecting', muted: false}, on = () => now === me && S.kind === 'live', t = thread();
    const live = call({worklet: __MIC__, look, hello: hint(), pass: async () => { me.t = await t; return start(); }, on: {state(s) { me.state = s; if (on()) state(); }, words(w) { if (on()) words(w); }, end(why, turns) { finish(me, why, turns); }}});
    me.live = live;
    const orb = $('.orb'); let size = 0; const tick = () => { if (!on() || !orb.isConnected) return; size += ((me.muted && me.state !== 'speaking' ? 0 : live.level()) - size) * .3; orb.style.setProperty('--l', calm ? '0' : size.toFixed(3)); orb.dataset.s = me.state; requestAnimationFrame(tick); }; tick();
  }
  async function finish(me, why, turns) {
    if (me.done) return; me.done = 1; const here = now === me; if (here) now = null; const t = me.t; if (t && turns.length) { t.qa.push(...turns.map(x => ({q: x.q, txt: x.a, done: true}))); await save(t, turns); }
    if (WHY[why]) toast(WHY[why]); if (here && S.kind === 'live') ask();
  }
  // The sheet closed or shows something else: that hangs up too.
  const drop = () => { $('.call')?.remove(); const me = now; if (!me) return; now = null; me.live.end(); };
  return {drop, on: () => !!now, show, A: {
    captions(b) {
      const box = $('#captions');
      box.hidden = !box.hidden;
      b.setAttribute('aria-expanded', !box.hidden);
      box.scrollTop = box.scrollHeight;
    },
    callEnd() { const me = now; me ? me.live.end() : ask(); }, callMute(b) { if (!now) return; now.muted = !now.muted; now.live.mute(now.muted); b.setAttribute('aria-pressed', now.muted); b.lastChild.textContent = now.muted ? 'Unmute' : 'Mute'; state(); }}};
}
