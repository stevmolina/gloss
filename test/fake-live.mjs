// Stands in for the voice service in the checks: hands out a pass, says hello, "hears" a question after a second and a half of sound, looks in the book, and answers.
import crypto from 'node:crypto';
const passes = new Map(), J = JSON.stringify, rate = 24000;
const tone = (s, hz) => { const b = Buffer.alloc(s * rate * 2); for (let i = 0; i < b.length / 2; i++) b.writeInt16LE(Math.sin(i / rate * hz * 6.28) * 5000 * (0.6 + 0.4 * Math.sin(i / rate * 20)), i * 2); return b.toString('base64'); };
export const seen = {setups: [], tools: [], sound: 0, refused: 0};
export function pass(q, r, body) { if (q.method !== 'POST' || !q.url.endsWith('/auth_tokens')) return false; const name = 'auth_tokens/' + crypto.randomUUID(); passes.set(name, body); seen.setups.push(body.bidiGenerateContentSetup); r.writeHead(200, {'content-type': 'application/json'}); r.end(J({name})); return true; }
export function live(server) {
  server.on('upgrade', (q, s) => {
    const t = new URL(q.url, 'http://x').searchParams.get('access_token'); if (!passes.delete(t)) { seen.refused++; return s.end('HTTP/1.1 403 Forbidden\r\n\r\n'); }
    s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`); s.on('error', () => {});
    // The real one sends its text as binary pieces, so this one does too.
    const send = o => { if (s.destroyed) return; const b = Buffer.from(J(o)), h = b.length < 126 ? Buffer.from([0x82, b.length]) : b.length < 65536 ? Buffer.from([0x82, 126, b.length >> 8, b.length & 255]) : (() => { const x = Buffer.alloc(10); x[0] = 0x82; x[1] = 127; x.writeBigUInt64BE(BigInt(b.length), 2); return x; })(); s.write(Buffer.concat([h, b])); };
    const say = (text, sec, hz, end = true) => { const w = text.match(/\S+\s*/g); for (let i = 0; i < w.length; i += 4) send({serverContent: {outputTranscription: {text: w.slice(i, i + 4).join('')}}}); send({serverContent: {modelTurn: {parts: [{inlineData: {mimeType: 'audio/pcm;rate=24000', data: tone(sec, hz)}}]}}}); if (end) { send({serverContent: {generationComplete: true}}); send({serverContent: {turnComplete: true}}); } };
    let frames = 0, turn = 0;
    const got = m => {
      if (m.setup) return send({setupComplete: {}}); if (m.realtimeInput?.text) { seen.hello = m.realtimeInput.text; return say('Hello. You are with the guests and their doubts. What is on your mind?', 1.2, 180); }
      if (m.realtimeInput?.audio) { seen.sound++; frames++; if (turn === 0 && frames === 50) { turn = 1; send({serverContent: {inputTranscription: {text: 'Why do they '}}}); send({serverContent: {inputTranscription: {text: 'doubt him?'}}}); send({toolCall: {functionCalls: [{name: 'look_in_book', id: 'c1', args: {query: 'Filby Time Traveller clever believed'}}]}}); }
        if (turn === 2 && frames >= 130) { turn = 3; send({serverContent: {interrupted: true}}); send({serverContent: {inputTranscription: {text: 'And Filby?'}}}); say('Filby is plain, so they would trust him.', 1.4, 200); } }
      if (m.toolResponse) { seen.tools.push(m.toolResponse.functionResponses[0]); turn = 2; frames = 60; say('They doubt him because he is too clever. He has fooled them before, so even a true thing looks like a trick.', 6, 160); }
    };
    let buf = Buffer.alloc(0); s.on('data', d => { buf = Buffer.concat([buf, d]); for (;;) { if (buf.length < 6) return; const op = buf[0] & 15; let n = buf[1] & 127, o = 2; if (n === 126) { n = buf.readUInt16BE(2); o = 4; } else if (n === 127) { n = Number(buf.readBigUInt64BE(2)); o = 10; } if (buf.length < o + 4 + n) return; const k = buf.subarray(o, o + 4), b = Buffer.from(buf.subarray(o + 4, o + 4 + n)); for (let i = 0; i < n; i++) b[i] ^= k[i & 3]; buf = buf.subarray(o + 4 + n); if (op === 8) { seen.closed = true; s.end(); return; } if (op === 1) got(JSON.parse(b)); } });
  });
}
