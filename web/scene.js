// “Draw the scene”. The drawing is written by the model, so it is never put on the page as it came. It is read as XML, and a new drawing is made from
// the few elements, attributes and values allowed here. Everything else is left behind, together with whatever is inside it.
import * as db from './store.js'; import {call, AiError} from './ai.js';
const NS = 'http://www.w3.org/2000/svg';
const MOST = {bytes: 40960, elements: 120, depth: 8, path: 20000, onePath: 4000, numbers: 600, seen: 3};
const PALETTE = ['sky', 'ground', 'far', 'mid', 'near', 'skin', 'light', 'accent', 'dark', 'line'].map(n => 's-' + n);
const GEOMETRY = {g: [], rect: ['x', 'y', 'width', 'height', 'rx', 'ry'], circle: ['cx', 'cy', 'r'], ellipse: ['cx', 'cy', 'rx', 'ry'], line: ['x1', 'y1', 'x2', 'y2'], path: [], polyline: [], polygon: []};
const SIZES = ['width', 'height', 'rx', 'ry', 'r'];
const NUM = /^-?(\d{1,4}(\.\d{1,6})?|\.\d{1,6})$/, ANY = /-?(\d+(\.\d*)?|\.\d+)/g;

const number = (text, least = -2000, most = 2000) => {
  const s = (text ?? '').trim();
  return NUM.test(s) && +s >= least && +s <= most ? String(+s) : null;
};

// The data of a path or a list of points: only these characters, no exponents, and no number past the edge of what is allowed.
function numbers(text, pattern) {
  if (!text || text.length > MOST.onePath || !pattern.test(text)) return null;
  const s = text.replace(/[ \t\r\n]+/g, ' ').trim(), found = s.match(ANY) || [];
  return found.length && found.length <= MOST.numbers && found.every(n => Math.abs(+n) <= 2000) ? {s, count: found.length} : null;
}
const PATH = /^[ \t\r\n]*[Mm][MmLlHhVvCcSsQqTtAaZz0-9+\-., \t\r\n]*$/, POINTS = /^[0-9+\-., \t\r\n]*$/;

const COUNTS = {translate: [1, 2], rotate: [1, 3], scale: [1, 2]};
function transform(text) {
  if (!text || text.length > 200) return null;
  const one = /[ \t\r\n,]*(translate|rotate|scale)[ \t\r\n]*\(([^()]*)\)[ \t\r\n,]*/y, out = [];
  for (let at = 0; at < text.length; at = one.lastIndex) {
    one.lastIndex = at;
    const m = one.exec(text);
    if (!m || out.length >= 4) return null;
    const [, name, inside] = m, most = name === 'scale' ? 20 : 2000, args = inside.trim().split(/[ \t\r\n]*,[ \t\r\n]*|[ \t\r\n]+/).map(a => number(a, -most, most));
    if (args.includes(null) || !COUNTS[name].includes(args.length)) return null;
    out.push(`${name}(${args.join(' ')})`);
  }
  return out.join(' ') || null;
}

// A colour written as a number is turned into the nearest name of the palette, which follows the look of the app.
function nearest(colour) {
  let h = /^[ \t]*#([0-9a-f]{3}|[0-9a-f]{6})[ \t]*$/i.exec(colour ?? '')?.[1];
  if (!h) return null;
  if (h.length === 3) h = [...h].map(c => c + c).join('');
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, light = (max + min) / 2;
  if (light >= .88) return 's-light';
  if (light <= .18) return 's-dark';
  if (d / (1 - Math.abs(2 * light - 1)) < .15) return light >= .7 ? 's-far' : light >= .45 ? 's-mid' : 's-near';
  const hue = (60 * (max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4) + 360) % 360;
  if (hue >= 170 && hue <= 260) return light >= .6 ? 's-sky' : 's-far';
  if (hue >= 70 && hue < 170) return light >= .45 ? 's-ground' : 's-near';
  if (hue >= 15 && hue < 45) return light >= .6 ? 's-skin' : light >= .4 ? 's-ground' : 's-near';
  return 's-accent';
}

