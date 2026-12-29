import {call} from './ai.js';
import * as db from './store.js';
import {hashOf} from './epub.js';
import {localSpeech} from './local-speech.js';

const SAMPLE_RATE = 24000;
let context;
let retryAfter = 0;

// Resume during the play gesture so audio can start after the request completes.
export function unlockNarration() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return null;
  try {
    context ||= new Audio();
    context.resume().catch(() => {});
    return context;
  } catch {
    return null;
  }
}

export async function narrationBuffer(audio, {book, mode, cloud, ...passage}, signal) {
  try {
    if (mode === 'auto') {
      const key = 'voice/' + book + '/' + await hashOf(new TextEncoder().encode(JSON.stringify(passage)));
      let pcm = await db.get('kv', key).catch(() => null);
      signal.throwIfAborted();
      if (!pcm && cloud && Date.now() >= retryAfter && navigator.onLine !== false) {
        const request = new AbortController();
        const cancel = () => request.abort();
        signal.addEventListener('abort', cancel, {once: true});
        const timeout = setTimeout(cancel, 25000);
        try {
          const reply = await call('narrate', passage, undefined, request.signal);
          signal.throwIfAborted();
          const bytes = Uint8Array.from(atob(reply.audio), c => c.charCodeAt(0));
          if (!bytes.length || bytes.length % 2) throw new Error('Invalid narration audio');
          pcm = new Blob([bytes]);
          await db.cacheNarration(book, key, pcm).catch(() => {});
        } catch (error) {
          signal.throwIfAborted();
          retryAfter = Date.now() + (error.code === 'daily' ? 15 : 2) * 60000;
        } finally {
          clearTimeout(timeout);
          signal.removeEventListener('abort', cancel);
        }
      }
      if (pcm) {
        const view = new DataView(await pcm.arrayBuffer());
        const buffer = audio.createBuffer(1, view.byteLength / 2, SAMPLE_RATE);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
        return buffer;
      }
    }
    signal.throwIfAborted();
    const samples = await localSpeech(passage.text, passage.lang, signal, {download: mode === 'kokoro' || (cloud && navigator.onLine !== false && Date.now() < retryAfter)});
    if (!samples?.length || signal.aborted) return null;
    const buffer = audio.createBuffer(1, samples.length, SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);
    return buffer;
  } catch {
    return null;
  }
}
