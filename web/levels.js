// Three levels for everything the companion says: a glance (one sentence) with an outline (a few short points) under it and, inside each point, the detail.
// Every sheet uses this one piece, so the gesture is learned once. docs/DESIGN.md has the rule.
import {esc} from './covers.js'; import {lead} from './text.js';

const flat = (v, max) => typeof v === 'string' ? v.replace(/\*\*|__/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '';
const list = (v, max) => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object').slice(0, max);
const words = s => s.split(/\s+/).length;

// ---------- reading an answer ----------
// What the model sent, or the part of it that is here so far. `prove` finds a quote in the book; a quote it can't find is left out.
export function readLevels(r, prove, lang) {
  let glance = flat(r?.glance, 600), rest = ''; if (!glance) return null;
  if (words(glance) > 28) [glance, rest] = lead(glance, lang); // A sentence too many belongs to the next level.
  const points = list(r.points, 5).map(x => ({t: flat(x.point, 200), d: flat(x.detail, 1500), ...(x.quote && prove?.(x))})).filter(x => x.t);
  const next = (Array.isArray(r.next) ? r.next : []).map(x => flat(x, 120)).filter(x => x.length > 5).slice(0, 2);
  return {glance, ...(rest ? {rest} : {}), points, ...(next.length ? {next} : {})};
}
const place = x => typeof x.q === 'string' && x.q && [x.s, x.a, x.z].every(n => Number.isSafeInteger(n) && n >= 0) && x.z > x.a ? {q: x.q.slice(0, 1200), s: x.s, a: x.a, z: x.z} : {};
// The same, for something that was saved, here or on another device.
export function okLevels(v) {
  const glance = flat(v?.glance, 600); if (!glance) return null;
  const next = (Array.isArray(v.next) ? v.next : []).filter(x => typeof x === 'string').map(x => flat(x, 120)).slice(0, 2);
  return {glance, ...(typeof v.rest === 'string' && v.rest ? {rest: v.rest.slice(0, 8000)} : {}), points: list(v.points, 6).map(x => ({t: flat(x.t, 400), d: flat(x.d, 1500), ...place(x)})).filter(x => x.t), ...(next.length ? {next} : {})};
}
// An answer from before there were levels: its first sentence is the glance, and the rest follows below.
export function fromText(t, lang) { const [glance, rest] = lead(t, lang); return {glance, ...(rest ? {rest} : {}), points: []}; }
export const fromLines = t => { const [glance = '', ...l] = String(t ?? '').split('\n').map(x => x.replace(/^[\s\-•*\d.)]+/, '').trim()).filter(Boolean); return {glance, points: l.map(t => ({t, d: ''}))}; };
// Everything in one piece of text, to read aloud, to go on asking about, and for older versions of the app.
export const allText = v => [v.glance, v.rest, ...v.points.map(p => [/[.!?…]$/.test(p.t) ? p.t : p.t + '.', p.d].filter(Boolean).join(' '))].filter(Boolean).join('\n\n');

// ---------- an answer that is still being written ----------
// Closes what is open in half a JSON text, so the first sentence can be shown while the rest is on its way.
export function partial(s) {
  const ends = []; let str = false, slash = false, good = '';
  const close = t => { try { return JSON.parse(t + ends.toReversed().join('')); } catch { return undefined; } };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (str) { if (slash) slash = false; else if (c === '\\') slash = true; else if (c === '"') str = false; continue; }
    if (c === '"') str = true; else if (c === '{') ends.push('}'); else if (c === '[') ends.push(']'); else if (c === '}' || c === ']') ends.pop();
    else if (c === ',') good = s.slice(0, i);
  }
  const t = str ? s.replace(/\\(u[\da-f]{0,3})?$/i, '') + '"' : s.trimEnd();
  // Half a key, or a key without its value, makes no sense yet: what came before it does. `good` can be deeper or higher in the tree, so its own ends are counted again.
  return close(t) ?? close(t.replace(/,$/, '')) ?? (good ? partial(good) : undefined);
}

