// Runs next to the sound of the page: turns what the microphone hears into 16-bit samples at 16,000 a second, in pieces of 40 ms.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.out = new Int16Array(640); this.n = 0; this.at = 0; this.sum = 0; this.k = 0; }
  process([[x]]) {
    if (!x) return true; const step = sampleRate / 16000;
    for (const v of x) {
      this.sum += v; this.k++; this.at++; if (this.at < step) continue; this.at -= step;
      const s = Math.max(-1, Math.min(1, this.sum / this.k)); this.sum = this.k = 0; this.out[this.n++] = s * 32767;
      if (this.n === this.out.length) { this.port.postMessage(this.out.buffer, [this.out.buffer]); this.out = new Int16Array(640); this.n = 0; }
    }
    return true;
  }
}
registerProcessor('mic', Mic);
