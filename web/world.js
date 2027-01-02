// The map of a book: land drawn around the places the reader has met, and a map that moves like any other. The coast is made up, and the map says so.
import {esc} from './covers.js';
import {met, arrange, dice, nameKey} from './plates.js';
import {kit} from './solid.js';
import {PROPS} from './props.js';

const Q = 150, CELL = .15, f1 = n => (Math.round(n * 10) / 10).toString(), clamp = (v, a, z) => Math.min(z, Math.max(a, v));
const WET = new Set(['sea', 'bay', 'lake', 'river']), SALT = new Set(['sea', 'bay', 'island']), SKYWARD = new Set(['planet', 'station']);
const ICON = {city: ['city', .8], town: ['city', .55], village: ['hut', .8], castle: ['castle', .7], building: ['house', .9], house: ['house', .8], mountain: ['mountain', 1.05], hill: ['hill', .8], cave: ['cave', .8], ruin: ['ruin', .8], bridge: ['bridge', .7]};
const rank = {region: 0, sea: 1, island: 1, city: 1, planet: 0, castle: 1.2, mountain: 1.3, station: 1};

// Small differences that belong to a spot of the world, so the coast stays where it is while the map grows.
const cell = (i, j, s) => { let h = Math.imul(i * 374761393 + j * 668265263 + s * 69069 | 0, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function rough(x, y, s) { const i = Math.floor(x), j = Math.floor(y), e = t => t * t * (3 - 2 * t), u = e(x - i), v = e(y - j), mix = (a, b, t) => a + (b - a) * t; return mix(mix(cell(i, j, s), cell(i + 1, j, s), u), mix(cell(i, j + 1, s), cell(i + 1, j + 1, s), u), v) - .5; }
const noise = (x, y) => rough(x * 1.6, y * 1.6, 3) * .6 + rough(x * 3.7, y * 3.7, 7) * .32 + rough(x * 8, y * 8, 11) * .14;
const toLine = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };

// The line where a field of numbers crosses zero, as closed paths.
function outline(f, x0, y0, nx, ny) {
  const v = new Float32Array((nx + 1) * (ny + 1)), at = (i, j) => v[j * (nx + 1) + i]; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) v[j * (nx + 1) + i] = i === 0 || j === 0 || i === nx || j === ny ? -1 : f(x0 + i * CELL, y0 + j * CELL);
  const next = new Map(), pos = new Map(), edge = (i, j, d) => { const k = `${i},${j},${d}`; if (!pos.has(k)) { const a = at(i, j), b = d ? at(i, j + 1) : at(i + 1, j), t = a / (a - b); pos.set(k, [x0 + (i + (d ? 0 : t)) * CELL, y0 + (j + (d ? t : 0)) * CELL]); } return k; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = at(i, j) > 0, b = at(i + 1, j) > 0, c = at(i + 1, j + 1) > 0, d = at(i, j + 1) > 0, T = () => edge(i, j, 0), R = () => edge(i + 1, j, 1), L = () => edge(i, j, 1), D = () => edge(i, j + 1, 0);
    // Land is kept on the same hand, so each piece leads to the next.
    const go = (p, q) => next.set(p, q); switch ((a ? 8 : 0) | (b ? 4 : 0) | (c ? 2 : 0) | (d ? 1 : 0)) { case 1: go(D(), L()); break; case 2: go(R(), D()); break; case 3: go(R(), L()); break; case 4: go(T(), R()); break; case 5: go(T(), L()); go(D(), R()); break; case 6: go(T(), D()); break; case 7: go(T(), L()); break; case 8: go(L(), T()); break; case 9: go(D(), T()); break; case 10: go(L(), D()); go(R(), T()); break; case 11: go(R(), T()); break; case 12: go(L(), R()); break; case 13: go(D(), R()); break; case 14: go(L(), D()); break; }
  }
  const out = []; while (next.size) { const s = next.keys().next().value, l = []; let k = s; while (next.has(k)) { l.push(pos.get(k)); const n = next.get(k); next.delete(k); k = n; } if (l.length > 7) out.push(l); } return out;
}
const smooth = l => { const m = l.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let d = 'M' + mid(l[m - 1], l[0]).map(f1).join(' '); for (let i = 0; i < m; i++) d += `Q${l[i].map(f1).join(' ')} ${mid(l[i], l[(i + 1) % m]).map(f1).join(' ')}`; return d + 'Z'; };
function stamp(name, x, y, s, seed = 1) { const p = PROPS[name]; if (!p) return ''; const k = kit({seed}); p.draw(k, p.c, {}); return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s.toFixed(3)})">${k.svg()}</g>`; }

