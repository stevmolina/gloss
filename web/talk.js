// A spoken overview as text: what is believed of an answer, and how it is cut into pieces to be read aloud. No screen and no network here.
import {split, lead} from './text.js';

const LEAST = 120, MOST = 700;
const flat = (v, max) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
const whole = v => Number.isSafeInteger(v) && v >= 0;

// Counted with the language's own idea of a word, so writing without spaces counts too.
export function count(t, lang) {
  let seg; try { seg = new Intl.Segmenter(lang || 'en', {granularity: 'word'}); } catch { seg = new Intl.Segmenter('en', {granularity: 'word'}); }
  let n = 0; for (const x of seg.segment(t)) if (x.isWordLike) n++;
  return n;
}

// Marks that are meant for the eye would be read out loud, or trip the voice.
export function clean(t) {
  return t.replace(/\r/g, '')
    .replace(/```[^\n]*/g, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/[ \t]*\[\d+(?:\s*,\s*\d+)*\]/g, '')
    // A heading or a list line becomes a sentence of its own.
    .replace(/^[ \t]*(?:#{1,6}|>|[-*+•]|\d{1,2}[.)])[ \t]+(.*?)[ \t]*$/gm, (_, line) => /[.!?…:;,。！？]["”’')]?\**_*$/.test(line) || !line ? line : line + '.')
    .replace(/^[ \t]*(?:[-*_=][ \t]*){3,}$/gm, '')
    .replace(/[*_`#\[\]{}|~<>]+/g, '')
    .split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}

// Too long is cut where a sentence ends.
function shorten(text, lang) {
  if (count(text, lang) <= MOST) return text;
  let n = 0, end = 0, base = 0;
  for (const line of text.split('\n')) {
    for (const [a, z] of split(line, base, lang)) {
      n += count(text.slice(a, z), lang);
      if (n > MOST) return text.slice(0, end).trim();
      end = z;
    }
    base += line.length + 1;
  }
  return text;
}

// What the model sent. Anything too thin to be an overview is no answer.
export function readTalk(r, lang) {
  if (typeof r?.text !== 'string') return null;
  const text = shorten(clean(r.text.slice(0, 40000)), lang);
  if (count(text, lang) < LEAST) return null;
  const glance = flat(typeof r.glance === 'string' ? clean(r.glance) : '', 300) || lead(text.split('\n')[0], lang)[0];
  const link = r.link;
  if (link && [link.from, link.to, link.why].every(x => typeof x === 'string' && x.trim())) {
    const {from, to, why} = link;
    if (from.length <= 36 && to.length <= 36 && why.length <= 160)
      return {glance, text, link: {from: flat(from, 36), to: flat(to, 36), why: flat(why, 160)}};
  }
  return {glance, text};
}

// The same for a saved one, which may come from another device. `done` is how much was finished when it was made.
export function okTalk(v, lang) {
  const t = readTalk(v, lang);
  if (!t) return null;
  const at = v.at && whole(v.at.s) && whole(v.at.o) ? {s: v.at.s, o: v.at.o} : null;
  return {qa: [], ...t, at, done: Number.isSafeInteger(v.done) && v.done >= -1 ? v.done : 0, when: whole(v.when) ? v.when : 0};
}

// Sentences (`p` is the paragraph), and pieces of whole sentences short enough to be voiced in one go. The pieces do not depend on where
// listening starts, so going to another sentence never makes new sound that has to be fetched again.
export function script(text, lang, most = 500) {
  const sents = [], chunks = [];
  let base = 0, p = 0;
  for (const line of text.split('\n')) {
    for (let [a, z] of split(line, base, lang)) {
      while (z - a > most) {
        const space = text.lastIndexOf(' ', a + most), cut = space > a ? space : a + most;
        sents.push({a, z: cut, p});
        a = space > a ? cut + 1 : cut;
      }
      sents.push({a, z, p});
    }
    base += line.length + 1;
    p++;
  }
  sents.forEach((s, i) => {
    const c = chunks.at(-1);
    if (c && s.z - c.a <= most) { c.last = i; c.z = s.z; } else chunks.push({first: i, last: i, a: s.a, z: s.z});
  });
  return {sents, chunks};
}
