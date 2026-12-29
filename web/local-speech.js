// Keep inference off the reader thread. A stopped request must never start playback.
let worker, idle, queue = Promise.resolve();
function release() { worker?.terminate(); worker = null; }
export async function localSpeech(text, lang, signal, {download = false} = {}) {
  const language = lang?.toLowerCase().split('-')[0];
  if (!['en','es'].includes(language)) return Promise.resolve(null);
  if (!__APP__ && !download) {
    const cache = await caches.open('voice-v1');
    if (!await cache.match('/voice/v1/model_quantized.onnx')) return null;
  }
  queue = queue.then(() => new Promise(resolve => {
    if (signal?.aborted) return resolve(null);
    clearTimeout(idle);
    const done = pcm => {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', cancel);
      if (!pcm) release();
      else idle = setTimeout(release, 90000);
      resolve(pcm);
    };
    const cancel = () => done(null), timeout = setTimeout(cancel, 90000);
    try {
      worker ??= new Worker('/voice/v1/reader.js', {type:'module'});
      worker.onerror = cancel;
      worker.onmessage = e => done(e.data);
      signal?.addEventListener('abort', cancel, {once:true});
      worker.postMessage({text, language});
    } catch { cancel(); }
  }));
  return queue;
}
