// Everything that is under a highlight, as it is read: thoughts, tags, questions, pictures and connections. notes.js saves them.
import {okLevels} from './levels.js';

export const N = new Map(); const seen = new WeakMap(); // id → {v: what it says, or null once it is deleted; r: the number the server gave it; d: 1 while the server doesn't have it; t: when}.
const str = (v, max) => typeof v === 'string' ? v.slice(0, max) : '', num = v => Number.isSafeInteger(v) && v >= 0 ? v : 0;
export const fold = s => s.normalize('NFC').toLowerCase();
// A tag is one word, so it still is a tag in Obsidian: letters, numbers, - _ and /, and not only numbers.
export const tagOf = s => { const t = fold(String(s)).trim().replace(/^#+/, '').replace(/\s+/g, '-').replace(/[^\p{L}\p{M}\p{N}_/-]/gu, '').replace(/^[-/]+|[-/]+$/g, '').slice(0, 40); return /^\p{N}+$/u.test(t) ? '_' + t : t; };
export const tagsIn = s => [...fold(s || '').matchAll(/(?:^|[^\p{L}\p{M}\p{N}_])#([\p{L}\p{N}_][\p{L}\p{M}\p{N}_-]*)/gu)].map(m => m[1]);

// Nothing is trusted, not even what is saved here: a row may come from a later version.
const place = v => /^[0-9a-f]{16}$/.test(v.b) && {b: v.b, s: num(v.s), a: num(v.a), z: num(v.z), text: str(v.text, 2e4), t: str(v.t, 400)};
const READ = {
  say: v => str(v.txt, 2e4).trim() && {txt: str(v.txt, 2e4)},
  tag: v => tagOf(v.tag || '') && {tag: tagOf(v.tag)},
  ask: v => str(v.txt, 6e4).trim() && {q: str(v.q, 2000), txt: str(v.txt, 6e4), lv: okLevels(v.lv), found: (Array.isArray(v.found) ? v.found : []).slice(0, 12).map(f => ({s: num(f?.s), a: num(f?.a), z: num(f?.z)}))},
  pic: v => v.v && typeof v.v === 'object' && typeof v.v.kind === 'string' && {v: v.v},
  link: v => { const p = v.to && place(v.to); return p && p.text && {...p, why: str(v.why, 4000)}; }
};
function read(id, v) { if (!v || typeof v !== 'object') return null; if (seen.has(v)) return seen.get(v); let x = null; try { const y = Object.hasOwn(READ, v.y) && typeof v.on === 'string' && READ[v.y](v); if (y) x = {...y, id, y: v.y, on: v.on, when: num(v.when)}; } catch {} seen.set(v, x); return x; }

let index = null; export const stale = () => { index = null; }; const byKept = () => { if (index) return index; index = new Map(); for (const [id, e] of N) { const x = read(id, e.v); if (x) index.has(x.on) ? index.get(x.on).push(x) : index.set(x.on, [x]); } for (const l of index.values()) l.sort((a, b) => a.when - b.when || (a.id < b.id ? -1 : 1)); return index; };
export const underOf = id => byKept().get(id) || [];
// The note and the link that earlier versions keep inside the highlight are the first thought and the first connection. They stay where they are, so those versions still show them.
export function thread(k) { const l = []; if (k.note) l.push({id: 'note', y: 'say', on: k.id, txt: k.note, when: k.when}); if (k.link) l.push({...k.link, id: 'link', y: 'link', on: k.id, when: k.when}); return [...l, ...underOf(k.id).filter(x => x.y !== 'tag')]; }
export const tagRows = k => underOf(k.id).filter(x => x.y === 'tag');
export const thoughts = k => thread(k).filter(x => x.y === 'say'), links = k => thread(k).filter(x => x.y === 'link');
export const tags = k => [...new Set([...tagRows(k).map(x => x.tag), ...thoughts(k).flatMap(x => tagsIn(x.txt))])];
export const words = k => [k.text, ...thread(k).map(x => x.y === 'say' ? x.txt : x.y === 'ask' ? x.q : ''), ...tags(k).map(t => '#' + t)].filter(Boolean).join(' ');
export const under = k => !!(k.note || k.link || underOf(k.id).length);
// Tags by how often they are used, most used first.
export function allTags(kept) { const n = new Map(); for (const k of kept) for (const t of tags(k)) n.set(t, (n.get(t) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); }
