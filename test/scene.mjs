// "Draw the scene": the cleaner against hostile drawings in a real browser page, then the whole flow in the app with a server, a stand-in Google and a stand-in model.
// Needs `node build.mjs` first. Usage: PW=.../playwright-core/index.mjs EXE=.../chrome node test/scene.mjs [port] [folder for screenshots]
import assert from 'node:assert/strict'; import {build} from 'esbuild'; import {ART} from './scene-art.mjs';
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
  await c.close();
}
await browser.close();
console.log(`${count}/${count} passed`);
