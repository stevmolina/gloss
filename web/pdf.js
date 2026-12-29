// Adds a PDF as a normal book. The reading of the file is fetched only now (pdf-engine.js), and what it finds goes
// through the same cleaner as an EPUB, so everything after this is the same for both.
import {clean, calmCaps} from './epub.js';

const EPUB = ' Try the EPUB version of this book.';
const SAY = {
  locked: 'This PDF is locked. Open it where you got it, and save a copy without a password.',
  pictures: 'This PDF is pictures of pages, with no text to read.' + EPUB,
  letters: 'The text in this PDF comes out damaged, with letters missing.' + EPUB,
  shapes: 'This PDF is mostly tables or formulas, which would not read well here.' + EPUB,
  short: 'This PDF has too little text to read as a book.' + EPUB,
  damaged: 'This PDF didn’t open. It may be damaged.' + EPUB,
};

export const isPdf = buf => new TextDecoder('latin1').decode(buf.slice(0, 1024)).includes('%PDF-');

export async function parsePdf(buf, name, say) {
  let engine;
  try { const path = __PDF__ + 'read.js'; engine = await import(path); }
  catch (e) { console.warn(e); throw new Error('Gloss needs a connection the first time you add a PDF. Connect and try again.'); }
  let told = 0;
  const step = (n, all) => { if (all > 40 && (n === all || Date.now() - told > 700)) { told = Date.now(); say(n === all ? 'almost done' : `page ${n} of ${all}`); } };
  const found = await engine.read(new Uint8Array(buf.slice(0)), name, step).catch(e => { console.warn(e); return {bad: 'damaged'}; });
  if (found.bad) throw new Error(SAY[found.bad]);
  const secs = found.sections.map((html, i) => clean(new DOMParser().parseFromString('<!DOCTYPE html><body>' + html, 'text/html').body, 'p' + i));
  const toc = found.toc.map(c => ({t: calmCaps(c.t), s: c.s, o: secs[c.s].ids[c.id] || 0, d: c.d}));
  const {t, a, lang, start} = found;
  return {book: {t, a, lang, d: '', toc, start, lens: secs.map(s => s.text.length), idx: {}}, secs, imgs: {}, cover: null};
}
