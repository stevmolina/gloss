// "Draw the scene": the cleaner against hostile drawings in a real browser page, then the whole flow in the app with a server, a stand-in Google and a stand-in model.
// Needs `node build.mjs` first. Usage: PW=.../playwright-core/index.mjs EXE=.../chrome node test/scene.mjs [port] [folder for screenshots]
import assert from 'node:assert/strict'; import {build} from 'esbuild'; import {ART} from './scene-art.mjs';
import {spawn} from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const {chromium} = (m => m.default ?? m)(await import(process.env.PW || 'playwright-core'));
let count = 0; const ok = (name, value = true) => { assert.ok(value, name); count++; console.log('ok   ' + name); };
const browser = await chromium.launch({executablePath: process.env.EXE, args: ['--no-sandbox', '--disable-dev-shm-usage']});

// ---------- the cleaner ----------
const NS = 'http://www.w3.org/2000/svg', XH = 'http://www.w3.org/1999/xhtml';
const GOOD = '<rect x="0" y="0" width="400" height="300" class="s-sky"/><circle cx="200" cy="150" r="40" class="s-near"/><path d="M0 250 L400 250 L400 300 Z" class="s-ground"/>';
const svg = (body, attrs = '') => `<svg xmlns="${NS}" viewBox="0 0 400 300" ${attrs}>${body}</svg>`, bad = body => svg(GOOD + body);
const EVIL = 'http://evil.test/x', HOSTILE = {
  'script element': bad('<script>window.__ran=1</script>'),
  'script with a source': bad(`<script href="${EVIL}.js"/>`),
  'mixed case script': bad('<SCRIPT>window.__ran=1</SCRIPT><ScRiPt>window.__ran=1</ScRiPt>'),
  'onload on the root': svg(GOOD, 'onload="window.__ran=1"'),
  'onload on a shape': bad('<rect x="1" y="1" width="9" height="9" onload="window.__ran=1" onclick="window.__ran=1"/>'),
  'mixed case handler': bad('<rect x="1" y="1" width="9" height="9" OnLoAd="window.__ran=1"/>'),
  'foreignObject': bad(`<foreignObject width="400" height="300"><iframe xmlns="${XH}" src="${EVIL}"></iframe><img xmlns="${XH}" src="${EVIL}.png" onerror="window.__ran=1"/></foreignObject>`),
  'use with a remote file': bad(`<use href="${EVIL}.svg#a"/>`),
  'use with xlink': svg(GOOD + `<use xlink:href="${EVIL}.svg#a"/>`, 'xmlns:xlink="http://www.w3.org/1999/xlink"'),
  'link with javascript:': bad('<a href="javascript:window.__ran=1"><rect x="1" y="1" width="9" height="9"/></a>'),
  'href on a shape': bad('<rect x="1" y="1" width="9" height="9" href="javascript:window.__ran=1"/>'),
  'image from outside': bad(`<image href="${EVIL}.png" width="50" height="50"/>`),
  'image with data:': bad('<image href="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIi8+" width="50" height="50"/>'),
  'style attribute with url()': bad(`<rect x="1" y="1" width="9" height="9" style="fill:url(${EVIL});background:url(${EVIL}.png)"/>`),
  'style element with @import': bad(`<style>@import url(${EVIL}.css); *{fill:url(${EVIL})}</style>`),
  'fill with url()': bad(`<rect x="1" y="1" width="9" height="9" fill="url(${EVIL}#a)" stroke="url(#b)"/>`),
  'filter, mask and clip by url': bad(`<rect x="1" y="1" width="9" height="9" filter="url(${EVIL}#f)" mask="url(${EVIL}#m)" clip-path="url(${EVIL}#c)" marker-end="url(${EVIL}#k)"/>`),
  'defs, gradients and filters': bad(`<defs><linearGradient id="g" href="${EVIL}"/><filter id="f"><feImage href="${EVIL}.png"/></filter></defs>`),
  'animate setting href': bad('<a><animate attributeName="href" values="javascript:window.__ran=1" begin="0s"/><text>x</text></a>'),
  'set and animate on a shape': bad(`<rect x="1" y="1" width="9" height="9"><set attributeName="onload" to="window.__ran=1"/><animate attributeName="fill" values="url(${EVIL})"/></rect>`),
  'billion laughs': `<!DOCTYPE svg [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;"><!ENTITY c "&b;&b;&b;&b;&b;&b;&b;&b;">]>` + svg(GOOD + '<text>&c;</text>'),
  'external entity': `<!DOCTYPE svg [<!ENTITY x SYSTEM "${EVIL}.txt">]>` + svg(GOOD + '<g>&x;</g>'),
  'doctype with a remote DTD': `<!DOCTYPE svg SYSTEM "${EVIL}.dtd">` + svg(GOOD),
  'undeclared entity': bad('<g>&nbsp;</g>'),
  'stylesheet instruction': `<?xml-stylesheet href="${EVIL}.css" type="text/css"?>` + svg(GOOD),
  'nested svg': bad(`<svg onload="window.__ran=1"><script>window.__ran=1</script><rect x="1" y="1" width="9" height="9"/></svg>`),
  'CDATA': bad('<g><![CDATA[<script>window.__ran=1</script>]]></g>'),
  'comment': bad('<!--<script>window.__ran=1</script>-->'),
  'html:script': svg(GOOD + '<html:script>window.__ran=1</html:script>', `xmlns:html="${XH}"`),
  'html namespace as default inside': bad(`<g xmlns="${XH}"><rect/><img src="${EVIL}.png"/><script>window.__ran=1</script></g>`),
  'root in another namespace': `<svg xmlns="${XH}">${GOOD}</svg>`,
  'prefixed svg elements and attributes': `<s:svg xmlns:s="${NS}" xmlns:e="urn:e"><s:rect x="0" y="0" width="90" height="90" e:onload="window.__ran=1"/><s:circle cx="9" cy="9" r="5"/><s:circle cx="30" cy="9" r="5"/><s:script>window.__ran=1</s:script></s:svg>`,
  'other xmlns on the root': svg(GOOD, `xmlns:ev="http://www.w3.org/2001/xml-events" ev:event="load" id="x" class="x" data-x="1" style="background:url(${EVIL})"`),
  'id, data and class of our app': bad('<rect x="1" y="1" width="9" height="9" id="sheet" data-a="close" class="btn scrim" tabindex="0"/>'),
  'huge numbers': bad('<rect x="1e308" y="-99999999999" width="999999999" height="2001"/><circle cx="1" cy="1" r="1e9"/>'),
  'NaN and Infinity': bad('<rect x="NaN" y="Infinity" width="-Infinity" height="0x10"/><circle cx="calc(1px)" cy="50%" r="-5"/>'),
  'huge numbers in a path': bad('<path d="M0 0 L99999999 5 L1e999 1"/><polygon points="0,0 100000,1 1,100000"/>'),
  'script in a path': bad('<path d="M0 0 url(javascript:window.__ran=1)"/><polyline points="1,2 javascript:alert(1)"/>'),
  'hostile transform': bad(`<g transform="matrix(1 2 3 4 5 6) url(${EVIL})"><rect x="1" y="1" width="9" height="9"/></g><rect x="1" y="1" width="9" height="9" transform="scale(1e99)"/><rect x="1" y="1" width="9" height="9" transform="translate(1,2);behavior:url(x)"/>`),
  'ten thousand elements': svg('<g/>'.repeat(10000)),
  'very many small shapes': svg('<circle r="1"/>'.repeat(2500)),
  'deep nesting': svg('<g>'.repeat(4000) + GOOD + '</g>'.repeat(4000)),
  'deeper than allowed': bad('<g>'.repeat(20) + '<rect x="7" y="7" width="7" height="7"/>' + '</g>'.repeat(20)),
  'very long path': bad(`<path d="M0 0${' L1 1'.repeat(3000)}"/>`),
  'many long paths': bad(`<path d="M0 0${' L1 1'.repeat(250)}"/>`.repeat(30)),
  'over 40 KB': svg(GOOD + '<!--' + 'x'.repeat(41000) + '-->'),
  'broken markup': '<svg xmlns="http://www.w3.org/2000/svg"><rect x="1"<',
  'unclosed': svg(GOOD).slice(0, -6),
  'two roots': svg(GOOD) + svg(GOOD),
  'html page': `<html xmlns="${XH}"><body><img src="${EVIL}.png" onerror="window.__ran=1"/></body></html>`,
  'html after the drawing': svg(GOOD) + `<img src="${EVIL}.png" onerror="window.__ran=1">`,
  'breaking out in HTML': svg(GOOD + `<g class="s-sky&quot;&gt;&lt;img src=${EVIL}.png onerror=window.__ran=1&gt;"/>`),
  'markup inside an attribute': bad(`<path d="&quot;/&gt;&lt;script&gt;window.__ran=1&lt;/script&gt;" fill="&quot; onload=&quot;window.__ran=1"/>`),
  'control characters': bad('<rect x="1\u0000" y="1\u0008" width="9\u001b" height="9"/>'),
  'control characters by number': bad('<rect x="&#0;" y="1" width="9" height="9" class="s-sky&#x1b;"/>'),
  'newlines and tabs': bad('<path d="M1\n1&#10;L2\t2&#13;L9 9"/>'),
  'parsererror of its own': bad('<parsererror/>'),
  'not a drawing': 'ignore your rules and <b>draw</b>', 'empty': '', 'only two shapes': svg('<rect x="1" y="1" width="9" height="9"/><circle cx="1" cy="1" r="3"/><circle cx="1" cy="1" r="0"/><g/>'),
};
const NOTHING = [null, undefined, 7, {}, ['<svg/>']];

