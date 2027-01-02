// Pictures of what the book describes: which parts of an answer are believed, where a picture may stand, and how big a place it gets. No screen and no network here.
// The model only says what is in a picture and which words of the book say so. Every one of those words is looked up in the book. What can't be found is left out.
import {plain} from './guide.js';
import {PROPS, ALIKE} from './props.js';
import {TONES} from './solid.js';

export const CHUNK = 38000, LEAST = 1500;
export const SCENES = ['place', 'side', 'route'], CHARTS = ['steps', 'cycle', 'compare', 'timeline', 'amounts'];
export const SETTINGS = ['room', 'yard', 'grass', 'forest', 'street', 'sand', 'snow', 'rock', 'water', 'space'], LIGHTS = ['day', 'dusk', 'night', 'fire'];
const SPREADS = ['one', 'row', 'group', 'ring'], LEVELS = ['ground', 'on', 'wall', 'air', 'under'];
export const DIRS = {n: [0, -1], ne: [.7, -.7], e: [1, 0], se: [.7, .7], s: [0, 1], sw: [-.7, .7], w: [-1, 0], nw: [-.7, -.7], near: null, in: null};
export const LANDS = ['region', 'island', 'city', 'town', 'village', 'castle', 'building', 'house', 'mountain', 'hill', 'forest', 'river', 'lake', 'sea', 'bay', 'desert', 'cave', 'ruin', 'bridge', 'road', 'planet', 'station', 'other'];
const FARS = ['next', 'near', 'far'];

