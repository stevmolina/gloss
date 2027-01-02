// More things a picture can be built from: buildings, things that travel and things that fly. Same format as PROPS in props.js.
// MORE holds the props. ALIKE turns words a model may use into a key of MORE or of PROPS.
import {shade} from './solid.js';

// ---------- the same small helpers as at the top of props.js ----------
const TURNS = new WeakMap();
function turnOf(k) {
  if (!TURNS.has(k)) {
    k.line([[0, 0, 0], [1, 0, 0]], 'black', 0, {dash: '0 97'});
    const m = /d="M(-?[\d.]+) (-?[\d.]+)L(-?[\d.]+) (-?[\d.]+)"[^>]*stroke-dasharray="0 97"/.exec(k.svg());
    const right = !m || +m[3] > +m[1], down = !m || +m[4] > +m[2];
    TURNS.set(k, right ? (down ? 0 : 3) : (down ? 1 : 2));
  }
  return TURNS.get(k);
}
const spin = (k, x, y) => { const t = turnOf(k); return t === 1 ? [-y, x] : t === 2 ? [-x, -y] : t === 3 ? [y, -x] : [x, y]; };
const D = (k, x, y, z = 0) => { const [a, b] = spin(k, x, y); return a + b + z * .8; };
const facing = (k, x, y) => { const [a, b] = spin(k, x, y); return a + b > 0 ? 1 : -1; };
const up = (own, d) => d === undefined ? undefined : d - own;
const box = (k, x, y, z, w, d, t, c, at) => k.box(x, y, z, w, d, t, c, up(D(k, x, y, z + t / 2), at));
const cyl = (k, x, y, z, r, t, c, at, top = r) => k.cyl(x, y, z, r, t, c, {top, up: up(D(k, x, y, z + t / 2), at)});
const ball = (k, x, y, z, r, c, at, flat = 1) => k.ball(x, y, z, r, c, {flat, up: up(D(k, x, y, z), at)});
const middle = ps => [0, 1, 2].map(i => ps.reduce((s, p) => s + (p[i] || 0), 0) / ps.length);
const poly = (k, ps, c, at, light = 0) => k.poly(ps, c, light, up(D(k, ...middle(ps)), at) || 0);
const line = (k, ps, c, w, at) => k.line(ps, c, w, {up: up(D(k, ...middle(ps)), at)});
const art = (k, x, y, z, svg, at) => k.flat(x, y, z, svg, up(D(k, x, y, z), at) || 0);
const ring = (n, fn) => Array.from({length: n}, (_, i) => fn(i / n * Math.PI * 2, i));
const rect = (x, y, z, w, d) => [[x - w / 2, y - d / 2, z], [x + w / 2, y - d / 2, z], [x + w / 2, y + d / 2, z], [x - w / 2, y + d / 2, z]];

// A solid with flat sides and no hollows. Only the sides that can be seen are drawn, each lit from the left.
function mesh(k, faces, c, at) {
  const all = faces.flatMap(f => f.p || f), mid = middle(all), depth = at ?? D(k, ...mid);
  for (const f of faces) {
    const p = f.p || f, n = [0, 0, 0];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const len = Math.hypot(...n);
    if (len < 1e-6) continue;
    const m = middle(p), out = (m[0] - mid[0]) * n[0] + (m[1] - mid[1]) * n[1] + (m[2] - mid[2]) * n[2] < 0 ? -1 : 1;
    const [x, y] = spin(k, n[0] * out / len, n[1] * out / len), z = n[2] * out / len;
    if (x + y + z <= .02) continue;
    const light = .22 * Math.max(z, 0) - (x > 0 ? .28 * x : .1 * x) - (y > 0 ? .04 * y : -.18 * y);
    poly(k, p, f.c || c, depth, Math.round(light * 100) / 100);
  }
  return depth;
}
const hull = (k, low, high, c, at, lid = c) => mesh(k, [{p: high, c: lid}, low, ...low.map((p, i) => [p, low[(i + 1) % low.length], high[(i + 1) % low.length], high[i]])], c, at);
const taper = (k, x, y, z, w, d, t, w2, d2, c, at, {dx = 0, dy = 0, lid} = {}) => hull(k, rect(x, y, z, w, d), rect(x + dx, y + dy, z + t, w2, d2), c, at, lid);
const pyramid = (k, x, y, z, w, d, t, c, at) => taper(k, x, y, z, w, d, t, 0, 0, c, at);
function disc(k, x, y, z, r, thick, axis, c, at, n = 14) {
  const face = s => ring(n, a => {
    const u = Math.cos(a) * r, v = Math.sin(a) * r;
    return axis === 'x' ? [x + s, y + u, z + v] : axis === 'y' ? [x + u, y + s, z + v] : [x + u, y + v, z + s];
  });
  return hull(k, face(-thick / 2), face(thick / 2), c, at);
}
const SIDES = {f: [0, 1], b: [0, -1], r: [1, 0], l: [-1, 0]};
function pane(k, side, x, y, z, w, h, c, at, {arch, light = 0} = {}) {
  const [nx, ny] = SIDES[side];
  if (facing(k, nx, ny) < 0) return;
  const p = (u, v) => [x - ny * u + nx * .01, y + nx * u + ny * .01, z + v], a = w / 2;
  const top = arch ? ring(12, t => t).slice(0, 7).map(t => p(a * Math.cos(t), h - a + a * Math.sin(t))) : [p(a, h), p(-a, h)];
  poly(k, [p(-a, 0), p(a, 0), ...top], c, at, light);
}
// The front half of a ring around an upright round thing: a belt or a hoop.
function band(k, x, y, z, r, c, w, at) {
  const W = Math.round(r * 171) / 10, H = Math.round(r * 99) / 10;
  art(k, x, y, z, `<path d="M${-W} 0A${W} ${H} 0 0 0 ${W} 0" fill="none" stroke="${shade(c, 0)}" stroke-width="${w}"/>`, at);
}
// A line around the visible sides of a square pillar.
function band2(k, x, y, z, w, d, c, at) {
  for (const [s, ax, ay, bx, by] of [['f', -1, 1, 1, 1], ['b', -1, -1, 1, -1], ['r', 1, -1, 1, 1], ['l', -1, -1, -1, 1]]) {
    if (facing(k, ...SIDES[s]) > 0) line(k, [[x + ax * w / 2, y + ay * d / 2, z], [x + bx * w / 2, y + by * d / 2, z]], c, 1, at);
  }
}
function mound(k, x, y, levels, c, at, {n = 12, rough = 0, lid = c} = {}) {
  const uneven = Array.from({length: n}, () => 1 + (k.rnd() - .5) * rough);
  const at0 = at ?? D(k, x, y, levels.at(-1)[0] / 3);
  const rings = levels.map(([z, w, d = w, dx = 0]) => ring(n, (a, i) => [x + dx + Math.cos(a) * w * uneven[i], y + Math.sin(a) * d * uneven[i], z]));
  rings.slice(1).forEach((r, i) => hull(k, rings[i], r, Array.isArray(c) ? c[i] : c, at0 + i * .001, Array.isArray(lid) ? lid[i] : lid));
  return at0;
}
const patch = (k, x, y, w, d, z, c, at, light = 0) => poly(k, ring(14, a => { const q = .9 + k.rnd() * .2; return [x + Math.cos(a) * w * q, y + Math.sin(a) * d * q, z]; }), c, at, light);

// ---------- shared by buildings ----------
// A point on a wall: u along it, z up. The wall is the side of a block that passes through x, y.
const onWall = (side, x, y) => { const [nx, ny] = SIDES[side]; return (u, z) => [x - ny * u + nx * .02, y + nx * u + ny * .02, z]; };
// A framed window with a cross bar.
function casement(k, side, x, y, z, w, h, at, frame = 'white', arch = false) {
  if (facing(k, ...SIDES[side]) < 0) return;
  const p = onWall(side, x, y);
  pane(k, side, x, y, z - .05, w + .12, h + .1, frame, at, {arch});
  pane(k, side, x, y, z, w, h, '#3d5a73', at + .001, {arch});
  line(k, [p(0, z), p(0, z + h)], frame, 1, at + .002);
  line(k, [p(-w / 2, z + h * .5), p(w / 2, z + h * .5)], frame, 1, at + .002);
}
// A door with a frame and a knob.
function door(k, side, x, y, w, h, at, c = 'wood', frame = 'dark', arch = true) {
  if (facing(k, ...SIDES[side]) < 0) return;
  pane(k, side, x, y, 0, w + .14, h + .07, frame, at, {arch});
  pane(k, side, x, y, 0, w, h, c, at + .001, {arch});
  ball(k, ...onWall(side, x, y)(w * .28, h * .45), .045, 'gold', at + .002);
}
// A roof with two slopes that hangs over its walls. w and d are the size of the walls, the ridge is along axis.
function roofed(k, x, y, z, w, d, t, c, wall, at, {axis = 'x', over = .2, plain} = {}) {
  const along = axis === 'x', L = (along ? w : d) / 2, S = (along ? d : w) / 2, e = L + over, f = S + over * .8, low = z - t * over * .8 / S;
  const P = (u, v, h) => along ? [x + u, y + v, h] : [x + v, y + u, h];
  for (const s of [-1, 1]) {
    const n = along ? [s, 0] : [0, s];
    if (facing(k, ...n) > 0) poly(k, [P(s * L, -S, z), P(s * L, S, z), P(s * L, 0, z + t)], wall, at, along ? -.28 : -.04);
  }
  const order = [-1, 1].sort((a, b) => facing(k, ...(along ? [0, a] : [a, 0])) - facing(k, ...(along ? [0, b] : [b, 0])));
  for (const s of order) {
    const n = along ? [0, s] : [s, 0], seen = facing(k, ...n) > 0;
    // A steep slope that looks away cannot be seen.
    if (!seen && t / S > 1) continue;
    const [a] = spin(k, ...n), light = a > 0 ? -.2 : a < 0 ? .2 : .05;
    poly(k, [P(-e, s * f, low), P(e, s * f, low), P(e, 0, z + t), P(-e, 0, z + t)], c, at + .01, light);
    if (seen && !plain) for (const q of [.34, .67]) line(k, [P(-e, s * f * (1 - q), low + (z + t - low) * q), P(e, s * f * (1 - q), low + (z + t - low) * q)], shade(c, light - .14), .9, at + .012);
    if (!plain) line(k, [P(-e, s * f, low), P(e, s * f, low)], shade(c, -.32), 1.4, at + .013);
  }
  line(k, [P(-e, 0, z + t), P(e, 0, z + t)], shade(c, -.3), 2, at + .02);
}
// A pointed round roof.
const spireRound = (k, x, y, z, r, t, c, at) => {
  cyl(k, x, y, z, r, t, c, at, .02);
  line(k, [[x, y, z + t - .05], [x, y, z + t + .22]], 'gold', 1.6, at + .01);
};
function flag(k, x, y, z, c, at, s = 1) {
  line(k, [[x, y, z], [x, y, z + .7 * s]], 'dark', 1.2, at);
  art(k, x, y, z + .7 * s, `<path d="M0 0L${11 * s} ${2 * s}L${7 * s} ${4 * s}L${11 * s} ${7 * s}L0 ${6 * s}Z" fill="${shade(c, 0)}"/>`, at + .001);
}
// A narrow window on a round wall of radius r, at the angle a.
function slit(k, x, y, r, a, z, w, h, at, c = 'dark') {
  const nx = Math.cos(a), ny = Math.sin(a), [sx, sy] = spin(k, nx, ny);
  if (sx + sy < .35) return;
  const p = (u, v) => [x + nx * r * 1.01 - ny * u, y + ny * r * 1.01 + nx * u, z + v];
  poly(k, [p(-w / 2, 0), p(w / 2, 0), p(w / 2, h - w / 2), p(0, h), p(-w / 2, h - w / 2)], c, at);
}
// The teeth on top of a straight wall, from one end to the other.
function merlons(k, x0, y0, x1, y1, z, n, c, at, s = .24) {
  for (let i = 0; i < n; i++) {
    const t = (i + .5) / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    box(k, x, y, z, s, s, s * .9, c, at + D(k, x, y) * .001);
  }
}
// The teeth around the top of a round tower.
function toothed(k, x, y, z, r, c, at, n = 10) {
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    box(k, px, py, z, .2, .2, .24, c, at + D(k, px - x, py - y) * .001);
  }
}
// A half ball on a flat foot.
function dome(k, x, y, z, r, c, at) {
  const W = r * 17.1, H = W * .577, T = r * 16, n = v => Math.round(v * 10) / 10;
  art(k, x, y, z, `<path d="M${n(-W)} 0C${n(-W)} ${n(-T * 1.3)} ${n(W)} ${n(-T * 1.3)} ${n(W)} 0A${n(W)} ${n(H)} 0 0 1 ${n(-W)} 0Z" fill="${shade(c, -.18)}"/><path d="M${n(-W)} 0C${n(-W)} ${n(-T * 1.3)} ${n(W * .45)} ${n(-T * 1.25)} ${n(W * .4)} ${n(H * .9)}C${n(-W * .2)} ${n(H)} ${n(-W * .8)} ${n(H * .7)} ${n(-W)} 0Z" fill="${shade(c, .08)}"/><path d="M${n(-W * .68)} ${n(-T * .18)}Q${n(-W * .6)} ${n(-T * .72)} ${n(-W * .18)} ${n(-T * .88)}" fill="none" stroke="${shade(c, .5)}" stroke-width="1.6" stroke-linecap="round"/>`, at);
}
function smoke(k, x, y, z, s, at, c = '#d9d4ca') {
  [[0, 0, .2], [.18, .34, .27], [.46, .7, .34]].forEach(([dx, dz, r], i) => ball(k, x - dx * s, y, z + dz * s, r * s, c, at + i * .001, .88));
}

export const MORE = {};