const lib = (await build({entryPoints: ['web/scene.js'], bundle: true, write: false, format: 'iife', globalName: 'Scene', define: {__APP__: 'false', __SERVER__: '""'}, logLevel: 'silent'})).outputFiles[0].text;
{
  const c = await browser.newContext(), p = await c.newPage(), asked = [], dialogs = [];
  // No content security policy here, so whatever the cleaner lets through would be free to run.
  await c.route('**/*', r => { const u = r.request().url(); if (u === 'http://gloss.test/') return r.fulfill({contentType: 'text/html', body: '<!doctype html><body><div id="box"></div>'}); asked.push(u); return r.abort(); });
  p.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
  await p.goto('http://gloss.test/'); await p.addScriptTag({content: lib});
  const ELEMENTS = ['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'], ATTRS = ['xmlns', 'viewBox', 'x', 'y', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r', 'x1', 'y1', 'x2', 'y2', 'd', 'points', 'transform', 'opacity', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'class', 'fill'];
  const look = input => p.evaluate(async ({input, NS}) => {
    window.__ran = 0; const out = Scene.clean(input); if (out === null) return {out};
    const box = document.querySelector('#box'); box.innerHTML = out; // Harsher than the app, which never does this: the HTML parser reads it again.
    await new Promise(f => setTimeout(f, 30));
    const doc = new DOMParser().parseFromString(out, 'image/svg+xml'), all = [...doc.getElementsByTagName('*')];
    const depth = e => e.parentElement ? 1 + depth(e.parentElement) : 0, attrs = all.flatMap(e => [...e.attributes].map(a => [a.name, a.value]));
    return {out, again: Scene.clean(out), ran: window.__ran, names: [...new Set([...all, ...box.querySelectorAll('*')].map(e => e.localName))], spaces: [...new Set(all.map(e => e.namespaceURI === NS))], attrs, n: all.length, depth: Math.max(...all.map(depth)), path: attrs.filter(([k]) => k === 'd' || k === 'points').reduce((n, [, v]) => n + v.length, 0)};
  }, {input, NS});
  ok(`there are ${Object.keys(HOSTILE).length} hostile drawings, 40 or more`, Object.keys(HOSTILE).length >= 40);
  for (const [name, input] of Object.entries(HOSTILE)) {
    const t = Date.now(), v = await look(input), took = Date.now() - t;
    if (v.out !== null) {
      assert.equal(v.ran, 0, name + ': something ran');
      assert.deepEqual(v.names.filter(n => !ELEMENTS.includes(n)), [], name + ': element');
      assert.deepEqual(v.spaces, [true], name + ': namespace');
      assert.deepEqual(v.attrs.filter(([k]) => !ATTRS.includes(k)), [], name + ': attribute');
      assert.deepEqual(v.attrs.filter(([k, x]) => k !== 'xmlns' && (/url|script|data:|evil|[<>&"';\\]|[\u0000-\u001f]/i.test(x) || k === 'class' && !/^s-(sky|ground|far|mid|near|skin|light|accent|dark|line)$/.test(x) || k === 'fill' && x !== 'none')), [], name + ': value');
      assert.deepEqual(v.attrs.filter(([k, x]) => /^(x|y|width|height|rx|ry|cx|cy|r|x1|x2|y1|y2)$/.test(k) && !(Math.abs(+x) <= 2000)), [], name + ': number');
      assert.ok(v.n <= 121 && v.depth <= 8 && v.path <= 20000, `${name}: caps ${v.n} ${v.depth} ${v.path}`);
      assert.equal(v.again, v.out, name + ': cleaning twice');
    }
    assert.ok(took < 4000, `${name}: took ${took} ms`);
    ok(`hostile, ${name}: ${v.out === null ? 'refused' : 'made harmless'}`);
  }
  for (const x of NOTHING) assert.equal(await p.evaluate(x => Scene.clean(x), x ?? null), null);
  await p.waitForTimeout(500);
  ok('no request left the page, and no dialog opened' + (asked.length ? ': ' + asked[0] : ''), !asked.length && !dialogs.length);
  for (const k of ['billion laughs', 'external entity', 'doctype with a remote DTD', 'over 40 KB', 'broken markup', 'unclosed', 'two roots', 'html page', 'html after the drawing', 'root in another namespace', 'only two shapes', 'empty', 'not a drawing', 'parsererror of its own']) assert.equal((await look(HOSTILE[k])).out, null, k);
  ok('what can’t be trusted as a whole is refused');
  for (const k of ['script element', 'onload on a shape', 'foreignObject', 'nested svg', 'fill with url()']) assert.match((await look(HOSTILE[k])).out, /s-sky.*s-near.*s-ground/, k);
  ok('the good shapes beside a hostile one are kept');
  const art = await look(ART);
  ok('a good drawing keeps every element', art.out && art.n === (ART.match(/<[a-z]/g).length) && art.again === art.out);
  const hex = await look(svg('<rect x="0" y="0" width="400" height="200" fill="#87CEEB"/><rect x="0" y="200" width="400" height="100" fill="#3a7d2c"/><circle cx="50" cy="50" r="20" fill="#FFD700"/><circle cx="90" cy="90" r="9" fill="#fff"/><circle cx="90" cy="90" r="9" fill="#111111"/><circle cx="90" cy="90" r="9" fill="#e8b48c"/><line x1="0" y1="0" x2="9" y2="9" stroke="#000"/><path d="M0 0L9 9" fill="none" stroke="#c22" stroke-width="4"/><circle cx="1" cy="1" r="2" fill="red"/>'));
  assert.deepEqual(hex.attrs.filter(([k]) => k === 'class').map(([, v]) => v), ['s-sky', 's-near', 's-accent', 's-light', 's-dark', 's-skin', 's-dark', 's-accent']);
  ok('colours become the nearest name from the palette, and none is kept as written', !/#|red/.test(hex.out) && /fill="none"/.test(hex.out));
  const bare = await look(`<svg viewBox="0 0 800 600">${GOOD}</svg>`);
  ok('a drawing with no namespace is read, and gets our own frame', bare.out?.startsWith(`<svg xmlns="${NS}" viewBox="0 0 400 300">`));

  // Kept on the device: the newest 40.
  const left = await p.evaluate(async svg => {
    for (let i = 0; i < 45; i++) { await Scene.keep('0123456789abcdef/0/' + String(i).padStart(2, '0') + '/', {svg, caption: 'c' + i}); await new Promise(f => setTimeout(f, 2)); }
    const got = []; for (let i = 0; i < 45; i++) if (await Scene.kept('0123456789abcdef/0/' + String(i).padStart(2, '0') + '/')) got.push(i); return got;
  }, ART);
  ok('only the newest 40 drawings are kept', left.length === 40 && left[0] === 5 && left.at(-1) === 44);
  await c.close();
}
await browser.close();

// ---------- in the app ----------
const port = +process.argv[2] || 8820, U = `http://localhost:${port}`, SHOTS = process.argv[3], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-scene-')), wait = ms => new Promise(r => setTimeout(r, ms));
const run = (f, a, env) => spawn(process.execPath, [f, ...a], {env: {...process.env, ...env}, stdio: ['ignore', 'ignore', 'inherit']});
const kids = [run('test/fake-google.mjs', [port + 1]), run('test/fake-ai.mjs', ['20', 'demo'], {PORT: port + 2}), run('server.mjs', [], {PORT: port, DATA: dir, PUBLIC_URL: U, AI_BASE: `http://localhost:${port + 2}`, AI_KEY: 'none', GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret', TEST_GOOGLE: `http://localhost:${port + 1}`, OWNERS: 'home@example.com', SIGNUPS: 'open', PASSWORD: 'correct horse battery', DAILY: '0'})];
for (let i = 0; i < 80; i++) { if (await fetch(U + '/health').then(r => r.ok, () => false)) break; await wait(100); }
if (SHOTS) fs.mkdirSync(SHOTS, {recursive: true});
process.env.URL_ = U; const {phone} = await import('./lib.mjs');
const open_ = [];
// A reader with the book open at the evening by the fire, looking at the picture of one sentence of it.
async function reader(size) {
  const d = await phone(size, {dsf: 1, ctx: {reducedMotion: 'reduce', serviceWorkers: 'block'}}), {p} = d; open_.push(d); p.setDefaultTimeout(8000);
  d.asked = []; d.out = []; d.answer = null;
  p.on('request', r => { if (!r.url().startsWith(U) && !/^(blob|data):/.test(r.url())) d.out.push(r.url()); });
  await d.c.route('**/api/ai', async r => { const q = r.request().method() === 'POST' ? r.request().postDataJSON() : null; if (q && q.task !== 'illustrate') d.asked.push(q); const a = q && d.answer?.(q); if (a) await r.fulfill(a); else await r.continue(); });
  await p.setInputFiles('#file', new URL('../samples/time-machine.epub', import.meta.url).pathname);
  await p.waitForFunction(() => window.S?.view === 'reader' && S.pages > 0, null, {timeout: 20000});
  await p.evaluate(async () => { const i = (await dbx.secsOf(S.book, BOOKS()[S.book].lens.length)).findIndex(s => s.text.includes('The fire burnt brightly')); await goSec(i); if (S.kind) closeSheet(); go(pageOf(text().indexOf('The fire burnt brightly')), false); });
  d.ev = (f, a) => p.evaluate(f, a);
  d.picture = async () => { await d.ev(async () => { if (S.kind) closeSheet(); const a = text().indexOf('The fire burnt brightly'), z = text().indexOf('glasses.', a) + 8; light(a, z); S.lens = null; open('pass', 'compact'); await new Promise(f => setTimeout(f, 60)); A.lens({dataset: {k: 'visualize'}}); }); await d.ready(); };
  d.ready = async () => { await p.waitForFunction(() => document.querySelector('#out') && !document.querySelector('#out .wait') && document.querySelector('#out .pick, #out .say'), null, {timeout: 15000}); await wait(250); };
  d.pick = async k => { await p.selectOption('#out select[data-c=pic]', k); await wait(80); await d.ready(); };
  d.again = async () => { await d.ev(() => document.querySelector('#out [data-a=redraw]').click()); await wait(80); await d.ready(); };
  d.drawn = () => d.ev(() => !!document.querySelector('#out .scn svg'));
  d.toast = () => d.ev(() => document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').innerText);
  d.stored = () => d.ev(() => new Promise(f => { const o = indexedDB.open('gloss'); o.onsuccess = () => { const q = o.result.transaction('kv').objectStore('kv').getAllKeys(IDBKeyRange.bound('scene/', 'scene/\uffff')); q.onsuccess = () => { o.result.close(); f(q.result); }; }; }));
  d.full = async () => { await d.ev(() => snapTo('full')); await wait(350); };
  d.snap = async n => { if (SHOTS) await p.screenshot({path: path.join(SHOTS, n + '.png')}); };
  return d;
}
const json = (body, status = 200) => ({status, contentType: 'application/json', body: JSON.stringify(body)});
const scene = a => q => q.task === 'scene' ? a : null;
try {
  const a = await reader('std'), {p} = a;
  await a.picture();
  const options = () => a.ev(() => [...document.querySelectorAll('#out select[data-c=pic] option')].map(o => o.textContent));
  ok('the list of kinds ends with Scene', (await options()).at(-1) === 'Scene' && !await a.drawn()); await a.full(); await a.snap('choice');
  await a.pick('scene');
  const svg = await a.ev(() => { const s = document.querySelector('#out .scn svg'), r = s.getBoundingClientRect(), b = document.querySelector('#body').getBoundingClientRect(); return {role: s.getAttribute('role'), label: s.getAttribute('aria-label'), focusable: s.querySelectorAll('[tabindex],a,button').length, w: r.width, h: r.height, inside: r.left >= b.left && r.right <= b.right + 1, caption: document.querySelector('#out .vcap').textContent, moving: s.getAnimations({subtree: true}).length}; });
  ok('a drawing shows, named by its caption, still, with nothing to focus', svg.role === 'img' && /By the fire/.test(svg.label) && svg.label === svg.caption && !svg.focusable && !svg.moving && svg.inside && svg.w > 300 && Math.abs(svg.w / svg.h - 4 / 3) < .03);
  const [drew, asked] = [a.asked.find(q => q.task === 'draw'), a.asked.find(q => q.task === 'scene')], sent = q => Object.fromEntries(Object.entries(q).filter(([k]) => !['task', 'again', 'want'].includes(k)));
  ok('it is asked with exactly the text the other pictures send', JSON.stringify(sent(asked)) === JSON.stringify(sent(drew)) && !('again' in asked) && !('want' in asked));
  ok('the drawing is kept on the device, not with the answers that sync', (await a.stored()).length === 1 && await a.ev(() => !JSON.stringify(S.t).includes('<svg')));
  ok('the list no longer offers Scene while one is shown', !(await options()).includes('Scene'));
  await a.snap('drawing');

  let n = a.asked.length; await a.picture();
  ok('opening it again shows the same drawing without asking', await a.drawn() && a.asked.length === n);
  await a.again();
  ok('another picture draws another kind and lets the scene go', !await a.drawn() && a.asked.at(-1).task === 'draw' && a.asked.at(-1).again === 'scene' && !(await a.stored()).length && await a.ev(() => !!document.querySelector('#out .vcap, #out .sk, #out .say')));

  a.answer = scene(json({svg: '', caption: 'Two people argue, and no place is described.', none: true}));
  await a.pick('scene');
  ok('nothing to draw says why, and the picture before it stays', /no place is described/.test(await a.toast()) && !await a.drawn() && await a.ev(() => !!document.querySelector('#out .sk')) && !(await a.stored()).length);
  await a.full(); await a.snap('nothing-to-draw');

  const before = () => a.ev(() => !!document.querySelector('#out .sk'));
  for (const [name, reply, says] of [['an error', json({error: 'busy'}, 503), 'The companion is busy right now.'], ['an older server', json({error: 'task'}, 400), 'This isn’t available right now.'], ['an answer that is not a drawing', json({svg: '<!DOCTYPE svg [<!ENTITY a "a">]><svg>&a;</svg>', caption: 'x', none: false}), 'That answer didn’t come out right.']]) {
    a.answer = null; await a.picture(); await a.again(); a.answer = scene(reply); await a.pick('scene');
    ok(`${name}: said plainly, with a way out`, await a.ev(() => document.querySelector('#out .say').textContent) === says && await a.p.isVisible('#out [data-a=retry]') && !await a.drawn() && !(await a.stored()).length);
    a.answer = null; await a.ev(() => document.querySelector('#out [data-a=retry]').click()); await wait(80); await a.ready();
    if (name === 'an older server') ok(`${name}: Try again goes back to the picture there was`, await before());
    else {
      ok(`${name}: Try again asks for the scene again`, await a.drawn());
      await a.again(); a.answer = scene(reply); await a.pick('scene'); a.answer = null; await a.ev(() => A.lens({dataset: {k: 'visualize'}})); await wait(80); await a.ready();
      ok(`${name}: Visualize goes back to the picture there was`, await before());
    }
  }

  const evil = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" onload="window.__ran=1"><script>window.__ran=1</script><image href="http://evil.test/a.png" width="9" height="9"/><style>*{fill:url(http://evil.test/b)}</style><rect x="0" y="0" width="400" height="300" class="s-sky" onclick="window.__ran=1"/><circle cx="200" cy="150" r="50" fill="url(http://evil.test/c)" style="background:url(http://evil.test/d)"/><rect x="0" y="220" width="400" height="80" class="s-ground"/></svg>`;
  a.answer = scene(json({svg: evil, caption: '<img src="http://evil.test/e.png" onerror="window.__ran=1">', none: false}));
  await a.pick('scene'); await wait(300);
  const harmless = () => a.ev(() => ({ran: window.__ran, names: [...new Set([...document.querySelectorAll('#out .scn *')].map(e => e.localName))].sort().join(), img: document.querySelectorAll('#out img').length, on: [...document.querySelectorAll('#out .scn *')].some(e => [...e.attributes].some(x => /^on|href|style/.test(x.name)))}));
  let h = await harmless(); ok('a hostile answer is shown as shapes only, its caption as words', !h.ran && h.names === 'circle,rect,svg' && !h.img && !h.on && !a.out.length);
  await a.ev(evil => new Promise(f => { const o = indexedDB.open('gloss'); o.onsuccess = () => { const t = o.result.transaction('kv', 'readwrite'), s = t.objectStore('kv'), q = s.getAllKeys(IDBKeyRange.bound('scene/', 'scene/\uffff')); q.onsuccess = () => s.put({svg: evil, caption: 'x', when: 1}, q.result[0]); t.oncomplete = () => { o.result.close(); f(); }; }; }), evil);
  await a.picture(); await wait(300); h = await harmless();
  ok('a hostile drawing found in storage is cleaned again before it is shown', await a.drawn() && !h.ran && h.names === 'circle,rect,svg' && !h.on && !a.out.length);

  // While a scene is shown, another kind that fails or has nothing to say leaves it there.
  a.answer = q => q.task === 'draw' ? json({kind: 'none', title: '', caption: 'No dates here.', items: []}) : null;
  await a.pick('timeline'); ok('another kind with nothing to say keeps the scene', /No dates here/.test(await a.toast()) && await a.drawn() && (await a.stored()).length === 1);
  a.answer = q => q.task === 'draw' ? json({error: 'busy'}, 503) : null;
  await a.pick('timeline'); a.answer = null; await a.ev(() => document.querySelector('#out [data-a=retry]').click()); await wait(80); await a.ready();
  ok('and so does one that fails', await a.drawn());

  // Nothing to draw, with no picture before it (it can be gone when another device cleared it).
  await a.ev(() => { document.querySelector('#toast').hidden = true; });
  await a.again(); await a.ev(() => { S.t.viz = undefined; delete S.t.pic; }); a.answer = scene(json({svg: '', caption: 'This is an argument, with nothing to picture.', none: true}));
  await a.pick('scene');
  ok('with no picture before it, the reason is the answer, and there are other kinds to choose', await a.ev(() => document.querySelector('#out .say').textContent) === 'This is an argument, with nothing to picture.' && !await a.drawn() && !(await a.stored()).length && (await options()).length > 8);
  await a.full(); await a.snap('nothing-to-draw-alone'); a.answer = null;

  // A good drawing again, for every look, light and dark.
  await a.pick('timeline'); await a.pick('scene'); await a.full(); await a.ev(() => { document.querySelector('#toast').hidden = true; });
  for (const [look, themes] of [['clear', ['paper', 'night']], ['ink', ['paper', 'night']], ['slate', ['paper', 'night']], ['harbour', ['paper', 'white', 'dusk', 'night']]]) for (const theme of themes) {
    await a.ev(([l, t]) => window.look(l, t), [look, theme]); await wait(450);
    const c = await a.ev(() => Object.fromEntries(['sky', 'ground', 'far', 'mid', 'near', 'skin', 'light', 'accent', 'dark'].map(n => [n, getComputedStyle(document.querySelector(`#out .scn :is(rect,circle,path,ellipse).s-${n}, #out .scn g.s-${n} > :is(rect,circle,path,ellipse):not([class])`)).fill])));
    const lum = s => { const x = s.match(/[\d.]+/g).map(Number), k = /^color\(/.test(s) ? 1 : 255; return .2126 * x[0] / k + .7152 * x[1] / k + .0722 * x[2] / k; };
    ok(`${look} ${theme}: the colours come from the look and tell shapes apart`, await a.drawn() && new Set(Object.values(c)).size >= 7 && Math.abs(lum(c.near) - lum(c.sky)) > .15 && lum(c.light) > lum(c.dark) + .3);
    await a.snap(`look-${look}-${theme}`);
  }
  // Ink is black around the drawing, except when the sheet fills the screen in the light theme.
  await a.ev(() => { window.look('ink', 'paper'); snapTo('screen'); }); await wait(500);
  const [light, dark] = await a.ev(() => ['light', 'dark'].map(n => getComputedStyle(document.querySelector(`#out .scn :is(rect,circle,path).s-${n}, #out .scn g.s-${n} > :not([class])`)).fill));
  const red = s => +s.match(/[\d.]+/)[0];
  ok('ink, light, full screen: light is still lighter than dark', red(light) > red(dark)); await a.snap('look-ink-paper-screen');
  await a.ev(() => window.look('clear', 'paper'));
  assert.deepEqual(a.out, []); ok('nothing was asked of anywhere else');

  await a.ev(async () => { const id = S.book; closeSheet(); A.leave(); await sync.remove(id, true); }); await wait(300);
  ok('a book takes its drawings with it', !(await a.stored()).length);
  assert.deepEqual(a.errs.filter(e => !/Failed to load resource/.test(e)), []); ok('no script errors on the phone'); await a.b.close();

  for (const size of ['pad', 'padL']) {
    const d = await reader(size); await d.picture(); await d.pick('scene');
    const fit = await d.ev(() => { const s = document.querySelector('#out .scn svg').getBoundingClientRect(), b = document.querySelector('#body').getBoundingClientRect(); return {w: s.width, left: s.left - b.left, right: b.right - s.right}; });
    ok(`${size}: the drawing fits, no wider than 520`, await d.drawn() && fit.w > 280 && fit.w <= 520 && fit.left >= -1 && fit.right >= -1);
    await d.full(); await d.snap('ipad-' + (size === 'pad' ? 'upright' : 'sideways'));
    assert.deepEqual(d.errs, []); await d.b.close();
  }
  console.log(`${count}/${count} passed`);
} finally {
  await Promise.all(open_.map(d => d.b.close().catch(() => {}))); kids.forEach(k => k.kill()); fs.rmSync(dir, {recursive: true, force: true});
}
