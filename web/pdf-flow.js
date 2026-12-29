// Turns the placed letters of a PDF back into a book: lines, then paragraphs, then chapters. Plain data in and out, no pdf.js and no page, so node can test it.
// A PDF only says where each piece of text sits, so every rule here reads the layout the way a person does.

const LOST = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\ue000-\uf8ff\ufffd]/g; // Glyphs with no letter behind them.
const LIGA = /[\ufb00-\ufb06]/g;
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fix = s => s.replace(LIGA, c => c.normalize('NFKC')).replace(/\s+/g, ' ');
const ENDS = /[.!?:\u2026]["'\u201d\u2019)\]]*$/;
const DASH_END = /[\u2013\u2014]$/, DASH_START = /^[\u2013\u2014]/, DASH_QUOTE = /[\u2013\u2014]["'\u201d\u2019]$/;
const ROMAN = /^(?=[ivxl])x{0,3}l?x{0,3}(ix|iv|v?i{0,3})\.?$/i;
const NAMED = /^(chapter|part|book|letter|canto|section|stave|act|cap[ií]tulo|parte|libro|carta)\s+([ivxlc]+|\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|the [a-z]+)\b.{0,70}$|^(prologue|epilogue|preface|introduction|foreword|afterword|conclusion|appendix\b.{0,40}|pr[oó]logo|ep[ií]logo|prefacio|introducci[oó]n)\.?$/i;
const chapterLike = t => NAMED.test(t) || ROMAN.test(t);
const squash = s => fix(s).replace(LOST, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// The value that most of the text shares, counted by the weight given.
function common(pairs, fallback = 0) {
  const n = new Map(); for (const [v, w] of pairs) n.set(v, (n.get(v) || 0) + w);
  let best = fallback, top = 0; for (const [v, w] of n) if (w > top) { top = w; best = v; }
  return best;
}
const half = v => Math.round(v * 2) / 2;

/* ---------- letters to lines ---------- */

// Items that share a height make a row. Small raised or lowered ones (note marks) join the row they lean on.
function rows(items) {
  const out = [], seen = [...items].sort((a, b) => b.size - a.size || a.y - b.y);
  for (const it of seen) {
    const top = it.y - it.size * .72, low = it.y;
    let row = null;
    for (const r of out) {
      const o = Math.min(low, r.low) - Math.max(top, r.top);
      if (o > Math.min(low - top, r.low - r.top) * .25) { row = r; break; }
    }
    if (row) row.items.push(it); else out.push({items: [it], top, low, y: it.y, size: it.size});
  }
  for (const r of out) r.items.sort((a, b) => a.x - b.x);
  return out.sort((a, b) => a.y - b.y);
}

// Where a row has a wide hole, it is two pieces: two columns, or a title and a page number.
function segments(row) {
  const out = [];
  let end = -Infinity;
  for (const it of row.items) {
    if (!it.str.trim()) continue;
    if (!out.length || it.x - end > Math.max(11, row.size * 1.5)) out.push([]);
    out[out.length - 1].push(it);
    end = Math.max(end, it.x + it.w);
  }
  return out;
}

// The empty strip between two columns of prose, if the page has one.
function gutter(segs, w) {
  if (segs.length < 16) return 0;
  const all = segs.map(s => [s[0].x, s[s.length - 1].x + s[s.length - 1].w]);
  for (let d = 0; d <= w * .14; d += 3) for (const g of d ? [w / 2 - d, w / 2 + d] : [w / 2]) {
    const left = all.filter(([, b]) => b <= g), right = all.filter(([a]) => a >= g), across = all.length - left.length - right.length;
    const wide = l => l.filter(([a, b]) => b - a > w * .25).length;
    if (across <= all.length * .15 && wide(left) >= 8 && wide(right) >= 8) return g;
  }
  return 0;
}

// The lines of a page in the order they are read.
function pageLines(page, p) {
  const list = rows(page.items.filter(i => i.str.trim() || i.w > 0));
  const split = list.map(segments), g = gutter(split.flat(), page.w);
  if (!g) return list.map(r => line(r.items, p, 0)).filter(Boolean);
  const out = [];
  let left = [], right = [];
  const flush = () => { out.push(...left, ...right); left = []; right = []; };
  list.forEach((r, k) => {
    if (split[k].some(s => s[0].x < g - 4 && s[s.length - 1].x + s[s.length - 1].w > g + 4)) { flush(); out.push(line(r.items, p, 0)); return; }
    left.push(line(r.items.filter(i => i.x < g), p, 1));
    right.push(line(r.items.filter(i => i.x >= g), p, 2));
  });
  flush();
  return out.filter(Boolean);
}

// One line: its text as runs of the same style, and the numbers the later steps measure it by.
function line(items, p, col) {
  const ink = items.filter(i => i.str.trim());
  if (!ink.length) return null;
  const size = common(ink.map(i => [half(i.size), i.str.trim().length])), main = ink.filter(i => half(i.size) === size), y = main[0].y;
  const runs = [];
  let end = null, gapped = false;
  for (const i of items) {
    if (!i.str.trim()) { gapped = true; continue; }
    const sup = i.size < size * .84 && i.y < y - size * .15;
    const t = fix(i.str), last = runs[runs.length - 1];
    if (end !== null && (gapped || i.x - end > i.size * .17) && !/\s$/.test(last.t) && !/^\s/.test(t) && !(sup && i.x - end < i.size * .4)) last.t += ' ';
    runs.push({t, b: i.bold ? 1 : 0, i: i.italic ? 1 : 0, sup: sup ? 1 : 0});
    end = i.x + i.w; gapped = false;
  }
  const all = ink.reduce((n, i) => n + i.str.length, 0), share = k => ink.reduce((n, i) => n + (i[k] ? i.str.length : 0), 0) / all;
  return {p, col, size, y, x: ink[0].x, x2: Math.max(...ink.map(i => i.x + i.w)), runs, text: runs.map(r => r.t).join('').trim(), bold: share('bold') > .8, mono: share('mono') > .8};
}

// A large first letter spanning several lines is put back at the front of its word.
function dropCaps(page, body) {
  const caps = page.items.filter(i => i.size > body * 1.8 && /^["\u201c\u2018']?\p{Lu}$/u.test(i.str.trim()));
  if (!caps.length) return {page, caps: []};
  const beside = c => page.items.some(i => i !== c && i.size < c.size * .7 && i.x >= c.x + c.w - 3 && i.x < c.x + c.w + body * 3 && i.y > c.y - c.size && i.y <= c.y + body * .4);
  const real = caps.filter(beside);
  return {page: {...page, items: page.items.filter(i => !real.includes(i))}, caps: real};
}
function joinCaps(lines, caps, words) {
  for (const c of caps) {
    const next = lines.filter(l => l.x >= c.x + c.w - 3 && l.y > c.y - c.size && l.y <= c.y + l.size * .5).sort((a, b) => a.y - b.y);
    if (!next.length) continue;
    const first = next[0], letter = c.str.trim(), word = (first.text.match(/^\p{L}+/u) || [''])[0];
    const space = /[AI]$/.test(letter) && words.has(word.toLowerCase()) && !words.has((letter.slice(-1) + word).toLowerCase()) ? ' ' : '';
    first.runs.unshift({t: letter + space, b: 0, i: 0, sup: 0});
    first.text = letter + space + first.text;
    for (const l of next) l.x = c.x;
  }
}

/* ---------- running heads and page numbers ---------- */

const bare = t => t.replace(LOST, '').toLowerCase().replace(/\s+/g, ' ').trim();
const mask = t => bare(t).replace(/\b[ivxl]{1,7}\b/g, m => ROMAN.test(m) ? '#' : m).replace(/\d+/g, '#');
const numbers = t => [...t.matchAll(/\d+/g)].map(m => +m[0]);

function furniture(pages, heights, body) {
  const spots = [];
  pages.forEach((lines, p) => {
    const sorted = [...lines].sort((a, b) => a.y - b.y), h = heights[p];
    sorted.forEach((l, k) => {
      const top = k < 3 && l.y < h * .17, low = k >= sorted.length - 3 && l.y > h * .83;
      if (!top && !low) return;
      const n = top ? sorted[k + 1] : sorted[k - 1];
      spots.push({l, p, zone: top ? 't' : 'b', apart: !n || Math.abs(n.y - l.y) > Math.max(l.size, n.size) * 1.7});
    });
  });
  const count = new Map(), add = k => count.set(k, (count.get(k) || 0) + 1);
  for (const s of spots) {
    s.where = s.zone + Math.round(s.l.y / 6);
    s.same = `${s.where}|${bare(s.l.text)}`;
    add(s.same);
    // A number that goes up with the pages gives the same difference every time.
    s.seq = numbers(s.l.text).map(n => `${s.where}|${mask(s.l.text)}|${n - s.p}`);
    s.seq.forEach(add);
    s.folio = /^\W*\d{1,4}\W*$/.test(s.l.text) ? `folio|${+s.l.text.replace(/\D/g, '') - s.p}` : '';
    if (s.folio) add(s.folio);
  }
  const gone = new Set(), taken = new Map();
  const take = s => { gone.add(s.l); taken.set(s.where, (taken.get(s.where) || 0) + 1); };
  for (const s of spots) {
    if (s.l.size > body * 1.15) continue; // Headings repeat their shape too, but they are larger.
    const times = count.get(s.same), repeated = bare(s.l.text) && times >= 3 && (s.apart || times >= Math.max(5, pages.length * .2));
    if (!bare(s.l.text) || repeated || s.seq.some(k => count.get(k) >= 3) || (s.folio && count.get(s.folio) >= 3)) take(s);
  }
  for (const s of spots) {
    if (gone.has(s.l) || !s.apart || s.l.size > body * 1.02) continue;
    // A head that shows only once or twice (a short chapter's title) still sits where all the other heads sit.
    if ((taken.get(s.where) || 0) >= Math.max(4, pages.length * .15)) gone.add(s.l);
    // A lone page number set apart at the foot, in either kind of numbering.
    else if (s.zone === 'b' && (ROMAN.test(s.l.text) || /^\d{1,4}$/.test(s.l.text))) gone.add(s.l);
  }
  return pages.map(lines => lines.filter(l => !gone.has(l)));
}

/* ---------- the measures of the book ---------- */

function measures(pages, body) {
  const all = pages.flat(), prose = all.filter(l => Math.abs(l.size - body) < .8);
  const gaps = [];
  for (const lines of pages) for (let i = 1; i < lines.length; i++) {
    const d = lines[i].y - lines[i - 1].y;
    if (d > body * .8 && d < body * 3 && lines[i].size === lines[i - 1].size && Math.abs(lines[i].size - body) < .8) gaps.push([half(d), 1]);
  }
  const lead = common(gaps, body * 1.25);
  const key = l => `${l.col}:${l.p % 2}`, groups = new Map();
  for (const l of prose) { const k = key(l); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(l); }
  const lefts = ls => common(ls.map(l => [Math.round(l.x), 1])), rights = (ls, d) => common(ls.map(l => [Math.round(l.x2), 1]), d);
  const edge = new Map([...groups].map(([k, ls]) => [k, {L: lefts(ls), R: rights(ls)}]));
  const fallback = edge.values().next().value || {L: 0, R: 0};
  // A page whose margins moved (another part, a wider title page) is measured by itself.
  for (const lines of pages) for (const col of [0, 1, 2]) {
    const mine = lines.filter(l => l.col === col), ls = mine.filter(l => Math.abs(l.size - body) < .8);
    if (!ls.length) continue;
    let {L, R} = edge.get(key(ls[0])) || fallback;
    if (ls.length >= 6 && !ls.some(l => Math.abs(l.x - L) < 3)) L = lefts(ls);
    if (Math.max(...ls.map(l => l.x2)) > R + 4) R = rights(ls, R);
    for (const l of mine) { l.L = L; l.R = R; }
  }
  for (const l of all) if (l.L === undefined) Object.assign(l, edge.get(key(l)) || fallback);
  const full = prose.filter(l => l.x2 - l.x > (l.R - l.L) * .6);
  const justified = full.filter(l => Math.abs(l.x2 - l.R) < 2.5).length > full.length * .6;
  const sizes = new Map(); let total = 0;
  for (const l of all) { sizes.set(l.size, (sizes.get(l.size) || 0) + l.text.length); total += l.text.length; }
  const plenty = new Set([...sizes].filter(([, n]) => n > total * .12).map(([size]) => size));
  return {body, lead, justified, plenty};
}

/* ---------- footnotes ---------- */

const MARK = /^(\d{1,3}|[*\u2020\u2021\u00a7\u00b6]{1,3})([.)\]]?\s|(?=\p{Lu}))/u;

// The small print at the foot of a page is taken out of the flow, so a sentence goes on to the next page unbroken.
function footnotes(pages, m) {
  const notes = [];
  const flow = pages.map(lines => {
    let k = lines.length;
    while (k > 0 && lines[k - 1].size <= m.body * .91) k--;
    if (k === 0 || k === lines.length) return lines;
    const small = lines.slice(k), marked = l => l.runs[0].sup || MARK.test(l.text);
    const start = small.findIndex(marked), last = notes[notes.length - 1];
    const carried = last && !ENDS.test(last.lines[last.lines.length - 1].text) && last.p === small[0].p - 1;
    if (start < 0 && !carried) return lines;
    const from = carried ? 0 : start;
    for (const l of small.slice(from)) {
      if (marked(l) || !notes.length) notes.push({p: l.p, after: lines[k - 1], lines: [l]});
      else { const n = notes[notes.length - 1]; n.lines.push(l); n.p = l.p; }
    }
    return lines.slice(0, k + from);
  });
  return {flow, notes};
}

/* ---------- words across line ends ---------- */

// Some fonts hand back another sign for their hyphen. A sign that keeps cutting words at the ends of lines is one.
function readHyphens(lines) {
  const cut = /(\p{Ll})[=\u00ac](\s*)$/u;
  if (lines.filter(l => cut.test(l.text)).length < Math.max(8, lines.length * .004)) return;
  for (const l of lines) if (cut.test(l.text)) { l.text = l.text.replace(cut, '$1-'); const last = l.runs[l.runs.length - 1]; last.t = last.t.replace(/[=\u00ac](\s*)$/, '-$1'); }
}

const SUFFIX = /^(like|headed|looking|minded|handed|hearted|eyed|shaped|sized|coloured|colored|natured|tempered|fashioned)\b/i;
function vocabulary(lines) {
  const words = new Map();
  for (const l of lines) {
    const found = l.text.match(/\p{L}+(?:[-\u2019']\p{L}+)*/gu) || [];
    if (/[-\u2010\u00ad]$/.test(l.text)) found.pop();
    found.shift(); // The first word of a line may be the second half of a broken one.
    for (const w of found) { const k = w.toLowerCase(); words.set(k, (words.get(k) || 0) + 1); }
  }
  return words;
}
// Whether the hyphen at the end of a line belongs to the word. The book's own words decide.
function hyphenStays(a, b, words) {
  const head = (a.match(/[\p{L}\u2019'-]+$/u) || [''])[0].toLowerCase(), tail = (b.match(/^[\p{L}\u2019'-]+/u) || [''])[0].toLowerCase();
  if (!head || !tail) return true;
  const joined = head + tail, hyphened = head + '-' + tail;
  if (words.has(hyphened)) return !words.has(joined) || words.get(hyphened) > words.get(joined);
  if (words.has(joined)) return false;
  const last = head.split('-').pop(), pair = words.has(last) && words.has(tail);
  if (head.includes('-')) return pair && !words.has(last + tail); // "man-ser-" and "vant" is one word cut inside a longer one.
  if (/^(self|half|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)$/.test(head) || (/^(well|ill|ex|all)$/.test(head) && words.has(tail)) || SUFFIX.test(tail)) return true;
  // Two whole words the book uses elsewhere, never seen written as one: "weather-worn".
  return pair && head.length >= 4 && tail.length >= 4 && words.get(tail) > 1 && !/^(over|under|some|with|into|fore|back|down|every|other|there|where|when|what)$/.test(head) && !/^(ever|thing|where|body|self|ward|wards|noon|math|thought)$/.test(tail) && !['s', 'ed', 'ing', 'ly'].some(e => words.has(joined + e));
}

/* ---------- lines to blocks ---------- */

const centred = l => { const a = l.x - l.L, b = l.R - l.x2; return a > l.size * 1.8 && Math.abs(a - b) < l.size * 1.2; };
const ITEM = /^([\u2022\u25aa\u25e6\u2023\u25cf]|\(?(\d{1,3}|[a-z])[.)]\s)/;

function heading(l, prev, next, m) {
  const t = l.text;
  if (t.length > 110 || !/[\p{L}\p{N}]/u.test(t)) return 0;
  const above = !prev || prev.p !== l.p || l.y - prev.y > m.lead * 1.35;
  const below = !next || next.p !== l.p || next.y - l.y > m.lead * 1.15;
  // Larger type is a heading only while it is rare: a book may have more small print than text.
  if (l.size > m.body * 1.14 && !m.plenty.has(l.size) && /\p{L}|^\d+\.?$/u.test(t) && !/[,;]$/.test(t)) return l.size > m.body * 1.34 || chapterLike(t) ? 2 : 3;
  if (chapterLike(t) && above && (centred(l) || below || l.bold)) return 2;
  if (/^\d{1,3}\.?$/.test(t) && above && below && centred(l)) return 2;
  if (l.bold && above && t.length < 80 && !/[.,;]$/.test(t) && l.x2 < l.R - l.size) return 3;
  if (centred(l) && above && below && t.length < 60 && t === t.toUpperCase() && /\p{L}{3}/u.test(t)) return 3;
  return 0;
}

// A page that lists the chapters must not become the chapters.
function contentsPages(flow, m) {
  const out = new Set();
  let running = false;
  flow.forEach((lines, p) => {
    const listed = lines.filter(l => /(\.\s?){4,}\s*\d+$|\D\s\d{1,4}$/.test(l.text) && l.text.length < 90).length;
    const named = lines.filter((l, k) => chapterLike(l.text) && lines[k + 1] && lines[k + 1].y - l.y < m.lead * 2.5).length;
    const titled = lines.slice(0, 4).some(l => /^(table of )?contents$|^[ií]ndice$|^contenido$/i.test(l.text));
    running = titled || (running && listed > lines.length * .4);
    if (running || named >= 4 || (lines.length > 6 && listed > lines.length * .6)) out.add(p);
  });
  return out;
}

// Whether this line begins a new paragraph.
function starts(l, prev, block, m) {
  const indent = l.x - l.L, was = prev.x - prev.L, em = l.size;
  if (Math.abs(l.size - prev.size) > .9 || l.mono !== prev.mono) return true;
  if (l.p === prev.p && l.col === prev.col) {
    const gap = l.y - prev.y;
    if (gap > Math.max(m.lead, prev.size * 1.2) * 1.3 || gap < 0) return true;
  }
  if (/\p{L}[-\u2010\u00ad]$/u.test(prev.text) || l.mono) return false;
  if (ITEM.test(l.text) && (ENDS.test(prev.text) || indent !== was || block.li)) return true;
  if (block.li) return indent < was - em * .5 || (ENDS.test(prev.text) && indent < em * .5);
  if (indent > em * .7 && indent > was + em * .5) return true;
  if (indent > em * .7 && block.lines.length === 1 && ENDS.test(prev.text)) return true; // Two one-line paragraphs in a row.
  if (indent < was - em * .7 && block.lines.length > 1) return true; // The end of a quotation.
  if (centred(l) && centred(prev) && Math.abs(indent - was) > 2) return true;
  const lower = /^\p{Ll}/u.test(l.text), ended = ENDS.test(prev.text) || DASH_QUOTE.test(prev.text), short = prev.R - prev.x2;
  if (lower && !ended) return false;
  if (m.justified) return short > em * 1.4;
  const first = (l.text.match(/^\S+/) || [''])[0], room = first.length * em * .48 + em * .25;
  if (ended && short > room + em) return true;
  return !lower && short > (prev.R - prev.L) * .28; // Verse, addresses, lists: each line stands alone.
}

// Joins the lines of one paragraph, dealing with the word each line may have been cut in.
function join(lines, words) {
  const runs = [];
  for (const l of lines) {
    const next = l.runs.map(r => ({...r}));
    if (!l.mono) next[0].t = next[0].t.replace(/^\s+/, '');
    const last = runs[runs.length - 1];
    if (last) {
      last.t = last.t.replace(/\s+$/, '');
      if (l.mono) { last.t += '\n'; runs.push(...next); continue; }
      const before = runs.slice(-4).map(r => r.t).join(''), after = next.slice(0, 3).map(r => r.t).join('');
      if (/\u00ad$/.test(last.t)) last.t = last.t.slice(0, -1);
      else if (/\p{L}[-\u2010]$/u.test(before) && /^\p{L}/u.test(after)) {
        const stem = before.slice(-3, -1), cut = /^\p{Ll}/u.test(after) || (stem === stem.toUpperCase() && /^\p{Lu}{2}/u.test(after));
        if (cut && !hyphenStays(before.slice(0, -1), after, words)) { last.t = last.t.slice(0, -1); if (!last.t) runs.pop(); }
      } else if (!DASH_END.test(last.t) && !DASH_START.test(after)) last.t += ' ';
    }
    runs.push(...next);
  }
  return runs;
}

function blocks(flow, m, words, contents, forced) {
  const all = flow.flat(), out = [];
  let block = null, prev = null;
  all.forEach((l, i) => {
    const listed = contents.has(l.p), mark = forced.get(l);
    const level = listed ? 0 : mark ?? heading(l, all[i - 1], all[i + 1], m);
    const same = block && !level && !block.level && !listed && !forced.has(l) && !starts(l, prev, block, m);
    // A heading that runs over two lines is one heading.
    const more = block && level && block.level === level && !forced.has(l) && l.p === prev.p && l.size === prev.size && l.y - prev.y < l.size * 1.7 && !chapterLike(prev.text);
    if (same || more) block.lines.push(l);
    else { block = {level, listed, centre: !level && centred(l), li: ITEM.test(l.text), lines: [l]}; out.push(block); }
    prev = l;
  });
  for (const b of out) {
    const [first] = b.lines;
    if (first.mono && !b.level) { // Code keeps the steps at the start of its lines.
      const left = Math.min(...b.lines.map(l => l.x));
      for (const l of b.lines) l.runs[0] = {...l.runs[0], t: ' '.repeat(Math.min(40, Math.round((l.x - left) / (l.size * .55)))) + l.runs[0].t.trimStart()};
    }
    b.runs = join(b.lines, words);
    const inset = Math.min(...b.lines.map(l => l.x - l.L));
    const quoted = b.lines.length > 1 && inset > first.size && b.lines.some(l => l.R - l.x2 > l.size * .8);
    b.k = b.level ? 'h' + b.level : first.mono ? 'pre' : b.listed || b.li ? 'li' : quoted || (inset > first.size * 3.2 && !b.centre) ? 'bq' : first.size < m.body * .9 ? 'small' : 'p';
  }
  return out;
}

/* ---------- blocks to markup ---------- */

function markup(runs, heading) {
  const merged = [];
  for (const r of runs) {
    const last = merged[merged.length - 1], flags = `${heading ? 0 : r.b}${r.i}${r.sup}`;
    if (last && (last.flags === flags || !r.t.trim())) last.t += r.t; else merged.push({...r, b: heading ? 0 : r.b, flags});
  }
  return merged.map(r => {
    const [, lead, core, tail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(r.t);
    if (!core) return r.t;
    let h = esc(core);
    if (r.i) h = `<em>${h}</em>`;
    if (r.b) h = `<strong>${h}</strong>`;
    if (r.sup) h = `<sup>${h}</sup>`;
    return lead + h + tail;
  }).join('').trim();
}
const plain = b => b.runs.map(r => r.t).join('').replace(/\s+/g, ' ').trim();

// Some files print note numbers at the size of the text. A long run of numbers that count upwards after full stops is that.
function raiseMarks(list) {
  const at = /([\p{Ll}\u201d\u2019"'][.,;:!?]["\u201d\u2019']?)(\d{1,3})(?=\s|$)/gu;
  let n = 0, up = 0, was = null;
  for (const b of list) for (const m of plain(b).matchAll(at)) { n++; const v = +m[2]; if (was !== null && v > was && v <= was + 3) up++; was = v; }
  if (n < 20 || up < n * .6) return;
  for (const b of list) for (let i = b.runs.length - 1; i >= 0; i--) {
    const r = b.runs[i]; if (r.sup) continue;
    const parts = r.t.split(at); if (parts.length === 1) continue;
    const next = [];
    for (let k = 0; k < parts.length; k += 3) { next.push({...r, t: parts[k] + (parts[k + 1] || '')}); if (parts[k + 2]) next.push({...r, t: parts[k + 2], sup: 1}); }
    b.runs.splice(i, 1, ...next.filter(x => x.t));
  }
}

// Some files were typeset without any space after a comma or a full stop.
function spaceStops(list) {
  const at = /\p{Ll}{2}[,;](?=\p{L}{2})|\p{Ll}{3}[.?!]["\u201d\u2019]?(?=\p{Lu}\p{L})/gu;
  let n = 0; for (const b of list) n += (plain(b).match(at) || []).length;
  if (n < 20) return;
  for (const b of list) for (const r of b.runs) if (!/https?:|www\.|@/.test(r.t)) r.t = r.t.replace(at, '$& ');
}

/* ---------- chapters ---------- */

// Finds the line each entry of the file's own contents points at.
function anchors(outline, flow) {
  const found = [];
  for (const e of outline) {
    const want = squash(e.title);
    const named = (l, k, ls) => {
      const t = squash(l.text);
      if (!t || !want) return false;
      return t === want || (want.length > 5 && (t.endsWith(want) || t.startsWith(want))) || (t.length > 5 && want.startsWith(t)) || want === t + squash(ls[k + 1]?.text || '') || (want.length > 3 && squash(l.text.replace(/^(chapter\s+)?[\divxl]+[.:]?\s+/i, '')) === want) || (ROMAN.test(want) && t === 'chapter' + want);
    };
    let line = null, exact = false;
    for (let p = e.page; p < flow.length && p < e.page + 3 && !line; p++) {
      line = flow[p].find(named) || null;
      if (line) exact = true;
      else line = flow[p].find(l => p > e.page || l.y >= e.y - 4) || null;
    }
    if (line) found.push({title: fix(e.title).replace(LOST, '').trim(), depth: e.depth, line, exact});
  }
  return found;
}

const usable = o => o.length >= 2 && new Set(o.map(e => `${e.page}:${Math.round(e.y)}`)).size >= 2 && o.filter(e => /\.(pdf|docx?|indd|job|tex)$|^(page|slide)\s*\d+$|^\d{4,}/i.test(e.title.trim())).length < o.length * .3;

const length = b => b.runs.reduce((n, r) => n + r.t.length, 0);

// Where to cut the book, and what the contents say.
function chapters(list, entries, blockOf) {
  let toc = entries.map(e => ({t: e.title, d: e.depth, at: blockOf.get(e.line)})).filter(c => c.at !== undefined && c.t);
  if (toc.length < 2) {
    const heads = list.map((b, at) => ({b, at, t: plain(b)})).filter(h => h.b.level);
    const named = heads.filter(h => chapterLike(h.t)), big = heads.filter(h => h.b.level === 2);
    const pick = named.length >= 2 ? named : big.length >= 2 ? big : heads.length >= 3 ? heads : [];
    toc = pick.map(h => {
      // "Chapter IV" followed by its name is one entry.
      const next = list[h.at + 1], name = next?.level && chapterLike(h.t) && !chapterLike(plain(next)) ? plain(next) : '';
      return {t: name ? `${h.t.replace(/\.$/, '')}. ${name}` : h.t, d: 0, at: h.at};
    });
  }
  const total = list.reduce((n, b) => n + length(b), 0);
  let cut = [];
  for (let d = Math.max(0, ...toc.map(c => c.d)); d >= 0; d--) { cut = toc.filter(c => c.d <= d).map(c => c.at); if (cut.length < 2 || total / cut.length > 2500) break; }
  const breaks = new Set(cut), parts = [];
  let from = 0, size = 0;
  list.forEach((b, i) => {
    const long = size > (toc.length ? 60000 : 12000) && !b.level && ENDS.test(plain(list[i - 1] || b));
    // The title page and its small print stay apart from the first chapter; a part's title stays with its first chapter.
    if (i > from && ((breaks.has(i) && (size > 250 || (!parts.length && size > 60))) || long)) { parts.push([from, i]); from = i; size = 0; }
    size += length(b);
  });
  parts.push([from, list.length]);
  if (!toc.length) toc = parts.map(([a, z]) => { const p = list[a].lines[0].p + 1, q = list[z - 1].lines[list[z - 1].lines.length - 1].p + 1; return {t: p === q ? `Page ${p}` : `Pages ${p} to ${q}`, d: 0, at: a}; });
  return {toc, parts};
}

/* ---------- title, author, language ---------- */

function names(meta, lines, body, file) {
  const junk = /\.(pdf|docx?|indd|job|tex|qxd|p65)\b|^microsoft |^untitled|^\d+\W*\d*$|^[\W_]*$|\.exe/i;
  let t = fix(meta.title || '').replace(LOST, '').replace(/^the project gutenberg ebook( #\d+)?( of)?:?\s*/i, '').trim();
  let a = fix(meta.author || '').replace(LOST, '').trim();
  if (junk.test(t) || t.length < 2) {
    const first = lines.find(ls => ls.length) || [], big = Math.max(0, ...first.map(l => l.size));
    t = big > body * 1.3 ? first.filter(l => l.size === big).map(l => l.text).join(' ').slice(0, 120) : '';
    if (!t || junk.test(t) || chapterLike(t)) t = String(file || '').replace(/\.[a-z0-9]+$/i, '').replace(/_+/g, ' ').trim() || 'Untitled';
  }
  // "by H. G. Wells" on the title page, when the file does not say.
  if (!a) a = (lines.find(ls => ls.length) || []).map(l => /^(?:by|por) (\p{Lu}[^\d,(]{2,50}?)(?: \(\d{4}\))?$/u.exec(l.text)?.[1]).find(Boolean) || '';
  if (junk.test(a) || /^(admin(istrator)?|user|owner|unknown|author)$/i.test(a) || /^[a-z\d._-]+$/.test(a) || !/\p{L}{2}/u.test(a)) a = '';
  return {t: t.slice(0, 200), a: a.slice(0, 200)};
}

function language(meta, text) {
  if (/^[a-z]{2}(-|$)/i.test(meta.lang || '')) return meta.lang.slice(0, 5);
  const count = re => (text.match(re) || []).length;
  return count(/\s(que|los|una|por|las)\s/g) > count(/\s(the|and|of|was|with)\s/g) ? 'es' : 'en';
}

/* ---------- is it good enough to read ---------- */

const MATHS = /[=+\u00d7\u00f7\u2211\u222b\u221a\u2264\u2265\u2260\u2248\u2202\u221e\u2206\u2207\u2208\u2282\u222a\u2229\u2192\u2190\u2194\u21d2\u21d4\u00b1\u221d\u03c0\u03b8\u03bb\u03bc\u03c3\u03a3\u03a0]|\s[\u2212<>]\s/;
// Why the text cannot be read as a book: '' when it can.
export function judge(raw, flow) {
  const pages = raw.pages.length;
  const chars = raw.pages.map(p => p.items.reduce((n, i) => n + i.str.replace(/\s/g, '').length, 0));
  const total = chars.reduce((a, b) => a + b, 0);
  if (raw.scan || chars.filter(n => n < 90).length > pages * .5) return 'pictures';
  if (total < 600) return 'short';
  const lines = flow.flat(), text = lines.map(l => l.text).join('\n'), words = text.match(/\S+/g) || [];
  // Rows of dots leading to numbers mean long tables: an index or a list of figures, not reading.
  if (lines.filter(l => /(\.\s?){5,}/.test(l.text)).length > lines.length * .08) return 'shapes';
  const hole = new RegExp(LOST.source);
  if (words.filter(w => /\p{L}/u.test(w) && hole.test(w)).length > words.length * .002) return 'letters';
  const maths = lines.filter(l => MATHS.test(l.text)).length, scraps = lines.filter(l => l.text.length < 8 && !chapterLike(l.text)).length;
  if (maths > lines.length * .07 || scraps > lines.length * .18) return 'shapes';
  const latin = words.map(w => w.replace(/^\P{L}+|\P{L}+$/gu, '')).filter(w => /^\p{Script=Latin}{3,}$/u.test(w));
  const odd = latin.filter(w => !/[aeiouy\u00e0-\u00e6\u00e8-\u00ef\u00f2-\u00f6\u00f8-\u00fd\u0153]/i.test(w) && !ROMAN.test(w)).length;
  const letters = (text.match(/\p{L}/gu) || []).length, ink = (text.match(/\S/g) || []).length;
  if (odd > latin.length * .08 || letters < ink * .65) return 'letters';
  const prose = lines.filter(l => l.text.length >= 20 && (l.text.match(/[\p{L} ]/gu) || []).length > l.text.length * .8).reduce((n, l) => n + l.text.length, 0);
  return prose < ink * .6 ? 'shapes' : '';
}

// Broken paragraphs are what makes a page tiring: one stops in the middle of a sentence and the next goes on with something else.
export function broken(list) {
  const prose = list.filter(b => b.k === 'p' && length(b) > 60);
  const cut = prose.filter(b => /[\p{Ll},]$/u.test(plain(b)) && !/\b(said|says|cried|asked|replied|added|wrote),$/.test(plain(b)));
  return prose.length > 40 && cut.length > prose.length * .06;
}

/* ---------- the whole way ---------- */

// Letters that are all as wide as each other are how code is printed, whatever the font is called.
function evenFonts(pages) {
  const seen = new Map();
  for (const p of pages) for (const i of p.items) {
    const n = i.str.length; if (n < 4 || /[^\x20-\x7e]/.test(i.str)) continue;
    const e = seen.get(i.font) || seen.set(i.font, {text: new Set(), min: 9, max: 0}).get(i.font), w = i.w / n / i.size;
    e.text.add(i.str); e.min = Math.min(e.min, w); e.max = Math.max(e.max, w);
  }
  return new Set([...seen].filter(([, e]) => e.text.size >= 8 && e.min > .3 && e.max - e.min < .02).map(([f]) => f));
}

export function flowPdf(raw, file) {
  const body = common(raw.pages.flatMap(p => p.items.map(i => [half(i.size), i.str.trim().length])), 10);
  const even = evenFonts(raw.pages); for (const p of raw.pages) for (const i of p.items) if (even.has(i.font)) i.mono = true;
  const known = new Set();
  for (const p of raw.pages) for (const i of p.items) for (const w of i.str.match(/\p{L}+/gu) || []) known.add(w.toLowerCase());
  let pages = raw.pages.map((page, p) => { const d = dropCaps(page, body), lines = pageLines(d.page, p); joinCaps(lines, d.caps, known); return lines; });
  pages = furniture(pages, raw.pages.map(p => p.h), body);
  readHyphens(pages.flat());
  const bad = judge(raw, pages);
  if (bad) return {bad};
  const m = measures(pages, body), {flow, notes} = footnotes(pages, m), words = vocabulary(pages.flat());
  const contents = contentsPages(flow, m);
  const outline = raw.outline.filter(e => e.title?.trim());
  const meta = names(raw.meta, pages, body, file);
  let entries = usable(outline) ? anchors(outline, flow) : [];
  // A single top entry that only repeats the book's name is not a chapter.
  if (entries.length > 2 && entries.filter(e => e.depth === 0).length === 1 && entries[0].depth === 0 && squash(entries[0].title) === squash(meta.t)) entries = entries.slice(1).map(e => ({...e, depth: e.depth - 1}));
  const forced = new Map(), top = Math.min(...entries.map(e => e.depth));
  for (const e of entries) forced.set(e.line, e.exact && !contents.has(e.line.p) ? e.depth - top < 2 ? 2 : 3 : undefined);
  const list = blocks(flow, m, words, contents, forced);
  if (broken(list)) return {bad: 'shapes'};
  raiseMarks(list); spaceStops(list);
  const blockOf = new Map(); list.forEach((b, i) => b.lines.forEach(l => blockOf.set(l, i)));
  const {toc, parts} = chapters(list, entries, blockOf);
  const notesAt = notes.map(n => ({at: blockOf.get(n.after) || 0, runs: join(n.lines, words)}));
  const marked = new Set(toc.map(c => c.at));
  const sections = parts.map(([a, z]) => {
    let html = '';
    for (let i = a; i < z; i++) {
      const b = list[i], id = marked.has(i) ? ` id="at${i}"` : '', inner = b.k === 'pre' ? esc(b.runs.map(r => r.t).join('')) : markup(b.runs, b.level);
      if (!inner) continue;
      html += b.k === 'bq' ? `<blockquote><p${id}>${inner}</p></blockquote>` : b.k === 'li' ? `<dl><dd${id}>${inner}</dd></dl>` : b.k === 'small' ? `<p${id}><small>${inner}</small></p>` : `<${b.k}${id}>${inner}</${b.k}>`;
    }
    const mine = notesAt.filter(n => n.at >= a && n.at < z);
    if (mine.length) html += '<hr>' + mine.map(n => `<p><small>${markup(n.runs)}</small></p>`).join('');
    return html;
  });
  const part = i => parts.findIndex(([a, z]) => i >= a && i < z);
  const contentsOut = toc.map(c => ({t: c.t.replace(/\s+/g, ' ').slice(0, 160), s: part(c.at), id: 'at' + c.at, d: Math.max(0, Math.min(3, c.d))}));
  const long = i => list.slice(...parts[i]).reduce((n, b) => n + length(b), 0);
  // Reading starts at chapter one where the contents show one, else at the first long part.
  const opens = re => contentsOut.find(c => re.test(c.t) && long(c.s) > 400)?.s;
  let start = opens(/^((chapter|part|book|cap[ií]tulo)\s+)?(1|i|one)\b(?![.\-\u2013]\d)/i) ?? opens(/^(chapter|part|book|letter|canto|stave|cap[ií]tulo)\s/i) ?? opens(ROMAN);
  if (start === undefined) start = Math.max(0, parts.findIndex((_, i) => long(i) > 1200));
  const sample = list.slice(0, 400).map(plain).join(' ');
  return {bad: '', ...meta, lang: language(raw.meta, sample), sections, toc: contentsOut, start};
}