// ---------- buildings ----------
Object.assign(MORE, {
  house: {r: 2, h: 3.2, c: 'white', draw(k, c) {
    k.shadow(0, 0, 1.9);
    const w = 2.6, d = 2, h = 1.45, f = d / 2, e = w / 2;
    box(k, 0, 0, 0, w + .12, d + .12, .18, 'stone', -.1);
    box(k, 0, 0, .18, w, d, h - .18, c, 0);
    door(k, 'f', -.45, f, .52, 1.05, .1, 'wood');
    casement(k, 'f', .6, f, .55, .52, .55, .1);
    casement(k, 'b', -.6, -f, .55, .52, .55, .1); casement(k, 'b', .6, -f, .55, .52, .55, .1);
    for (const s of ['r', 'l']) casement(k, s, s === 'r' ? e : -e, 0, .55, .55, .55, .1);
    roofed(k, 0, 0, h, w, d, 1.25, 'red', c, .2);
    box(k, -.65, 0, 2.3, .34, .34, .8, 'brick', 1);
    box(k, -.65, 0, 3.1, .42, .42, .1, 'stone', 1.01);
  }},
  hut: {r: 1.7, h: 3.1, c: 'straw', draw(k, c) {
    k.shadow(0, 0, 1.65);
    cyl(k, 0, 0, 0, 1.12, 1.6, '#b98a63', 0);
    const a0 = Math.PI / 2;
    if (facing(k, 0, 1) > 0) {
      door(k, 'f', 0, 1.1, .62, 1.08, .1, '#3b2c22', 'wood');
    }
    for (const a of [a0 - 1.9, a0 - 1, a0 + 1.5, a0 + 2.8, a0 + 3.9]) slit(k, 0, 0, 1.12, a, .45, .26, .4, .1);
    // The thatch: three skirts of straw, each ragged at its lower edge.
    [[1.58, 1.46, .64, .95], [1.94, 1.1, .64, .62], [2.3, .72, .7, .02]].forEach(([z, r, t, top], i) => {
      cyl(k, 0, 0, z, r, t, shade(c, i * .07 - .06), 1 + i, top);
      for (let j = 0; j < 20; j++) {
        const a = j / 20 * Math.PI * 2 + i * .12, x = Math.cos(a), y = Math.sin(a), [sx, sy] = spin(k, x, y);
        if (sx + sy < -.5) continue;
        const q = .5 + k.rnd() * .25, r2 = r + (top - r) * q;
        line(k, [[x * r * 1.02, y * r * 1.02, z - .12 - k.rnd() * .08], [x * r2, y * r2, z + t * q]], shade(c, j % 2 ? -.24 : .1), 1.1, 1.4 + i);
      }
    });
    line(k, [[0, 0, 2.92], [.14, 0, 3.2]], 'wood', 1.6, 5); line(k, [[0, 0, 2.92], [-.14, 0, 3.17]], 'wood', 1.6, 5);
  }},
  cabin: {r: 2, h: 2.9, c: 'wood', draw(k, c) {
    k.shadow(0, 0, 1.9);
    const w = 2.5, d = 1.9, h = 1.35, e = w / 2, f = d / 2, chim = facing(k, 1, 0) > 0;
    // The stone chimney goes up the end wall.
    const chimney = at => {
      box(k, e + .16, 0, 0, .34, .7, 1.5, 'stone', at);
      box(k, e + .16, 0, 1.5, .34, .44, 1.2, 'grey', at + .001);
      for (const [y, z] of [[-.15, .3], [.17, .62], [-.08, .98], [.05, 2.05]]) pane(k, 'r', e + .33, y, z, .24, .18, 'grey', at + .002);
    };
    if (!chim) chimney(-1);
    box(k, 0, 0, 0, w, d, h, c, 0);
    // Logs: a dark seam between each, and their round ends sticking out at the corners.
    for (let i = 1; i < 5; i++) for (const [s, len] of [['f', w], ['b', w], ['r', d], ['l', d]]) {
      if (facing(k, ...SIDES[s]) < 0) continue;
      const p = onWall(s, SIDES[s][0] * e, SIDES[s][1] * f);
      line(k, [p(-len / 2, i * .27), p(len / 2, i * .27)], shade(c, -.38), 1.3, .05);
      line(k, [p(-len / 2, i * .27 - .08), p(len / 2, i * .27 - .08)], shade(c, .2), .9, .051);
    }
    for (const [x, y] of [[-e, -f], [e, -f], [-e, f], [e, f]]) {
      if (x * spin(k, 1, 0)[0] + x * spin(k, 1, 0)[1] < 0 && y * (spin(k, 0, 1)[0] + spin(k, 0, 1)[1]) < 0) continue;
      for (let i = 0; i < 5; i++) ball(k, x, y, .14 + i * .27, .14, shade(c, .12), .15 + i * .001);
    }
    door(k, 'f', -.4, f, .52, 1.02, .2, '#6e4a2e');
    casement(k, 'f', .55, f, .5, .46, .46, .2, 'bone');
    casement(k, 'b', 0, -f, .5, .46, .46, .2, 'bone');
    casement(k, 'l', -e, 0, .5, .46, .46, .2, 'bone');
    roofed(k, 0, 0, h, w, d, 1.15, '#5d6b4a', shade(c, .08), .3, {over: .24});
    if (chim) chimney(1);
    smoke(k, e + .16, 0, 2.86, .6, 2);
  }},
  barn: {r: 2.2, h: 3.2, c: 'red', draw(k, c) {
    k.shadow(0, 0, 2.1);
    const w = 2.7, d = 2.6, h = 1.55, e = w / 2, f = d / 2;
    box(k, 0, 0, 0, w, d, h, c, 0);
    // A roof bent twice, seen end on from the front.
    const edge = [[-e - .16, h - .1], [-e * .68, h + .95], [0, h + 1.45], [e * .68, h + .95], [e + .16, h - .1]];
    const at = y => edge.map(([x, z]) => [x, y, z]), a = at(-f - .14), b = at(f + .14);
    for (const s of [-1, 1]) if (facing(k, 0, s) > 0) {
      poly(k, edge.map(([x, z]) => [x * .95, s * f, z]), c, .1, -.04);
      casement(k, s > 0 ? 'f' : 'b', 0, s * f, 1.8, .5, .52, .3);
    }
    for (let i = 0; i < 4; i++) {
      const [x0, z0] = edge[i], [x1, z1] = edge[i + 1], nx = z0 - z1, nz = x1 - x0, [sx, sy] = spin(k, nx, 0);
      if (sx + sy + nz <= 0) continue;
      poly(k, [a[i], a[i + 1], b[i + 1], b[i]], '#77706a', .5 + D(k, (x0 + x1) / 2, 0) * .01, sx > 0 ? -.24 : sy > 0 ? 0 : i < 2 ? .2 : .04);
    }
    line(k, [a[2], b[2]], 'dark', 2, .7);
    for (const s of [-1, 1]) if (facing(k, 0, s) > 0) {
      line(k, at(s * (f + .14)), 'white', 2.4, .8);
      const side = s > 0 ? 'f' : 'b', p = onWall(side, 0, s * f);
      pane(k, side, 0, s * f, 0, 1.4, 1.3, 'white', .2);
      for (const u of [-.33, .33]) {
        pane(k, side, u * s, s * f, .07, .56, 1.15, shade(c, -.2), .21);
        line(k, [p(u - .28, .08), p(u + .28, 1.2)], 'white', 1.4, .22);
        line(k, [p(u + .28, .08), p(u - .28, 1.2)], 'white', 1.4, .22);
      }
    }
    for (const s of ['r', 'l']) for (const y of [-.6, .6]) casement(k, s, s === 'r' ? e : -e, y, .6, .4, .45, .2);
    // Hay bales beside it.
    box(k, e + .35, f - .35, 0, .5, .7, .36, 'straw', facing(k, 1, 0) > 0 ? 2 : -2);
  }},
  church: {r: 2.3, h: 5, c: 'stone', draw(k, c) {
    k.shadow(0, 0, 2.1);
    const front = facing(k, 0, 1), navy = -.55, f = .6, T = front > 0 ? 2 : -2;
    box(k, 0, navy, 0, 1.9, 2.3, 1.6, c, 0);
    for (const s of ['r', 'l']) for (const y of [-1.25, -.55, .15]) casement(k, s, s === 'r' ? .95 : -.95, y, .5, .26, .8, .1, 'white', true);
    casement(k, 'b', 0, navy - 1.15, .55, .5, .85, .1, 'white', true);
    roofed(k, 0, navy, 1.6, 1.9, 2.3, 1.25, '#5c6270', c, .3, {axis: 'y', over: .14});
    // The tower stands at the front.
    const ty = 1.05;
    box(k, 0, ty, 0, 1.15, 1.05, 3.2, c, T);
    box(k, 0, ty, 2.35, 1.27, 1.17, .12, shade(c, .15), T + .01);
    box(k, 0, ty, 3.2, 1.3, 1.2, .14, shade(c, .15), T + .02);
    pyramid(k, 0, ty, 3.34, 1.1, 1, 1.5, '#5c6270', T + .03);
    for (const [s, x, y] of [['f', 0, ty + .525], ['r', .575, ty], ['l', -.575, ty], ['b', 0, ty - .525]]) {
      pane(k, s, x, y, 2.55, .36, .55, 'dark', T + .04, {arch: true});
    }
    door(k, 'f', 0, ty + .525, .56, 1, T + .05, 'wood', 'white');
    if (front > 0) art(k, 0, ty + .55, 1.75, '<ellipse rx="5" ry="5.4" fill="#f4efe6"/><ellipse rx="3.5" ry="3.9" fill="#4d78a6"/><path d="M-3.5 0H3.5M0 -3.9V3.9" stroke="#f4efe6" stroke-width="1"/>', T + .06);
    line(k, [[0, ty, 4.8], [0, ty, 5.4]], 'gold', 2.4, T + 1);
    line(k, [[-.18, ty, 5.18], [.18, ty, 5.18]], 'gold', 2.4, T + 1.01);
  }},
  tower: {r: 1.1, h: 5.4, c: 'stone', draw(k, c) {
    k.shadow(0, 0, 1.15);
    cyl(k, 0, 0, 0, .9, .4, shade(c, -.14), 0);
    cyl(k, 0, 0, .4, .8, 2.9, c, 1, .72);
    for (const [a, z] of [[.4, .75], [2.2, 1.3], [4.3, 1.7], [1.1, 2.15], [5.5, .9], [3.3, 2.5]]) slit(k, 0, 0, .78, a, z, .2, .5, 1.1);
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4, z = .55 + k.rnd() * 2.4, r = .8 - (z - .4) / 2.9 * .08;
      slit(k, 0, 0, r, a, z, .24, .13, 1.05, shade(c, -.14));
    }
    door(k, 'f', 0, .87, .48, .95, 1.2);
    cyl(k, 0, 0, 3.3, .72, .25, shade(c, -.1), 2, .98);
    cyl(k, 0, 0, 3.55, .98, .5, shade(c, .04), 3);
    for (let i = 0; i < 8; i++) slit(k, 0, 0, .98, i * .785 + .3, 3.62, .2, .34, 3.1, '#3d5a73');
    spireRound(k, 0, 0, 4.05, 1.14, 1.15, '#4d78a6', 4);
  }},
  castle: {r: 3.2, h: 5.5, c: 'stone', draw(k, c) {
    k.shadow(0, 0, 3.2, .16);
    const S = 1.95, roof = '#4d78a6';
    poly(k, rect(0, 0, .02, S * 2, S * 2), '#c7b690', -8);
    // The nearest tower is the lowest, so that the keep shows over it.
    const round = (x, y, at) => {
      const near = D(k, x, y), t = near > 1 ? 1.7 : near < -1 ? 2.9 : 2.4;
      cyl(k, x, y, 0, .6, t, c, at);
      cyl(k, x, y, t, .7, .28, shade(c, .08), at + .01);
      for (const a of [.35, 1.25, 4.5]) slit(k, x, y, .6, a, t - .9, .17, .46, at + .005);
      spireRound(k, x, y, t + .28, .76, near > 1 ? 1.15 : 1.45, roof, at + .02);
    };
    // Far corners and walls first, the keep in the middle, then the near side.
    for (const x of [-S, S]) for (const y of [-S, S]) round(x, y, D(k, x, y) * 1.4);
    for (const [s, x, y] of [['f', 0, S], ['b', 0, -S], ['r', S, 0], ['l', -S, 0]]) {
      const [nx, ny] = SIDES[s], at = D(k, x, y) * 1.2, across = ny !== 0, len = 2 * S - .9;
      box(k, x, y, 0, across ? len : .36, across ? .36 : len, 1.4, c, at);
      const ex = across ? len / 2 : 0, ey = across ? 0 : len / 2;
      merlons(k, x - ex, y - ey, x + ex, y + ey, 1.4, 4, shade(c, .05), at + .01, .3);
      if (s === 'f') {
        const o = y + .18;
        pane(k, 'f', 0, o, 0, 1.15, 1.22, shade(c, -.22), at + .02, {arch: true});
        pane(k, 'f', 0, o, 0, .9, 1.08, '#3b2c22', at + .021, {arch: true});
        if (facing(k, 0, 1) > 0) {
          for (const u of [-.25, 0, .25]) line(k, [[u, o + .03, 0], [u, o + .03, u ? .94 : 1.07]], 'grey', 1, at + .022);
          for (const z of [.3, .65]) line(k, [[-.43, o + .03, z], [.43, o + .03, z]], 'grey', 1, at + .023);
        }
      } else for (const u of [-.6, .6]) pane(k, s, x + (across ? u : nx * .18), y + (across ? ny * .18 : u), .55, .14, .42, 'dark', at + .02, {arch: true});
    }
    box(k, 0, 0, 0, 1.6, 1.6, 3.2, shade(c, .04), .5);
    box(k, 0, 0, 3.2, 1.78, 1.78, .16, shade(c, -.06), .51);
    for (const [s, x, y] of [['f', 0, .8], ['r', .8, 0], ['l', -.8, 0], ['b', 0, -.8]]) {
      const [nx, ny] = SIDES[s];
      for (const u of [-.4, .4]) pane(k, s, x - ny * u, y + nx * u, 2.35, .24, .52, 'dark', .52, {arch: true});
    }
    pyramid(k, 0, 0, 3.36, 1.66, 1.66, 1.75, roof, .53);
    flag(k, 0, 0, 5.05, 'red', .6, .8);
  }},
  palace: {r: 3.2, h: 4.4, c: 'white', draw(k, c) {
    k.shadow(0, 0, 3.1, .15);
    const front = facing(k, 0, 1);
    box(k, 0, 0, 0, 5.3, 1.9, .24, 'stone', -9);
    for (const a of [-1, 1]) {
      const x = a * 1.8, at = D(k, x, 0);
      box(k, x, 0, .24, 1.5, 1.4, 1.5, c, at);
      box(k, x, 0, 1.74, 1.64, 1.54, .14, 'gold', at + .01);
      for (const s of [1, -1]) for (const u of [-.42, 0, .42]) casement(k, s > 0 ? 'f' : 'b', x + u, s * .7, .6, .22, .7, at + .02, 'stone', true);
      casement(k, a > 0 ? 'r' : 'l', x + a * .75, 0, .6, .4, .7, at + .02, 'stone', true);
      cyl(k, x, 0, 1.88, .46, .28, c, at + .03);
      dome(k, x, 0, 2.16, .5, 'gold', at + .04);
      line(k, [[x, 0, 2.7], [x, 0, 3.05]], 'gold', 1.6, at + .05);
    }
    box(k, 0, 0, .24, 2.2, 1.8, 2, c, .1);
    box(k, 0, 0, 2.24, 2.38, 1.98, .16, 'gold', .11);
    cyl(k, 0, 0, 2.4, .82, .55, c, .12);
    for (let i = 0; i < 10; i++) slit(k, 0, 0, .82, i * .628 + .2, 2.48, .2, .36, .13, '#3d5a73');
    dome(k, 0, 0, 2.95, .9, 'gold', .14);
    flag(k, 0, 0, 3.9, 'red', .15, .8);
    for (const s of [1, -1]) {
      const side = s > 0 ? 'f' : 'b';
      door(k, side, 0, s * .9, .55, 1.15, .2, 'wood', 'stone');
      for (const u of [-.72, .72]) casement(k, side, u, s * .9, .6, .28, .85, .2, 'stone', true);
    }
    for (const u of [-.9, -.42, .42, .9]) {
      const at = front > 0 ? 3 + D(k, u, 1.15) * .01 : -3;
      cyl(k, u, 1.15, .24, .09, 1.45, shade(c, -.04), at);
    }
    box(k, 0, 1.1, 1.69, 2.1, .36, .18, 'stone', front > 0 ? 3.5 : -2.5);
  }},
  temple: {r: 2.6, h: 3.7, c: 'bone', draw(k, c) {
    k.shadow(0, 0, 2.5, .15);
    box(k, 0, 0, 0, 3.5, 4.1, .18, shade(c, -.16), -9);
    box(k, 0, 0, .18, 3.2, 3.8, .18, shade(c, -.08), -8.9);
    box(k, 0, 0, .36, 2.9, 3.5, .18, c, -8.8);
    box(k, 0, -.25, .54, 1.5, 2, 1.7, shade(c, -.2), 0);
    door(k, 'f', 0, .75, .6, 1.25, .05, '#3b2c22', 'stone', false);
    const spots = [];
    for (const x of [-1.2, -.4, .4, 1.2]) spots.push([x, 1.5], [x, -1.5]);
    for (const y of [-.75, 0, .75]) spots.push([-1.2, y], [1.2, y]);
    for (const [x, y] of spots) {
      const at = D(k, x, y);
      cyl(k, x, y, .54, .19, 1.75, shade(c, .08), at, .16);
      if (at > -1.6) box(k, x, y, 2.29, .42, .42, .12, c, at + .01);
    }
    box(k, 0, 0, 2.41, 2.9, 3.5, .3, c, 4);
    box(k, 0, 0, 2.71, 3.1, 3.7, .1, shade(c, .1), 4.01);
    roofed(k, 0, 0, 2.81, 2.9, 3.5, .85, '#b5695a', c, 4.1, {axis: 'y', over: .12});
    for (const s of [1, -1]) if (facing(k, 0, s) > 0) art(k, 0, s * 1.76, 3.14, '<circle r="3.4" fill="#d9a63c"/>', 4.3);
  }},
  windmill: {r: 2.2, h: 4.9, c: 'white', draw(k, c) {
    k.shadow(0, 0, 1.6);
    cyl(k, 0, 0, 0, 1.12, .45, 'stone', 0);
    cyl(k, 0, 0, .45, 1.04, 2.65, c, 1, .68);
    door(k, 'f', 0, 1.08, .5, .95, 1.1);
    for (const [a, z] of [[.5, 1.2], [2.6, 1.5], [4.2, 1.1], [1.57, 1.8]]) slit(k, 0, 0, 1.04 - (z - .45) * .135, a, z, .3, .42, 1.15, '#3d5a73');
    cyl(k, 0, 0, 3.1, .82, .14, 'dark', 2);
    cyl(k, 0, 0, 3.24, .76, .95, 'brick', 2.1, .04);
    // Four sails on the front, turning about a hub.
    const y = 1.05, hz = 3.1, front = facing(k, 0, 1), at = front > 0 ? 6 : -6;
    line(k, [[0, .4, hz], [0, y, hz]], 'dark', 5, at - .1);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + .6, u = Math.cos(a), v = Math.sin(a);
      const p = (r, side) => [u * r - v * side, y, hz + v * r + u * side];
      poly(k, [p(.45, .04), p(2.05, .04), p(2.05, .58), p(.45, .48)], 'bone', at, -.02);
      for (const r of [.85, 1.25, 1.65]) line(k, [p(r, .04), p(r, .54)], 'wood', .9, at + .01);
      line(k, [p(.45, .26), p(2.05, .31)], 'wood', .9, at + .011);
      line(k, [p(0, 0), p(2.12, 0)], 'dark', 2.2, at + .012);
    }
    ball(k, 0, y + .04 * front, hz, .17, 'dark', at + .02);
  }},
});

