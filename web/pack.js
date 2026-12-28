// A book as one file, to send to the person's own account and to rebuild on another device. It holds the clean sections and the pictures, not the EPUB, which is not kept.
import {zipSync, unzipSync, strToU8, strFromU8} from 'fflate'; import {again} from './epub.js';
const IMG = /^image\/(jpeg|png|gif|webp|svg\+xml|avif)$/, num = v => Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0, str = (v, n) => String(v ?? '').slice(0, n);
export const tocOf = l => (Array.isArray(l) ? l : []).slice(0, 5000).map(c => ({t: str(c?.t, 160), s: num(c?.s), o: num(c?.o), d: num(c?.d)}));

// The same book gives the same bytes on the same device, so an upload that was cut off can go on.
export function pack(b, secs, imgs, cover) {
  const z = {}, list = [], add = (n, v, level) => z[n] = [v, {level}], order = Object.keys(imgs).sort(); add('book.json', strToU8(JSON.stringify({v: 1, n: secs.length, start: b.start || 0, toc: b.toc, idx: b.idx})), 6);
  secs.forEach((s, i) => add(`s/${i}.json`, strToU8(JSON.stringify({html: s.html, text: s.text, ids: s.ids})), 6)); order.forEach((k, i) => { list.push([k, imgs[k].type]); add('i/' + i, new Uint8Array(imgs[k].bytes), 0); }); add('imgs.json', strToU8(JSON.stringify(list)), 6); if (cover) { add('cover', new Uint8Array(cover.bytes), 0); add('cover.json', strToU8(JSON.stringify(cover.type)), 0); }
  return zipSync(z, {mtime: new Date(2020, 0, 1)});
}

// What comes back is treated like a book from a stranger: the markup is built again from the allow list, and everything else is checked for its kind.
export function unpack(buf) {
  let size = 0; const z = unzipSync(buf, {filter: f => (size += f.originalSize) < 3e9}), j = n => JSON.parse(strFromU8(z[n])), b = j('book.json'), secs = [];
  for (let i = 0; i < num(b.n) && z[`s/${i}.json`]; i++) { const s = j(`s/${i}.json`), ids = {}; for (const [k, o] of Object.entries(s.ids || {})) ids[k] = num(o); secs.push({html: again(String(s.html)), text: String(s.text), ids}); } if (!secs.length || secs.length !== b.n) throw new Error('This book didn’t arrive in one piece.');
  const imgs = {}, blob = (n, t) => z[n] && IMG.test(t) ? new Blob([z[n]], {type: t}) : null; j('imgs.json').forEach(([k, t], i) => { const x = blob('i/' + i, t); if (x) imgs[String(k)] = x; });
  const idx = {}; for (const [k, s] of Object.entries(b.idx || {})) idx[k] = num(s); return {book: {start: num(b.start), toc: tocOf(b.toc), idx, lens: secs.map(s => s.text.length)}, secs, imgs, cover: z.cover ? blob('cover', j('cover.json')) : null};
}