// Everything that can be drawn at this place in the book, or null while fewer than three places have a spot.
export function world(rows, upto) {
  const all = met(rows, upto), {placed, lost, parts} = arrange(all); if (placed.length < 3) return null;
  const sky = placed.filter(p => SKYWARD.has(p.k)).length > placed.length / 2, by = new Map(placed.map(p => [p.key, p])), salt = !sky && placed.some(p => SALT.has(p.k));
  const xs = placed.map(p => p.x), ys = placed.map(p => p.y), x0 = Math.min(...xs) - 1.7, y0 = Math.min(...ys) - 1.7, x1 = Math.max(...xs) + 1.7, y1 = Math.max(...ys) + 1.7, size = [(x1 - x0) * Q, (y1 - y0) * Q], X = x => (x - x0) * Q, Y = y => (y - y0) * Q;
  const massOf = p => { let q = p, n = 0; while (q && n++ < 6) { if (q.k === 'island') return q.key; q = by.get(q.within); } return ''; }, dry = placed.filter(p => !WET.has(p.k) && !SKYWARD.has(p.k));
  let land = '', rings = '', detail = '', isLand = () => true;
  if (sky) { const R = dice('sky'); for (let i = 0; i < size[0] * size[1] / 9000; i++) detail += `<circle class="star" cx="${f1(R() * size[0])}" cy="${f1(R() * size[1])}" r="${f1(.5 + R() * 1.3)}" opacity="${f1(.25 + R() * .6)}"/>`; }
  else if (salt) {
    const mass = new Map(); for (const p of dry) { const k = massOf(p); if (!mass.has(k)) mass.set(k, []); mass.get(k).push(p); }
    const masses = [...mass].map(([k, l]) => { const ties = []; for (const a of l) for (const n of a.near) { const b = by.get(n.key); if (b && l.includes(b)) ties.push([[a.x, a.y], [b.x, b.y]]); } const alone = k && l.length === 1, full = k && l.length > 1; return (x, y) => { let v = -9; for (const p of l) v = Math.max(v, (alone ? .5 : full && p.key === k ? 1 : .8) - Math.hypot(x - p.x, y - p.y)); for (const t of ties) v = Math.max(v, .58 - toLine(x, y, ...t)); return v; }; });
    const cx = dry.reduce((s, p) => s + p.x, 0) / (dry.length || 1), cy = dry.reduce((s, p) => s + p.y, 0) / (dry.length || 1);
    // The sea and a bay are open on the side that is away from the land.
    const open = placed.filter(p => p.k === 'sea' || p.k === 'bay').map(p => { const d = Math.hypot(p.x - cx, p.y - cy) || 1, out = [p.x + (p.x - cx) / d * 9, p.y + (d < .05 ? 9 : (p.y - cy) / d * 9)]; return {p: [p.x, p.y], out, r: p.k === 'sea' ? .62 : .3}; });
    const field = (x, y) => { let a = -9, b = -9; for (const m of masses) { const v = m(x, y); if (v > a) { b = a; a = v; } else if (v > b) b = v; } const n = noise(x, y); let v = a - Math.max(0, b + .28) * 1.6 + n * .62; for (const o of open) { const far = Math.hypot(x - o.p[0], y - o.p[1]); v = Math.min(v, toLine(x, y, o.p, o.out) - o.r - far * .1 + n * .3); } for (const p of dry) v = Math.max(v, .2 - Math.hypot(x - p.x, y - p.y)); return v; };
    isLand = (x, y) => field(x, y) > .12; const d = outline(field, x0, y0, Math.ceil((x1 - x0) / CELL), Math.ceil((y1 - y0) / CELL)).map(l => smooth(l.map(([x, y]) => [X(x), Y(y)]))).join('');
    rings = `<path class="r1" d="${d}"/><path class="r2" d="${d}"/>`; land = `<path class="land" d="${d}"/>`;
  } else land = `<rect class="land all" x="-3000" y="-3000" width="${f1(size[0] + 6000)}" height="${f1(size[1] + 6000)}"/>`;
  const clear = (x, y, d) => placed.every(p => Math.hypot(p.x - x, p.y - y) > d), bits = [], put = (_, y, s) => bits.push([y, s]);
  for (const p of placed) {
    const x = X(p.x), y = Y(p.y), R = dice(p.key);
    if (p.k === 'river') { const goal = placed.filter(q => q !== p && (SALT.has(q.k) && q.k !== 'island' || q.k === 'lake')).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0], a = goal ? Math.atan2(goal.y - p.y, goal.x - p.x) : R() * 3.14, pts = []; for (let i = -6; i <= (goal ? 10 : 6); i++) { const t = i * .2, w = Math.sin(i * .9 + R() * .4) * .11; pts.push([X(p.x + Math.cos(a) * t - Math.sin(a) * w), Y(p.y + Math.sin(a) * t + Math.cos(a) * w)]); } land += `<path class="river" d="M${pts.map(q => q.map(f1).join(' ')).join('L')}"/>`; }
    else if (p.k === 'lake') { const l = Array.from({length: 11}, (_, i) => { const a = i / 11 * 6.283, r = .34 + R() * .12; return [X(p.x + Math.cos(a) * r * 1.25), Y(p.y + Math.sin(a) * r)]; }); land += `<path class="water" d="${smooth(l)}"/>`; }
    else if (p.k === 'forest') for (let i = 0; i < 15; i++) { const a = R() * 6.283, r = .16 + Math.sqrt(R()) * .42, u = p.x + Math.cos(a) * r * 1.2, v = p.y + Math.sin(a) * r; put(0, Y(v), stamp(R() > .4 ? 'pine' : 'tree', X(u), Y(v), .46 + R() * .2, i + 1)); }
    else if (p.k === 'desert') land += `<ellipse class="sand" cx="${f1(x)}" cy="${f1(y)}" rx="96" ry="58"/>` + [[-50, 8], [20, -14], [44, 20]].map(([a, b]) => `<path class="dune" d="M${f1(x + a)} ${f1(y + b)}q14 -12 28 0"/>`).join('');
    else if (p.k === 'road') land += `<path class="road" d="M${f1(x - 70)} ${f1(y + 16)}Q${f1(x - 20)} ${f1(y - 22)} ${f1(x)} ${f1(y)}T${f1(x + 74)} ${f1(y - 12)}"/>`;
    else if (SKYWARD.has(p.k)) { const c = ['#d08a5a', '#6f9bc4', '#8fae7c', '#b9838f', '#c9b072', '#8a86b8'][Math.floor(R() * 6)], r = p.k === 'planet' ? 24 + R() * 12 : 15; detail += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${c}"/><path d="M${f1(x - r)} ${f1(y)}a${f1(r)} ${f1(r)} 0 0 0 ${f1(2 * r)} 0q${f1(-r)} ${f1(r * .7)} ${f1(-2 * r)} 0z" fill="#10131c" opacity=".25"/>`; }
    const c = ICON[p.k]; if (c) { put(0, y - 4, stamp(c[0], x, y - 7, c[1], 3)); if (p.k === 'mountain') for (const [a, b, s] of [[-52, -8, .6], [46, -2, .5]]) put(0, y + b, stamp('mountain', x + a, y + b - 7, s, 5)); }
  }
  // A few trees and hills between the places, so that empty land does not look like a mistake.
  if (!sky) for (let j = Math.floor(y0 / .55); j * .55 < y1; j++) for (let i = Math.floor(x0 / .55); i * .55 < x1; i++) { const a = cell(i, j, 21), x = (i + cell(i, j, 22)) * .55, y = (j + cell(i, j, 23)) * .55; if (a < .62 || !clear(x, y, .46) || !isLand(x, y)) continue; const n = a > .96 ? 1 : 1 + Math.floor(cell(i, j, 24) * 3); for (let k = 0; k < n; k++) put(0, Y(y) + k * 5, stamp(a > .96 ? 'hill' : 'pine', X(x) + (k - 1) * 15, Y(y) + k * 5, a > .96 ? .42 : .34 + cell(i, k, 25) * .12, k + 2)); }
  detail += bits.sort((a, b) => a[0] - b[0]).map(b => b[1]).join('');
  const places = placed.map(p => ({key: p.key, n: p.n, k: p.k, at: [X(p.x), Y(p.y)], z: p.holds ? 0 : Math.max(0, rank[p.k] ?? 1.5) + Math.max(0, placed.indexOf(p) - 7) * .06, big: p.holds || p.k === 'region', seen: p.seen, near: p.near.filter(n => by.has(n.key)).map(n => ({...n, to: by.get(n.key).n}))}));
  const box = [Math.min(...places.map(p => p.at[0])), Math.min(...places.map(p => p.at[1])), Math.max(...places.map(p => p.at[0])), Math.max(...places.map(p => p.at[1]))];
  // The place the reader came by last.
  const last = places.reduce((a, b) => { const x = a.seen.at(-1), y = b.seen.at(-1); return y.s > x.s || y.s === x.s && y.z > x.z ? b : a; });
  return {size, box, sky, salt, art: rings + land + detail, places, parts, lost: lost.map(p => ({n: p.n, seen: p.seen, k: p.k})), last: last.key};
}

