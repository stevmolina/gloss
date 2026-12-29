import {fromUrl as englishVoice} from 'misaki-js';
import {fromUrl as spanishVoice} from 'misaki-js/es';
import {env, InferenceSession, Tensor} from 'onnxruntime-web/wasm';

env.wasm.numThreads = 1;
env.wasm.wasmPaths = {mjs:new URL('ort.js', self.location.href).href, wasm:new URL('ort-wasm-simd-threaded.wasm', self.location.href).href};
const assets = new Map();
function load(name) {
  if (!assets.has(name)) assets.set(name, fetch(name).then(r => {
    if (!r.ok) throw Error('Voice download failed');
    return r.arrayBuffer();
  }));
  return assets.get(name);
}
let session, english, spanishModel;
async function narrate(text, language) {
  const spanish = language === 'es';
  const style = new Float32Array(await load(spanish ? 'ef_dora.bin' : 'af_heart.bin'));
  const vocab = JSON.parse(new TextDecoder().decode(await load('tokenizer.json'))).model.vocab;
  if (!session) {
    session = await InferenceSession.create(await load('model_quantized.onnx'), {executionProviders:['wasm']});
    assets.delete('model_quantized.onnx');
  }
  const phonemize = spanish
    ? spanishModel ??= await spanishVoice(new URL('es-protophone.bin', self.location.href))
    : english ??= await englishVoice('./')('us');
  let remaining = phonemize(text), length = 0;
  const chunks = [];
  while (remaining.length) {
    const end = remaining.length <= 460 ? remaining.length : remaining.lastIndexOf(' ', 460);
    const cut = end > 0 ? end : 460;
    const ids = Array.from(remaining.slice(0, cut), c => vocab[c]).filter(Number.isInteger);
    remaining = remaining.slice(cut).trimStart();
    if (!ids.length) continue;
    const start = ids.length * 256;
    const result = await session.run({
      input_ids: new Tensor('int64', BigInt64Array.from([0,...ids,0], BigInt), [1,ids.length+2]),
      style: new Tensor('float32', style.slice(start,start+256), [1,256]),
      speed: new Tensor('float32', Float32Array.of(1), [1])
    });
    const pcm = result[session.outputNames[0]].data;
    chunks.push(pcm);
    length += pcm.length;
  }
  if (!length) throw Error('Empty voice');
  const out = new Float32Array(length);
  let at = 0;
  for (const chunk of chunks) { out.set(chunk, at); at += chunk.length; }
  return out;
}
self.onmessage = async ({data}) => {
  try {
    const pcm = await narrate(data.text, data.language);
    self.postMessage(pcm, [pcm.buffer]);
  } catch { self.postMessage(null); }
};
