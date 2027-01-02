// Draws a checked picture (web/plates.js) with the shapes of web/props.js. The same picture always comes out the same. Only numbers, known colours and escaped words get in.
import {esc} from './covers.js';
import {kit, pt, shade, tone} from './solid.js';
import {PROPS} from './props.js';
import {dice} from './plates.js';

const U = 14, W = 345, f1 = n => (Math.round(n * 10) / 10).toString(), clamp = (v, a, z) => Math.min(z, Math.max(a, v));
const LIVING = new Set('person child woman old soldier knight king robed seated rider crowd body giant monster horse dog cat wolf cow lion'.split(' ')), GREEN = new Set('tree pine palm bush deadtree rock mountain hill grass flowers dune'.split(' '));
const WALLED = new Set('shelf wardrobe fireplace stove mirror door clock piano bed desk chest altar throne stairs lamp bath cage screen'.split(' ')), SEATS = new Set('chair armchair bench throne seated'.split(' ')), FLAT = new Set(['rug', 'pond', 'grass']), LONG = new Set(['fence', 'wall']);
const wide = (s, size = 13) => [...s].reduce((n, c) => n + (/[ilIjtf.,'’ ]/.test(c) ? .33 : /[mwMW]/.test(c) ? .9 : /[A-Z]/.test(c) ? .68 : c > '⺀' ? 1 : .56), 0) * size;
export const worn = (i, n) => i.colour || clothes(i, n);
// Words in lines that fit, with an ellipsis when even then there are too many.
function lines(s, room, most = 2, size = 13) {
  const o = ['']; for (const w of s.split(' ')) { const l = o.at(-1); if (l && wide(l + ' ' + w, size) > room) o.push(w); else o[o.length - 1] = l ? l + ' ' + w : w; }
  if (o.length > most) { o.length = most; o[most - 1] += '…'; } return o;
}
const words = i => `${i.name}${i.note ? ', ' + i.note : ''}`;

// One shape, `size` times as large, with its foot at x, y on the page.
function stamp(name, x, y, size, {c, turn = 0, seed = 1} = {}) {
  const p = PROPS[name]; if (!p) return ''; const k = kit({turn, seed}); p.draw(k, c || p.c, {});
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${size.toFixed(3)})">${k.svg()}</g>`;
}
export function mini(name, c, px = 56) {
  const p = PROPS[name]; if (!p) return ''; const w = (p.r * 1.3 + .1) * U * 1.73, up = p.h * U + p.r * U * .6, down = p.r * U * 1.05 + 3, s = Math.max(2 * w, up + down), cy = (down - up) / 2;
  return `<svg class="mini" viewBox="${f1(-s / 2)} ${f1(cy - s / 2)} ${f1(s)} ${f1(s)}" width="${px}" height="${px}" aria-hidden="true">${stamp(name, 0, 0, 1, {c})}</svg>`;
}

const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
// ---------- seen from above, at an angle ----------
const CARRIES = new Set('bed hill mountain tower rug ship boat cart carriage rock stairs throne wall horse bridge steamer spaceship bench dune body'.split(' ')), HOLDS = new Set([...CARRIES, ...'table roundtable desk shelf wardrobe chest altar chair armchair column barrel crate box piano fireplace statue stove crawler'.split(' ')]);
const FLOOR = {room: ['#d9b88a', '#a97f52'], yard: ['#e3cb98', '#b38f58'], grass: ['#a9c48d', '#8a7350'], forest: ['#8fb184', '#6f5d42'], street: ['#cfc9be', '#98918a'], sand: ['#edd49c', '#c69a5b'], snow: ['#eef3f7', '#b9c7d3'], rock: ['#b6b0a8', '#7f7a75'], water: ['#8cc3da', '#5b93ae'], space: ['#4b5468', '#2c3242']};
const CLOTHES = ['blue', 'green', 'brick', 'purple', 'cloth', 'orange', 'leaf', 'dark'], DRESSED = new Set(['person', 'seated', 'child', 'woman', 'old']), clothes = (i, n) => DRESSED.has(i.shape) ? CLOTHES[n % CLOTHES.length] : undefined;
function layout(pic, F) {
  const R = dice(pic.id + pic.title), room = pic.setting === 'room', half = F / 2, S = 268 / (F * 24.25), out = [], scale = i => { const p = PROPS[i.shape], most = F * (i.spread === 'one' ? .23 : .17); let s = Math.min(1, most / p.r); if (!room && p.h * U * S * s < 30) s = Math.min(2.3, 30 / (p.h * U * S)); if (room && p.h * U * S * s < 22) s = Math.min(2, 22 / (p.h * U * S)); return Math.min(s * ({small: .78, big: 1.3}[i.size] || 1), F * .34 / p.r); };
  // Parts that all stand in one corner are spread over the scene: how they lie to each other stays as it is.
  const free = pic.items.filter(i => PROPS[i.shape] && i.spread !== 'ring' && i.level !== 'wall'), fit = k => { const v = free.map(i => i[k]), a = Math.min(...v), z = Math.max(...v), span = z - a, want = room ? 4.5 : 5.5; return free.length < 2 || span >= want ? w => w : span < .2 ? (room ? w => w : w => w - a + 5) : w => (w - (a + z) / 2) * Math.min(3, want / span) + (room ? clamp((a + z) / 2, want / 2, 10 - want / 2) : 5); }, [fx, fy] = [fit('x'), fit('y')];
  pic.items.map(i => free.includes(i) ? {...i, x: fx(i.x), y: fy(i.y)} : i).forEach((i, n) => {
    const p = PROPS[i.shape]; if (!p) return; const s = scale(i), r = p.r * s, h = p.h * s, edge = half - Math.min(r, half * .5) - .15, base = {n, i, s, r, h, z: 0, turn: i.turn, c: i.colour || clothes(i, n)}; let x = clamp((i.x - 5) / 10 * F, -edge, edge), y = clamp((i.y - 5) / 10 * F, -edge, edge);
    if (i.level === 'wall' && room) { if (i.x < i.y) { out.push({...base, x: -half + .12 + Math.min(r, .3), y, z: p.h * s > 1.7 ? 0 : 1, turn: 3, fix: 1}); } else out.push({...base, x, y: -half + .12 + Math.min(r, .3), z: p.h * s > 1.7 ? 0 : 1, turn: 0, fix: 1}); return; }
    if (i.spread === 'ring') {
      if (p.r > F * .12) { base.s = s * F * .12 / p.r; base.r = F * .12; base.h = p.h * base.s; }
      const r = base.r, people = LIVING.has(i.shape), at = GREEN.has(i.shape) ? half - .45 : half * .74, put = (x, y, turn) => out.push({...base, x, y, turn, fix: 1, ring: 1});
      if (people) { const m = clamp(i.count, 4, 10); for (let j = 0; j < m; j++) { const a = j / m * 6.283 + .4; put(Math.cos(a) * half * .55, Math.sin(a) * half * .55, 0); } return; }
      const step = LONG.has(i.shape) ? r * 2 : Math.max(r * 1.5, F / 9), m = Math.max(2, Math.round(at * 2 / step)), j0 = LONG.has(i.shape) ? .5 : 0;
      const tall = base.h > 1.3; for (let side = 0; side < 4; side++) for (let j = 0; j < m; j++) { const near = tall && (side === 1 || side === 2); if (near && j % 2 || tall && side === 2 && j === 0) continue; if (near !== !!base.low) { const q = near ? .62 : 1 / .62; base.s *= q; base.r *= q; base.h *= q; base.low = near; } const t = -at + (j + j0) / m * at * 2, w = LONG.has(i.shape) ? 0 : (R() - .5) * .35; side === 0 ? put(t, -at + w, 0) : side === 1 ? put(at + w, t, 1) : side === 2 ? put(-t, at + w, 0) : put(-at + w, -t, 1); }
      return;
    }
    if (i.spread === 'row') { const m = clamp(i.count, 2, 8), gap = Math.min(r * 2.1, F * .86 / m), along = i.turn % 2; for (let j = 0; j < m; j++) { const d = (j - (m - 1) / 2) * gap, e = half - r * .6; out.push({...base, x: along ? x : clamp(x + d, -e, e), y: along ? clamp(y + d, -e, e) : y, set: n}); } return; }
    if (i.spread === 'group') { const m = clamp(i.count, 2, 9); for (let j = 0; j < m; j++) { const a = j * 2.4, d = r * 1.15 * Math.sqrt(j); out.push({...base, x: clamp(x + Math.cos(a) * d, -edge, edge), y: clamp(y + Math.sin(a) * d, -edge, edge), set: n}); } return; }
    if (i.level === 'air' || p.air) base.z = p.air ? .6 : 2.2;
    // Furniture stands with its back to the wall it is near.
    if (WALLED.has(i.shape) && !i.turn && i.x < 2.6 && i.x < i.y) base.turn = 3;
    if (room && WALLED.has(i.shape) && (i.x < 2 || i.y < 2)) { if (i.x < i.y) x = -half + r * .8 + .12; else y = -half + r * .8 + .12; }
    out.push({...base, x, y});
  });
  // What stands on something takes its place.
  for (const o of out) if (o.i.level === 'on') { const k = (o.i.on || '').toLowerCase(), host = out.find(q => q !== o && q.n !== o.n && !q.ring && k && (q.i.name.toLowerCase() === k || q.i.name.toLowerCase().includes(k) || k.includes(q.i.name.toLowerCase()))) ; if (!host || host.host || !(LIVING.has(o.i.shape) ? CARRIES : HOLDS).has(host.i.shape)) continue; const sib = out.filter(q => q.host === host).length, top = {bed: .55, hill: .9, mountain: 1, tower: 1, rug: .1, ship: .35, boat: .4, cart: .5}[host.i.shape] ?? 1; if (!LIVING.has(o.i.shape) && host.h < 2.2) { const q = Math.min(1, host.r * .62 / o.r, 1.3 / o.h); o.s *= q; o.r *= q; o.h *= q; } o.host = host; o.off = [[0, 0], [.45, -.2], [-.45, .2], [.2, .45]][sib % 4].map(v => v * host.r); o.top = top; }
  // Two things can't stand in one place: they step aside, a little each time.
  const loose = out.filter(o => !o.host && (o.i.shape === 'pond' || !FLAT.has(o.i.shape)) && !o.ring && !o.z);
  for (let t = 0; t < 24; t++) for (let a = 0; a < loose.length; a++) for (let b = a + 1; b < loose.length; b++) { const p = loose[a], q = loose[b]; if (p.fix && q.fix || p.set != null && p.set === q.set) continue; let dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), need = (p.r + q.r) * .84; if (d >= need) continue; if (d < .01) { dx = .7; dy = -.7; d = 1; } const m = (need - d) / 2 * .6; for (const [o, k] of [[p, -1], [q, 1]]) if (!o.fix) { const e = half - Math.min(o.r, half * .6) * .8; o.x = clamp(o.x + k * dx / d * m, -e, e); o.y = clamp(o.y + k * dy / d * m, -e, e); } }
  for (const o of out) if (SEATS.has(o.i.shape) && !o.i.turn && !o.host) { const t = out.find(q => /table|desk|fire/.test(q.i.shape)) || {x: 0, y: 0}, dx = t.x - o.x, dy = t.y - o.y; o.turn = Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 3 : 1 : dy > 0 ? 0 : 2; }
  for (const o of out) if (o.host) { o.x = o.host.x + o.off[0]; o.y = o.host.y + o.off[1]; o.z = o.host.z + o.host.h * o.top; }
  return {out, S};
}
// Names go into the four empty corners beside the picture, each with a line to its thing.
function corners(tags, box) {
  const m = tags.length; if (!m) return {svg: '', top: box.top, bottom: box.bottom}; const side = (c, w) => c % 2 ? W - 6 : 6;
  for (const t of tags) { t.l = lines(t.name, 112); t.m = t.note ? lines(t.note, 118, 2, 12) : []; t.h = t.l.length * 16 + t.m.length * 14.5; t.w = Math.max(...t.l.map(x => wide(x)), ...t.m.map(x => wide(x, 12))); }
  let best = null; const total = 4 ** m;
  for (let code = 0; code < total; code++) {
    const put = tags.map((t, i) => Math.floor(code / 4 ** i) % 4), at = []; let cost = 0;
    for (let c = 0; c < 4; c++) { const mine = tags.filter((t, i) => put[i] === c).sort((a, b) => c < 2 ? a.y - b.y : b.y - a.y); if (mine.length > 2) { cost = 1e9; break; } let y = c < 2 ? box.top - (mine.length > 1 ? 26 : 2) : box.bottom + (mine.length > 1 ? 26 : 6); const l = c < 2 ? mine : mine; let hsum = 0; l.forEach((t, j) => { at[tags.indexOf(t)] = {x: side(c), y0: c < 2 ? y + hsum : y - hsum - t.h, c}; hsum += t.h + 7; }); cost += mine.length > 1 ? 30 : 0; }
    if (cost >= 1e9) continue;
    const ends = tags.map((t, i) => { const a = at[i], under = a.c < 2 && t.m.length, w = under ? wide(t.m.at(-1), 12) : wide(t.l.at(a.c < 2 ? -1 : 0)), x = a.c % 2 ? W - 11 - w : 11 + w, past = a.c % 2 ? t.x > x - 8 : t.x < x + 8; return past ? [a.c % 2 ? W - 6 - w / 2 : 6 + w / 2, a.c < 2 ? a.y0 + t.h + 2 : a.y0 - 3] : [x, a.c < 2 ? a.y0 + (under ? t.h - 7 : t.l.length * 16 - 7.5) : a.y0 + 8]; });
    for (let i = 0; i < m; i++) { cost += Math.hypot(ends[i][0] - tags[i].x, ends[i][1] - tags[i].y); if (at[i].c < 2 && ends[i][1] > tags[i].y - 4 || at[i].c > 1 && ends[i][1] < tags[i].y + 4) cost += 160; for (let j = 0; j < m; j++) if (j !== i) { const b = at[j], r = [b.c % 2 ? W - 6 - tags[j].w : 6, b.y0, b.c % 2 ? W - 6 : 6 + tags[j].w, b.y0 + tags[j].h]; for (let q = 1; q < 12; q++) { const x = ends[i][0] + (tags[i].x - ends[i][0]) * q / 12, y = ends[i][1] + (tags[i].y - ends[i][1]) * q / 12; if (x > r[0] - 3 && x < r[2] + 3 && y > r[1] && y < r[3]) { cost += 400; break; } } } for (let j = 0; j < i; j++) { const cr = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]), A = [tags[i].x, tags[i].y], B = ends[i], C = [tags[j].x, tags[j].y], D = ends[j]; if (cr(A, B, C) * cr(A, B, D) < 0 && cr(C, D, A) * cr(C, D, B) < 0) cost += 240; } }
    if (!best || cost < best.cost) best = {cost, at, ends};
  }
  if (!best) return {svg: '', top: box.top, bottom: box.bottom};
  let top = box.top, bottom = box.bottom; const svg = tags.map((t, i) => { const a = best.at[i], e = best.ends[i], end = a.c % 2; top = Math.min(top, a.y0 - 4); bottom = Math.max(bottom, a.y0 + t.h + 4); return `<g class="pt lb" data-i="${t.n}"><path class="ld" d="M${f1(t.x)} ${f1(t.y)}L${f1(e[0])} ${f1(e[1])}"/><circle class="dt" cx="${f1(t.x)}" cy="${f1(t.y)}" r="3"/><text class="${end ? 'e' : ''}">${t.l.map((s, j) => `<tspan x="${a.x}" y="${f1(a.y0 + 12 + j * 16)}">${esc(s)}</tspan>`).join('')}${t.m.map((s, j) => `<tspan class="no" x="${a.x}" y="${f1(a.y0 + 11 + t.l.length * 16 + j * 14.5)}">${esc(s)}</tspan>`).join('')}</text></g>`; }).join('');
  return {svg, top, bottom};
}
const frame = (pic, top, bottom, body, cls = '') => `<svg class="ill ${cls}" viewBox="0 ${f1(top)} ${W} ${f1(bottom - top)}" role="img" aria-label="${esc([pic.title, pic.caption, pic.items.map(words).join('; ')].filter(Boolean).join('. '))}">${body}</svg>`;
const LABELS = 5;
function place(pic, {labels = LABELS} = {}) {
  const room = pic.setting === 'room', F = room ? 6.6 : 11, half = F / 2, {out, S} = layout(pic, F), [top, under] = FLOOR[pic.setting], night = pic.light === 'night' || pic.light === 'fire', dim = c => !night ? c : room ? mix(c, '#6b4a2c', .3) : mix(c, '#22304f', .34);
  const P = (x, y, z = 0) => { const [a, b] = pt(x, y, z); return [W / 2 + a * S, b * S]; }, path = (ps, fill, x = '') => `<path d="M${ps.map(p => P(...p).map(f1).join(' ')).join('L')}Z" fill="${fill}"${x}/>`, D = room ? .3 : .7;
  let g = path([[-half, half, 0], [half, half, 0], [half, half, -D], [-half, half, -D]], dim(shade(under, .1))) + path([[half, -half, 0], [half, half, 0], [half, half, -D], [half, -half, -D]], dim(shade(under, -.16))) + path([[-half, -half], [half, -half], [half, half], [-half, half]], dim(top));
  if (room) { for (let j = 1; j < 9; j++) { const t = -half + j * F / 9; g += `<path d="M${P(-half, t).map(f1)}L${P(half, t).map(f1)}" stroke="${shade(top, -.14)}" stroke-width=".8" opacity=".7"/>`; } const H = 2.7; g += path([[-half, -half], [half, -half], [half, -half, H], [-half, -half, H]], dim('#efe6d6')) + path([[-half, -half], [-half, half], [-half, half, H], [-half, -half, H]], dim('#fbf5ea')) + path([[-half, -half, H], [half, -half, H], [half, -half - .14, H], [-half - .14, -half - .14, H], [-half - .14, half, H], [-half, half, H]], dim('#d9cbb4')); }
  else { const R = dice(pic.id); for (let j = 0; j < 14; j++) { const [x, y] = P((R() - .5) * F * .94, (R() - .5) * F * .94); g += pic.setting === 'water' ? `<path d="M${f1(x)} ${f1(y)}q4 -2.500 8 0t8 0" fill="none" stroke="#fff" opacity=".45"/>` : `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(3 + R() * 7)}" ry="${f1(1.5 + R() * 3)}" fill="${shade(top, R() > .5 ? .18 : -.1)}" opacity=".55"/>`; } }
  const bySpot = o => (o.host ? o.host.x + o.host.y + .02 + (o.off[0] + o.off[1]) * .01 : o.x + o.y) + (FLAT.has(o.i.shape) ? -50 : 0) + (o.host && FLAT.has(o.host.i.shape) ? 50 : 0) + (o.z && !o.host && o.i.level === 'air' ? 30 : 0);
  let hi = P(-half, -half, room ? 2.7 : 0)[1]; const sorted = out.slice().sort((a, b) => bySpot(a) - bySpot(b)), body = sorted.map((o, j) => { const [x, y] = P(o.x, o.y, o.z); hi = Math.min(hi, y - o.h * U * S); return `<g class="pt" data-i="${o.n}">${stamp(o.i.shape, x, y, o.s * S, {c: o.c, turn: o.turn, seed: j + 3})}</g>`; }).join('');
  // A group is named once, at the piece nearest to the reader that isn't hidden.
  // The line to a name ends on a piece that can be seen: not behind what stands in front of it.
  const seen = o => { const [x, y] = P(o.x, o.y, o.z), flat = FLAT.has(o.i.shape), w = o.r * U * S, t = flat ? [[0, 0], [1.1, 0], [-1.1, 0], [0, .6], [.8, .35], [-.8, .35]] : [[0, .5], [0, .8], [0, .25], [.5, .5], [-.5, .5]], front = sorted.slice(sorted.indexOf(o) + 1); let best = null; t.forEach(([a, b], k) => { const q = [x + a * w, flat ? y + b * w : y - b * o.h * U * S], over = front.filter(f => { if (f === o) return false; const [fx, fy] = P(f.x, f.y, f.z), fw = f.r * U * S * 1.15; return Math.abs(q[0] - fx) < fw && q[1] < fy + fw * .45 && q[1] > fy - f.h * U * S - 2; }).length, cost = over * 10 + k; if (!best || cost < best.cost) best = {cost, q}; }); return best; };
  const plainly = i => i.name.toLowerCase().split(' ').some(w => w.replace(/s$/, '') === i.shape), first = i => (LIVING.has(i.shape) ? 0 : plainly(i) && !i.note ? 2 : 1), tags = pic.items.map((i, n) => { const l = sorted.filter(o => o.n === n); if (!l.length) return null; const o = i.spread === 'ring' ? l.reduce((a, b) => P(b.x, b.y)[0] + P(b.x, b.y)[1] * .4 > P(a.x, a.y)[0] + P(a.x, a.y)[1] * .4 ? b : a) : l[l.length >> 1], [x, y] = (i.spread === 'ring' ? seen(o) : l.map(seen).reduce((a, b) => b.cost < a.cost ? b : a)).q; return {n, name: i.name, note: i.note, x, y}; }).filter(Boolean).sort((a, b) => first(pic.items[a.n]) - first(pic.items[b.n]) || a.n - b.n).slice(0, labels), lab = corners(tags, {top: Math.min(hi, P(-half, -half)[1] - 10), bottom: P(half, half, -D)[1] + 2});
  return frame(pic, Math.min(lab.top, hi) - 3, lab.bottom + 3, g + body + lab.svg);
}