// ---------- names that do not stand on each other ----------
const wide = s => [...s].length * 7.7 + 16;
function spread(w, {x, y, k, zoom, on, W, H, blocked = []}) {
  const used = [...blocked], out = [];
  for (const i of w.places.map((_, i) => i).sort((a, b) => (b === on) - (a === on) || w.places[a].z - w.places[b].z || a - b)) {
    const p = w.places[i], px = x + p.at[0] * k, py = y + p.at[1] * k, tw = wide(p.n), hit = l => used.some(u => l[0] < u[2] && l[2] > u[0] && l[1] < u[3] && l[3] > u[1]); let way = '';
    const spots = {'': [px - 9, py - 11, px + tw, py + 11], left: [px - tw, py - 11, px + 9, py + 11], under: [px - tw / 2, py - 8, px + tw / 2, py + 28]};
    way = Object.keys(spots).find(s => !hit(spots[s]) && spots[s][0] > 3 && spots[s][2] < W - 3); const small = i !== on && (way == null || p.z > 1 && zoom < p.z * .62);
    used.push(small ? [px - 7, py - 7, px + 7, py + 7] : spots[way || '']); out.push({i, px, py, way: way || '', small});
  }
  return out;
}
const fitOf = (w, W, H, pad = [64, 54]) => { const [a, b, c, d] = w.box, k = Math.min((W - pad[0] * 2) / Math.max(150, c - a), (H - pad[1] * 2) / Math.max(150, d - b), 1.5); return {k, x: W / 2 - (a + c) / 2 * k, y: H / 2 - (b + d) / 2 * k}; };
// The map as it stands in the page: the whole of it, not to be moved.
export function still(w, W = 345, H = 300) {
  const f = fitOf(w, W, H), l = spread(w, {...f, zoom: 1, W, H});
  return `<svg class="ill map${w.sky ? ' sky' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Map with ${esc(w.places.map(p => p.n).join(', '))}"><rect class="sea" width="${W}" height="${H}"/><g transform="translate(${f1(f.x)} ${f1(f.y)}) scale(${f.k.toFixed(4)})">${w.art}</g>${l.map(({i, px, py, way, small}) => { const p = w.places[i]; return `<circle class="dot${WET.has(p.k) ? ' wet' : ''}" cx="${f1(px)}" cy="${f1(py)}" r="${small ? 3 : 4.5}"/>${small ? '' : `<text class="${way === 'left' ? 'e' : way === 'under' ? 'm' : ''}${p.big ? ' big' : ''}" x="${f1(way === 'left' ? px - 10 : way === 'under' ? px : px + 10)}" y="${f1(way === 'under' ? py + 22 : py + 4.500)}">${esc(p.n)}</text>`}`; }).join('')}</svg>`;
}

