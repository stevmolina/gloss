import fs from 'node:fs'; import {build} from 'esbuild'; import crypto from 'node:crypto';
// `node build.mjs` makes the website in dist. `node build.mjs app` makes the copy inside the iPhone app: the same reader, with answers from the live server and no service worker.
// `node build.mjs mac` makes the copy inside the Mac app, in dist-mac: an app like the iPhone's, with web/mac-core.js where Capacitor would be.
// DRIVE=1 lets the checks of the Mac app look into the page (scripts/mac.sh test). It is never set for a release.
const MAC = process.argv[2] === 'mac', APP = MAC || process.argv[2] === 'app', DRIVE = MAC && process.env.DRIVE === '1', LIVE = new URL(process.env.GLOSS_API || 'https://gloss.stevmolina.com/api/ai').origin, D = MAC ? 'dist-mac' : APP ? 'dist-app' : 'dist', r = f => fs.readFileSync('web/' + f, 'utf8'), nm = f => `node_modules/${f}`;
fs.rmSync(D, {recursive: true, force: true}); for (const d of ['a', 'f', 'samples', ...(APP ? [] : ['icons'])]) fs.mkdirSync(`${D}/${d}`, {recursive: true});
const F = [['Literata Variable','200 900','normal','@fontsource-variable/literata','literata-latin-wght-normal'],['Literata Variable','200 900','italic','@fontsource-variable/literata','literata-latin-wght-italic'],['Schibsted Grotesk Variable','400 900','normal','@fontsource-variable/schibsted-grotesk','schibsted-grotesk-latin-wght-normal'],['EB Garamond Variable','400 800','normal','@fontsource-variable/eb-garamond','eb-garamond-latin-wght-normal'],['EB Garamond Variable','400 800','italic','@fontsource-variable/eb-garamond','eb-garamond-latin-wght-italic'],['Atkinson Hyperlegible Next Variable','200 800','normal','@fontsource-variable/atkinson-hyperlegible-next','atkinson-hyperlegible-next-latin-wght-normal'],['Atkinson Hyperlegible Next Variable','200 800','italic','@fontsource-variable/atkinson-hyperlegible-next','atkinson-hyperlegible-next-latin-wght-italic'],['Source Serif 4 Variable','200 900','normal','@fontsource-variable/source-serif-4','source-serif-4-latin-wght-normal'],['Source Serif 4 Variable','200 900','italic','@fontsource-variable/source-serif-4','source-serif-4-latin-wght-italic'],['Geist Variable','100 900','normal','@fontsource-variable/geist','geist-latin-wght-normal'],['Hanken Grotesk Variable','100 900','normal','@fontsource-variable/hanken-grotesk','hanken-grotesk-latin-wght-normal'],['Instrument Sans Variable','400 700','normal','@fontsource-variable/instrument-sans','instrument-sans-latin-wght-normal'],['Roboto','500','normal','@fontsource/roboto','roboto-latin-500-normal'],['Young Serif','400','normal','@fontsource/young-serif','young-serif-latin-400-normal']];
let ff = ''; for (const f of F) { fs.copyFileSync(nm(`${f[3]}/files/${f[4]}.woff2`), `${D}/f/${f[4]}.woff2`); ff += `@font-face{font-family:'${f[0]}';font-weight:${f[1]};font-style:${f[2]};font-display:swap;src:url(/f/${f[4]}.woff2) format('woff2')}`; }
// The version in About is the number in package.json.
const VERSION = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;
const h = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 10), mic = `/a/mic-${h(r('mic.js'))}.js`; fs.writeFileSync(D + mic, r('mic.js')); // The browser loads it by itself, next to the sound.
const o = {bundle: true, minify: true, write: false, charset: 'utf8', target: ['safari17', 'chrome110'], ...(MAC ? {alias: {'@capacitor/core': './web/mac-core.js'}} : {}), define: {__MIC__: JSON.stringify(mic), __APP__: String(APP), __MAC__: String(MAC), __DRIVE__: String(DRIVE), __SERVER__: JSON.stringify(APP ? LIVE : ''), __VERSION__: JSON.stringify(VERSION)}};
// What opens a PDF is its own set of files, named by what is in them, and only fetched by someone who adds one.
const pdf = await Promise.all([['read', 'pdf-engine'], ['worker', 'pdf-worker'], ['flow', 'pdf-flow-worker']].map(async ([to, from]) => [to, (await build({...o, entryPoints: [`web/${from}.js`], format: 'esm', external: ['module', 'fs', 'url'], legalComments: 'none'})).outputFiles[0].text]));
const pdfDir = `/pdf/${crypto.createHash('sha1').update(pdf.map(p => p[1]).join('')).digest('hex').slice(0, 10)}/`; fs.mkdirSync(D + pdfDir, {recursive: true}); for (const [name, text] of pdf) fs.writeFileSync(D + pdfDir + name + '.js', text);
fs.writeFileSync(D + pdfDir + 'licenses.txt', 'PDF.js (Mozilla), Apache 2.0\n' + fs.readFileSync(nm('pdfjs-dist/LICENSE'), 'utf8'));
o.define.__PDF__ = JSON.stringify(pdfDir);
const js = (await build({...o, entryPoints: ['web/app.js'], format: 'esm'})).outputFiles[0].text, css = ff + (await build({...o, stdin: {contents: r('app.css') + r('profile.css') + r('book.css') + r('comfort.css') + r('scene.css') + r('pictures.css') + (MAC ? r('mac.css') : '') + ['people', 'shared', 'margin', 'along'].map(f => r(f + '.css')).join(''), loader: 'css'}})).outputFiles[0].text;
const jn = `/a/${h(js)}.js`, cn = `/a/${h(css)}.css`; fs.writeFileSync(D + jn, js); fs.writeFileSync(D + cn, css);
// The person can choose their own server, so the app may fetch from any https address. Scripts still come only from inside the app.
const CSP = `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self' https: wss://generativelanguage.googleapis.com${MAC ? ' ipc: http://ipc.localhost' : ''}${LIVE.startsWith('http:') ? ' ' + LIVE : ''}; media-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'`;
let page = r('index.html').replace('/app.css', cn).replace('/app.js', jn); if (APP) page = page.replace(/<link rel="(manifest|apple-touch-icon|icon)"[^>]*>/g, '').replace('viewport-fit=cover', 'maximum-scale=1,user-scalable=no,viewport-fit=cover').replace('<meta name="viewport"', `<meta http-equiv="content-security-policy" content="${CSP}"><meta name="viewport"`);
fs.writeFileSync(D + '/index.html', page); for (const f of fs.readdirSync('samples')) fs.copyFileSync('samples/' + f, `${D}/samples/${f}`);
console.log(jn, (js.length / 1024 | 0) + 'k', cn, (css.length / 1024 | 0) + 'k', pdfDir, pdf.map(([n, t]) => n + ' ' + (t.length / 1024 | 0) + 'k').join(' '));