Object.assign(MORE, {
  lighthouse: {r: 1.7, h: 5.4, c: 'red', draw(k, c) {
    k.shadow(0, 0, 1.6);
    mound(k, 0, 0, [[0, 1.55], [.25, 1.35], [.5, .95]], 'grey', -2, {n: 9, rough: .25});
    // Red and white stripes up a narrowing tower.
    for (let i = 0; i < 5; i++) cyl(k, 0, 0, .45 + i * .64, .85 - i * .08, .64, i % 2 ? 'white' : c, i, .85 - (i + 1) * .08);
    door(k, 'f', 0, .88, .4, .78, .5, 'dark', 'white');
    for (const [a, z, r] of [[1.2, 1.95, .68], [.2, 3.2, .52], [2.6, 2.6, .6]]) slit(k, 0, 0, r, a, z, .18, .34, 4.5);
    cyl(k, 0, 0, 3.65, .7, .16, 'black', 6);
    cyl(k, 0, 0, 3.81, .42, .66, '#ffd66b', 7);
    for (const a of [-.3, .5, 1.3, 2.1]) slit(k, 0, 0, .42, a, 3.81, .04, .66, 7.1, 'black');
    for (let i = 0; i < 12; i++) {
      const a = i * .5236, x = Math.cos(a) * .66, y = Math.sin(a) * .66, near = D(k, x, y) > 0;
      line(k, [[x, y, 3.8], [x, y, 4.08]], 'black', 1, near ? 7.3 : 6.5);
    }
    spireRound(k, 0, 0, 4.47, .56, .62, c, 8);
    k.glow(0, 0, 4.1, .9, 'gold', .14);
  }},
  tavern: {r: 2.2, h: 3.9, c: 'sand', draw(k, c) {
    k.shadow(0, 0, 2.1);
    const w = 2.5, d = 1.9, e = w / 2, f = d / 2;
    box(k, 0, 0, 0, w, d, 1.3, 'stone', 0);
    box(k, 0, 0, 1.3, w + .22, d + .22, 1.15, c, .05);
    // Dark timbers across the upper floor.
    for (const [s, len] of [['f', w + .22], ['b', w + .22], ['r', d + .22], ['l', d + .22]]) {
      if (facing(k, ...SIDES[s]) < 0) continue;
      const p = onWall(s, SIDES[s][0] * (e + .11), SIDES[s][1] * (f + .11)), a = len / 2 - .03;
      for (const z of [1.34, 2.4]) line(k, [p(-a, z), p(a, z)], 'dark', 2.4, .1);
      for (const u of [-a, -a / 3, a / 3, a]) line(k, [p(u, 1.34), p(u, 2.4)], 'dark', 2, .1);
      for (const q of [-1, 1]) line(k, [p(q * a, 1.34), p(q * a / 3, 2.4)], 'dark', 1.6, .1);
      casement(k, s, SIDES[s][0] * (e + .11), SIDES[s][1] * (f + .11), 1.62, .42, .5, .2, 'dark');
    }
    door(k, 'f', -.25, f, .62, 1.1, .3, 'wood');
    casement(k, 'f', .68, f, .42, .52, .55, .3, 'wood'); casement(k, 'f', -.95, f, .42, .28, .55, .3, 'wood');
    for (const s of ['r', 'l']) casement(k, s, s === 'r' ? e : -e, 0, .42, .6, .55, .3, 'wood');
    roofed(k, 0, 0, 2.45, w + .22, d + .22, 1.3, '#8a4b3a', c, .4);
    box(k, .75, 0, 3.4, .32, .32, .75, 'stone', 1);
    // The hanging sign with a mug of beer, and a barrel by the wall.
    const front = facing(k, 0, 1), at = front > 0 ? 5 : -5, x = 1.15, y = f + .11;
    line(k, [[x, y, 2.3], [x, y + 1.05, 2.3]], 'black', 2.4, at);
    line(k, [[x, y, 1.9], [x, y + .55, 2.3]], 'black', 1.4, at);
    for (const v of [.35, .95]) line(k, [[x, y + v, 2.3], [x, y + v, 2.05]], 'black', 1, at + .01);
    art(k, x, y + .65, 1.62, '<rect x="-9" y="-8" width="18" height="16" rx="2" fill="#4a3a30"/><rect x="-7.5" y="-6.5" width="15" height="13" rx="1" fill="#dfc389"/><path d="M-4 -2H3V5H-4Z" fill="#d9813a"/><path d="M3 -.5C6.5 -.5 6.5 4 3 4" fill="none" stroke="#4a3a30" stroke-width="1.4"/><path d="M-4.6 -2C-5 -5 -2 -5 -1.4 -4C-.6 -6 2.6 -5.6 2.4 -4C4.6 -4.6 4.6 -2 3.4 -2Z" fill="#fdfbf6"/>', at + .02);
    const b = front > 0 ? 4 : -4;
    cyl(k, -1.05, f + .4, 0, .26, .6, 'wood', b, .24);
    for (const z of [.14, .46]) art(k, -1.05, f + .4, z, '<path d="M-4.4 0A4.4 2.6 0 0 0 4.4 0" fill="none" stroke="#4a3a30" stroke-width="1.2"/>', b + .01);
  }},
  city: {r: 3.3, h: 4.2, c: 'white', draw(k, c) {
    k.shadow(0, 0, 3.3, .14);
    poly(k, ring(24, a => [Math.cos(a) * 3.2, Math.sin(a) * 3.2, .01]), '#c9bda2', -99);
    const roofs = ['brick', 'red', '#5d6b7c', 'orange', 'brick'], walls = [c, shade(c, -.1), '#dfc389', c, '#d8c3a8'];
    // x, y, height, which way the ridge runs
    [[-2.3, -.9, .8, 'x'], [-1.15, -1.9, 1.15, 'y'], [.3, -2.35, .75, 'x'], [1.55, -1.5, 1, 'y'], [-1.1, -.55, .9, 'x'], [.35, -.85, 1.35, 'y'], [2.3, -.25, .75, 'x'], [-2.25, .65, .75, 'y'], [1.35, .3, .95, 'x'], [-.95, 1.05, 1.05, 'y'], [.25, 2.15, .7, 'x'], [1.45, 1.55, .8, 'y']].forEach(([x, y, h, axis], i) => {
      const at = D(k, x, y), w = axis === 'x' ? 1 : .8, d = axis === 'x' ? .8 : 1, wall = walls[i % 5];
      box(k, x, y, 0, w, d, h, wall, at);
      for (const [s, sx, sy] of [['f', 0, d / 2], ['b', 0, -d / 2], ['r', w / 2, 0], ['l', -w / 2, 0]]) {
        const long = (s === 'f' || s === 'b') === (axis === 'x');
        for (const u of long ? [-.24, .24] : []) pane(k, s, x + sx + (sx ? 0 : u), y + sy + (sx ? u : 0), h - .45, .17, .27, '#4a5d70', at + .001);
      }
      roofed(k, x, y, h, w, d, .55, roofs[i % 5], wall, at + .002, {axis, over: .08, plain: true});
    });
    // One tall tower in the middle of it all.
    const at = D(k, .2, .45);
    box(k, .2, .45, 0, .8, .8, 2.7, shade('stone', .1), at);
    box(k, .2, .45, 2.7, .94, .94, .12, 'stone', at + .001);
    for (const s of ['f', 'b', 'r', 'l']) {
      const [nx, ny] = SIDES[s];
      for (const z of [1.5, 2.15]) pane(k, s, .2 + nx * .4, .45 + ny * .4, z, .2, .38, 'dark', at + .002, {arch: true});
    }
    pyramid(k, .2, .45, 2.82, .9, .9, 1.2, '#4d78a6', at + .003);
    flag(k, .2, .45, 3.95, 'red', at + .004, .7);
  }},
  ruin: {r: 2.2, h: 2.8, c: 'stone', draw(k, c) {
    k.shadow(0, 0, 2, .12);
    patch(k, 0, 0, 2.1, 2, .01, '#c5b995', -99);
    // Broken walls: stacks of blocks that end at different heights.
    const stack = (x, y, w, d, t) => {
      const at = D(k, x, y);
      box(k, x, y, 0, w, d, t, shade(c, k.rnd() * .1 - .08), at);
      for (const s of ['f', 'b', 'r', 'l']) {
        const [nx, ny] = SIDES[s], p = onWall(s, x + nx * w / 2, y + ny * d / 2), half = (nx ? d : w) / 2;
        if (facing(k, nx, ny) < 0) continue;
        // One line goes to and fro for all the joints of a side.
        const joints = [];
        for (let i = 0, z = .32; z < t - .1; i++, z += .36) joints.push(p(i % 2 ? half : -half, z), p(i % 2 ? -half : half, z));
        if (joints.length) line(k, joints, shade(c, -.25), .8, at + .001);
      }
    };
    [2.5, 2.1, 1.35, .8, .45].forEach((t, i) => stack(-1.5 + i * .5, -1.3, .5, .42, t));
    [2.25, 1.5, .95, .35].forEach((t, i) => stack(-1.5, -.84 + i * .5, .42, .5, t));
    const front = facing(k, 0, 1);
    pane(k, front > 0 ? 'f' : 'b', -1.25, -1.3 + front * .21, .95, .4, .75, '#55493f', D(k, -1.25, -1.3) + .6, {arch: true});
    for (const [x, y, t] of [[1.25, -1.1, 2.1], [1.4, .25, 1.15], [.15, .15, .5]]) {
      const at = D(k, x, y);
      box(k, x, y, 0, .6, .6, .16, shade(c, -.05), at);
      cyl(k, x, y, .16, .23, t, shade(c, .12), at + .001, .21);
      for (const u of [-.1, .08]) line(k, [[x + u, y + .21, .25], [x + u, y + .21, t]], shade(c, -.16), .8, at + .002);
      poly(k, ring(9, (a, i) => [x + Math.cos(a) * .22, y + Math.sin(a) * .22, t + .16 + (i % 3) * .11]), shade(c, .2), at + .003);
    }
    // A fallen column and loose stones.
    for (let i = 0; i < 3; i++) {
      const x = -.3 + i * .55;
      disc(k, x, 1.15 + i * .06, .23, .23, .5, 'x', shade(c, .08), D(k, x, 1.2), 8);
    }
    for (const [x, y, s] of [[-.8, .5, .3], [.75, -.4, .24], [1.35, 1.2, .26]]) mound(k, x, y, [[0, s, s * .85], [s * .9, s * .6, s * .5]], shade(c, -.06), D(k, x, y), {n: 5, rough: .4});
    for (const [x, y] of [[-1.05, -.7], [.7, .65], [1.75, -.45], [-.5, 1.6], [.4, -1.2]]) {
      art(k, x, y, 0, '<path d="M-4 0L-3 -5L-1 -1L0 -7L2 -1L4 -5L4 0Z" fill="#5b8a5f"/>', D(k, x, y) + .01);
    }
  }},
  pyramid: {r: 3, h: 3.5, c: 'sand', draw(k, c) {
    k.shadow(.2, .2, 2.9, .16);
    const a = 2.3, h = 3.5;
    pyramid(k, 0, 0, 0, a * 2, a * 2, h, c, 0);
    for (const s of ['f', 'b', 'r', 'l']) {
      const [nx, ny] = SIDES[s];
      if (facing(k, nx, ny) < 0) continue;
      const p = (u, z) => { const q = a * (1 - z / h); return [nx * q - ny * u * q, ny * q + nx * u * q, z]; };
      // The courses of stone, as one line that goes to and fro, and a few upright joints.
      const rows = Array.from({length: 9}, (_, i) => [p(i % 2 ? 1 : -1, (i + 1) * .32), p(i % 2 ? -1 : 1, (i + 1) * .32)]).flat();
      line(k, rows, shade(c, -.24), .9, 1);
      for (let i = 1; i < 9; i++) for (let u = -.55 + (i % 2) * .2; u < .7; u += .6) line(k, [p(u, i * .32), p(u, i * .32 + .32)], shade(c, -.2), .7, 1.01);
    }
    pyramid(k, 0, 0, h * .86, a * .29, a * .29, h * .15, 'gold', 2);
    if (facing(k, 0, 1) > 0) {
      const y = z => a * (1 - z / h) + .05;
      poly(k, [[-.42, y(0), 0], [.42, y(0), 0], [.28, y(.8), .8], [-.28, y(.8), .8]], shade(c, -.2), 3);
      poly(k, [[-.25, y(0) + .01, 0], [.25, y(0) + .01, 0], [.18, y(.6), .6], [-.18, y(.6), .6]], '#3b2c22', 3.1);
    }
  }},
  skyscraper: {r: 1.5, h: 7, c: 'blue', draw(k, c) {
    k.shadow(0, 0, 1.5, .18);
    box(k, 0, 0, 0, 2, 1.8, .6, 'stone', 0);
    door(k, 'f', 0, .9, .6, .52, .1, '#2c4652', 'white', false);
    let z = .6;
    [[1.7, 1.5, 3.4], [1.3, 1.15, 1.6], [.85, .75, .65]].forEach(([w, d, t], i) => {
      const at = 1 + i;
      box(k, 0, 0, z, w, d, t, c, at);
      for (const s of ['f', 'b', 'r', 'l']) {
        const [nx, ny] = SIDES[s], len = nx ? d : w, p = onWall(s, nx * w / 2, ny * d / 2);
        if (facing(k, nx, ny) < 0) continue;
        for (let h = z + .3; h < z + t - .1; h += .3) line(k, [p(-len / 2 + .05, h), p(len / 2 - .05, h)], shade(c, .55), 1.3, at + .01);
        for (let u = -len / 2 + len / 4; u < len / 2 - .1; u += len / 4) line(k, [p(u, z), p(u, z + t)], shade(c, -.35), 1.1, at + .02);
      }
      z += t;
      box(k, 0, 0, z, w + .1, d + .1, .1, 'white', at + .03);
      z += .1;
    });
    line(k, [[0, 0, z], [0, 0, z + .95]], 'dark', 1.6, 6);
    ball(k, 0, 0, z + .95, .07, 'red', 6.1);
  }},
  factory: {r: 2.6, h: 4.3, c: 'brick', draw(k, c) {
    k.shadow(0, 0, 2.5);
    // Two tall chimneys behind the hall.
    const stacks = facing(k, 0, -1) > 0 ? 5 : -5;
    for (const [x, t] of [[-1.25, 3.4], [-.45, 2.9]]) {
      const at = stacks + D(k, x, -1.25) * .1;
      cyl(k, x, -1.25, 0, .3, t, shade(c, -.08), at, .22);
      cyl(k, x, -1.25, t, .27, .22, 'dark', at + .001);
      cyl(k, x, -1.25, t - .45, .245, .16, 'white', at + .002, .24);
      smoke(k, x, -1.25, t + .45, 1, 8 + at * .01);
    }
    box(k, 0, .1, 0, 3.6, 2, 1.3, c, 0);
    for (const u of [-1.35, -.75, .6, 1.2]) casement(k, 'f', u, 1.1, .4, .38, .55, .1, 'stone');
    for (const u of [-1.35, -.45, .45, 1.35]) casement(k, 'b', u, -.9, .4, .38, .55, .1, 'stone');
    for (const s of ['r', 'l']) for (const y of [-.45, .65]) casement(k, s, s === 'r' ? 1.8 : -1.8, y, .4, .4, .55, .1, 'stone');
    door(k, 'f', -.05, 1.1, .68, .95, .2, '#5d6470', 'stone', false);
    // A saw-tooth roof with windows in each upright face.
    const order = [0, 1, 2].sort((a, b) => D(k, a, 0) - D(k, b, 0));
    for (const i of order) {
      const x0 = -1.8 + i * 1.2, x1 = x0 + 1.2, at = 1 + D(k, i, 0) * .1;
      const end = y => [[x0, y, 1.3], [x1, y, 1.3], [x1, y, 2]];
      hull(k, end(-.9), end(1.1), '#6b737c', at);
      for (const y of [-.9, 1.1]) if (facing(k, 0, y) > 0) poly(k, end(y), c, at + .01, -.05);
      pane(k, 'r', x1, .1, 1.42, 1.75, .45, '#a8d3e4', at + .02);
      if (facing(k, 1, 0) > 0) for (const y of [-.35, .1, .55]) line(k, [[x1 + .03, y, 1.42], [x1 + .03, y, 1.87]], 'dark', 1, at + .03);
    }
  }},
  cave: {r: 2.6, h: 2.6, c: 'grey', draw(k, c) {
    k.shadow(0, 0, 2.5, .16);
    mound(k, 0, -.25, [[0, 2.3, 1.9], [.9, 2.15, 1.7], [1.75, 1.6, 1.25], [2.35, .8, .65, -.2], [2.55, .3, .25, -.2]], c, 0, {n: 11, rough: .22});
    // The mouth, and rocks around it. It shows when the cave looks this way.
    const front = facing(k, 0, 1), y = 1.85, mx = .5;
    const arch = (r, h, v) => [[mx - r, v, 0], ...ring(16, a => a).slice(0, 9).map(a => [mx - Math.cos(a) * r, v, Math.sin(a) * h + .25]), [mx + r, v, 0]];
    if (front > 0) {
      poly(k, arch(1.3, 1.65, y - .01), shade(c, .16), 2);
      poly(k, arch(1.08, 1.45, y), shade(c, -.35), 2.005);
      poly(k, arch(.94, 1.32, y + .01), '#2a221e', 2.01);
      poly(k, arch(.66, 1, y + .02), '#0f0b0a', 2.02);
      patch(k, mx, y + .4, .95, .4, .02, '#8a7a66', 2.03);
      for (const [x, h] of [[.05, 1.45], [.55, 1.6], [1, 1.4]]) poly(k, [[x - .13, y + .03, h], [x + .13, y + .03, h], [x, y + .03, h - .34]], shade(c, -.1), 2.04);
    }
    const rock = (x, ry, z, s, col) => { const at = (front > 0 ? 3 : -1) + D(k, x, ry, z) * .1; mound(k, x, ry, [[z, s, s * .75], [z + s * .75, s * .88, s * .65], [z + s * 1.25, s * .4, s * .3]], col, at, {n: 7, rough: .35}); };
    rock(-1, y - .1, 0, .36, shade(c, -.05)); rock(1.95, y - .45, 0, .42, shade(c, .08));
    rock(-1.5, 1.3, 0, .24, shade(c, .05)); rock(1.75, y + .35, 0, .18, c);
    for (const [x, ry, z] of [[-1.4, .6, 1.5], [.7, .4, 2.1], [1.75, .35, 1], [-.5, -.5, 2.45]]) art(k, x, ry, z, '<path d="M-6 2C-5 -3 -1 -1 0 -4C2 -1 6 -2 6 2C2 4 -2 4 -6 2Z" fill="#5b8a5f"/>', front > 0 ? 6 : 4);
  }},
  bridge: {r: 3, h: 2.1, c: 'stone', draw(k, c) {
    patch(k, 0, 0, 1.9, 2.5, .01, 'water', -99);
    patch(k, 0, 0, 1.3, 1.8, .02, shade('water', -.08), -98);
    for (const [x, y] of [[-.6, 1.5], [.3, 1.9], [.5, -1.7], [-.4, -1.3]]) line(k, [[x, y, .03], [x + .45, y, .03]], shade('water', .55), 1.2, -97);
    const W = .65, deck = x => .35 + 1.2 * Math.max(0, 1 - (x / 2.8) ** 2);
    const xs = Array.from({length: 13}, (_, i) => -2.8 + i * 5.6 / 12);
    const arch = y => ring(20, a => a).slice(0, 11).map(a => [Math.cos(a) * 1.35, y, Math.sin(a) * 1.05]);
    // One side of the bridge, with its arch, coping stones and low wall.
    const face = (s, at) => {
      const y = s * W;
      poly(k, [[-2.8, y, 0], ...xs.map(x => [x, y, deck(x)]), [2.8, y, 0], ...arch(y)], c, at, turnOf(k) % 2 ? -.24 : -.02);
      for (const a of ring(20, a => a).slice(0, 11)) line(k, [[Math.cos(a) * 1.36, y, Math.sin(a) * 1.06], [Math.cos(a) * 1.6, y, Math.sin(a) * 1.3]], shade(c, -.3), 1, at + .01);
      line(k, arch(y), shade(c, -.34), 2, at + .02);
      line(k, arch(y).map(([x, v, z]) => [x * 1.19, v, z * 1.24]), shade(c, -.3), 1, at + .02);
    };
    const rail = (s, at) => {
      for (const x of xs.filter((_, i) => i % 2 === 0)) box(k, x, s * W, deck(x), .2, .18, .38, shade(c, .04), at + D(k, x, 0) * .001);
      line(k, xs.map(x => [x, s * W, deck(x) + .38]), shade(c, .25), 3.4, at + .1);
      line(k, xs.map(x => [x, s * W, deck(x) + .3]), shade(c, -.2), 1.4, at + .09);
    };
    const near = facing(k, 0, 1);
    face(-near, -5); rail(-near, 1);
    xs.slice(1).forEach((x, i) => {
      const x0 = xs[i], slope = (deck(x) - deck(x0)) * (spin(k, 1, 0)[0] + spin(k, 1, 0)[1]);
      poly(k, [[x0, -W, deck(x0)], [x, -W, deck(x)], [x, W, deck(x)], [x0, W, deck(x0)]], '#a89d8c', -1 + D(k, x, 0) * .01, -slope * .5 + .1);
    });
    face(near, 2); rail(near, 3);
  }},
});