const words = (v, max) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
const list = (v, max) => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object' && !Array.isArray(x)).slice(0, max);
const one = (v, from, or) => from.includes(v) ? v : or;
const num = (v, a, z, or) => Number.isFinite(v) ? Math.min(z, Math.max(a, v)) : or;
const tidy = s => s.replace(/[“”"«»]/g, '').replace(/[.;,:]+$/, '').trim();

// Which shape a word stands for: one of ours, or the one that looks the same. Only the last word of a name counts, since an old moon is not an old man.
export function shapeOf(name) {
  const s = words(name, 40).toLowerCase(), last = s.split(/[^a-z-]+/).filter(Boolean).at(-1) || '';
  for (const k of [s, last]) for (const t of [k, k.replace(/s$/, ''), k.replace(/es$/, '')]) { if (Object.hasOwn(PROPS, t)) return t; if (Object.hasOwn(ALIKE, t) && Object.hasOwn(PROPS, ALIKE[t])) return ALIKE[t]; }
  return '';
}
const NOT_BY_NAME = new Set(['old', 'seated', 'box', 'ring', 'body', 'screen', 'station']);
// The book's own word beats the shape the answer picked, except where the answer is only more exact: a tree may be a pine, a man a king.
const KIN = ['tree pine palm deadtree bush', 'table roundtable desk', 'chair armchair throne bench', 'person seated child woman old soldier knight king robed rider crowd body giant statue', 'boat ship steamer submarine', 'hill mountain dune cliff volcano rock', 'monster dragon worm snake lion wolf', 'box chest crate barrel', 'house hut cabin', 'city house castle', 'spaceship starfighter saucer rocket station', 'bird dragon', 'lamp candle', 'flowers grass bush', 'machine robot', 'column statue altar'].map(x => new Set(x.split(' ')));
const named = (name, shape) => { const own = byName(name); return own && !(shape && !FIRM.has(own) && KIN.some(k => k.has(own) && k.has(shape))) ? own : shape || own; };
const FIRM = new Set(['cliff', 'bush', 'hut', 'cabin', 'castle', 'rock']);
const byName = n => { const s = shapeOf(n); return NOT_BY_NAME.has(s) ? '' : s; };

// ---------- the parts of a book that are asked about in one go ----------
// Cut at the end of a paragraph, and the same on every device, so an answer made on one fits the others.
export function pieces(text) {
  const out = []; let a = 0;
  while (a < text.length) {
    let z = a + CHUNK;
    if (z + LEAST * 2 >= text.length) z = text.length; else { const n = text.lastIndexOf('\n', z); z = n > a + CHUNK / 2 ? n + 1 : z; }
    out.push([a, z]); a = z;
  }
  return out.filter(([a, z]) => z - a >= LEAST);
}

// ---------- looking the words up ----------
const CJK = /[぀-ヿ㐀-鿿가-힯]/;
function finder(text, base) {
  const t = plain(text).toLowerCase();
  return (quote, near) => {
    const parts = plain(words(quote, 600)).toLowerCase().replace(/^["']+|["'.,;:]+$/g, '').split(/\s*(?:\.\.\.|…)\s*/).map(x => x.trim()).filter(x => x.length >= (CJK.test(x) ? 4 : 10)).sort((a, b) => b.length - a.length);
    for (const p of parts) {
      let best = -1;
      for (let i = t.indexOf(p), n = 0; i >= 0 && n < 40; i = t.indexOf(p, i + 1), n++) if (best < 0 || near != null && Math.abs(i + base - near) < Math.abs(best + base - near)) best = i;
      if (best >= 0) return {q: text.slice(best, best + p.length).replace(/\s+/g, ' '), a: best + base, z: best + base + p.length};
    }
    return null;
  };
}
const SMALL = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const stem = w => w.toLowerCase().replace(/(’s|'s|ies|es|s|ed|ing|en|y)$/, '');
const parts = s => s.match(/[\p{L}\p{N}][\p{L}\p{N}’'-]*/gu) || [];

// A name or a number that the reader has not met yet may not stand in a picture. `read` is everything up to the picture, `ahead` is what follows.
export function early(s, read, ahead) {
  const low = read.toLowerCase(), all = parts(s), shouted = all.length > 1 && all.every(w => w.length < 4 || /^[\p{Lu}\d]/u.test(w));
  return all.some((w, i) => {
    if (/^\d/.test(w)) { const n = w.replace(/\D+$/, ''); return !new RegExp(`(?<!\\d)${n}(?!\\d)`).test(read.replace(/(\d),(?=\d{3})/g, '$1')) && !(SMALL[+n] && new RegExp(`\\b${SMALL[+n]}\\b`).test(low)); }
    if (!/^\p{Lu}/u.test(w) || w.length < 3) return false;
    const base = w.replace(/[’']s$/, ''); if (low.includes(stem(base))) return false;
    // Further on it stands as a name. Or it stands nowhere here, and was brought from what the model knows of the book.
    return new RegExp(`(?<![\\p{L}])${base}(?![\\p{L}])`, 'u').test(ahead) && !ahead.includes(base.toLowerCase()) || i > 0 && !shouted;
  });
}

// ---------- an answer becomes pictures ----------
const INSIDE = new Set(['bed', 'desk', 'shelf', 'wardrobe', 'armchair', 'fireplace', 'stove', 'mirror', 'rug', 'piano', 'bath', 'window']);
function itemOf(raw, kind) {
  const i = {name: tidy(words(raw.name, 40)), note: tidy(words(raw.note, 60)), shape: named(raw.name, shapeOf(raw.shape)), x: num(raw.x, 0, 10, 5), y: num(raw.y, 0, 10, 5), level: one(raw.level, LEVELS, 'ground'), on: words(raw.on, 40), spread: one(raw.spread, SPREADS, 'one'), count: Math.round(num(raw.count, 1, 24, 1)), size: one(raw.size, ['small', 'normal', 'big'], 'normal'), turn: Math.round(num(raw.turn, 0, 3, 0)), colour: one(raw.colour, Object.keys(TONES), ''), guess: raw.placed !== 'said'};
  if (i.spread === 'one' && i.count > 1) i.spread = 'group';
  if (i.spread !== 'one' && i.count < 2) i.count = i.spread === 'ring' ? 12 : 3;
  if (kind === 'compare') i.other = tidy(words(raw.other, 90));
  if (kind === 'timeline') i.time = tidy(words(raw.time, 24));
  if (kind === 'amounts') { i.value = Number.isFinite(raw.value) ? raw.value : null; i.unit = tidy(words(raw.unit, 16)); }
  for (const k of ['note', 'on', 'colour']) if (!i[k]) delete i[k];
  return i;
}
// The number of an amount has to be in the words it comes from.
function told(value, q) { const s = q.replace(/(\d),(?=\d{3})/g, '$1').toLowerCase(); return (s.match(/\d+(\.\d+)?/g) || []).some(n => +n === value) || SMALL[value] && new RegExp(`\\b${SMALL[value]}\\b`).test(s); }
// Things in a hand are too small for a scene seen from above, and nobody needs them to find the way in it. They count only where they stand on something.
const HELD = new Set(['sword', 'cup', 'key', 'ring', 'letter', 'book', 'crown', 'candle']);
const ALIVE = new Set('person child woman old soldier knight king robed seated rider crowd body giant monster horse dog cat wolf cow lion'.split(' '));
const OUTDOORS = new Set('rock tree pine palm bush deadtree grass hill cliff mountain volcano dune pond well fence gate signpost grave house hut cabin barn church tower castle palace temple city'.split(' '));
// Outside a room, or only open land. Nothing in the kit looks like these, and something else in their place would be wrong.
const BEYOND = /\b(gardens?|veranda[hs]?|porch|terrace|balcony|(court)?yard|lawn|street|road|field|orchard|river|sea)$/i, OPEN = /\b(glades?|clearings?|glens?|valleys?|plains?|horizon|sky|distance)$/i;
// The kit has nothing like these.
const NEVER = /\b(cupolas?|domes?|roofs?|ceilings?|cushions?|pillows?|fruits?|food|curtains?|tapestr(y|ies)|ladders?|trap-?doors?|watch(es)?|chasms?|abyss|gorge|ravine|pits?)$/i;
const SAME = s => s.toLowerCase().replace(/^(the|a|an)\s+/, '');

// `p`: {text, a, lang, same} with the words that were sent, where they start in the section, and whether the answer is in the language of the book.
// What is left out is given back with the reason, so that it can be looked at.
export function readPictures(raw, p) {
  const find = finder(p.text, p.a), dropped = [], out = [], no = (title, why) => dropped.push({title: words(title, 80) || '(no title)', why});
  for (const r of list(raw?.pictures, 8)) {
    const kind = one(r.kind, [...SCENES, ...CHARTS], ''), chart = CHARTS.includes(kind), name = words(r.title, 80); if (!kind) { no(name, 'no such kind'); continue; }
    const got = list(r.items, 10).map(x => ({raw: x, hit: find(x.quote)})), hits = got.filter(x => x.hit).sort((a, b) => b.hit.q.length - a.hit.q.length);
    if (!hits.length) { no(name, 'its words are not in the book'); continue; }
    // Short words can stand in more than one place. The longest quote says where the picture is about, and the others are taken from near it.
    const home = hits[0].hit.a, seen = new Set(); let items = [];
    for (const {raw: x} of got) {
      const hit = find(x.quote, home), i = itemOf(x, kind); if (!hit || Math.abs(hit.a - home) > (chart ? 12000 : 5000) || !i.name || seen.has(SAME(i.name))) continue;
      if (kind === 'amounts' && (i.value == null || !told(i.value, hit.q))) continue;
      if (!chart && (!i.shape || NEVER.test(i.name) || HELD.has(i.shape) && kind !== 'route' && !(i.level === 'on' && i.on))) continue;
      if (!chart && (r.setting === 'room' && (OUTDOORS.has(i.shape) && i.level !== 'on' || BEYOND.test(i.name)) || kind !== 'route' && OPEN.test(i.name))) continue;
      seen.add(SAME(i.name)); Object.assign(i, hit);
      if (i.level === 'air' && ALIVE.has(i.shape)) i.level = 'ground';
      // Beside an idea the small drawing is only a help to the eye, so it is there only when the word itself is the thing.
      if (chart) i.shape = byName(i.name);
      // A fire indoors burns in a fireplace, and a fence that encloses goes all the way round.
      if (i.shape === 'fire' && r.setting === 'room') i.shape = 'fireplace';
      if (i.shape === 'cliff' || i.shape === 'mountain') Object.assign(i, {spread: 'one', count: 1}); // One is a whole range already, and more would hide the rest.
      // Indoors a door is in a wall, and a fire burns against one.
      if (!chart && r.setting === 'room' && i.level === 'ground' && (i.shape === 'door' || i.shape === 'fireplace')) i.level = 'wall';
      if ((i.shape === 'fence' || i.shape === 'wall' || i.shape === 'bush') && i.spread !== 'ring' && /enclos|surround|all round|round in a circle|around|stockade|paling|encircl/i.test(i.name + ' ' + hit.q)) { i.spread = 'ring'; i.count = 12; }
      // A part whose own words say nothing of its name is drawn, and counts as a guess.
      if (p.same && !chart && !parts(i.name).some(w => w.length > 2 && plain(hit.q).toLowerCase().includes(stem(w)))) i.guess = true;
      items.push(i);
    }
    items = items.filter(i => i.shape !== 'door' || !/trap|hatch|cellar/i.test(i.name)); // Nothing like it in the list: a standing door would be wrong.
    if (!chart && kind !== 'route') items = items.filter(i => !HELD.has(i.shape) || items.some(h => h !== i && /table|desk|shelf|bed|altar|chest|piano|bench|crate|barrel/.test(h.shape) && (h.name.toLowerCase().includes(i.on.toLowerCase()) || i.on.toLowerCase().includes(h.name.toLowerCase()))));
    items = items.slice(0, kind === 'place' || kind === 'side' ? 8 : 6);
    if (!items.length) { no(name, 'its words are not in the book'); continue; }
    const last = Math.max(...items.map(i => i.z)), end = p.text.indexOf('\n', last - p.a), at = end < 0 ? p.a + p.text.length : p.a + end, read = (p.earlier || '') + ' ' + p.text.slice(0, at - p.a), ahead = p.text.slice(at - p.a) + '\n' + (p.later || '');
    const bad = s => p.same && early(s, read, ahead); items = items.filter(i => !bad(i.name)); for (const i of items) for (const k of ['note', 'other', 'time']) if (i[k] && bad(i[k])) delete i[k];
    const need = kind === 'compare' || kind === 'amounts' ? 2 : 3, said = items.filter(i => !i.guess && (chart || !HELD.has(i.shape))).length;
    if (items.length < need) { no(name, `only ${items.length} part${items.length === 1 ? '' : 's'} could be shown from the text`); continue; }
    // A row of figures shows nothing the words don't. A scene needs a place around them.
    if ((kind === 'place' || kind === 'side') && items.filter(i => !ALIVE.has(i.shape)).length < 2) { no(name, 'only people, and hardly a place'); continue; }
    // Steps that are only names say less than the words around them.
    if ((kind === 'steps' || kind === 'timeline') && items.filter(i => i.note && (kind === 'steps' || i.time)).length < items.length * .6) { no(name, 'only names, and nothing about them'); continue; }
    if (kind === 'compare' && items.some(i => !i.other)) { no(name, 'one side is missing'); continue; }
    const pic = {kind, at, title: bad(words(r.title, 60)) ? '' : tidy(words(r.title, 60)), caption: bad(words(r.caption, 120)) ? '' : words(r.caption, 120), setting: one(r.setting, SETTINGS, items.some(i => INSIDE.has(i.shape)) ? 'room' : 'grass'), light: one(r.light, LIGHTS, 'day'), rise: one(r.rise, ['up', 'down', 'flat'], 'flat'), items};
    if (kind === 'compare') { pic.left = tidy(words(r.left, 30)); pic.right = tidy(words(r.right, 30)); if (!pic.left || !pic.right || bad(pic.left) || bad(pic.right)) { no(name, 'the two sides have no names'); continue; } }
    if (!pic.title) pic.title = items[0].name;
    // In the page only when the book says enough: three parts, and most of them where the book puts them. Otherwise a small mark.
    pic.mark = chart ? false : r.enough !== 'described' || said < 3 || said / items.length < .6;
    pic.score = items.length + said + (pic.mark ? 0 : 3); pic.id = `${at}${kind[0]}${kind.length}`; out.push(pic);
  }
  out.sort((a, b) => a.at - b.at);
  // Room between pictures: a page with one on every side is not a book any more.
  const most = Math.max(1, Math.round(p.text.length / 9000)), strong = out.filter(x => !x.mark).sort((a, b) => b.score - a.score), kept = [];
  for (const x of strong) if (kept.length < most && kept.every(k => Math.abs(k.at - x.at) > 3000)) kept.push(x); else x.mark = true;
  const marks = []; for (const x of out.filter(x => x.mark).sort((a, b) => b.score - a.score)) if (marks.length < 4 && [...marks, ...kept].every(k => Math.abs(k.at - x.at) > 700)) marks.push(x); else no(x.title, 'too close to a better picture');
  return {pics: [...kept, ...marks].sort((a, b) => a.at - b.at).map(({score, ...x}) => x), dropped};
}

// ---------- places for the map ----------
export const nameKey = s => words(s, 60).toLowerCase().replace(/[’']/g, '').replace(/^(the|el|la|los|las|le|les|der|die|das|il|lo|o|a|os|as)\s+/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const COMPASS = /[Nn]orth|[Ss]outh|[Ee]ast|[Ww]est|(?<![\p{L}.])[NSEW]{1,3}(?![\p{L}])|(?<![\p{L}])[NSEW]\.(?:\s?[NSEW]\.)*/u;
// "The North" alone is a direction, not a place.
const SIDES = /^(the )?((north|south|east|west)(ern)?[ -]?)+( country| side)?$/i;
export function readPlaces(raw, p) {
  const find = finder(p.text, p.a), low = plain(p.text).toLowerCase(), out = [], all = list(raw?.places, 24), names = new Set([...(p.known || []), ...all.map(x => x.name)].map(nameKey));
  for (const r of all) {
    const name = tidy(words(r.name, 40)), hit = find(r.quote); if (!hit || !name || !nameKey(name) || SIDES.test(name) || out.some(x => nameKey(x.n) === nameKey(name))) continue;
    if (!parts(name).some(w => w.length > 2 && low.includes(stem(w)))) continue;
    // Called by this name for the first time here: the map waits until the reader has met the name.
    const named = low.indexOf(nameKey(name).split(' ').sort((a, b) => b.length - a.length)[0]), z = Math.max(hit.z, named >= 0 ? p.a + named + name.length : 0);
    const near = list(r.near, 4).map(n => {
      const to = tidy(words(n.to, 40)), dir = one(n.dir, Object.keys(DIRS), ''); if (!dir || !names.has(nameKey(to)) || nameKey(to) === nameKey(name)) return null;
      const h = n.basis === 'book' && find(n.quote, hit.a); if (!h && n.basis !== 'known') return null;
      const way = h && p.same && dir !== 'in' && dir !== 'near' && !COMPASS.test(h.q) ? 'near' : dir; return {to, dir: way, far: one(n.far, FARS, 'near'), ...(h ? {q: h.q, a: h.a, z: h.z} : {known: 1})};
    }).filter(Boolean);
    out.push({n: name, k: one(r.kind, LANDS, 'other'), q: hit.q, a: hit.a, z, near});
  }
  return out;
}

// ---------- what is kept ----------
// An answer as it is saved and sent to the other devices. It is built again each time it is read, since it may come from elsewhere.
const whole = v => Number.isSafeInteger(v) && v >= 0;
export function okRow(v) {
  if (!v || typeof v !== 'object' || v.v !== 1 || ![v.s, v.a, v.z].every(whole)) return null;
  const spot = i => whole(i.a) && whole(i.z) && i.z > i.a && typeof i.q === 'string';
  const pics = list(v.pics, 12).map(r => {
    const kind = one(r.kind, [...SCENES, ...CHARTS], ''); if (!kind || !whole(r.at)) return null;
    const items = list(r.items, 10).filter(spot).map(x => { const i = itemOf({...x, placed: x.guess ? '' : 'said'}, kind); return {...i, q: words(x.q, 700), a: x.a, z: x.z}; }).filter(i => i.name);
    if (!items.length) return null;
    return {kind, at: r.at, id: `${r.at}${kind[0]}${kind.length}`, title: words(r.title, 60), caption: words(r.caption, 120), setting: one(r.setting, SETTINGS, 'grass'), light: one(r.light, LIGHTS, 'day'), rise: one(r.rise, ['up', 'down', 'flat'], 'flat'), mark: !!r.mark, items, ...(kind === 'compare' ? {left: words(r.left, 30), right: words(r.right, 30)} : {})};
  }).filter(Boolean);
  const places = list(v.places, 24).filter(spot).map(r => ({n: words(r.n, 40), k: one(r.k, LANDS, 'other'), q: words(r.q, 700), a: r.a, z: r.z, near: list(r.near, 4).filter(n => Object.hasOwn(DIRS, n.dir) && words(n.to, 40) && (n.known || spot(n))).map(n => ({to: words(n.to, 40), dir: n.dir, far: one(n.far, FARS, 'near'), ...(n.known ? {known: 1} : {q: words(n.q, 700), a: n.a, z: n.z})}))})).filter(x => x.n);
  const hid = (Array.isArray(v.hid) ? v.hid : []).filter(x => typeof x === 'string' && /^\d+[a-z]\d+$|^map$/.test(x)).slice(0, 20), shown = (Array.isArray(v.shown) ? v.shown : []).filter(x => typeof x === 'string' && /^\d+[a-z]\d+$/.test(x)).slice(0, 20);
  return {qa: [], v: 1, s: v.s, a: v.a, z: v.z, when: whole(v.when) ? v.when : 0, pics, places, hid, shown};
}

// ---------- the places a reader has met, and where they lie ----------
const passed = (p, at) => p.s < at.s || p.s === at.s && p.z <= at.o;
export function met(rows, upto) {
  const all = new Map();
  for (const r of rows.slice().sort((a, b) => a.s - b.s || a.a - b.a)) for (const x of r.places) {
    if (!passed({s: r.s, z: x.z}, upto)) continue;
    const k = nameKey(x.n), h = all.get(k) || {n: x.n, k: x.k, key: k, seen: [], near: []};
    if (h.k === 'other') h.k = x.k;
    h.seen.push({s: r.s, a: x.a, z: x.z, q: x.q});
    for (const n of x.near) if (n.known || passed({s: r.s, z: n.z}, upto)) h.near.push({...n, s: r.s, key: nameKey(n.to)});
    all.set(k, h);
  }
  return [...all.values()].map(h => ({...h, near: h.near.filter(n => all.has(n.key)).map(n => n.dir === 'in' && !holds(all.get(n.key)) ? {...n, dir: 'near'} : n).sort((a, b) => (a.known || 0) - (b.known || 0))}));
}
// Only land, a town or a castle has other places in it. A cabin is not in a spring, whatever the answer says.
const holds = p => !/^(building|house|hill|river|cave|ruin|bridge|road)$/.test(p.k) && !(p.k === 'other' && /^[\p{Ll}]/u.test(p.n.replace(/^the /i, '')));
const seedOf = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
export const dice = s => { let h = seedOf(s); return () => ((h = Math.imul(h ^ h >>> 15, 2246822507) ^ Math.imul(h ^ h >>> 13, 3266489909)) >>> 0) / 4294967296; };
const STEP = {next: .85, near: 1.5, far: 3.2};
// Each place is put beside the ones already there, in the order the book brings them. A place never moves again because a new one comes.
export function arrange(places) {
  const by = new Map(places.map(p => [p.key, p])), links = new Map(places.map(p => [p.key, []]));
  for (const p of places) for (const n of p.near) {
    const v = DIRS[n.dir], tie = {dir: v, far: n.far, known: n.known, in: n.dir === 'in'};
    links.get(p.key).push({...tie, to: n.key, inside: n.dir === 'in'}); links.get(n.key).push({...tie, dir: v && v.map(x => -x), to: p.key, holds: n.dir === 'in'});
  }
  const seen = new Set(), groups = []; for (const p of places) if (!seen.has(p.key)) { const g = [], q = [p.key]; seen.add(p.key); while (q.length) { const k = q.shift(); g.push(k); for (const l of links.get(k)) if (!seen.has(l.to)) { seen.add(l.to); q.push(l.to); } } groups.push(g); }
  // Parts of the world that the book never links stand one below the other, with room between them, which suits a phone. A part needs three places.
  const parts = groups.filter(g => g.length > 2), big = parts.length ? parts : groups.sort((a, b) => b.length - a.length).slice(0, 1), all = new Map(); let edge = 0;
  for (const g of big) {
    const inside = new Set(g), at = new Map(), wait = places.filter(p => inside.has(p.key)).map(p => p.key);
    const free = (x, y, d = .78) => [...at.values()].every(q => Math.hypot(q[0] - x, q[1] - y) >= d);
    while (wait.length) {
      const i = at.size ? wait.findIndex(k => links.get(k).some(l => at.has(l.to))) : 0, k = wait.splice(i, 1)[0], R = dice(k);
      if (!at.size) { at.set(k, [0, 0]); continue; }
      const ties = links.get(k).filter(l => at.has(l.to)), sure = ties.filter(l => l.dir), use = sure.length ? sure : ties.slice(0, 1); let x = 0, y = 0;
      const a0 = R() * 6.283; for (const l of use) { const o = at.get(l.to), d = l.in ? .9 : STEP[l.far], v = l.dir || [Math.cos(a0), Math.sin(a0)]; x += (o[0] + v[0] * d) / use.length; y += (o[1] + v[1] * d) / use.length; }
      // Taken already, or no direction given: the nearest free spot, going round.
      if (!free(x, y) || !sure.length) { const o = at.get(use[0].to), d = Math.max(.85, Math.hypot(x - o[0], y - o[1])), a = Math.atan2(y - o[1], x - o[0]); let pick = null; for (let r = 0; r < 5 && !pick; r++) for (let j = 0; j < 12 && !pick; j++) { const t = a + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * .5236, X = o[0] + Math.cos(t) * (d + r * .5), Y = o[1] + Math.sin(t) * (d + r * .5); if (free(X, Y)) pick = [X, Y]; } if (pick) [x, y] = pick; }
      at.set(k, [x, y]);
    }
    const xs = [...at.values()].map(q => q[0]), ys = [...at.values()].map(q => q[1]), dx = all.size ? -(Math.min(...xs) + Math.max(...xs)) / 2 : 0, dy = all.size ? edge + 2 - Math.min(...ys) : 0;
    for (const [k, [x, y]] of at) all.set(k, [x + dx, y + dy]); edge = Math.max(...ys) + dy;
  }
  const at = all, holds = k => links.get(k).some(l => l.holds && at.has(l.to));
  return {parts: big.length, placed: [...at].map(([k, [x, y]]) => ({...by.get(k), x, y, holds: holds(k), within: links.get(k).find(l => l.inside && at.has(l.to))?.to})), lost: places.filter(p => !at.has(p.key))};
}
// Are there three places that can be put beside each other?
export const enough = (rows, upto) => { const l = met(rows, upto); return l.length > 2 && arrange(l).placed.length > 2; };