// Pin and verify the offline narrator. Only a reader who uses it downloads these files on web.
const offline = D + '/voice/v1';
fs.mkdirSync(offline, {recursive:true});
fs.mkdirSync(nm('.kokoro'), {recursive:true});
for (const [file, digest] of Object.entries({
  'tokenizer.json':'77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34',
  'voices/af_heart.bin':'d583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b',
  'voices/ef_dora.bin':'f66ec66bd295acb18372e37008533a9a3228483ccd294e7538d5d9294ac9a532',
  'onnx/model_quantized.onnx':'fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478'
})) {
  const name = file.split('/').pop(), cached = nm('.kokoro/' + name);
  const valid = bytes => crypto.createHash('sha256').update(bytes).digest('hex') === digest;
  if (!fs.existsSync(cached) || !valid(fs.readFileSync(cached))) {
    const response = await fetch('https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/' + file);
    if (!response.ok) throw Error('Voice download failed: ' + name);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!valid(bytes)) throw Error('Voice checksum failed: ' + name);
    fs.writeFileSync(cached, bytes);
  }
  fs.copyFileSync(cached, offline + '/' + name);
}
const wasm = 'ort-wasm-simd-threaded.wasm';
fs.copyFileSync(nm('onnxruntime-web/dist/' + wasm), offline + '/' + wasm);
await build({...o, write:true, entryPoints:['web/voice-worker.js'], format:'esm', outfile:offline+'/reader.js'});
fs.copyFileSync(nm('onnxruntime-web/dist/ort-wasm-simd-threaded.mjs'), offline + '/ort.js');
for (const f of fs.readdirSync(nm('misaki-js/data'))) {
  if (!f.includes('gb')) fs.copyFileSync(nm('misaki-js/data/' + f), offline + '/' + f);
}
fs.copyFileSync(nm('misaki-js-es-data/es-protophone.bin'), offline + '/es-protophone.bin');
const notices = ['misaki-js/LICENSE','misaki-js/NOTICE','misaki-js/THIRD_PARTY_NOTICES.md','misaki-js/licenses/phonemis-MIT.txt','misaki-js/licenses/spacy.txt','misaki-js-es-data/LICENSE'];
fs.writeFileSync(offline + '/licenses.txt', 'Kokoro-82M v1.0 (hexgrad, ONNX Community), Apache 2.0\n' +
  notices.map(f => f + '\n' + fs.readFileSync(nm(f),'utf8')).join('\n'));
// The privacy and help pages are plain pages of the website. The app opens them there.
if (!APP) for (const f of fs.readdirSync('web/pages')) fs.copyFileSync('web/pages/' + f, `${D}/${f}`);
if (!APP) { fs.copyFileSync('web/manifest.webmanifest', D + '/manifest.webmanifest'); for (const f of fs.readdirSync('web/icons')) fs.copyFileSync('web/icons/' + f, `${D}/icons/${f}`); const pre = ['/', jn, cn, '/manifest.webmanifest', '/icons/icon-192.png', ...fs.readdirSync(D + '/f').map(f => '/f/' + f)]; fs.writeFileSync(D + '/sw.js', r('sw.js').replace('__VOICE_FILES__', JSON.stringify(fs.readdirSync(offline).filter(f => !f.endsWith('.txt')))).replace('__V__', h(js + css + r('index.html') + r('sw.js'))).replace('__PRE__', JSON.stringify(pre))); }