// A spoked wheel on the axis x or y, drawn with few shapes.
function spoked(k, x, y, z, r, axis, c, at) {
  const s = axis === 'x' ? (facing(k, 1, 0) > 0 ? .06 : -.06) : (facing(k, 0, 1) > 0 ? .06 : -.06);
  const p = (a, q, o = s) => axis === 'x' ? [x + o, y + Math.cos(a) * q, z + Math.sin(a) * q] : [x + Math.cos(a) * q, y + o, z + Math.sin(a) * q];
  poly(k, ring(12, a => p(a, r, -s)), shade(c, -.35), at);
  poly(k, ring(12, a => p(a, r)), c, at + .001);
  // A wheel on the far side is mostly hidden, so it needs no spokes.
  if (at < 0) return;
  poly(k, ring(10, a => p(a, r * .72)), 'wood', at + .002, .15);
  line(k, [0, 4, 1, 5, 2, 6, 3, 7].map(i => p(i * .785, r * .74)), c, r * 2.2, at + .003);
  poly(k, ring(6, a => p(a, r * .22)), 'dark', at + .004);
}
// A body made of round sections along an axis. Each station is [place, radius], and may move up or down with [place, radius, rise].
function lathe(k, axis, x, y, z, stations, c, at, {n = 12, colour} = {}) {
  const section = ([s, r, rise = 0]) => ring(n, a => {
    const u = Math.cos(a) * r, v = Math.sin(a) * r;
    return axis === 'x' ? [x + s, y + u, z + v + rise] : axis === 'y' ? [x + u, y + s, z + v + rise] : [x + u, y + v, z + s + rise];
  });
  const dir = axis === 'x' ? facing(k, 1, 0) : axis === 'y' ? facing(k, 0, 1) : 1;
  stations.slice(1).forEach((st, i) => {
    const low = section(stations[i]), high = section(st), col = colour ? colour(i) : c;
    const faces = low.map((p, j) => ({p: [p, low[(j + 1) % n], high[(j + 1) % n], high[j]], c: Array.isArray(col) ? col[j % col.length] : col}));
    const lid = p => ({p, c: Array.isArray(col) ? col[0] : col});
    mesh(k, [...faces, ...(i === 0 ? [lid(low)] : []), ...(i === stations.length - 2 ? [lid(high)] : [])], c, at + i * dir * .001);
  });
}

