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

// Start after playback has begun. The service worker keeps the download alive
// if the reader switches tabs. The iOS app already contains both voices.
let preparing = false;
export async function prepareOfflineVoice() {
  if (__APP__ || preparing || !navigator.serviceWorker || navigator.onLine === false || navigator.connection?.saveData) return;
  preparing = true;
  try {
    const storage = await navigator.storage?.estimate?.();
    if (storage && storage.quota - storage.usage < 200 * 1024 * 1024) return;
    const registration = await navigator.serviceWorker.ready;
    registration.active?.postMessage('prepare-offline-voice');
  } catch { preparing = false; }
}