// The attributes of one element that may stay, as strict values.
function allowed(from, name, spent) {
  const get = a => from.getAttributeNS(null, a), out = {};
  for (const a of GEOMETRY[name]) { const v = number(get(a), SIZES.includes(a) ? 0 : -2000); if (v !== null) out[a] = v; }
  const data = name === 'path' ? 'd' : name === 'polyline' || name === 'polygon' ? 'points' : null;
  if (data) {
    const v = numbers(get(data), data === 'd' ? PATH : POINTS);
    if (v && spent.path + v.s.length <= MOST.path) { spent.path += v.s.length; out[data] = v.s; spent.numbers = v.count; }
  }
  const t = transform(get('transform')), o = number(get('opacity'), 0, 1), w = number(get('stroke-width'), 0, 40);
  if (t) out.transform = t;
  if (o !== null) out.opacity = o;
  if (w !== null) out['stroke-width'] = w;
  if (['butt', 'round', 'square'].includes(get('stroke-linecap'))) out['stroke-linecap'] = get('stroke-linecap');
  if (['miter', 'round', 'bevel'].includes(get('stroke-linejoin'))) out['stroke-linejoin'] = get('stroke-linejoin');
  const colour = (get('class') || '').split(/[ \t\r\n]+/).find(c => PALETTE.includes(c)) || nearest(get('fill')) || nearest(get('stroke'));
  if (colour) out.class = colour;
  if (get('fill') === 'none') out.fill = 'none';
  return out;
}

// Whether a shape would show at all.
function shows(name, a, spent) {
  const has = k => +a[k] > 0;
  if (a.opacity === '0') return false;
  if (name === 'rect') return has('width') && has('height');
  if (name === 'circle') return has('r');
  if (name === 'ellipse') return has('rx') && has('ry');
  if (name === 'line') return (+a.x1 || 0) !== (+a.x2 || 0) || (+a.y1 || 0) !== (+a.y2 || 0);
  if (name === 'path') return !!a.d && spent.numbers >= 4;
  return name !== 'g' && !!a.points && spent.numbers >= 4;
}

// The drawing as safe SVG text, or null when there is no picture in it. Cleaning the result again changes nothing.
export function clean(text) {
  if (typeof text !== 'string' || text.length > MOST.bytes || new TextEncoder().encode(text).length > MOST.bytes || /<!DOCTYPE|<!ENTITY/i.test(text)) return null;
  const doc = new DOMParser().parseFromString(text.trim(), 'image/svg+xml'), root = doc.documentElement;
  if (doc.getElementsByTagNameNS('*', 'parsererror').length || root?.localName !== 'svg' || (root.namespaceURI !== NS && root.namespaceURI !== null)) return null;
  const made = document.implementation.createDocument(NS, 'svg'), top = made.documentElement, spent = {elements: 0, path: 0, seen: 0, numbers: 0};
  top.setAttribute('viewBox', '0 0 400 300');
  const copy = (from, to, depth, hidden) => {
    for (const child of from.children) {
      const name = child.localName;
      if (spent.elements >= MOST.elements) return;
      if (child.namespaceURI !== root.namespaceURI || !Object.hasOwn(GEOMETRY, name)) continue;
      spent.elements++; spent.numbers = 0;
      const attrs = allowed(child, name, spent), el = made.createElementNS(NS, name);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      to.appendChild(el);
      const off = hidden || attrs.opacity === '0';
      if (!off && shows(name, attrs, spent)) spent.seen++;
      if (name === 'g' && depth < MOST.depth) copy(child, el, depth + 1, off);
    }
  };
  copy(root, top, 1, false);
  return spent.seen >= MOST.seen ? new XMLSerializer().serializeToString(made) : null;
}

// ---------- on the page ----------
const words = v => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
// “Scene” is one more kind in the list of pictures, the last one.
export const offer = (kind, select) => kind === 'scene' ? select : select.replace('</select>', '<option value="scene">Scene</option></select>');

export async function ask(p) {
  let v;
  // An answer made on this device that can't be read comes as a parser's error, which says nothing to a reader.
  try { v = await call('scene', p); } catch (e) { throw e instanceof SyntaxError ? new AiError('odd') : e; }
  if (v?.none === true) return {none: true, caption: words(v.caption)};
  const svg = clean(v?.svg);
  if (!svg) throw new AiError('odd');
  return {svg, caption: words(v.caption)};
}

// The drawing is cleaned again every time it is shown, also when it comes from storage.
export function put(box, {svg, caption}) {
  const safe = clean(svg);
  if (!safe) return;
  const node = document.importNode(new DOMParser().parseFromString(safe, 'image/svg+xml').documentElement, true);
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', caption || 'A drawing of the scene');
  node.setAttribute('focusable', 'false');
  box.replaceChildren(node);
}

// ---------- kept on this device ----------
// Drawings are not synced, so an older copy of the app never meets one. The newest 40 stay, and a book takes its own with it.
const KEEP = 40, key = k => 'scene/' + k;
export async function kept(k) {
  const v = await db.get('kv', key(k)), svg = clean(v?.svg);
  return svg ? {svg, caption: words(v.caption)} : null;
}
export async function keep(k, {svg, caption}) {
  await db.put('kv', key(k), {svg, caption, when: Date.now()});
  const all = await db.under('kv', 'scene/');
  for (const [old] of all.sort((a, b) => b[1].when - a[1].when).slice(KEEP)) await db.del('kv', key(old));
}
export const drop = k => db.del('kv', key(k));