// ---------- things that travel ----------
Object.assign(MORE, {
  cart: {r: 1.7, h: 1.5, c: 'wood', draw(k, c) {
    k.shadow(0, -.1, 1.3);
    const side = facing(k, 1, 0), end = facing(k, 0, 1);
    for (const a of [-1, 1]) spoked(k, a * .82, -.3, .55, .55, 'x', 'dark', a * side > 0 ? 3 : -3);
    box(k, 0, -.3, .62, 1.35, 1.9, .14, shade(c, -.15), 0);
    for (const a of [-1, 1]) {
      const at = a * side > 0 ? 1.5 : -1;
      box(k, a * .62, -.3, .76, .1, 1.9, .42, c, at);
      line(k, [[a * .68, -1.22, .97], [a * .68, .62, .97]], shade(c, -.35), 1, at + .001);
    }
    for (const a of [-1, 1]) box(k, 0, -.3 + a * .9, .76, 1.15, .1, .42, shade(c, .05), a * end > 0 ? 1 : -.5);
    for (const [x, y, r] of [[-.22, -.7, .34], [.24, -.35, .36], [-.12, .05, .32]]) ball(k, x, y, 1.02, r, '#d6bd86', .2 + D(k, x, y) * .1, .85);
    for (const a of [-1, 1]) line(k, [[a * .42, .65, .7], [a * .36, 1.9, .42]], shade(c, -.2), 3.6, end > 0 ? 4 + a * side * .01 : -4);
    line(k, [[-.42, 1.72, .46], [.42, 1.72, .46]], 'dark', 2.4, end > 0 ? 4.1 : -3.9);
  }},
  carriage: {r: 1.7, h: 2.5, c: 'red', draw(k, c) {
    k.shadow(0, 0, 1.5);
    const side = facing(k, 1, 0), end = facing(k, 0, 1);
    for (const a of [-1, 1]) {
      const at = a * side > 0 ? 4 : -4;
      spoked(k, a * .82, -.75, .62, .62, 'x', 'gold', at);
      spoked(k, a * .82, .85, .43, .43, 'x', 'gold', at + .01);
    }
    box(k, 0, .05, .55, .5, 1.9, .14, 'dark', -2);
    // The cabin, narrower at the foot.
    const slab = (z0, z1, w0, d0, w1, d1, col, at) => hull(k, rect(0, -.25, z0, w0, d0), rect(0, -.25, z1, w1, d1), col, at);
    slab(.72, 1.15, 1.1, 1, 1.35, 1.5, c, 0);
    slab(1.15, 2.05, 1.35, 1.5, 1.35, 1.5, c, .01);
    slab(2.05, 2.16, 1.52, 1.66, 1.52, 1.66, 'dark', .02);
    slab(2.16, 2.36, 1.4, 1.54, .9, 1, 'black', .03);
    ball(k, 0, -.25, 2.46, .09, 'gold', .04);
    for (const [s, x, y] of [['r', .675, -.25], ['l', -.675, -.25]]) {
      casement(k, s, x, y, 1.35, .46, .52, .1, 'gold', true);
      for (const u of [-.5, .5]) casement(k, s, x, y + u, 1.4, .24, .45, .1, 'gold', true);
      if (facing(k, ...SIDES[s]) > 0) {
        const p = onWall(s, x, y);
        line(k, [p(-.3, .9), p(-.3, 1.98), p(.3, 1.98), p(.3, .9), p(-.3, .9)], 'gold', 1.1, .2);
        line(k, [p(-.74, 1.16), p(.74, 1.16)], 'gold', 1.4, .21);
      }
    }
    casement(k, 'f', 0, .5, 1.4, .7, .45, .1, 'gold'); casement(k, 'b', 0, -1, 1.4, .7, .45, .1, 'gold');
    // The driver's seat in front, and the pole for the horses.
    const at = end > 0 ? 2.5 : -2.5;
    box(k, 0, .82, 1, 1.05, .42, .14, 'dark', at);
    box(k, 0, .62, 1.14, 1.05, .1, .34, 'dark', at + (end > 0 ? -.01 : .02));
    box(k, 0, 1.08, .72, .95, .1, .34, shade(c, -.2), at + .01);
    line(k, [[0, 1.1, .5], [0, 1.9, .34], [0, 2.05, .36]], 'wood', 3, at + .02);
    for (const a of [-.6, .6]) {
      box(k, a, .58, 1.6, .14, .14, .24, 'gold', at + .03);
    }
  }},
  car: {r: 1.7, h: 1.6, c: 'red', draw(k, c) {
    k.shadow(0, 0, 1.55);
    const side = facing(k, 1, 0);
    const tyre = (x, y, a) => {
      const at = a * side > 0 ? 3 : -3;
      disc(k, x, y, .34, .34, .2, 'x', '#2b2d31', at + D(k, 0, y) * .01, 14);
      if (a * side > 0) { disc(k, x + a * .11, y, .34, .18, .02, 'x', '#c7ccd1', at + .5, 10); disc(k, x + a * .13, y, .34, .06, .02, 'x', 'iron', at + .51, 8); }
    };
    for (const a of [-1, 1]) for (const y of [-.82, .85]) tyre(a * .63, y, a);
    taper(k, 0, 0, .25, 1.34, 2.75, .25, 1.42, 2.85, shade(c, -.06), 0);
    taper(k, 0, 0, .5, 1.42, 2.85, .34, 1.34, 2.7, c, .01);
    // The cabin: glass all round under a painted top.
    taper(k, 0, -.22, .84, 1.28, 1.62, .52, 1.06, .96, '#9fd0e6', .1, {dy: -.08, lid: c});
    taper(k, 0, -.3, 1.34, 1.1, 1, .1, .98, .82, c, .11);
    for (const a of [-1, 1]) if (a * side > 0) {
      line(k, [[a * .66, -.22, .84], [a * .55, -.3, 1.36]], c, 2.6, .3);
      line(k, [[a * .72, -.16, .34], [a * .72, -.16, .82]], shade(c, -.35), 1, .31);
      line(k, [[a * .72, -.35, .68], [a * .72, -.55, .68]], 'white', 1.8, .32);
      box(k, a * .74, .52, .84, .16, .14, .13, c, .33);
    }
    if (facing(k, 0, 1) > 0) {
      for (const x of [-.45, .45]) pane(k, 'f', x, 1.43, .55, .3, .17, '#ffe9a8', .4);
      pane(k, 'f', 0, 1.43, .52, .45, .2, '#33363b', .4);
      pane(k, 'f', 0, 1.43, .3, 1.3, .12, '#c7ccd1', .41);
    } else {
      for (const x of [-.5, .5]) pane(k, 'b', x, -1.43, .57, .26, .17, '#e0503f', .4);
      pane(k, 'b', 0, -1.43, .42, .42, .17, '#f4efe6', .4);
    }
  }},
  train: {r: 2.5, h: 2.9, c: 'green', draw(k, c) {
    k.shadow(0, 0, 2.2);
    const side = facing(k, 0, 1), end = facing(k, 1, 0);
    for (const y of [-.52, .52]) line(k, [[-2.5, y, .03], [2.5, y, .03]], 'iron', 2.2, -50);
    for (let i = 0; i < 9; i++) line(k, [[-2.2 + i * .55, -.7, .02], [-2.2 + i * .55, .7, .02]], 'dark', 3, -60);
    for (const a of [-1, 1]) {
      const at = a * side > 0 ? 6 : -6;
      spoked(k, -1.35, a * .6, .52, .5, 'y', 'red', at);
      spoked(k, -.25, a * .6, .47, .44, 'y', 'red', at + .01);
      spoked(k, .75, a * .6, .34, .31, 'y', 'red', at + .02);
      spoked(k, 1.45, a * .6, .34, .31, 'y', 'red', at + .03);
      if (a * side > 0) line(k, [[-1.35, a * .7, .4], [-.25, a * .7, .4], [.75, a * .7, .34]], '#c7ccd1', 2.2, at + .2);
    }
    box(k, -.1, 0, .6, 3.5, .9, .24, '#33363b', 0);
    // The boiler, the cab behind it and the cowcatcher in front.
    const cab = end > 0 ? -1 : 2;
    box(k, -1.45, 0, .84, 1.05, 1.15, 1.3, c, cab);
    box(k, -1.45, 0, 2.14, 1.34, 1.38, .16, '#33363b', cab + .01);
    for (const s of ['f', 'b']) casement(k, s, -1.45, s === 'f' ? .575 : -.575, 1.45, .58, .5, cab + .02, 'gold');
    for (const y of [-.28, .28]) casement(k, 'r', -.925, y, 1.72, .26, .3, cab + .02, 'gold');
    casement(k, 'l', -1.975, 0, 1.45, .6, .5, cab + .02, 'gold');
    lathe(k, 'x', 0, 0, 1.3, [[-.95, .5], [1.2, .5]], c, 1);
    lathe(k, 'x', 0, 0, 1.3, [[1.2, .53], [1.62, .53]], '#33363b', 1 + end * .01);
    for (const x of [-.55, .3, 1.18]) line(k, ring(14, a => a).slice(0, 8).map(a => [x, Math.cos(a) * .51 * side, 1.3 + Math.sin(a) * .51]), 'gold', 1.4, 1.2);
    if (end > 0) disc(k, 1.64, 0, 1.3, .16, .03, 'x', '#ffd66b', 1.3);
    const top = D(k, 1.15, 0) * .01;
    cyl(k, 1.18, 0, 1.75, .17, .6, '#33363b', 2 + top);
    cyl(k, 1.18, 0, 2.35, .19, .26, '#33363b', 2.01 + top, .31);
    cyl(k, .3, 0, 1.76, .24, .24, 'gold', 2);
    dome(k, .3, 0, 2, .24, 'gold', 2.01);
    smoke(k, 1.18, 0, 2.8, 1, 5);
    hull(k, [[1.75, -.72, .1], [2.45, 0, .1], [1.75, .72, .1]], [[1.75, -.45, .72], [1.82, 0, .72], [1.75, .45, .72]], 'red', end > 0 ? 7 : -7);
    for (const y of [-.4, -.13, .13, .4]) if (end > 0) line(k, [[1.8, y * .9, .72], [2.45 - Math.abs(y) * .95, y * 1.65, .11]], '#33363b', 1, 7.1);
  }},
  boat: {r: 1.9, h: .9, c: 'wood', draw(k, c) {
    k.shadow(0, 0, 1.6, .12);
    // The outline seen from above, bow towards +y: [x, y].
    const half = [[.5, -1.4], [.72, -.75], [.8, .05], [.66, .8], [.36, 1.35]];
    const out = [...half, [0, 1.8], ...half.map(([x, y]) => [-x, y]).reverse()];
    const top = out.map(([x, y]) => [x, y, .6 + Math.max(0, y - .6) * .18]), low = out.map(([x, y]) => [x * .62, y * .88, 0]);
    const inner = out.map(([x, y]) => [x * .86, y * .91, .58 + Math.max(0, y - .6) * .17]);
    const front = [], back = [];
    top.forEach((p, i) => {
      const j = (i + 1) % top.length, mx = (p[0] + top[j][0]) / 2, my = (p[1] + top[j][1]) / 2;
      const nx = top[j][1] - p[1], ny = p[0] - top[j][0], s = nx * mx + ny * my < 0 ? -1 : 1, len = Math.hypot(nx, ny);
      const [a, b] = spin(k, nx * s / len, ny * s / len);
      (a + b > -.1 ? front : back).push({i, j, light: a > 0 ? -.22 * a : -.06 * a});
    });
    poly(k, top, '#8a6038', 0);
    poly(k, out.map(([x, y]) => [x * .64, y * .82, .2]), '#6e4a2e', .1);
    for (const y of [-.8, .05, .85]) {
      const w = y > .5 ? .6 : .7;
      box(k, 0, y, .36, w * 2 - .1, .24, .1, shade(c, .22), .5 + D(k, 0, y) * .01);
    }
    for (const {i, j, light} of front) {
      poly(k, [low[i], low[j], top[j], top[i]], c, 1, light);
      const mid = (p, q, f) => p.map((v, n) => v + (q[n] - v) * f);
      line(k, [mid(low[i], top[i], .5), mid(low[j], top[j], .5)], shade(c, -.3), 1.1, 1.1);
      line(k, [mid(low[i], top[i], .88), mid(low[j], top[j], .88)], 'white', 2.2, 1.2);
    }
    for (const {i, j} of [...front, ...back]) line(k, [top[i], top[j]], shade(c, -.25), 3, front.some(f => f.i === i) ? 1.4 : .3);
    for (const a of [-1, 1]) {
      const at = a * facing(k, 1, 0) > 0 ? 3 : -.5;
      line(k, [[a * .3, -.2, .68], [a * 1.5, -.55, .22]], '#d9b27a', 2.6, at);
      poly(k, [[a * 1.38, -.42, .28], [a * 1.5, -.72, .24], [a * 2, -.86, .05], [a * 1.9, -.55, .07]], '#d9b27a', at + .01, .1);
    }
  }},
  ship: {r: 3.1, h: 5, c: 'wood', draw(k, c) {
    patch(k, 0, .1, 1.5, 3.1, .01, 'water', -99);
    for (const [x, y] of [[-1.1, 1.4], [1.05, -1.2], [1.1, 1.1], [-1, -2]]) line(k, [[x, y, .03], [x + .35, y - .35, .03]], shade('water', .55), 1.3, -98);
    const end = facing(k, 0, 1);
    // Three lengths of hull: the raised stern, the waist and the bow.
    const part = (low, high, at) => hull(k, low.map(([x, y]) => [x, y, .04]), high.map(([x, y, z]) => [x, y, z]), c, at, '#d9b27a');
    part([[-.5, -2.2], [.5, -2.2], [.62, -1.1], [-.62, -1.1]], [[-.78, -2.55, 1.75], [.78, -2.55, 1.75], [.86, -1.1, 1.55], [-.86, -1.1, 1.55]], -end * .5);
    part([[-.62, -1.1], [.62, -1.1], [.6, 1.1], [-.6, 1.1]], [[-.86, -1.1, 1], [.86, -1.1, 1], [.84, 1.1, 1], [-.84, 1.1, 1]], 0);
    part([[-.6, 1.1], [.6, 1.1], [.08, 2.15], [-.08, 2.15]], [[-.84, 1.1, 1.25], [.84, 1.1, 1.25], [.08, 2.6, 1.45], [-.08, 2.6, 1.45]], end * .5);
    for (const a of [-1, 1]) if (a * facing(k, 1, 0) > 0) {
      line(k, [[a * .66, -2.25, .5], [a * .76, -1.1, .45], [a * .74, 1.1, .45], [a * .16, 2.3, .6]], shade(c, -.4), 2, .9);
      line(k, [[a * .8, -2.5, 1.5], [a * .87, -1.1, 1.32]], 'gold', 2, .91);
      line(k, [[a * .86, -1.1, .86], [a * .85, 1.1, .86]], 'gold', 2, .92);
      line(k, [[a * .85, 1.1, 1.05], [a * .2, 2.45, 1.25]], 'gold', 2, .93);
      for (const y of [-.7, -.15, .4, .95]) art(k, a * .82, y, .66, '<circle r="1.8" fill="#33363b"/>', .95);
      for (const y of [-2, -1.5]) art(k, a * .74, y, 1.05, '<rect x="-1.8" y="-2.2" width="3.6" height="4.4" rx=".8" fill="#ffd66b"/>', .96);
    }
    if (end < 0) for (const x of [-.45, 0, .45]) pane(k, 'b', x, -2.5, 1.05, .28, .4, '#ffd66b', 2, {arch: true});
    line(k, [[0, 2.4, 1.4], [0, 3.35, 2.15]], 'dark', 2.6, end > 0 ? 3 : -3);
    // Two masts, each with two square sails that belly forward.
    const mast = (y, top, w, at) => {
      line(k, [[0, y, .9], [0, y, top]], '#5c4332', 3.4, at);
      const sail = (z0, z1, half) => {
        const belly = t => .42 * Math.sin(Math.PI * t), xs = [0, .25, .5, .75, 1];
        const edge = (z, f) => xs.map(t => [(t - .5) * 2 * half * f, y + .08 + belly(t) * (z === z0 ? 1 : .35), z - (z === z0 ? belly(t) * .25 : 0)]);
        const foot = edge(z0, 1), head = edge(z1, .88);
        for (let i = 0; i < 4; i++) poly(k, [foot[i], foot[i + 1], head[i + 1], head[i]], '#e8dab4', at + (end > 0 ? .1 : -.1), [.02, .06, -.04, -.13][i]);
        line(k, [head[0], ...foot, head[4]], '#8a7350', 1.1, at + (end > 0 ? .15 : -.05));
        for (let i = 1; i < 4; i++) line(k, [foot[i], head[i]], '#b9a67c', .7, at + (end > 0 ? .16 : -.04));
        line(k, [[-half * .98, y + .06, z1], [half * .98, y + .06, z1]], '#5c4332', 2.2, at + (end > 0 ? .2 : .05));
      };
      sail(1.75, 3.05, w);
      sail(3.25, top - .2, w * .72);
      flag(k, 0, y, top, 'red', at + .3, .75);
    };
    mast(-.85, 4.35, 1.5, 4 - end * .5);
    mast(.9, 4.05, 1.3, 4 + end * .5);
    for (const y of [-2.5, 2.5]) line(k, [[0, y, y < 0 ? 1.75 : 1.45], [0, y < 0 ? -.85 : .9, y < 0 ? 4.2 : 3.9]], 'dark', .8, y * end > 0 ? 6 : 3);
  }},
  steamer: {r: 3, h: 3.6, c: 'iron', draw(k, c) {
    patch(k, 0, .1, 1.45, 3, .01, 'water', -99);
    for (const [x, y] of [[-1.1, 1.4], [1.05, -1.2], [1.1, 1.1], [-1, -2]]) line(k, [[x, y, .03], [x + .35, y - .35, .03]], shade('water', .55), 1.3, -98);
    const end = facing(k, 0, 1);
    const plan = (w, z, grow = 0) => [[-w * .7, -2.4 - grow, z], [w * .7, -2.4 - grow, z], [w, -1.7, z], [w, 1.3, z], [0, 2.5 + grow * 2, z], [-w, 1.3, z]];
    hull(k, plan(.62, .04, -.2), plan(.82, .42), '#a5402f', 0);
    hull(k, plan(.82, .42), plan(.9, 1.05, .1), c, .01, '#c9a572');
    // White decks with rows of windows.
    const deck = (y, z, w, d, t, at) => {
      box(k, 0, y, z, w, d, t, '#f4efe6', at);
      for (const s of ['f', 'b', 'r', 'l']) {
        const [nx, ny] = SIDES[s], len = nx ? d : w;
        for (let u = -len / 2 + .22; u < len / 2 - .15; u += .34) pane(k, s, nx * w / 2 - ny * u, y + ny * d / 2 + nx * u, z + t * .3, .16, t * .42, '#3d5a73', at + .001, {arch: true});
      }
      box(k, 0, y, z + t, w + .14, d + .14, .07, shade(c, .15), at + .002);
    };
    deck(-.35, 1.05, 1.3, 2.9, .55, 1);
    deck(-.35, 1.67, 1, 1.9, .45, 2);
    deck(.4, 2.19, .8, .55, .38, 2.5 + end * .1);
    for (const y of [-.15, -1.05]) {
      const at = 4 + D(k, 0, y) * .1;
      cyl(k, 0, y, 2.19, .24, .95, 'red', at);
      cyl(k, 0, y, 3.14, .25, .3, '#33363b', at + .001);
      cyl(k, 0, y, 2.75, .25, .14, 'white', at + .002);
    }
    smoke(k, 0, -1.05, 3.6, .9, 8);
    for (const y of [-2.2, 1.9]) line(k, [[0, y, 1.05], [0, y, 2.5]], 'dark', 1.4, y * end > 0 ? 6 : -.5);
    flag(k, 0, -2.2, 2.2, 'red', -end * 6, .6);
    for (const a of [-1, 1]) if (a * facing(k, 1, 0) > 0) {
      line(k, [[a * .88, -1.7, .9], [a * .9, 1.3, .9], [0, 2.6, .9]], 'white', 1.6, .5);
      for (let y = -1.5; y < 1.4; y += .45) art(k, a * .87, y, .68, '<circle r="1.7" fill="#d9a63c"/><circle r="1" fill="#33363b"/>', .6);
    }
  }},
  submarine: {r: 2.8, h: 2.4, c: 'grey', draw(k, c) {
    patch(k, 0, 0, 1.4, 2.9, .01, 'water', -99);
    for (const [x, y] of [[-1.05, 1.5], [1.05, -1.2], [.95, 1.3], [-.95, -1.9]]) line(k, [[x, y, .03], [x + .35, y - .35, .03]], shade('water', .55), 1.3, -98);
    const end = facing(k, 0, 1), side = facing(k, 1, 0);
    lathe(k, 'y', 0, 0, .72, [[-2.5, .1], [-1.9, .34], [-1, .64], [0, .7], [1.4, .7], [2.1, .55], [2.45, .32], [2.62, .05]], c, 0, {n: 14});
    // Tail: fins and a screw.
    const tail = end > 0 ? -2 : 2;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1]]) poly(k, [[a * .2, -1.7, .72 + b * .3], [a * .75, -2.35, .72 + b * .85], [a * .75, -2.65, .72 + b * .85], [a * .08, -2.4, .72 + b * .12]], shade(c, -.14), tail + a * side * .1 + b * .2);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.09 + .5;
      line(k, [[0, -2.68, .72], [Math.cos(a) * .36, -2.68, .72 + Math.sin(a) * .36]], 'gold', 3.4, tail + .4);
    }
    ball(k, 0, -2.66, .72, .1, 'dark', tail + .5);
    // The conning tower with its periscope.
    taper(k, 0, .15, 1.3, .62, 1.25, .62, .5, .9, shade(c, .05), 3, {dy: -.1});
    box(k, 0, .05, 1.92, .6, 1, .07, shade(c, -.15), 3.01);
    line(k, [[0, .2, 1.95], [0, .2, 2.5], [0, .42, 2.5]], 'dark', 3, 3.1);
    line(k, [[0, -.2, 1.95], [0, -.2, 2.3]], 'dark', 1.6, 3.09);
    for (const s of ['r', 'l']) casement(k, s, s === 'r' ? .31 : -.31, .05, 1.5, .24, .22, 3.2, 'gold', true);
    for (const y of [-.9, -.2, .5, 1.2]) art(k, side * .7, y, .82, '<circle r="3" fill="#d9a63c"/><circle r="1.9" fill="#a8d3e4"/><circle cx="-.6" cy="-.6" r=".6" fill="#f4efe6"/>', 2.5);
    line(k, [[side * .66, -1.6, .36], [side * .72, 1.4, .36], [side * .45, 2.25, .45]], shade(c, -.3), 1.4, 2.4);
    for (const [x, y, z, r] of [[.2, -2.9, 1.1, .1], [-.1, -2.85, 1.5, .07], [.1, -2.95, 1.8, .05]]) ball(k, x, y, z, r, '#b5e0ee', tail + .6);
  }},
});

