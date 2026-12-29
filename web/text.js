// Sentences, in any language the browser knows. No screen and no network here.
const seg = {}, segm = l => { const k = (l || 'en').slice(0, 2); return seg[k] ??= (() => { try { return new Intl.Segmenter(k, {granularity: 'sentence'}); } catch { return new Intl.Segmenter('en', {granularity: 'sentence'}); } })(); };
const ABB = /(?:^|[\s(“"‘])(?:Mr|Mrs|Ms|Dr|St|Prof|Rev|Hon|Capt|Col|Gen|Lt|Sgt|Jr|Sr|vs|etc|e\.g|i\.e|cf|No|Vol|pp?|Fig|ca|Sra?|Dra?|[A-Z])\.\s*$/;
export function split(t, base, lang) { const o = []; for (const {segment, index} of segm(lang).segment(t)) { const a = base + index, z = a + segment.length, p = o.at(-1); if (p && (ABB.test(t.slice(p[0] - base, p[1] - base)) || !/[\p{L}\p{N}]/u.test(segment) || /^\p{Ll}/u.test(segment))) p[1] = z; else o.push([a, z]); } return o.map(([a, z]) => { while (z > a && /\s/.test(t[z - 1 - base])) z--; while (a < z && /\s/.test(t[a - base])) a++; return [a, z]; }).filter(([a, z]) => z > a); }
// The first sentence and everything after it. A first sentence of a word or two ("Yes.") takes the next one with it.
export function lead(t, lang) {
  t = String(t ?? '').trim(); const l = split(t, 0, lang); if (l.length < 2) return [t, ''];
  let i = 0; while (i < l.length - 1 && t.slice(0, l[i][1]).split(/\s+/).length < 4) i++;
  return [t.slice(0, l[i][1]).trim(), t.slice(l[i][1]).trim()];
}