// ---------- seen from the side, with the ground cut open ----------
const SKY = {day: ['#dcecf5', '#eef5f8'], dusk: ['#f9e3c4', '#fdf0dc'], night: ['#26324d', '#3b4a69'], fire: ['#3a2b33', '#5d4038']};
const EARTH = {room: ['#c49a6c', '#a97f52'], yard: ['#dcb879', '#bd8f50'], grass: ['#8db372', '#9a7a52'], forest: ['#7ba070', '#86694a'], street: ['#bcb5aa', '#948b80'], sand: ['#e5b069', '#cc8a47'], snow: ['#f4f8fb', '#b9cbd9'], rock: ['#a39c95', '#7f7872'], water: ['#6fb3cf', '#3f83a5'], space: ['#9aa0ab', '#6d7380']};
function side(pic, {labels = LABELS + 1} = {}) {
  if (pic.setting !== 'water' && pic.items.some(i => i.shape === 'pond')) pic = {...pic, setting: 'water'};
  const H = 232, deep = pic.items.some(i => i.level === 'under'), line = deep ? 128 : 186, sky = SKY[pic.setting === 'space' ? 'night' : pic.light], earth = EARTH[pic.setting], R = dice(pic.id + 's'), wet = pic.setting === 'water', dark = pic.light === 'night' || pic.setting === 'space';
  let g = `<rect width="${W}" height="${H}" fill="${sky[1]}"/><rect width="${W}" height="${f1(line * .55)}" fill="${sky[0]}"/>`;
  if (dark) for (let j = 0; j < 26; j++) g += `<circle cx="${f1(R() * W)}" cy="${f1(R() * line * .8)}" r="${f1(.6 + R())}" fill="#fff" opacity="${f1(.4 + R() * .5)}"/>`; else g += `<circle cx="${f1(40 + R() * 260)}" cy="38" r="13" fill="#fff" opacity=".75"/>`;
  const hill = (y, a, c, o) => { let d = `M0 ${y}`; for (let x = 0; x < W; x += 69) d += `Q${x + 34} ${f1(y - a * (.4 + R()))} ${x + 69} ${y}`; return `<path d="${d}V${H}H0Z" fill="${c}" opacity="${o}"/>`; };
  if (!wet && pic.setting !== 'space' && pic.setting !== 'room') g += hill(line, 46, earth[0], .35) + hill(line, 24, earth[0], .55);
  const ground = `<path d="M0 ${line}${wet ? Array.from({length: 12}, () => 'q7.200 -3 14.400 0t14.400 0').join('') : `Q86 ${line - 4} 172 ${line}T345 ${line}`}V${H}H0Z" fill="${earth[0]}"/>${deep ? `<path d="M0 ${line + 34}Q90 ${line + 26} 180 ${line + 36}T345 ${line + 30}V${H}H0Z" fill="${earth[1]}" opacity=".75"/>` : ''}`;
  const specks = Array.from({length: deep ? 16 : 6}, () => { const x = R() * W, y = line + 12 + R() * (H - line - 16); return wet ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(1 + R() * 2)}" fill="#fff" opacity=".35"/>` : `<path d="M${f1(x)} ${f1(y)}q${f1(6 + R() * 8)} -2 ${f1(14 + R() * 14)} 0" fill="none" stroke="${shade(earth[1], -.25)}" opacity=".35"/>`; }).join('');
  const put = []; pic.items.forEach((i, n) => {
    if (i.shape === 'pond') { put.push({n, i, s: 0, w: 1, h: 0, y: line + 12, x: clamp(18 + i.x / 10 * (W - 36), 50, W - 50), first: true, kind: 'water'}); return; }
    const p = PROPS[i.shape]; if (!p) return; const room = i.level === 'under' ? H - line - 20 : i.level === 'air' ? 56 : line - 26, h = clamp(21 * p.h ** .78, 30, 92) * ({small: .78, big: 1.35}[i.size] || 1), s = Math.min(h, room, 130 * p.h / (p.r * 2.4)) / (p.h * U), m = i.spread === 'one' ? 1 : clamp(i.count, 2, 6), w = p.r * U * 1.5 * s;
    const y = i.level === 'under' ? line + (H - line) * .5 + p.h * U * s * .5 : i.level === 'air' ? 74 : line + Math.min(5, p.r * U * s * .3), cx = clamp(18 + i.x / 10 * (W - 36), w + 6, W - w - 6);
    for (let j = 0; j < m; j++) put.push({n, i, s, w, h: p.h * U * s, y: y + (j % 2 ? (i.level === 'air' ? -17 : 2) : 0), x: clamp(cx + (j - (m - 1) / 2) * w * 1.25, w * .8, W - w * .8), first: j === m - 1 >> 1, kind: i.level === 'on' ? 'ground' : i.level});
  });
  for (let t = 0; t < 30; t++) for (const a of put) for (const b of put) { if (a === b || a.n === b.n || a.kind !== b.kind || a.i.level === 'on' || b.i.level === 'on') continue; const need = (a.w + b.w) * .86, d = b.x - a.x || .1; if (Math.abs(d) < need) { const q = (need - Math.abs(d)) / 4 * Math.sign(d); a.x = clamp(a.x - q, a.w * .7, W - a.w * .7); b.x = clamp(b.x + q, b.w * .7, W - b.w * .7); } }
  for (const a of put) if (a.i.level === 'on') { const k = (a.i.on || '').toLowerCase(), h = put.find(q => q.n !== a.n && k && (q.i.name.toLowerCase().includes(k) || k.includes(q.i.name.toLowerCase()))); if (h) { const all = put.filter(q => q.i.level === 'on' && (q.i.on || '').toLowerCase() === k), at = all.indexOf(a), open = ['boat', 'ship', 'cart', 'steamer'].includes(h.i.shape), q = Math.min(1, h.w * 2.1 / all.length / (a.w * 1.5), 46 / a.h); a.s *= q; a.w *= q; a.h *= q; a.x = h.x + (at - (all.length - 1) / 2) * h.w * 1.5 / all.length; a.y = h.y - h.h * (open ? .5 : .96); a.top = 1; } }
  const draw = l => l.filter(o => o.s).map((o, j) => `<g class="pt" data-i="${o.n}">${stamp(o.i.shape, o.x, o.y, o.s, {c: o.i.colour || clothes(o.i, o.n), turn: o.i.turn, seed: j + 5})}</g>`).join(''), low = put.filter(o => o.kind === 'under'), rest = put.filter(o => o.kind !== 'under');
  const used = []; const pills = pic.items.map((i, n) => { const o = put.find(q => q.n === n && q.first) || put.find(q => q.n === n); if (!o) return ''; const w = Math.min(150, wide(i.name, 12) + 20), tries = []; for (const dy of o.kind === 'under' ? [o.y + 6, o.y - o.h - 22, o.y - o.h / 2 - 9] : [o.y - o.h - 24, o.y + 5, o.y - o.h - 46, o.y - o.h * .5]) for (const dx of [0, -28, 28, -56, 56]) tries.push([clamp(o.x + dx - w / 2, 5, W - w - 5), clamp(dy, 5, H - 24)]); const hit = t => used.some(u => t[0] < u[0] + u[2] + 4 && t[0] + w + 4 > u[0] && t[1] < u[1] + 23 && t[1] + 23 > u[1]), t = tries.find(t => !hit(t)); if (!t || used.length >= labels) return ''; used.push([t[0], t[1], w]); return `<g class="pt" data-i="${n}"><rect x="${f1(t[0])}" y="${f1(t[1])}" width="${f1(w)}" height="20" rx="10" fill="#1d1d1f"/><text class="pill" x="${f1(t[0] + w / 2)}" y="${f1(t[1] + 14.200)}">${esc(lines(i.name, 140, 1, 12)[0])}</text></g>`; }).join('');
  // Under water and under sand the thing is seen through the cut, in front of the ground.
  return frame(pic, 0, H, g + draw(rest.filter(o => o.kind === 'air')) + ground + specks + draw(low) + draw(rest.filter(o => o.kind !== 'air').sort((a, b) => (a.top || 0) - (b.top || 0))) + pills, 'card');
}

// ---------- a way with stops ----------
function route(pic) {
  const it = pic.items.slice(0, 6), n = it.length, up = pic.rise === 'up', down = pic.rise === 'down', gap = n > 4 ? 62 : 74, H = gap * n + (up ? 40 : 16), ys = it.map((_, j) => up ? H - 26 - j * gap : 40 + j * gap), xs = it.map((_, j) => W / 2 + (j % 2 ? 26 : -26) * (up ? 1 - j / n * .55 : 1)), R = dice(pic.id + 'r'); let g = '';
  if (up) { const L = [], Q = []; for (let j = 0; j <= 7; j++) { const t = j / 7, w = 118 * (1 - t) + 22; L.push([W / 2 - w + (R() - .5) * 16, H - t * (H - 20)]); Q.unshift([W / 2 + w + (R() - .5) * 16, H - t * (H - 20)]); } const d = 'M' + [...L, [W / 2, 2], ...Q].map(p => p.map(f1).join(' ')).join('L') + 'Z'; g = `<path d="M0 ${H}L52 ${H - 78}L92 ${H - 46}L120 ${H}ZM225 ${H}L262 ${H - 60}L300 ${H - 94}L345 ${H - 30}V${H}Z" fill="#dfe5ec"/><path d="${d}" fill="${pic.setting === 'snow' ? '#a9bccf' : '#93a3b5'}"/><path d="M${W / 2} 2L${Q.map(p => p.map(f1).join(' ')).join('L')}L${W / 2 + 14} ${H}L${W / 2 - 10} ${H * .6 | 0}L${W / 2 + 9} ${H * .32 | 0}Z" fill="#73859a" opacity=".55"/><path d="M${W / 2} 2L${W / 2 - 16} 26L${W / 2 - 6} 22L${W / 2 + 2} 32L${W / 2 + 9} 22L${W / 2 + 17} 27Z" fill="#fff"/>`; }
  else if (down) { g = `<rect x="74" y="6" width="${W - 148}" height="${H - 10}" rx="20" fill="#b99672"/>`; for (let j = 1; j < n; j++) g += `<path d="M74 ${f1(6 + j * (H - 10) / n)}q50 -8 98.500 0t98.500 0V${f1(Math.min(H - 24, 6 + (j + 1) * (H - 10) / n))}H74Z" fill="${shade('#b99672', -.13 * j)}"/>`; }
  else g = `<rect x="74" y="6" width="${W - 148}" height="${H - 10}" rx="30" fill="${FLOOR[pic.setting][0]}" opacity=".55"/>`;
  let d = `M${f1(xs[0])} ${f1(ys[0])}`; for (let j = 1; j < n; j++) { const m = (ys[j] + ys[j - 1]) / 2, b = j % 2 ? 46 : -46; d += `C${f1(xs[j - 1] + b * .9)} ${f1(m + (up ? 8 : -8))} ${f1(xs[j] + b * .9)} ${f1(m)} ${f1(xs[j])} ${f1(ys[j])}`; }
  g += `<path d="${d}" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".75"/><path d="${d}" fill="none" stroke="#c2452f" stroke-width="2.600" stroke-linecap="round" stroke-dasharray="1 6.500"/>`;
  g += it.map((i, j) => { const p = PROPS[i.shape], left = j % 2 === 0, x = xs[j], y = ys[j], s = p ? Math.min(44 / (p.h * U), 52 / (p.r * U * 2.4)) : 0, tx = left ? x - 36 : x + 36, l = lines(i.name, 84), m = i.note ? lines(i.note, 92, 2, 12) : [], y0 = y - (l.length * 16 + m.length * 14.5) / 2 + 4; return `<g class="pt" data-i="${j}">${p ? stamp(i.shape, x, y + 10, s, {c: i.colour, seed: j + 2}) : ''}<circle class="nb" cx="${f1(left ? x - 24 : x + 24)}" cy="${f1(y - 4)}" r="9.500"/><text class="nn" x="${f1(left ? x - 24 : x + 24)}" y="${f1(y)}">${j + 1}</text><text class="${left ? 'e' : ''}">${l.map((t, k) => `<tspan x="${f1(tx)}" y="${f1(y0 + k * 16)}">${esc(t)}</tspan>`).join('')}${m.map((t, k) => `<tspan class="no" x="${f1(tx)}" y="${f1(y0 + l.length * 16 - 1 + k * 14.5)}">${esc(t)}</tspan>`).join('')}</text></g>`; }).join('');
  return frame(pic, up ? -34 : 0, H + 6, g);
}

// ---------- pictures of ideas ----------
const TINTS = ['#4d78a6', '#5b8a5f', '#d9813a', '#7b5b94', '#b5453a'], pic1 = i => i.shape ? `<span class="pmn">${mini(i.shape, i.colour, 46)}</span>` : '', both = i => `<span><b>${esc(i.name)}</b>${i.note ? `<small>${esc(i.note)}</small>` : ''}</span>`;
const part = (i, n, inside, cls = '') => `<li class="pt ${cls}" data-i="${n}" style="--t:${TINTS[n % 5]}">${inside}</li>`;
function chart(pic) {
  const it = pic.items.slice(0, 6), say = `role="group" aria-label="${esc(pic.title)}"`;
  if (pic.kind === 'steps') return `<ol class="ch cs" ${say}>${it.map((i, n) => part(i, n, `<u>${n + 1}</u>${both(i)}${pic1(i)}`)).join('')}</ol>`;
  if (pic.kind === 'timeline') return `<ol class="ch cht" ${say}>${it.map((i, n) => part(i, n, `<u></u><span>${i.time ? `<em>${esc(i.time)}</em>` : ''}<b>${esc(i.name)}</b>${i.note ? `<small>${esc(i.note)}</small>` : ''}</span>${pic1(i)}`)).join('')}</ol>`;
  if (pic.kind === 'amounts') { const m = Math.max(...it.map(i => Math.abs(i.value || 0)), 1e-9); return `<ul class="ch ca" ${say}>${it.map((i, n) => part(i, n, `<p><b>${esc(i.name)}</b><i>${esc((i.value || 0).toLocaleString('en'))} ${esc(i.unit || '')}</i></p><s style="width:${Math.max(2, Math.abs(i.value || 0) / m * 100).toFixed(1)}%"></s>`)).join('')}</ul>`; }
  if (pic.kind === 'compare') return `<div class="ch cc" ${say}><div class="hd"><b>${esc(pic.left)}</b><b>${esc(pic.right)}</b></div><ul>${it.map((i, n) => part(i, n, `<em>${esc(i.name)}</em><p>${esc(i.note || i.name)}</p><p>${esc(i.other || '')}</p>`)).join('')}</ul></div>`;
  const n = it.length, H = n > 3 ? 286 : 250, cx = W / 2, cy = H / 2, rx = 112, ry = H / 2 - 40, at = it.map((_, j) => { const a = -Math.PI / 2 + j * 2 * Math.PI / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a), a]; });
  // The arrows run along the ring, between one box and the next.
  const arc = at.map(([, , a]) => { const s = 2 * Math.PI / n, p = t => [cx + rx * Math.cos(a + s * t), cy + ry * Math.sin(a + s * t)], [q, r] = [p(.36), p(.64)], d = Math.atan2(r[1] - p(.6)[1], r[0] - p(.6)[0]), h = k => [r[0] - 8 * Math.cos(d + k), r[1] - 8 * Math.sin(d + k)]; return `<path class="ar" d="M${q.map(f1)}A${rx} ${f1(ry)} 0 0 1 ${r.map(f1)}M${h(.5).map(f1)}L${r.map(f1)}L${h(-.5).map(f1)}"/>`; }).join('');
  return frame(pic, 0, H, arc + it.map((i, j) => { const l = lines(i.name, 92), w = Math.max(64, ...l.map(s => wide(s))) + 24, h = l.length * 16 + 18, [x, y] = at[j], X = clamp(x - w / 2, 2, W - w - 2); return `<g class="pt" data-i="${j}"><rect x="${f1(X)}" y="${f1(y - h / 2)}" width="${f1(w)}" height="${h}" rx="14" fill="${shade(TINTS[j % 5], .8)}"/><text class="m fix">${l.map((s, k) => `<tspan x="${f1(X + w / 2)}" y="${f1(y - h / 2 + 22 + k * 16)}">${esc(s)}</tspan>`).join('')}</text></g>`; }).join(''), 'ring');
}

const DRAW = {place, side, route};
export const draw = (pic, o) => (DRAW[pic.kind] || chart)(pic, o);