// ---------- things that fly ----------
const STARS = '<path d="M-1.6 0H1.6M0 -1.6V1.6" stroke="#d9a63c" stroke-width=".9"/>';
Object.assign(MORE, {
  plane: {r: 2.7, h: 3.2, c: 'white', air: true, draw(k, c) {
    k.shadow(0, 0, 1.7, .1);
    const z = 1.6, end = facing(k, 0, 1), side = facing(k, 1, 0);
    // Flat surfaces with a thin edge: a wing or a fin, from its outline.
    const wing = (a, pts, h, col, at) => hull(k, pts.map(([x, y]) => [a * x, y, h - .05]), pts.map(([x, y]) => [a * x, y, h + .05]), col, at);
    for (const a of [-1, 1]) {
      const near = a * side > 0, at = near ? 2 : -2;
      wing(a, [[.3, .9], [2.9, -.35], [2.9, -.85], [.3, -.5]], z - .08, shade(c, -.22), at);
      wing(a, [[.1, -1.55], [1.2, -2.15], [1.2, -2.5], [.1, -2.2]], z + .1, shade(c, -.22), at - .5);
      lathe(k, 'y', a * 1.15, 0, z - .38, [[-.15, .17], [.25, .27], [.75, .26]], '#b5453a', at + (near ? .1 : -.1), {n: 10});
      disc(k, a * 1.15, .77, z - .38, .18, .02, 'y', '#33363b', at + (end > 0 ? .3 : -.3), 10);
      line(k, [[a * 2.9, -.35, z - .03], [a * 2.9, -.85, z - .03]], '#b5453a', 4, at + .4);
    }
    lathe(k, 'y', 0, 0, z, [[-2.6, .08, .22], [-1.9, .28, .11], [-.9, .5], [1.3, .5], [1.95, .38], [2.35, .07, -.07]], c, 0, {n: 14});
    poly(k, [[0, -1.45, z + .36], [0, -2.25, z + 1.38], [0, -2.75, z + 1.38], [0, -2.55, z + .32]], '#b5453a', end > 0 ? -1 : 3, side > 0 ? -.1 : .06);
    for (let y = -.9; y < 1.3; y += .34) art(k, side * .5, y, z + .08, '<circle r="1.4" fill="#3d5a73"/>', 1);
    line(k, [[side * .49, -1.2, z - .14], [side * .49, 1.5, z - .14]], '#b5453a', 2, 1.1);
    if (end > 0) {
      poly(k, [[-.31, 1.83, z + .28], [.31, 1.83, z + .28], [.23, 2.08, z + .11], [-.23, 2.08, z + .11]], '#3d5a73', 2.5);
    }
  }},
  balloon: {r: 1.7, h: 5, c: 'red', air: true, draw(k, c) {
    k.shadow(0, 0, .9, .11);
    const cols = [c, c, '#f4efe6', '#f4efe6'];
    // The basket hangs from ropes below the striped bag.
    taper(k, 0, 0, .25, .62, .62, .5, .74, .74, 'wood', 0, {lid: '#6e4a2e'});
    band2(k, 0, 0, .75, .74, .74, '#6e4a2e', .1);
    band2(k, 0, 0, .5, .68, .68, '#8a6038', .1);
    const burner = [0, 0, 1.45];
    for (const [x, y] of [[-.35, -.35], [.35, -.35], [-.35, .35], [.35, .35]]) line(k, [[x, y, .75], [x * 1.45, y * 1.45, 1.95]], 'dark', 1, .5 + D(k, x, y));
    art(k, ...burner, '<path d="M0 -9C2 -5 4 -4 3 -1C2 2 -2 2 -3 -1C-4 -4 -1 -5 0 -9Z" fill="#e8863a"/><path d="M0 -5C1 -2 2 -2 1.4 0C.8 1 -.8 1 -1.4 0C-2 -2 -1 -2 0 -5Z" fill="#ffd66b"/>', 1);
    lathe(k, 'z', 0, 0, 1.85, [[0, .45], [.5, .92], [1.1, 1.42], [1.75, 1.58], [2.35, 1.4], [2.8, .95], [3.05, .35]], c, 3, {n: 16, colour: () => cols});
    cyl(k, 0, 0, 4.88, .36, .07, 'gold', 4);
  }},
  helicopter: {r: 2.5, h: 3, c: 'green', air: true, draw(k, c) {
    k.shadow(0, 0, 1.5, .11);
    const z = 1.45, end = facing(k, 0, 1), side = facing(k, 1, 0);
    // Skids.
    for (const a of [-1, 1]) {
      const at = a * side > 0 ? 3 : -3;
      line(k, [[a * .65, -.75, z - .85], [a * .65, .85, z - .85], [a * .65, 1.1, z - .68]], '#33363b', 2.6, at);
      for (const y of [-.4, .5]) line(k, [[a * .65, y, z - .85], [a * .4, y, z - .4]], '#33363b', 1.8, at - .01);
    }
    // Tail boom, fin and the small rotor.
    const tail = -end * 1.5;
    lathe(k, 'y', 0, 0, z + .18, [[-2.5, .08, .12], [-.6, .24]], c, tail, {n: 10});
    poly(k, [[0, -2.25, z + .35], [0, -2.5, z + 1.05], [0, -2.8, z + 1.05], [0, -2.65, z + .15]], shade(c, -.1), tail + .3);
    disc(k, side * .14, -2.55, z + .4, .42, .01, 'x', '#c7ccd1', tail + .35, 14);
    for (const a of [.6, 2.17]) line(k, [[side * .16, -2.55 - Math.cos(a) * .42, z + .4 - Math.sin(a) * .42], [side * .16, -2.55 + Math.cos(a) * .42, z + .4 + Math.sin(a) * .42]], '#33363b', 1.6, tail + .4);
    // The cabin with its round glass nose.
    lathe(k, 'y', 0, 0, z, [[-.85, .22, .12], [-.45, .6], [.35, .68], [.85, .62]], c, 0, {n: 14});
    lathe(k, 'y', 0, 0, z, [[.85, .62], [1.25, .44, -.03], [1.45, .1, -.07]], '#9fd0e6', end * .5, {n: 14});
    for (const a of [-1, 1]) if (a * side > 0) {
      casement(k, a > 0 ? 'r' : 'l', a * .66, .25, z - .08, .6, .42, .8, shade(c, -.35));
      line(k, [[a * .66, -.35, z - .25], [a * .66, .75, z - .25]], 'white', 1.6, .9);
    }
    // The main rotor.
    cyl(k, 0, 0, z + .64, .25, .16, '#6b737c', 4);
    line(k, [[0, 0, z + .75], [0, 0, z + 1.05]], '#33363b', 3, 4.1);
    line(k, ring(28, a => [Math.cos(a) * 2.3, Math.sin(a) * 2.3, z + 1.05]).concat([[2.3, 0, z + 1.05]]), '#b9bec4', .8, 5);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + .35, u = Math.cos(a), v = Math.sin(a), p = (r, w) => [u * r - v * w, v * r + u * w, z + 1.05];
      poly(k, [p(.2, -.06), p(2.3, -.13), p(2.3, .13), p(.2, .06)], '#4a4f55', 5.1 + i * .01);
    }
    ball(k, 0, 0, z + 1.08, .12, 'gold', 5.5);
  }},
  rocket: {r: 1.3, h: 4.6, c: 'white', draw(k, c) {
    k.shadow(0, 0, 1.25);
    const fins = [0, 1, 2, 3].map(i => i * Math.PI / 2 + Math.PI / 4).map(a => [Math.cos(a), Math.sin(a)]);
    for (const [u, v] of fins) {
      const [a, b] = spin(k, u, v), at = a + b > .1 ? 3 : -3;
      const p = (r, z) => [u * r, v * r, z];
      poly(k, [p(.5, 1.75), p(1.25, .65), p(1.25, 0), p(1.02, 0), p(.55, .7)], '#b5453a', at + (a + b) * .1, a > b ? -.18 : .06);
    }
    cyl(k, 0, 0, .35, .34, .35, '#4a4f55', -1, .46);
    lathe(k, 'z', 0, 0, .65, [[0, .5], [.5, .66], [1.5, .72], [2.4, .64]], c, 0, {n: 18});
    lathe(k, 'z', 0, 0, 3.05, [[0, .64], [.6, .45], [1.15, .2], [1.5, .02]], '#b5453a', 1, {n: 18});
    for (const [r, z] of [[.72, 1.5], [.65, 2.98]]) band(k, 0, 0, z, r, '#6b737c', 2, 1.5);
    // The round window is on the side that faces the eye.
    const dir = turnOf(k) === 1 ? -Math.PI / 4 : turnOf(k) === 2 ? -3 * Math.PI / 4 : turnOf(k) === 3 ? 3 * Math.PI / 4 : Math.PI / 4;
    art(k, Math.cos(dir) * .73, Math.sin(dir) * .73, 2.3, '<circle r="5.2" fill="#6b737c"/><circle r="3.7" fill="#6fb3cf"/><circle cx="-1.2" cy="-1.3" r="1.2" fill="#f4efe6"/>', 2.5);
  }},
  starfighter: {r: 2.4, h: 3, c: 'cloth', air: true, draw(k, c) {
    k.shadow(0, 0, 1.4, .11);
    const z = 1.5, end = facing(k, 0, 1), side = facing(k, 1, 0);
    // Four swept wings, crossed as seen from the front, each with a long gun at its tip.
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const at = (a * side > 0 ? 2 : -2) + b * .5;
      const tip = (x, y) => [a * x, y, z + b * (.15 + (x - .3) * .52)];
      poly(k, [tip(.3, .55), tip(2, -.5), tip(2, -1.4), tip(.3, -1.55)], shade(c, b > 0 ? .06 : -.22), at);
      line(k, [tip(.3, .55), tip(2, -.5), tip(2, -1.4), tip(.3, -1.55)], shade(c, -.45), 1, at + .005);
      line(k, [tip(.9, -.1), tip(.9, -1.45)], '#d9813a', 3, at + .01);
      line(k, [tip(2, -1.2), tip(2, .35)], '#33363b', 4, at + .02);
      line(k, [tip(2, .35), tip(2, .8)], '#6b737c', 1.8, at + .03);
    }
    // Engines at the back, with their glow.
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const x = a * .36, h = z + b * .25, at = (a * side > 0 ? 1 : -1) + b * .2 - end * .5;
      lathe(k, 'y', x, 0, h, [[-1.75, .19], [-.8, .2]], '#8d949c', at, {n: 10});
      if (end < 0) { disc(k, x, -1.77, h, .15, .02, 'y', '#8fe0ff', at + .4, 10); k.glow(x, -1.9, h, .26, 'water', .3); }
    }
    lathe(k, 'y', 0, 0, z, [[-1.5, .32], [-.9, .46], [.3, .46], [1.3, .28], [2.4, .04]], shade(c, .35), 0, {n: 8});
    lathe(k, 'y', 0, 0, z, [[-.35, .14, .36], [.15, .27, .34], [.75, .2, .3], [1.15, .03, .2]], '#3d5a73', 3.4, {n: 8});
    line(k, [[0, .05, z + .62], [0, .65, z + .52]], '#9fd0e6', 1.4, 3.5);
  }},
  spaceship: {r: 3.6, h: 3, c: 'grey', air: true, draw(k, c) {
    k.shadow(0, 0, 2.5, .11);
    const z = 1.35, end = facing(k, 0, 1), side = facing(k, 1, 0);
    // Two engine pods on short arms at the back.
    const pod = a => {
      const at = a * side > 0 ? 2 : -2;
      hull(k, [[a * .8, -2.4, z - .08], [a * 1.5, -2.5, z - .08], [a * 1.5, -1.7, z - .08], [a * .8, -1, z - .08]], [[a * .8, -2.4, z + .08], [a * 1.5, -2.5, z + .08], [a * 1.5, -1.7, z + .08], [a * .8, -1, z + .08]], shade(c, -.2), at - .2);
      lathe(k, 'y', a * 1.62, 0, z, [[-3.1, .3], [-2.7, .42], [-1.4, .36], [-.95, .16]], shade(c, .06), at, {n: 12});
      line(k, [[a * 1.62, -2.4, z + .42], [a * 1.62, -1.5, z + .38]], '#d9813a', 3, at + .1);
      if (end < 0) { disc(k, a * 1.62, -3.12, z, .24, .02, 'y', '#8fe0ff', at + .2, 12); k.glow(a * 1.62, -3.3, z, .4, 'water', .3); }
    };
    pod(-side);
    // A long hull: wide at the stern, drawn to a blunt point.
    const deck = (s, h) => [[-s, -2.8, h], [s, -2.8, h], [s * 1.08, -1, h], [s * .42, 2.5, h], [0, 3.4, h], [-s * .42, 2.5, h], [-s * 1.08, -1, h]];
    hull(k, deck(.55, z - .52), deck(.95, z - .05), shade(c, -.2), 0);
    hull(k, deck(.95, z - .05), deck(.95, z + .08), '#4a4f55', .01);
    hull(k, deck(.95, z + .08), deck(.55, z + .5), c, .02);
    // The bridge tower near the stern.
    taper(k, 0, -1.6, z + .5, .95, 1.5, .42, .72, 1.05, shade(c, .08), .5, {dy: -.1});
    taper(k, 0, -1.9, z + .92, .55, .6, .36, 1.05, .6, shade(c, .14), .6);
    for (const [s, x, y] of [['f', 0, -1.6], ['r', .5, -1.9], ['l', -.5, -1.9], ['b', 0, -2.2]]) pane(k, s, x, y, z + 1.04, s === 'f' || s === 'b' ? .78 : .42, .13, '#8fe0ff', .7);
    line(k, [[0, -2, z + 1.28], [0, -2, z + 1.65]], 'dark', 1.4, .8);
    for (const y of [-.3, .35, 1]) box(k, 0, y, z + .5, .32, .4, .09, shade(c, -.08), .3 + D(k, 0, y) * .01);
    // Rows of lit windows.
    for (let y = -2.5; y < 1.9; y += .4) {
      const w = y < -1 ? .95 + (y + 2.8) * .042 : 1.026 - (y + 1) / 3.5 * .627;
      art(k, side * (w + .02), y, z + .02, '<circle r="1.1" fill="#ffd66b"/>', .9);
    }
    if (end < 0) for (const x of [-.35, .35]) { disc(k, x, -2.83, z - .02, .2, .02, 'y', '#8fe0ff', 1, 12); k.glow(x, -3, z - .02, .3, 'water', .25); }
    pod(side);
  }},
  saucer: {r: 2.4, h: 2.8, c: 'grey', air: true, draw(k, c) {
    k.shadow(0, 0, 1.6, .12);
    const z = 1.45;
    poly(k, ring(20, a => [Math.cos(a) * .9, Math.sin(a) * .9, .02]), '#bdeea8', -50);
    for (const x of [-.6, .6]) line(k, [[x * .5, -x * .5, z - .55], [x * 1.4, -x * 1.4, .05]], '#bdeea8', 1.4, -40);
    cyl(k, 0, 0, z - .62, .55, .24, '#4a4f55', -1, .85);
    lathe(k, 'z', 0, 0, z - .4, [[0, .85], [.35, 2.2], [.5, 2.3], [.85, 1.05], [.98, .85]], c, 0, {n: 24});
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, x = Math.cos(a) * 2.28, y = Math.sin(a) * 2.28;
      if (D(k, x, y) > -1.2) art(k, x, y, z + .03, `<circle r="2" fill="${i % 2 ? '#ffd66b' : '#e0704f'}"/>`, 2);
    }
    line(k, ring(24, a => [Math.cos(a) * 1.55, Math.sin(a) * 1.55, z + .29]).concat([[1.55, 0, z + .29]]), shade(c, -.25), 1, 1);
    cyl(k, 0, 0, z + .58, .9, .1, shade(c, -.2), 3);
    dome(k, 0, 0, z + .68, .8, '#8fd0e0', 4);
    line(k, [[0, 0, z + 1.6], [0, 0, z + 1.9]], 'dark', 1.2, 5);
    ball(k, 0, 0, z + 1.92, .09, 'red', 5.1);
  }},
  crawler: {r: 3.6, h: 3.6, c: 'orange', draw(k, c) {
    k.shadow(0, 0, 3.3, .16);
    patch(k, 0, .2, 2.4, 3.5, .01, '#dfc389', -99);
    const side = facing(k, 1, 0), end = facing(k, 0, 1);
    // Four huge track units.
    const track = (a, y) => {
      const x = a * 1.5, at = (a * side > 0 ? 5 : -5) + D(k, 0, y) * .1;
      const outline = s => [[-1.15, .35], [-.8, 0], [.8, 0], [1.15, .35], [1.15, .55], [.8, .9], [-.8, .9], [-1.15, .55]].map(([v, h]) => [x + s, y + v, h]);
      hull(k, outline(-.36), outline(.36), '#3b3e44', at);
      for (let v = -.72; v < .8; v += .29) line(k, [[x - .36, y + v, .91], [x + .36, y + v, .91]], '#6b737c', 1.4, at + .01);
      if (a * side > 0) for (const v of [-.65, 0, .65]) disc(k, x + a * .37, y + v, .43, .27, .03, 'x', '#8d949c', at + .02, 10);
    };
    for (const a of [-1, 1]) for (const y of [-1.55, 1.15]) track(a, y);
    // The body, the cab high at the front and the stacks at the back.
    box(k, 0, -.2, .75, 2.4, 3.9, .35, '#6b5a4c', 0);
    taper(k, 0, -.4, 1.1, 2.5, 3.6, .95, 2.2, 3.1, c, 1);
    taper(k, 0, -.75, 2.05, 1.7, 2, .55, 1.4, 1.7, shade(c, -.1), 1.5);
    for (const s of ['r', 'l']) for (const y of [-1.4, -.85, -.3, .25]) pane(k, s, (s === 'r' ? 1 : -1) * 1.22, y, 1.4, .3, .22, '#4a3a30', 1.2);
    const cab = end > 0 ? 2.5 : 1.4;
    box(k, 0, .65, 2.05, 1.1, .7, .6, shade(c, .08), cab);
    box(k, 0, .65, 2.65, 1.26, .86, .1, '#4a4f55', cab + .01);
    for (const [s, x, y, w] of [['f', 0, 1, .9], ['r', .55, .65, .45], ['l', -.55, .65, .45], ['b', 0, .3, .9]]) pane(k, s, x, y, 2.25, w, .27, '#8fd0e0', cab + .02);
    for (const x of [-.5, .15]) {
      const at = 3 + D(k, x, -1.3) * .1;
      cyl(k, x, -1.4, 2.6, .18, .75, '#4a4f55', at);
      cyl(k, x, -1.4, 3.35, .22, .12, '#33363b', at + .001);
    }
    smoke(k, -.5, -1.4, 3.55, .9, 8, '#d8c7a0');
    // The wide scoop in front, on two arms, full of teeth.
    const at = end > 0 ? 7 : -7;
    for (const a of [-1.05, 1.05]) line(k, [[a, 1.4, 1.5], [a, 2.5, .65]], '#4a4f55', 6, at - .1);
    hull(k, [[-1.9, 2.45, .15], [1.9, 2.45, .15], [1.9, 3.15, .15], [-1.9, 3.15, .15]], [[-1.9, 2.3, 1], [1.9, 2.3, 1], [1.9, 2.55, 1], [-1.9, 2.55, 1]], '#8d949c', at);
    for (let x = -1.65; x <= 1.7; x += .47) poly(k, [[x - .16, 3.15, .16], [x + .16, 3.15, .16], [x, 3.65, .05]], '#f4efe6', at + (end > 0 ? .1 : -.1));
    if (end > 0) line(k, [[-1.85, 2.65, .88], [1.85, 2.65, .88]], '#d9a63c', 3, at + .2);
    for (const [x, y, r] of [[-1.4, 3.4, .25], [.9, 3.6, .2], [1.75, 2.9, .27]]) ball(k, x, y, r * .5, r, '#d6b87c', at + .3 * end, .65);
  }},
  station: {r: 2.4, h: 5.4, c: 'grey', air: true, draw(k, c) {
    k.shadow(0, 0, 1.7, .11);
    const R = 2.1, z = 2.9, W = R * 17.08, n = v => Math.round(v * 10) / 10;
    art(k, 0, 0, z, `<circle r="${n(W)}" fill="${shade(c, -.22)}"/><circle cx="${n(-W * .13)}" cy="${n(-W * .14)}" r="${n(W * .83)}" fill="${shade(c, 0)}"/><circle cx="${n(-W * .25)}" cy="${n(-W * .27)}" r="${n(W * .55)}" fill="${shade(c, .13)}"/>`, -2);
    // A point on the ball, from its longitude and latitude, as the eye sees it.
    const at = (lon, lat, q = 1) => [Math.cos(lat) * Math.cos(lon) * R * q, Math.cos(lat) * Math.sin(lon) * R * q, z + Math.sin(lat) * R * q];
    const belt = (lat, w, col, depth) => {
      const y = z + Math.sin(lat) * R, r = Math.cos(lat) * W - w / 2;
      art(k, 0, 0, y, `<path d="M${n(-r)} 0A${n(r)} ${n(r * .577)} 0 0 0 ${n(r)} 0" fill="none" stroke="${col}" stroke-width="${w}"/>`, depth);
    };
    belt(0, 4, shade(c, -.5), 1); belt(0, 1.4, '#33363b', 1.1);
    for (const lat of [.5, -.5, -.95]) belt(lat, 1, shade(c, -.3), .9);
    for (const lat of [.25, -.24, -.72]) for (let i = 0; i < 20; i++) {
      const lon = i * .314 + lat, [x, y, h] = at(lon, lat), [a, b] = spin(k, Math.cos(lon), Math.sin(lon));
      if (a + b > -.2 && k.rnd() > .45) art(k, x, y, h, `<rect x="-1.5" y="-1" width="3" height="2" fill="${k.rnd() > .7 ? '#ffd66b' : shade(c, -.36)}"/>`, 2);
    }
    // The great dish, set high on the side that faces +y.
    const m = [0, .45, .89], e1 = [1, 0, 0], e2 = [0, -.89, .45];
    const dish = (rad, out) => ring(22, a => {
      const u = Math.cos(a) * rad, v = Math.sin(a) * rad, d = Math.sqrt(1 - rad * rad) + out;
      const [x, y, h] = [0, 1, 2].map(i => (m[i] * d + e1[i] * u + e2[i] * v) * R);
      return [x, y, z + h];
    });
    poly(k, dish(.44, 0), shade(c, .24), 3);
    poly(k, dish(.38, .005), shade(c, -.42), 3.1);
    poly(k, dish(.24, .01), shade(c, -.26), 3.2);
    poly(k, dish(.09, .02), '#a8f0a0', 3.3);
    for (const p of dish(.38, .01).filter((_, i) => i % 4 === 0)) line(k, [p, [m[0] * R * .94, m[1] * R * .94, z + m[2] * R * .94]], shade(c, .3), .8, 3.25);
  }},
  planet: {r: 2.2, h: 5, c: 'orange', air: true, draw(k, c) {
    k.shadow(0, 0, 1.6, .11);
    const R = 2, z = 2.7, W = n(R * 17.08);
    function n(v) { return Math.round(v * 10) / 10; }
    // Bands bend with the ball: each runs from one edge to the other.
    const band3 = (top, low, col) => {
      const a = n(Math.sqrt(1 - top * top) * W), b = n(Math.sqrt(1 - low * low) * W), y0 = n(top * W), y1 = n(low * W);
      return `<path d="M${-a} ${y0}C${n(-a * .45)} ${n(y0 + a * .42)} ${n(a * .45)} ${n(y0 + a * .42)} ${a} ${y0}A${W} ${W} 0 0 1 ${b} ${y1}C${n(b * .45)} ${n(y1 + b * .42)} ${n(-b * .45)} ${n(y1 + b * .42)} ${-b} ${y1}A${W} ${W} 0 0 1 ${-a} ${y0}Z" fill="${col}"/>`;
    };
    art(k, 0, 0, z, `<circle r="${W}" fill="${shade(c, 0)}"/>${band3(-.8, -.58, shade(c, .35))}${band3(-.4, -.22, shade(c, -.16))}${band3(-.08, .2, shade(c, .42))}${band3(.36, .46, shade(c, -.24))}${band3(.58, .7, shade(c, .2))}<path d="M0 ${-W}A${W} ${W} 0 0 1 0 ${W}C${n(W * .62)} ${n(W * .7)} ${n(W * .82)} ${n(W * .3)} ${n(W * .8)} ${n(-W * .1)}C${n(W * .76)} ${n(-W * .6)} ${n(W * .4)} ${n(-W * .92)} 0 ${-W}Z" fill="#2a1d12" opacity=".2"/><ellipse cx="${n(-W * .45)}" cy="${n(-W * .48)}" rx="${n(W * .2)}" ry="${n(W * .13)}" transform="rotate(-40 ${n(-W * .45)} ${n(-W * .48)})" fill="#fff" opacity=".25"/><ellipse cx="${n(W * .22)}" cy="${n(W * .42)}" rx="${n(W * .17)}" ry="${n(W * .1)}" fill="${shade(c, -.35)}"/>`, 0);
    for (const [x, y, h] of [[-1.7, .3, 4.3], [1.3, -1.1, 4.3], [1.6, -.5, 1.3]]) art(k, x, y, h, STARS, 1);
  }},
});