// ---------- on the screen ----------
// What the reader has opened, by name. A sheet that opens starts with every point closed.
let opened = new Set(), held = null;
// `hold` is for the way back from a quote: the sheet that opens next shows what was open before.
export const hold = l => { held = l; }, reset = () => { opened = new Set(held || []); held = null; }, state = () => [...opened], isOpen = id => opened.has(id), openTo = id => opened.add(id), shut = id => opened.delete(id);
const down = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg>';
// One line that opens in place. `text` is what it opens to.
export const fold = (id, label, inner, small = '') => { const on = opened.has(id); return `<li class="pt"><button data-a="point" data-id="${id}" aria-expanded="${on}"><span>${label}${small ? `<small>${small}</small>` : ''}</span>${down}</button><div class="pd"${on ? '' : ' hidden'}>${inner}</div></li>`; };
const plainPoint = t => `<li class="pt"><p>${t}</p></li>`;
// An answer that came as plain text. A short one is just read. A longer one is a point for each paragraph: its first sentence, and the rest inside.
const cites = /\s*\[\d+(?:\s*,\s*\d+)*\]/g, isList = /^\s*(?:[-•*]|\d+[.)])\s/m;
function more(id, t, say) {
  if (words(t) <= 60) return [`<div class="lr">${say(t)}</div>`, ''];
  return ['', t.split(/\n{2,}/).map((x, i) => { const [a, b] = isList.test(x) ? [x, ''] : lead(x); return b ? fold(`${id}.r${i}`, esc(a.replace(cites, '').replace(/\*\*|__/g, '')), say(b + (a.match(cites) || []).join(''))) : `<li class="pt lr">${say(x)}</li>`; }).join('')];
}
// What was opened once in this answer is remembered with a ~ after its name. `Go deeper` is the end of the road: it waits until every point was opened.
const through = ids => ids.length > 0 && ids.every(x => opened.has(x + '~'));
// v: the levels. o.pic is a small picture and o.full the whole one, o.link makes the button to a quote, o.more is what comes after the points, o.beside is what can be done with the answer, o.rich writes text that has marks in it, o.deeper is there when more can be asked for at the end.
export function levels(id, v, {pic = '', link, beside = '', more: after = '', rich, full = '', busy, deeper} = {}) {
  const say = rich || (t => t.split(/\n{2,}/).map(p => `<p class="say">${esc(p)}</p>`).join('')), [text, lines] = v.rest ? more(id, v.rest, say) : ['', ''], ids = [];
  const points = v.points.map((p, i) => { const inner = (p.d ? say(p.d) : '') + (p.q && link ? link(p) : ''); if (inner) ids.push(`${id}.${i}`); return inner ? fold(`${id}.${i}`, esc(p.t), inner) : plainPoint(esc(p.t)); }).join('');
  const list = lines + points + (full && fold(id + '.whole', 'The whole picture', full)) + after;
  return `<div class="lv"><div class="gl">${rich ? rich(v.glance) : `<p class="say">${esc(v.glance)}</p>`}</div>${pic}${text}${list ? `<ul class="pts">${list}</ul>` : ''}${busy ? '<div class="wait one" role="status" aria-label="Adding the details"><i></i></div>' : ''}<div class="lb">${deeper && !busy && ids.length ? `<button class="deeper" data-a="deeper" data-ids="${esc(ids.join(' '))}"${through(ids) ? '' : ' hidden'}>Go deeper</button>` : ''}${beside}</div></div>`;
}
// Opens or closes in place. Only one point of a list is open at a time, and the one that was tapped does not move under the finger.
export function toggle(b, box) {
  const id = b.dataset.id, on = !opened.has(id), at = () => b.getBoundingClientRect().top, was = at();
  const set = (e, x) => { e.setAttribute('aria-expanded', x); x ? opened.add(e.dataset.id).add(e.dataset.id + '~') : opened.delete(e.dataset.id); };
  for (const e of b.closest('.pts').querySelectorAll(':scope>.pt>[aria-expanded=true]')) if (e !== b) { set(e, false); e.nextElementSibling.hidden = true; } set(b, on); b.nextElementSibling.hidden = !on;
  const end = b.closest('.lv')?.querySelector(':scope>.lb>.deeper'); if (end) end.hidden = !through(end.dataset.ids.split(' '));
  const moved = at() - was; if (moved) box.scrollTop += moved; return on;
}
// What has just opened comes into view, but the line that opened it never leaves the top.
export function reveal(b, box) {
  if (!b.isConnected || b.getAttribute('aria-expanded') !== 'true') return; const e = b.nextElementSibling, r = box.getBoundingClientRect(), under = e.getBoundingClientRect().bottom - r.bottom + 16, room = b.getBoundingClientRect().top - r.top - 8;
  if (under > 0 && room > 0) box.scrollBy({top: Math.min(under, room), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'});
}