// ---------- the map that moves ----------
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, WAY = {n: 'North of', ne: 'Northeast of', e: 'East of', se: 'Southeast of', s: 'South of', sw: 'Southwest of', w: 'West of', nw: 'Northwest of', near: 'Near', in: 'In'};
// `pic(key)` gives the picture of a place, `read(spot)` opens the book there, `where(s)` names a chapter.
export function mount(root, w, {pic = () => '', read, where = () => '', calm = false} = {}) {
  root.classList.add('gm'); root.classList.toggle('sky', w.sky);
  root.innerHTML = `<svg class="gmap" aria-hidden="true"><g class="v">${w.art}</g></svg><div class="ls"></div><p class="gm-n">${w.sky ? 'The places come from the book. Where they stand is a guess.' : w.salt ? 'The places come from the book. The coast is a guess.' : 'The places come from the book. The land between is a guess.'}${w.parts > 1 ? ' How its parts lie to each other isn’t said.' : ''}${w.lost.length ? ` Not on the map yet: ${esc(w.lost.slice(0, 4).map(p => p.n).join(', '))}${w.lost.length > 4 ? ' and more' : ''}.` : ''}</p><div class="gm-z"><button data-z="in" aria-label="Zoom in">${icon('M12 5v14M5 12h14')}</button><button data-z="out" aria-label="Zoom out">${icon('M5 12h14')}</button><button data-z="all" aria-label="Show the whole map">${icon('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5')}</button></div><div class="gm-c" role="region" aria-live="polite" hidden></div>`;
  const $ = s => root.querySelector(s), g = $('.v'), ls = $('.ls'), card = $('.gm-c'), note = $('.gm-n'); let x = 0, y = 0, k = 1, fit = 1, on = null, raf = 0, from = null;
  const els = w.places.map((p, i) => { const b = document.createElement('button'); b.className = `gm-l${WET.has(p.k) ? ' wet' : ''}${p.big ? ' big' : ''}${p.key === w.last ? ' last' : ''}`; b.dataset.i = i; b.setAttribute('aria-label', p.key === w.last ? `${p.n}, the last place you read about` : p.n); b.innerHTML = `<i></i><b>${esc(p.n)}</b>`; ls.append(b); return b; });
  const size = () => [root.clientWidth, root.clientHeight], LOW = .85, HIGH = 4.5;
  const hold = () => { const [W, H] = size(); k = clamp(k, fit * LOW, fit * HIGH); x = clamp(x, W * .15 - w.box[2] * k, W * .85 - w.box[0] * k); y = clamp(y, H * .15 - w.box[3] * k, H * .85 - w.box[1] * k); };
  const paint = () => { hold(); g.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${k.toFixed(4)})`); const [W, H] = size(), zoom = k / fit; note.classList.toggle('off', zoom > 1.15 || on != null); for (const {i, px, py, way, small} of spread(w, {x, y, k, zoom, on, W, H, blocked: [[W - 62, 0, W, 220]]})) { const e = els[i]; e.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`; e.classList.toggle('small', small); e.classList.toggle('left', way === 'left'); e.classList.toggle('under', way === 'under'); e.classList.toggle('on', i === on); } };
  const fly = (nx, ny, nk, ms = 420) => { cancelAnimationFrame(raf); const a = [x, y, k], t0 = performance.now(); if (calm || !ms) { [x, y, k] = [nx, ny, nk]; return paint(); } const step = t => { const u = Math.min(1, Math.max(0, t - t0) / ms), e = 1 - (1 - u) ** 3, kk = a[2] * (nk / a[2]) ** e, f = Math.abs(nk - a[2]) < 1e-6 ? e : (kk - a[2]) / (nk - a[2]); x = a[0] + (nx - a[0]) * f; y = a[1] + (ny - a[1]) * f; k = kk; paint(); if (u < 1) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); };
  const all = ms => { const [W, H] = size(), f = fitOf(w, W, H, [Math.min(90, W * .2), 110]); fit = f.k; fly(f.x, f.y, f.k, ms); };
  const zoomAt = (px, py, by, ms) => { const nk = clamp(k * by, fit * LOW, fit * HIGH); fly(px - (px - x) * nk / k, py - (py - y) * nk / k, nk, ms); };
  const close = back => { if (on == null) return; const e = els[on]; on = null; card.hidden = true; paint(); if (back) e.focus({preventScroll: true}); };
  const shut = `<button class="cl" data-c="x" aria-label="Close">${icon('M6.500 6.500l11 11M17.500 6.500l-11 11')}</button>`;
  function select(i, ms, key) {
    const p = w.places[i], [W, H] = size(); on = i; const first = p.seen[0], later = p.seen.length > 1 && p.seen.at(-1).q !== first.q ? p.seen.at(-1) : null, say = s => { const c = where(s); return `<p class="q">“${esc(s.q.replace(/^[“"]|[”"]$/g, ''))}”</p>${c ? `<small>${esc(c)}</small>` : ''}`; };
    const ties = p.near.filter((n, j, l) => l.findIndex(m => m.to === n.to) === j).slice(0, 2).map(n => `<li><b>${WAY[n.dir]} ${esc(n.to)}</b>${n.known ? '<small>General knowledge, not from the book</small>' : ''}</li>`).join('');
    card.innerHTML = `${shut}<h3>${esc(p.n)}</h3>${say(first)}${later ? say(later) : ''}${ties ? `<ul>${ties}</ul>` : p.near.length ? '' : ''}<div class="row-g">${pic(p.key) ? '<button class="btn" data-c="pic">See the picture</button>' : ''}${read ? `<button class="${pic(p.key) ? 'quiet' : 'btn'}" data-c="read">Read it in the book</button>` : ''}</div>`;
    card.hidden = false; card.scrollTop = 0; const side = W > 760, nk = clamp(Math.max(k, fit * 1.35), fit, fit * HIGH); fly((side ? W * .62 : W / 2) - p.at[0] * nk, (side ? H / 2 : Math.max(120, (H - card.offsetHeight) * .5)) - p.at[1] * nk, nk, ms); if (key) card.querySelector('.cl').focus({preventScroll: true}); from = key;
  }
  card.addEventListener('click', e => { const c = e.target.closest('[data-c]')?.dataset.c, p = w.places[on]; if (c === 'x') close(true); if (c === 'read') read(p.seen.at(-1)); if (c === 'pic') { card.innerHTML = `${shut}<h3>${esc(p.n)}</h3><div class="pic">${pic(p.key)}</div>`; card.scrollTop = 0; } });
  const P = new Map(); let moved = 0, last = null, tapAt = 0, tapIn = null, speed = [0, 0], stamp0 = 0; const loc = e => { const r = root.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  root.addEventListener('pointerdown', e => { if (e.target.closest('.gm-c,.gm-z')) return; cancelAnimationFrame(raf); P.set(e.pointerId, loc(e)); if (P.size === 1) moved = 0; last = null; speed = [0, 0]; stamp0 = e.timeStamp; });
  const move = e => { if (!P.has(e.pointerId)) return; const o = P.get(e.pointerId), n = loc(e); P.set(e.pointerId, n); if (P.size === 1) { const dx = n[0] - o[0], dy = n[1] - o[1], dt = Math.max(1, e.timeStamp - stamp0); stamp0 = e.timeStamp; moved += Math.hypot(dx, dy); if (moved <= 5) return; speed = [speed[0] * .6 + dx / dt * .4, speed[1] * .6 + dy / dt * .4]; x += dx; y += dy; } else { moved = 99; const [a, b] = [...P.values()], d = Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (last) { const nk = clamp(k * d / last.d, fit * LOW, fit * HIGH); x = c[0] - (last.c[0] - x) * nk / k; y = c[1] - (last.c[1] - y) * nk / k; k = nk; } last = {d, c}; } paint(); };
  const up = e => { if (!P.delete(e.pointerId)) return; last = null; if (P.size || e.type === 'pointercancel') return; if (moved > 5) { if (!calm && e.timeStamp - stamp0 < 60 && Math.hypot(...speed) > .25 && moved < 9000 && moved !== 99) fly(x + speed[0] * 190, y + speed[1] * 190, k, 480); return; } const q = loc(e), b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.gm-l'); if (b && root.contains(b)) { select(+b.dataset.i); return; } if (e.timeStamp - tapAt < 320 && Math.hypot(q[0] - tapIn[0], q[1] - tapIn[1]) < 30) { tapAt = 0; zoomAt(q[0], q[1], 2); return; } tapAt = e.timeStamp; tapIn = q; close(); };
  const off = new AbortController(), o = {signal: off.signal}; addEventListener('pointermove', move, o); addEventListener('pointerup', up, o); addEventListener('pointercancel', up, o);
  ls.addEventListener('click', e => { const b = e.target.closest('.gm-l'); if (b && e.detail === 0) select(+b.dataset.i, 420, true); });
  root.addEventListener('wheel', e => { if (e.target.closest('.gm-c')) return; e.preventDefault(); const q = loc(e); zoomAt(q[0], q[1], Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0022)), 0); }, {passive: false});
  $('.gm-z').addEventListener('click', e => { const z = e.target.closest('button')?.dataset.z, [W, H] = size(); if (z === 'all') { close(); all(); } else if (z) zoomAt(W / 2, H / 2, z === 'in' ? 1.7 : 1 / 1.7); });
  root.tabIndex = -1; root.addEventListener('keydown', e => { const [W, H] = size(), d = {ArrowLeft: [70, 0], ArrowRight: [-70, 0], ArrowUp: [0, 70], ArrowDown: [0, -70]}[e.key]; if (e.target.closest('.gm-c') && e.key !== 'Escape') return; if (d) fly(x + d[0], y + d[1], k, 160); else if (e.key === '+' || e.key === '=') zoomAt(W / 2, H / 2, 1.5, 200); else if (e.key === '-') zoomAt(W / 2, H / 2, 1 / 1.5, 200); else if (e.key === 'Escape' && on != null) close(true); else return; e.preventDefault(); e.stopPropagation(); });
  all(0); let was = size().join(); const eye = new ResizeObserver(() => { const n = size().join(); if (n === was) return; was = n; const i = on; all(0); if (i != null) select(i, 0); }); eye.observe(root);
  return {all, close, zoom: f => { const [W, H] = size(); zoomAt(W / 2, H / 2, f, 0); }, go: name => { const i = w.places.findIndex(p => p.key === nameKey(name)); if (i >= 0) select(i, 0); return i >= 0; }, state: () => ({x, y, k, fit, on}), end() { off.abort(); eye.disconnect(); cancelAnimationFrame(raf); }};
}