// Words a model may use, and what is drawn for each.
export const ALIKE = {
  loghouse: 'cabin', 'log-house': 'cabin', 'log house': 'cabin', 'log cabin': 'cabin', blockhouse: 'cabin',
  man: 'person', guy: 'person', human: 'person', stranger: 'person', adult: 'person', villager: 'person', citizen: 'person', peasant: 'person',
  traveller: 'person', traveler: 'person', servant: 'person', hero: 'person', protagonist: 'person', narrator: 'person', doctor: 'person',
  teacher: 'person', clerk: 'person', sailor: 'person', merchant: 'person', farmer: 'person',
  lady: 'woman', mother: 'woman', wife: 'woman', aunt: 'woman', sister: 'woman', maid: 'woman', bride: 'woman',
  kid: 'child', boy: 'child', girl: 'child', toddler: 'child', youngster: 'child', schoolboy: 'child', schoolgirl: 'child',
  elder: 'old', grandfather: 'old', grandmother: 'old', grandpa: 'old', grandma: 'old', elderly: 'old',
  guard: 'soldier', warrior: 'soldier', sentry: 'soldier', spearman: 'soldier', trooper: 'soldier', legionary: 'soldier',
  paladin: 'knight', emperor: 'king', monarch: 'king', ruler: 'king', sultan: 'king', wizard: 'robed', monk: 'robed', priest: 'robed',
  sorcerer: 'robed', mage: 'robed', druid: 'robed', witch: 'robed', nun: 'robed', cleric: 'robed', prophet: 'robed',
  horseman: 'rider', cavalier: 'rider', horsewoman: 'rider', group: 'crowd', people: 'crowd', mob: 'crowd', audience: 'crowd', throng: 'crowd',
  gathering: 'crowd', corpse: 'body', cadaver: 'body', stallion: 'horse', mare: 'horse', pony: 'horse', steed: 'horse', foal: 'horse',
  hound: 'dog', puppy: 'dog', kitten: 'cat', bull: 'cow', ox: 'cow', cattle: 'cow', calf: 'cow',
  dove: 'bird', pigeon: 'bird', gull: 'bird', seagull: 'bird', crow: 'bird', raven: 'bird', sparrow: 'bird', hawk: 'bird', eagle: 'bird',
  falcon: 'bird', salmon: 'fish', trout: 'fish', carp: 'fish', serpent: 'snake', viper: 'snake', cobra: 'snake', python: 'snake',
  wyvern: 'dragon', sandworm: 'worm', creature: 'monster', beast: 'monster', fiend: 'monster',
  ogre: 'giant', colossus: 'giant', titan: 'giant', android: 'robot', automaton: 'robot', droid: 'robot',
  counter: 'table', seat: 'chair', sofa: 'armchair', couch: 'armchair', settee: 'armchair',
  pew: 'bench', cot: 'bed', bunk: 'bed', mattress: 'bed', 'writing desk': 'desk', bookshelf: 'shelf', bookcase: 'shelf', shelves: 'shelf',
  cupboard: 'wardrobe', closet: 'wardrobe', cabinet: 'wardrobe', armoire: 'wardrobe', coffer: 'chest',
  cask: 'barrel', keg: 'barrel', parcel: 'box', package: 'box', carton: 'box', lantern: 'lamp', lamppost: 'lamp', streetlight: 'lamp',
  streetlamp: 'lamp', candlestick: 'candle', candelabra: 'candle', taper: 'candle', hearth: 'fireplace',
  oven: 'stove', 'looking glass': 'mirror', carpet: 'rug', mat: 'rug', doorway: 'door', staircase: 'stairs', steps: 'stairs', stairway: 'stairs',
  bathtub: 'bath', tub: 'bath', sculpture: 'statue', idol: 'statue', monument: 'statue', shrine: 'altar',
  pillar: 'column', tome: 'book', volume: 'book', ledger: 'book', diary: 'book', journal: 'book',
  envelope: 'letter', note: 'letter', message: 'letter', blade: 'sword', sabre: 'sword', saber: 'sword',
  tiara: 'crown', diadem: 'crown', goblet: 'cup', chalice: 'cup', mug: 'cup', tankard: 'cup',
  engine: 'machine', device: 'machine', apparatus: 'machine', contraption: 'machine', generator: 'machine',
  monitor: 'screen', computer: 'screen', television: 'screen',
  oak: 'tree', elm: 'tree', maple: 'tree', birch: 'tree', willow: 'tree', beech: 'tree', fir: 'pine', spruce: 'pine', conifer: 'pine', cedar: 'pine',
  'palm tree': 'palm', shrub: 'bush', hedge: 'bush', snag: 'deadtree', meadow: 'grass', lawn: 'grass', turf: 'grass',
  flower: 'flowers', blossom: 'flowers', roses: 'flowers', tulips: 'flowers', garden: 'flowers',
  boulder: 'rock', stone: 'rock', pebble: 'rock', hillock: 'hill', knoll: 'hill', mound: 'hill',
  obelisk: 'column', pinnacle: 'rock', pedestal: 'column', plinth: 'column', precipice: 'cliff', crag: 'cliff', escarpment: 'cliff', bluff: 'cliff', plateau: 'cliff', mesa: 'cliff', thicket: 'bush', bramble: 'bush', brake: 'bush', hedgerow: 'bush', palisade: 'fence', barricade: 'fence',
  peak: 'mountain', summit: 'mountain', alp: 'mountain', mountains: 'mountain', sand: 'dune',
  lake: 'pond', pool: 'pond', puddle: 'pond', lagoon: 'pond', campfire: 'fire', bonfire: 'fire', flames: 'fire', blaze: 'fire',
  camp: 'tent', pavilion: 'tent', sign: 'signpost', tomb: 'grave', tombstone: 'grave', gravestone: 'grave', headstone: 'grave',
  railing: 'fence', paling: 'fence', rampart: 'wall', archway: 'gate', portcullis: 'gate', gateway: 'gate',
  home: 'house', cottage: 'house', dwelling: 'house', villa: 'house', farmhouse: 'house', homestead: 'house', residence: 'house',
  shack: 'hut', hovel: 'hut', lodge: 'cabin', stable: 'barn', shed: 'barn', granary: 'barn',
  chapel: 'church', cathedral: 'church', turret: 'tower', spire: 'tower', watchtower: 'tower', belfry: 'tower',
  fortress: 'castle', fort: 'castle', citadel: 'castle', stronghold: 'castle', parthenon: 'temple',
  beacon: 'lighthouse', inn: 'tavern', pub: 'tavern', alehouse: 'tavern', saloon: 'tavern',
  village: 'city', town: 'city', hamlet: 'city', settlement: 'city', metropolis: 'city', ruins: 'ruin',
  pyramids: 'pyramid', highrise: 'skyscraper', 'high-rise': 'skyscraper', foundry: 'factory', refinery: 'factory',
  cavern: 'cave', grotto: 'cave', lair: 'cave', viaduct: 'bridge', wagon: 'cart', wain: 'cart',
  stagecoach: 'carriage', automobile: 'car', motorcar: 'car', sedan: 'car', taxi: 'car',
  locomotive: 'train', rowboat: 'boat', canoe: 'boat', skiff: 'boat', dinghy: 'boat',
  galleon: 'ship', schooner: 'ship', frigate: 'ship', vessel: 'ship', sailboat: 'ship', caravel: 'ship',
  steamship: 'steamer', liner: 'steamer', ferry: 'steamer', submersible: 'submarine', 'u-boat': 'submarine',
  airplane: 'plane', aeroplane: 'plane', aircraft: 'plane', jet: 'plane', airliner: 'plane',
  'hot air balloon': 'balloon', chopper: 'helicopter', ornithopter: 'helicopter', missile: 'rocket',
  'x-wing': 'starfighter', starship: 'spaceship', spacecraft: 'spaceship', freighter: 'spaceship', starcruiser: 'spaceship', cruiser: 'spaceship',
  ufo: 'saucer', 'flying saucer': 'saucer', harvester: 'crawler', sandcrawler: 'crawler', 'death star': 'station',
  world: 'planet', 'space station': 'station', 'battle station': 'station',
  'space fighter': 'starfighter', 'treasure chest': 'chest', 'camp fire': 'fire', 'round table': 'roundtable',
  'royal chair': 'throne', 'easy chair': 'armchair',
};
