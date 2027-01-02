// The things a picture can be built from. Each is drawn with the kit in solid.js around the middle of its foot at 0, 0, and looks the same everywhere.
// r is the radius it needs on the ground and h its height, both in metres. c is its usual colour.
import {shade} from './solid.js';
import {MORE, ALIKE} from './places-kit.js';
export {ALIKE};

// ---------- where things are, for the way the thing is turned ----------
// The kit does not say how it is turned, so one line of no width along x is drawn and its direction on the screen is read back.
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
// How near to the eye a point is. Pieces are drawn from the smallest of these to the largest.
const D = (k, x, y, z = 0) => { const [a, b] = spin(k, x, y); return a + b + z * .8; };
// 1 when the side looking towards x, y can be seen, -1 when it is turned away.
const facing = (k, x, y) => { const [a, b] = spin(k, x, y); return a + b > 0 ? 1 : -1; };

// ---------- the kit's pieces, placed at a chosen nearness ----------
const up = (own, d) => d === undefined ? undefined : d - own;
const box = (k, x, y, z, w, d, t, c, at) => k.box(x, y, z, w, d, t, c, up(D(k, x, y, z + t / 2), at));
const cyl = (k, x, y, z, r, t, c, at, top = r) => k.cyl(x, y, z, r, t, c, {top, up: up(D(k, x, y, z + t / 2), at)});
const ball = (k, x, y, z, r, c, at, flat = 1) => k.ball(x, y, z, r, c, {flat, up: up(D(k, x, y, z), at)});
const middle = ps => [0, 1, 2].map(i => ps.reduce((s, p) => s + (p[i] || 0), 0) / ps.length);
const poly = (k, ps, c, at, light = 0) => k.poly(ps, c, light, up(D(k, ...middle(ps)), at) || 0);
const line = (k, ps, c, w, at) => k.line(ps, c, w, {up: up(D(k, ...middle(ps)), at)});
const art = (k, x, y, z, svg, at) => k.flat(x, y, z, svg, up(D(k, x, y, z), at) || 0);

// The front half of a ring around an upright round thing: a belt or a hoop.
function band(k, x, y, z, r, c, w, at) {
  const W = Math.round(r * 171) / 10, H = Math.round(r * 99) / 10;
  art(k, x, y, z, `<path d="M${-W} 0A${W} ${H} 0 0 0 ${W} 0" fill="none" stroke="${shade(c, 0)}" stroke-width="${w}"/>`, at);
}
// A round, soft limb through some points, w metres thick.
function tube(k, ps, w, c, at = D(k, ...middle(ps))) {
  line(k, ps, shade(c, -.2), w * 15.5, at);
  line(k, ps.map(([x, y, z]) => [x, y, z + w * .16]), shade(c, .04), w * 10, at + .001);
}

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
// The solid between two outlines with the same number of corners, one above the other.
const hull = (k, low, high, c, at, lid = c) => mesh(k, [{p: high, c: lid}, low, ...low.map((p, i) => [p, low[(i + 1) % low.length], high[(i + 1) % low.length], high[i]])], c, at);
const rect = (x, y, z, w, d) => [[x - w / 2, y - d / 2, z], [x + w / 2, y - d / 2, z], [x + w / 2, y + d / 2, z], [x - w / 2, y + d / 2, z]];
// A block whose top has another size than its foot, and may sit off centre.
const taper = (k, x, y, z, w, d, t, w2, d2, c, at, {dx = 0, dy = 0, lid} = {}) => hull(k, rect(x, y, z, w, d), rect(x + dx, y + dy, z + t, w2, d2), c, at, lid);
const ring = (n, fn) => Array.from({length: n}, (_, i) => fn(i / n * Math.PI * 2, i));
// A thick disc standing on its edge (axis x or y), or lying flat (axis z). x, y, z is its middle.
function disc(k, x, y, z, r, thick, axis, c, at, n = 14) {
  const face = s => ring(n, a => {
    const u = Math.cos(a) * r, v = Math.sin(a) * r;
    return axis === 'x' ? [x + s, y + u, z + v] : axis === 'y' ? [x + u, y + s, z + v] : [x + u, y + v, z + s];
  });
  return hull(k, face(-thick / 2), face(thick / 2), c, at);
}
// A spoked wheel.
function wheel(k, x, y, z, r, axis, c = 'dark', at) {
  const d = disc(k, x, y, z, r, .12, axis, c, at), s = axis === 'x' ? (facing(k, 1, 0) > 0 ? .07 : -.07) : (facing(k, 0, 1) > 0 ? .07 : -.07);
  const p = (a, q) => axis === 'x' ? [x + s, y + Math.cos(a) * q, z + Math.sin(a) * q] : [x + Math.cos(a) * q, y + s, z + Math.sin(a) * q];
  poly(k, ring(12, a => p(a, r * .72)), 'wood', d + .001, .15);
  for (let i = 0; i < 4; i++) line(k, [p(i * .785, r * .75), p(i * .785 + Math.PI, r * .75)], c, r * 2.2, d + .002);
  poly(k, ring(8, a => p(a, r * .22)), 'dark', d + .003);
}
// A window or door flat on a wall. side is the way the wall looks: f +y, b -y, r +x, l -x. x, y is on the wall, z its sill.
const SIDES = {f: [0, 1], b: [0, -1], r: [1, 0], l: [-1, 0]};
function pane(k, side, x, y, z, w, h, c, at, {arch, light = 0} = {}) {
  const [nx, ny] = SIDES[side];
  if (facing(k, nx, ny) < 0) return;
  const p = (u, v) => [x - ny * u + nx * .01, y + nx * u + ny * .01, z + v], a = w / 2;
  const top = arch ? ring(12, t => t).slice(0, 7).map(t => p(a * Math.cos(t), h - a + a * Math.sin(t))) : [p(a, h), p(-a, h)];
  poly(k, [p(-a, 0), p(a, 0), ...top], c, at, light);
}
const win = (k, side, x, y, z, w, h, at, c = 'dark', arch = true) => { pane(k, side, x, y, z, w, h, c, at, {arch}); };
// The same openings on all four walls of a block of w by d around x, y. along is a list of places from the middle of each wall.
function openings(k, x, y, z, w, d, along, ow, oh, at, c = 'dark', arch = true) {
  for (const u of along) {
    if (Math.abs(u) < w / 2) { win(k, 'f', x + u, y + d / 2, z, ow, oh, at, c, arch); win(k, 'b', x + u, y - d / 2, z, ow, oh, at, c, arch); }
    if (Math.abs(u) < d / 2) { win(k, 'r', x + w / 2, y + u, z, ow, oh, at, c, arch); win(k, 'l', x - w / 2, y + u, z, ow, oh, at, c, arch); }
  }
}
// A roof with two slopes over w by d, its ridge along x (or along y), with ends in the colour of the wall.
function gable(k, x, y, z, w, d, t, c, wall = c, at, axis = 'x') {
  const a = w / 2, b = d / 2, q = rect(x, y, z, w, d);
  const ridge = axis === 'x' ? [[x - a, y, z + t], [x + a, y, z + t]] : [[x, y - b, z + t], [x, y + b, z + t]];
  const faces = axis === 'x'
    ? [[q[0], q[1], ridge[1], ridge[0]], [q[3], q[2], ridge[1], ridge[0]], {p: [q[0], q[3], ridge[0]], c: wall}, {p: [q[1], q[2], ridge[1]], c: wall}]
    : [[q[0], q[3], ridge[1], ridge[0]], [q[1], q[2], ridge[1], ridge[0]], {p: [q[0], q[1], ridge[0]], c: wall}, {p: [q[3], q[2], ridge[1]], c: wall}];
  return mesh(k, faces, c, at);
}
// Four slopes to a point.
const pyramid = (k, x, y, z, w, d, t, c, at) => taper(k, x, y, z, w, d, t, 0, 0, c, at);
const flame = (k, x, y, z, s, at) => art(k, x, y, z, `<path d="M0 ${-11 * s}C${2 * s} ${-6 * s} ${5 * s} ${-5 * s} ${4 * s} ${-2 * s}C${3 * s} ${2 * s} ${-3 * s} ${2 * s} ${-4 * s} ${-2 * s}C${-5 * s} ${-5 * s} ${-1 * s} ${-6 * s} 0 ${-11 * s}Z" fill="#e8863a"/><path d="M0 ${-6 * s}C${1 * s} ${-3 * s} ${2.5 * s} ${-2.5 * s} ${2 * s} ${-.8 * s}C${1.5 * s} ${.8 * s} ${-1.5 * s} ${.8 * s} ${-2 * s} ${-.8 * s}C${-2.5 * s} ${-2.5 * s} ${-1 * s} ${-3 * s} 0 ${-6 * s}Z" fill="#ffd66b"/>`, at);

// ---------- people ----------
const HAIR = ['dark', 'black', 'wood', 'straw', 'grey', 'brick'];
const hairOf = k => HAIR[k.rnd() * HAIR.length | 0];
// A head with hair that sits to the back, so that the way it looks can be seen.
function head(k, x, y, z, s, hair, at) {
  ball(k, x, y, z, .2 * s, 'skin', at);
  if (hair) ball(k, x, y - .05 * s, z + .085 * s, .205 * s, hair, at + .001 * facing(k, 0, 1), .7);
}
// A standing figure of 1.8 m times s. Returns how near it is, so that things it holds can be placed around it.
function figure(k, x, y, z, {s = 1, coat = 'blue', legs = 'dark', hair = 'dark', at, dress, robe, bare, wide = 1, noArms, noHead, hands} = {}) {
  const d0 = at ?? D(k, x, y, z + .9 * s), P = (a, b, h) => [x + a * s, y + b * s, z + h * s];
  const side = a => d0 + .3 * facing(k, a, .15);
  if (dress || robe) cyl(k, x, y, z, .42 * s * wide, (dress ? 1 : 1.3) * s, coat, d0 - .02, (dress ? .16 : .22) * s * wide);
  else for (const a of [-.13, .13]) {
    box(k, x + a * s, y + .06 * s, z, .18 * s, .3 * s, .1 * s, 'dark', d0 - .06 + .01 * facing(k, a, 0));
    cyl(k, x + a * s, y, z + .06 * s, .105 * s, .72 * s, legs, d0 - .05 + .01 * facing(k, a, 0));
  }
  if (!robe) cyl(k, x, y, z + (dress ? .9 : .7) * s, (dress ? .2 : .25) * s * wide, (dress ? .5 : .7) * s, coat, d0, (dress ? .2 : .23) * s * wide);
  ball(k, x, y, z + 1.38 * s, (robe ? .22 : .235) * s * wide, coat, d0 + .001, .62);
  if (!noArms) for (const a of [-1, 1]) {
    const hand = hands?.[a < 0 ? 0 : 1] || [a * .36 * wide, .05, .82];
    tube(k, [P(a * .25 * wide, 0, 1.36), P(...hand)], .14 * s, bare ? 'skin' : shade(coat, -.06), side(a));
    ball(k, ...P(...hand), .075 * s, 'skin', side(a) + .002);
  }
  if (!noHead) head(k, x, y, z + 1.64 * s, s, hair, d0 + .4);
  return d0;
}
// A low stool.
function stool(k, x, y, h, w, c, at) {
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(k, x + a * w * .38, y + b * w * .38, 0, .08, .08, h - .08, shade(c, -.1), at === undefined ? undefined : at - .02);
  box(k, x, y, h - .09, w, w, .09, c, at);
}

// ---------- animals ----------
// A four-legged animal looking along +y. Legs first, then the body, then whichever end is nearer.
function beast(k, c, {s = 1, len, z, girth, leg, neck, headAt, snout, headR, tail, tailW, y = 0, hoof}) {
  const P = (a, b, h) => [a * s, y + b * s, h * s], mid = D(k, 0, y, z * s), front = facing(k, 0, 1);
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const at = mid - .3 + .05 * facing(k, a, b * .5), foot = P(a * girth * .3, b * len * .42, .04);
    tube(k, [P(a * girth * .3, b * len * .38, z), P(a * girth * .3, b * len * .46, z * .5), foot], leg * s, shade(c, facing(k, a, 0) > 0 ? -.05 : -.18), at);
    if (hoof) ball(k, foot[0], foot[1], foot[2] + .03 * s, leg * .52 * s, hoof, at + .002);
  }
  tube(k, [P(0, -len * .36, z), P(0, len * .36, z + .02)], girth * s, c, mid);
  if (tail) tube(k, tail.map(p => P(...p)), tailW * s, shade(c, -.1), mid - front * .6);
  const at = mid + front * .6;
  if (neck) tube(k, [P(0, len * .36, z + girth * .15), P(0, ...neck)], girth * .66 * s, c, at);
  tube(k, [P(0, ...headAt), P(0, ...snout)], headR * s, c, at + .01);
  return at + .02;
}
const ears = (k, x, y, z, gap, h, c, at) => { for (const a of [-1, 1]) poly(k, [[x + a * gap - .07, y, z], [x + a * gap + .07, y, z], [x + a * gap * 1.25, y, z + h]], c, at + .001 * a, a * -.08); };

// One ring of the worm's body, with a dark seam under it.
function cylRing(k, x, y, z, r, c, i) {
  ball(k, x, y, z, r * 1.04, shade(c, -.22), i * .1 + 10, .74);
  ball(k, x, y, z + .14, r, c, i * .1 + 10.05, .7);
}
function horse(k, c, y = 0) {
  const at = beast(k, c, {len: 1.4, z: 1.05, girth: .76, leg: .2, neck: [.84, 2.18], headAt: [.82, 2.2], snout: [1.22, 1.88], headR: .38, tail: [[0, -.72, 1.2], [0, -1.02, 1], [0, -1.04, .45]], tailW: .2, y, hoof: 'dark'});
  ears(k, 0, y + .82, 2.34, .12, .28, c, at);
  line(k, [[0, y + .78, 2.38], [0, y + .56, 2.12], [0, y + .38, 1.78], [0, y + .22, 1.5]], 'dark', 4, at + .02);
}
function dog(k, c) {
  const at = beast(k, c, {len: .8, z: .5, girth: .42, leg: .13, neck: [.4, .88], headAt: [.38, .94], snout: [.7, .84], headR: .32, tail: [[0, -.42, .58], [0, -.6, .74], [0, -.58, .95]], tailW: .09});
  for (const a of [-.15, .15]) tube(k, [[a * .85, .38, 1.08], [a * 1.3, .36, .78]], .14, shade(c, -.35), at + .02 * facing(k, a, 0));
  ball(k, 0, .76, .87, .065, 'black', at + .01 * facing(k, 0, 1));
}
function wolf(k, c) {
  const at = beast(k, c, {s: 1.1, len: 1, z: .62, girth: .48, leg: .14, neck: [.6, 1.02], headAt: [.58, 1.06], snout: [.98, .92], headR: .31, tail: [[0, -.5, .68], [0, -.76, .58], [0, -.96, .3]], tailW: .24});
  ears(k, 0, .66, 1.3, .15, .32, shade(c, -.2), at);
  ball(k, 0, 1.1, 1.01, .065, 'black', at + .01 * facing(k, 0, 1));
}
function lion(k, c) {
  const at = beast(k, c, {s: 1.1, len: 1.05, z: .66, girth: .54, leg: .17, neck: [.58, 1.05], headAt: [.62, 1.14], snout: [.98, 1], headR: .3, tail: [[0, -.52, .78], [0, -.84, .7], [0, -.98, .98]], tailW: .08});
  const front = facing(k, 0, 1), mane = shade('brick', -.18);
  ball(k, 0, .56, 1.2, .5, mane, at - .02 * front, 1.04);
  ball(k, 0, .8, 1.24, .28, c, at + .03 * front);
  for (const a of [-.24, .24]) ball(k, a, .62, 1.54, .1, c, at + .02 * front);
  if (front > 0) { tube(k, [[0, .9, 1.16], [0, 1.06, 1.12]], .2, shade(c, .2), at + .05); ball(k, 0, 1.16, 1.18, .07, 'black', at + .06); for (const a of [-.11, .11]) ball(k, a, 1.02, 1.34, .035, 'black', at + .07); }
  ball(k, 0, -1.06, 1.06, .11, mane, at - .5 * front);
}
function cat(k, c) {
  const mid = D(k, 0, 0, .5), front = facing(k, 0, 1);
  tube(k, [[0, -.24, .1], [-.32, -.3, .08], [-.44, -.02, .07], [-.3, .22, .07]], .11, shade(c, -.16), mid + .35 * facing(k, -1, -.2));
  ball(k, 0, -.08, .3, .3, c, mid, .95);
  tube(k, [[0, -.02, .34], [0, .12, .62]], .34, c, mid + front * .05);
  for (const a of [-.11, .11]) tube(k, [[a, .2, .5], [a, .24, .06]], .11, shade(c, facing(k, a, 0) > 0 ? .06 : -.1), mid + front * .2);
  ball(k, 0, .15, .92, .24, c, mid + .3);
  ears(k, 0, .15, 1.06, .14, .26, c, mid + .3 + front * .05);
  if (front > 0) for (const a of [-.09, .09]) ball(k, a, .31, .93, .04, 'black', mid + .5);
}
function cow(k, c) {
  const at = beast(k, c, {len: 1.35, z: .92, girth: .72, leg: .18, neck: [.84, 1.18], headAt: [.84, 1.24], snout: [1.12, .98], headR: .34, tail: [[0, -.75, 1.15], [0, -.9, .9], [0, -.9, .45]], tailW: .07, hoof: 'dark'});
  const side = facing(k, 1, 0), mid = D(k, 0, 0, .92);
  ball(k, side * .3, -.22, 1.07, .22, 'dark', mid + .05, .8);
  ball(k, side * .3, .22, .84, .17, 'dark', mid + .06, .8);
  ball(k, 0, 1.14, .96, .15, 'pink', at + .01 * facing(k, 0, 1));
  for (const a of [-1, 1]) {
    tube(k, [[a * .14, .86, 1.4], [a * .34, .86, 1.5], [a * .36, .86, 1.64]], .075, 'bone', at + .03);
    tube(k, [[a * .18, .86, 1.28], [a * .36, .86, 1.24]], .1, c, at + .025 * facing(k, a, 0));
  }
}

// A fur edge: a ragged round shape behind a ball.
function shag(k, x, y, z, r, c, at) {
  const pts = ring(22, (a, i) => { const q = r * (i % 2 ? 1.17 : .94); return `${Math.round(Math.cos(a) * q * 10) / 10} ${Math.round(Math.sin(a) * q * 10) / 10}`; });
  art(k, x, y, z, `<path d="M${pts.join('L')}Z" fill="${c}"/>`, at);
}
// The same kit with lines, shapes and drawings made g times as large.
function grown(k, g) {
  const q = ps => ps.map(([x, y, z = 0]) => [x * g, y * g, z * g]);
  const big = {
    rnd: k.rnd, svg: k.svg,
    line: (ps, c, w = 1.4, o) => k.line(q(ps), c, w * g, o && {...o, up: o.up && o.up * g}),
    poly: (ps, c, light, at) => k.poly(q(ps), c, light, at && at * g),
    flat: (x, y, z, svg, at = 0) => k.flat(x * g, y * g, z * g, `<g transform="scale(${g})">${svg}</g>`, at * g)
  };
  TURNS.set(big, turnOf(k));
  return big;
}
function dragon(k, c) {

  const d = D(k, 0, 0, 1.1), front = facing(k, 0, 1), belly = shade('gold', .25);
  for (const a of [-1, 1]) {
    const at = d + facing(k, a, -.15) * .9, w = [[a * .35, .2, 1.5], [a * 1.15, -.15, 3.2], [a * 2.5, -.55, 3.55], [a * 2.25, -.65, 2.5], [a * 1.75, -.6, 2.5], [a * 1.5, -.6, 1.85], [a * .95, -.5, 1.9], [a * .4, -.6, 1.25]];
    poly(k, w, shade(c, .22), at, a < 0 ? .06 : -.14);
    for (const i of [2, 3, 5]) line(k, [w[1], w[i]], shade(c, -.3), 1.6, at + .001);
    line(k, [w[0], w[1], w[2]], shade(c, -.25), 3.4, at + .002);
  }
  for (const a of [-1, 1]) for (const [y, z] of [[.55, 1], [-.55, .9]]) {
    const at = d + (facing(k, a, 0) > 0 ? .5 : -.6);
    tube(k, [[a * .45, y, z], [a * .72, y + .18, .5], [a * .65, y + .08, .12]], .34, shade(c, -.1), at);
    tube(k, [[a * .65, y + .1, .1], [a * .68, y + .42, .08]], .22, shade(c, -.18), at + .001);
  }
  const tail = [[0, -.8, 1], [0, -1.6, .55], [.45, -2.1, .3], [1.15, -2, .22]];
  tail.slice(1).forEach((p, i) => tube(k, [tail[i], p], .5 - i * .15, c, d - front * (.7 + i * .1)));
  poly(k, [[1.05, -2.26, .22], [1.6, -1.94, .22], [1.05, -1.76, .22]], shade(c, -.25), d - front * 1.1);
  tube(k, [[0, -.7, 1.05], [0, .5, 1.25]], 1.15, c, d);
  const neck = d + front * .8;
  tube(k, [[0, .6, 1.4], [0, 1.1, 2]], .6, c, neck);
  tube(k, [[0, 1.1, 2], [0, 1.15, 2.6]], .46, c, neck + .01);
  tube(k, [[0, .72, 1.15], [0, 1.2, 1.85], [0, 1.35, 2.35]], .22, belly, neck + .012 * front);
  for (const [y, z] of [[-.5, 1.65], [-.05, 1.72], [.4, 1.82]]) poly(k, [[0, y - .17, z - .08], [0, y - .1, z + .3], [0, y + .19, z - .02]], 'gold', neck - .02 * front);
  for (const a of [-.2, .2]) tube(k, [[a, 1.05, 2.8], [a * 1.8, .72, 3.25]], .11, 'bone', neck + .02 + .1 * facing(k, a, -.5));
  tube(k, [[0, 1.08, 2.7], [0, 1.4, 2.68]], .54, c, neck + .03);
  tube(k, [[0, 1.4, 2.66], [0, 1.9, 2.5]], .36, c, neck + .04);
  tube(k, [[0, 1.35, 2.46], [0, 1.78, 2.22]], .18, shade(c, -.15), neck + .035);
  for (const a of [-1, 1]) if (facing(k, a, 1) > 0) art(k, a * .24, 1.38, 2.78, '<circle r="2" fill="#ffd66b"/><circle r=".9" fill="#33363b"/>', neck + .2);

}

// ---------- shared by outdoor things ----------
// A mound made of rings: each level is [height, size across x, size across y, shift along x].
function mound(k, x, y, levels, c, at, {n = 12, rough = 0, lid = c} = {}) {
  const uneven = Array.from({length: n}, () => 1 + (k.rnd() - .5) * rough);
  const at0 = at ?? D(k, x, y, levels.at(-1)[0] / 3);
  const rings = levels.map(([z, w, d = w, dx = 0]) => ring(n, (a, i) => [x + dx + Math.cos(a) * w * uneven[i], y + Math.sin(a) * d * uneven[i], z]));
  rings.slice(1).forEach((r, i) => hull(k, rings[i], r, Array.isArray(c) ? c[i] : c, at0 + i * .001, Array.isArray(lid) ? lid[i] : lid));
  return at0;
}
// Flat ground or water with an uneven edge.
const patch = (k, x, y, w, d, z, c, at, light = 0) => poly(k, ring(14, a => { const q = .9 + k.rnd() * .2; return [x + Math.cos(a) * w * q, y + Math.sin(a) * d * q, z]; }), c, at, light);
// Blades of grass from one root.
function tuft(k, x, y, c, s = 1) {
  const at = D(k, x, y, .1);
  for (const [dx, dh, col] of [[-.16, .24, -.15], [-.07, .38, 0], [.03, .3, .15], [.13, .36, -.05], [.2, .2, .1]]) line(k, [[x + dx * .25, y - dx * .25, 0], [x + dx * s, y - dx * s, dh * s]], shade(c, col), 1.7, at);
}
// A line around the visible sides of a square pillar.
function band2(k, x, y, z, w, d, c, at) {
  for (const [s, ax, ay, bx, by] of [['f', -1, 1, 1, 1], ['b', -1, -1, 1, -1], ['r', 1, -1, 1, 1], ['l', -1, -1, -1, 1]]) {
    if (facing(k, ...SIDES[s]) > 0) line(k, [[x + ax * w / 2, y + ay * d / 2, z], [x + bx * w / 2, y + by * d / 2, z]], c, 1, at);
  }
}

export const PROPS = {
  person: {r: .45, h: 1.9, c: 'blue', draw(k, c, {hair = hairOf(k)} = {}) {
    k.shadow(0, 0, .42); figure(k, 0, 0, 0, {coat: c, hair});
  }},
  seated: {r: .6, h: 1.5, c: 'blue', draw(k, c, {hair = hairOf(k)} = {}) {
    k.shadow(0, 0, .55);
    const front = facing(k, 0, 1), mid = D(k, 0, 0, .8);
    stool(k, 0, -.14, .54, .68, 'wood', mid - .5);
    box(k, 0, -.47, .54, .68, .09, .68, 'wood', mid - .4 * front);
    for (const a of [-.13, .13]) {
      const at = mid + .1 * front + .01 * facing(k, a, 0);
      box(k, a, .42, 0, .17, .27, .09, 'dark', at - .02);
      tube(k, [[a, .34, .56], [a, .36, .1]], .16, 'cloth', at);
      tube(k, [[a, -.1, .63], [a, .34, .62]], .18, 'cloth', at + .001 * front);
    }
    figure(k, 0, -.12, -.12, {coat: c, hair, legs: 'dark', at: mid, noArms: true, dress: false, noHead: true});
    for (const a of [-1, 1]) {
      const at = mid + .3 * facing(k, a, .15);
      tube(k, [[a * .26, -.12, 1.24], [a * .3, -.02, .92], [a * .15, .18, .76]], .13, shade(c, -.06), at);
      ball(k, a * .15, .18, .76, .075, 'skin', at + .002);
    }
    head(k, 0, -.12, 1.52, 1, hair, mid + .5);
  }},
  child: {r: .35, h: 1.25, c: 'orange', draw(k, c, {hair = hairOf(k)} = {}) {
    k.shadow(0, 0, .3);
    figure(k, 0, 0, 0, {s: .64, coat: c, legs: 'cloth', hair: null, noHead: true});
    head(k, 0, 0, 1.08, .84, hair, D(k, 0, 0, .6) + .4);
  }},
  woman: {r: .5, h: 1.85, c: 'red', draw(k, c, {hair = hairOf(k)} = {}) {
    k.shadow(0, 0, .48);
    const d = D(k, 0, 0, .9), front = facing(k, 0, 1);
    figure(k, 0, 0, 0, {coat: c, dress: true, hair: null, noHead: true});
    tube(k, [[0, -.13, 1.68], [0, -.17, 1.3]], .3, hair, d + (front > 0 ? -.01 : .45));
    head(k, 0, 0, 1.64, 1, hair, d + .4);
    band(k, 0, 0, 1.02, .22, shade(c, -.35), 1.6, d + .002);
  }},
  old: {r: .55, h: 1.7, c: 'cloth', draw(k, c) {
    k.shadow(0, 0, .45);
    const d = D(k, 0, 0, .8), front = facing(k, 0, 1);
    figure(k, 0, -.04, 0, {s: .9, coat: c, hair: null, noHead: true, hands: [[-.36, .05, .82], [.36, .5, 1]]});
    head(k, 0, .16, 1.42, .95, 'white', d + .4);
    if (front > 0) ball(k, 0, .31, 1.32, .12, 'white', d + .45, .9);
    line(k, [[.34, .48, 0], [.33, .42, 1.02], [.33, .3, 1.08]], 'dark', 2, d + .31 * facing(k, 1, .4));
  }},
  soldier: {r: .6, h: 2.25, c: 'red', draw(k, c) {
    k.shadow(0, 0, .5);
    const d = figure(k, 0, 0, 0, {coat: c, legs: 'dark', hair: null, hands: [[-.44, .08, 1.05], [.36, .14, .98]]});
    const L = d + .4 * facing(k, -1, .2), R = d + .45 * facing(k, .6, 1);
    line(k, [[-.47, .1, 0], [-.47, .1, 2.15]], 'wood', 1.8, L - .01);
    poly(k, [[-.56, .1, 2.12], [-.47, .1, 2.45], [-.38, .1, 2.12], [-.47, .1, 2.04]], 'grey', L, .25);
    const out = facing(k, 0, 1);
    disc(k, .36, .27, 1.02, .36, .08, 'y', 'gold', R);
    disc(k, .36, .27 + .05 * out, 1.02, .27, .02, 'y', c, R + .01);
    ball(k, .36, .27 + .08 * out, 1.02, .09, 'gold', R + .02);
    ball(k, 0, 0, 1.76, .23, 'grey', d + .45, .75);
    disc(k, 0, 0, 1.7, .25, .07, 'z', 'grey', d + .44);
  }},
  knight: {r: .65, h: 2.15, c: 'grey', draw(k, c) {
    k.shadow(0, 0, .55);
    const d = figure(k, 0, 0, 0, {coat: c, legs: c, hair: null, noHead: true, wide: 1.1, hands: [[-.3, .3, 1.02], [.42, .14, 1]]});
    cyl(k, 0, 0, 1.52, .19, .3, c, d + .4);
    ball(k, 0, 0, 1.82, .19, c, d + .41, .75);
    tube(k, [[0, .02, 1.96], [0, -.18, 2.1], [0, -.38, 1.94]], .13, 'red', d + .42 - .05 * facing(k, 0, 1));
    pane(k, 'f', 0, .21, 1.65, .3, .07, 'black', d + .5);
    const L = d + .45 * facing(k, -.6, 1), R = d + .45 * facing(k, .9, .4);
    line(k, [[-.3, .36, .06], [-.3, .33, 1]], shade('white', -.05), 3, L);
    line(k, [[-.48, .33, 1.03], [-.12, .33, 1.03]], 'gold', 2.6, L + .01);
    const q = y => [[.28, y, 1.34], [.68, y, 1.34], [.68, y, 1], [.48, y, .68], [.28, y, 1]];
    hull(k, q(.17), q(.25), 'red', R);
    pane(k, 'f', .48, .26, .95, .08, .34, 'white', R + .01);
    pane(k, 'f', .48, .27, 1.13, .28, .08, 'white', R + .02);
  }},
  king: {r: .65, h: 2.15, c: 'red', draw(k, c) {
    k.shadow(0, 0, .6);
    const d = D(k, 0, 0, .9), front = facing(k, 0, 1);
    hull(k, rect(0, -.3, 0, 1, .34), rect(0, -.12, 1.46, .5, .14), c, d - .35 * front);
    figure(k, 0, 0, 0, {coat: 'purple', robe: true, hair: null, noHead: true, at: d});
    for (const a of [-.2, .2]) line(k, [[a, .22, 1.38], [a * 1.7, .4, .06]], c, 3, d + (front > 0 ? .05 : -.05));
    ball(k, 0, 0, 1.4, .25, 'white', d + .01, .5);
    head(k, 0, 0, 1.64, 1, 'dark', d + .4);
    if (front > 0) ball(k, 0, .14, 1.53, .1, 'white', d + .45, 1.2);
    cyl(k, 0, -.02, 1.82, .16, .14, 'gold', d + .5);
    for (const [x, y] of [[-.13, -.02], [0, .11], [.13, -.02], [0, -.15]]) poly(k, [[x - .055, y, 1.94], [x + .055, y, 1.94], [x, y, 2.14]], 'gold', d + .51 + .01 * facing(k, x, y + .02), .1);
  }},
  robed: {r: .55, h: 1.9, c: 'wood', draw(k, c) {
    k.shadow(0, 0, .5);
    const d = D(k, 0, 0, .9), front = facing(k, 0, 1);
    figure(k, 0, 0, 0, {coat: c, robe: true, noHead: true, noArms: true, at: d});
    for (const a of [-1, 1]) {
      const at = d + .3 * facing(k, a, .3);
      tube(k, [[a * .24, 0, 1.34], [a * .33, .16, .98]], .2, shade(c, -.1), at);
      ball(k, a * .33, .2, .9, .075, 'skin', at + .002);
    }
    tube(k, [[0, -.04, 1.64], [0, -.13, 1.9]], .22, c, d + .39);
    ball(k, 0, -.01, 1.64, .28, c, d + .4, 1.05);
    if (front > 0) {
      ball(k, 0, .14, 1.62, .19, shade(c, -.6), d + .41, 1.1);
      ball(k, 0, .16, 1.58, .12, 'skin', d + .42, 1.05);
    }
    band(k, 0, 0, .9, .27, 'bone', 1.8, d + .01);
  }},
  rider: {r: 1.25, h: 2.9, c: 'red', draw(k, c) {
    k.shadow(0, 0, 1);
    horse(k, 'wood', -.1);
    const mid = D(k, 0, -.1, 1.05), front = facing(k, 0, 1);
    box(k, 0, -.12, 1.28, .5, .56, .14, 'dark', mid + .1);
    for (const a of [-1, 1]) {
      const at = facing(k, a, 0) > 0 ? mid + .3 : mid - .5;
      tube(k, [[a * .14, -.12, 1.46], [a * .4, .14, 1.22], [a * .4, .08, .76]], .17, 'dark', at);
    }
    figure(k, 0, -.14, .7, {s: .92, coat: c, legs: 'dark', hair: 'dark', at: mid + .45, robe: false, noArms: true, noHead: true});
    for (const a of [-1, 1]) tube(k, [[a * .24, -.14, 1.95], [a * .28, .06, 1.65], [a * .1, .3, 1.6]], .13, shade(c, -.06), mid + .45 + .3 * facing(k, a, .15) + .1 * front);
    head(k, 0, -.14, 2.24, .95, 'dark', mid + 1);
  }},
  crowd: {r: 1.5, h: 1.6, c: 'cloth', draw(k, c) {
    const spots = [[-.75, -.6], [.15, -.75], [.9, -.35], [-.2, -.05], [-.95, .35], [.55, .45], [-.1, .8]];
    const coats = [c, shade(c, -.25), 'brick', shade(c, .25), 'green', c, 'wood'];
    spots.forEach(([x, y], i) => {
      const s = .74 + k.rnd() * .14, d = D(k, x, y, .7);
      k.shadow(x, y, .32);
      cyl(k, x, y, 0, .24 * s, .6 * s, 'dark', d - .02);
      cyl(k, x, y, .55 * s, .33 * s, .78 * s, coats[i], d, .22 * s);
      ball(k, x, y, 1.33 * s, .23 * s, coats[i], d + .001, .6);
      head(k, x, y, 1.62 * s, s * 1.08, hairOf(k), d + .01);
    });
  }},
  body: {r: 1.15, h: .7, c: 'cloth', draw(k, c) {
    k.shadow(0, 0, 1.1, .1);
    const at = D(k, 0, 0, .2), end = facing(k, 1, 0);
    taper(k, 0, 0, 0, 2.15, .95, .1, 2, .8, shade(c, -.16), -9);
    tube(k, [[-.7, 0, .18], [-.2, 0, .18]], .38, c, at - .5 * end);
    tube(k, [[-.2, 0, .2], [.4, 0, .22]], .56, c, at);
    ball(k, -.86, 0, .26, .19, c, at - .6 * end);
    ball(k, .76, 0, .3, .27, c, at + .6 * end);
    line(k, [[-.75, .06, .38], [-.3, .03, .36], [.1, .08, .52], [.4, .06, .54]], shade(c, .3), 1.4, at + 1);
  }},

  horse: {r: 1.3, h: 2.5, c: 'wood', draw(k, c) { k.shadow(0, 0, 1); horse(k, c); }},
  dog: {r: .75, h: 1.1, c: 'wood', draw(k, c) { k.shadow(0, 0, .55); dog(k, c); }},
  cat: {r: .55, h: 1.35, c: 'orange', draw(k, c) { k.shadow(0, 0, .45); cat(k, c); }},
  lion: {r: 1.15, h: 1.75, c: 'gold', draw(k, c) { k.shadow(0, 0, .8); lion(k, c); }},
  wolf: {r: 1.15, h: 1.55, c: 'grey', draw(k, c) { k.shadow(0, 0, .75); wolf(k, c); }},
  cow: {r: 1.3, h: 1.75, c: 'white', draw(k, c) { k.shadow(0, 0, 1); cow(k, c); }},

  bird: {r: .8, h: 2.2, c: 'white', air: true, draw(k, c) {
    k.shadow(0, 0, .45, .1);
    const z = 1.2, d = D(k, 0, 0, z);
    for (const a of [-1, 1]) {
      const at = d + .4 * facing(k, a, -.1);
      poly(k, [[a * .08, .22, z], [a * .65, .1, z + .6], [a * 1.15, -.28, z + .5], [a * .75, -.2, z + .3], [a * .5, -.3, z + .16], [a * .08, -.2, z]], c, at, a < 0 ? .1 : -.1);
      poly(k, [[a * .82, -.02, z + .56], [a * 1.15, -.28, z + .5], [a * .8, -.21, z + .33]], 'dark', at + .001);
    }
    poly(k, [[-.24, -.75, z + .05], [.24, -.75, z + .05], [.06, -.3, z], [-.06, -.3, z]], shade(c, -.2), d - .5 * facing(k, 0, 1));
    tube(k, [[0, -.32, z], [0, .2, z]], .3, c, d);
    const at = d + .5 * facing(k, 0, 1);
    ball(k, 0, .36, z + .12, .16, c, at);
    tube(k, [[0, .5, z + .12], [0, .68, z + .08]], .08, 'orange', at + .01 * facing(k, 0, 1));
    if (facing(k, 0, 1) > 0) ball(k, .08, .46, z + .17, .035, 'black', at + .02);
  }},
  fish: {r: .85, h: 1.3, c: 'orange', draw(k, c) {
    disc(k, 0, 0, .03, .85, .06, 'z', 'water', -9, 24);
    line(k, ring(20, a => [Math.cos(a) * .55, Math.sin(a) * .55, .07]).concat([[.55, 0, .07]]), shade('water', .45), 1.2, -8);
    const s = facing(k, 1, 0), z = .68, side = .2 * s;
    const q = ps => ps.map(([y, h]) => [0, y, z + h]), at = D(k, 0, 0, z);
    poly(k, q([[-.46, 0], [-.86, .36], [-.74, 0], [-.86, -.32]]), shade(c, -.15), at - .2);
    poly(k, q([[-.2, .25], [.12, .52], [.3, .24]]), shade(c, -.15), at - .1);
    poly(k, q([[-.58, 0], [-.3, .2], [.1, .33], [.45, .25], [.68, .02], [.45, -.21], [.1, -.29], [-.3, -.17]]), c, at);
    poly(k, q([[-.45, -.06], [-.1, -.2], [.25, -.24], [.5, -.16], [.2, -.05]]), shade(c, .4), at + .001);
    poly(k, q([[.05, 0], [-.22, -.22], [.16, -.12]]), shade(c, -.2), at + .002);
    line(k, q([[.34, .24], [.27, .02], [.34, -.2]]), shade(c, -.3), 1.3, at + .003);
    art(k, side * .02, .47, z + .06, '<circle r="1.3" fill="#f4efe6"/><circle r=".75" fill="#33363b"/>', at + .004);
    for (const [y, h] of [[.9, -.5], [.95, .1]]) ball(k, 0, y * .7, z + h, .045, 'water', at + .5);
  }},
  snake: {r: 1.1, h: .95, c: 'green', draw(k, c) {
    k.shadow(0, 0, 1);
    const coil = (r, z, from, to) => { for (let i = from; i < to; i++) {
      const a = i / 14 * Math.PI * 2, b = (i + 1) / 14 * Math.PI * 2, p = t => [Math.cos(t) * r, Math.sin(t) * r - .1, z];
      tube(k, [p(a), p(b)], .24, i % 3 ? c : shade(c, .2));
    } };
    coil(.68, .13, 0, 14); coil(.4, .32, 0, 14);
    tube(k, [[-.74, -.1, .12], [-1.02, .22, .08]], .17, c);
    tube(k, [[-1.02, .22, .07], [-1.06, .55, .05]], .08, c);
    const front = facing(k, 0, 1), d = D(k, 0, 0, .6) + .4;
    tube(k, [[.1, -.2, .35], [0, -.1, .7], [0, .18, .82]], .22, c, d);
    tube(k, [[0, .2, .84], [0, .44, .8]], .3, c, d + .01 * front);
    line(k, [[0, .56, .78], [0, .76, .74], [-.07, .88, .72]], 'red', 1.3, d + .02 * front);
    line(k, [[0, .76, .74], [.08, .86, .7]], 'red', 1.3, d + .021 * front);
    if (front > 0) for (const a of [-.09, .09]) ball(k, a, .42, .92, .04, 'gold', d + .03);
  }},
  dragon: {r: 2.6, h: 3.6, c: 'red', draw(k, c) {
    k.shadow(0, 0, 2.5);
    dragon(grown(k, 1.3), c);
  }},
  worm: {r: 1.7, h: 3.8, c: 'sand', draw(k, c) {
    k.shadow(0, 0, 1.6);
    const skin = shade(c, -.16), path = [[0, -.5, .2, .85], [0, -.62, .75, .82], [0, -.6, 1.3, .8], [0, -.45, 1.85, .78], [0, -.2, 2.35, .76], [0, .1, 2.75, .76]];
    path.forEach(([x, y, z, r], i) => cylRing(k, x, y, z, r, skin, i));
    const n = [0, .45, .89], o = [0, .36, 3.14];
    const at = p => 20 + p;
    const disk = (r, lift) => ring(18, a => [o[0] + Math.cos(a) * r, o[1] + Math.sin(a) * r * n[2] + n[1] * lift, o[2] - Math.sin(a) * r * n[1] + n[2] * lift]);
    poly(k, disk(.86, 0), shade(c, .05), at(0));
    poly(k, disk(.68, .02), shade('brick', -.35), at(1));
    for (const [r, h] of [[.68, .24], [.44, .14]]) {
      const out = disk(r, .03), inner = disk(r - h, .06);
      for (let i = 0; i < 18; i += 2) poly(k, [out[i], out[(i + 2) % 18], inner[i + 1]], 'bone', at(2 + r));
    }
    poly(k, disk(.16, .07), 'black', at(5));
    for (const [x, y, r] of [[-1.05, .15, .5], [.95, -.1, .42], [.15, .55, .55], [-.35, -1.05, .45], [1.15, .6, .22]]) hull(k, ring(7, a => [x + Math.cos(a) * r, y + Math.sin(a) * r, 0]), ring(7, a => [x + Math.cos(a) * r * .25, y + Math.sin(a) * r * .25, r * .8]), 'sand', 25 + D(k, x, y) * .1);
  }},
  monster: {r: 1.5, h: 2.9, c: 'dark', draw(k, c) {
    k.shadow(0, 0, 1.35);
    const d = D(k, 0, 0, 1.2), front = facing(k, 0, 1), fur = shade(c, .06);
    for (const a of [-1, 1]) {
      const near = d + .5 * facing(k, a, .1);
      tube(k, [[a * .48, 0, .8], [a * .6, .18, .2]], .62, shade(c, -.1), d - .5);
      tube(k, [[a * .82, 0, 1.75], [a * 1.22, .15, 1.15], [a * 1.14, .38, .6]], .5, fur, near);
      for (const b of [-.14, 0, .14]) line(k, [[a * 1.14 + b, .48, .52], [a * 1.14 + b, .6, .32]], 'bone', 1.8, near + .01);
    }
    ball(k, 0, 0, 1.15, .92, fur, d);
    ball(k, 0, 0, 1.75, .85, fur, d + .01);
    ball(k, 0, .22, 2.2, .52, fur, d + .02);
    for (const a of [-1, 1]) tube(k, [[a * .36, .18, 2.54], [a * .66, .18, 2.74], [a * .66, .18, 3]], .17, 'bone', d + .05 * facing(k, a, 0));
    shag(k, 0, 0, 1.2, 14, shade(c, -.05), d - .01);
    shag(k, 0, 0, 1.75, 13.5, shade(c, .02), d + .005);
    shag(k, 0, .22, 2.2, 8.5, shade(c, .08), d + .015);
    if (front > 0) for (const a of [-.2, .2]) art(k, a, .68, 2.25, '<circle r="2.6" fill="#ffd66b"/><circle r="1.1" fill="#33363b"/>', d + 2);
  }},
  giant: {r: 1.3, h: 4.3, c: 'wood', draw(k, c) {
    k.shadow(0, 0, 1.15);
    const d = figure(k, 0, 0, 0, {s: 2.25, coat: c, legs: 'cloth', hair: null, noHead: true, wide: 1.15, bare: true, hands: [[-.46, .08, .84], [.46, .2, 1]]});
    band(k, 0, 0, 1.75, .58, 'dark', 3, d + .02);
    head(k, 0, 0, 3.75, 1.65, 'brick', d + .6);
    if (facing(k, 0, 1) > 0) ball(k, 0, .2, 3.62, .23, 'brick', d + .65, .9);
    const at = d + .6 * facing(k, 1, .4);
    tube(k, [[1.08, .45, 2.2], [1.2, .6, 1.1]], .18, 'dark', at + .01);
    tube(k, [[1.16, .55, 1.4], [1.3, .75, .15]], .48, 'dark', at);
  }},

  // ---------- inside ----------
  table: {r: 1.05, h: .85, c: 'wood', draw(k, c) {
    k.shadow(0, 0, 1);
    for (const [x, y] of [[-.74, -.42], [.74, -.42], [-.74, .42], [.74, .42]]) box(k, x, y, 0, .11, .11, .7, shade(c, -.1), D(k, x, y, .35) - 1);
    box(k, 0, 0, .58, 1.58, .96, .12, shade(c, -.14), 0);
    box(k, 0, 0, .7, 1.75, 1.12, .1, c, .6);
  }},
  roundtable: {r: 1, h: .85, c: 'wood', draw(k, c) {
    k.shadow(0, 0, .9);
    cyl(k, 0, 0, 0, .45, .08, shade(c, -.15), -1);
    cyl(k, 0, 0, .06, .14, .66, shade(c, -.1), 0, .11);
    cyl(k, 0, 0, .68, .92, .12, c, 1);
  }},
  chair: {r: .55, h: 1.2, c: 'wood', draw(k, c) {
    k.shadow(0, 0, .45);
    for (const a of [-.23, .23]) for (const b of [-.23, .23]) box(k, a, b, 0, .08, .08, .44, shade(c, -.1), D(k, a, b) - 2);
    box(k, 0, 0, .42, .58, .58, .1, c, 0);
    const at = .5 * facing(k, 0, -1), p = (x, z, w, h, d) => box(k, x, -.25, z, w, .08, h, c, at + d);
    p(-.25, .52, .08, .66, -.01); p(.25, .52, .08, .66, .01); p(0, .97, .58, .21, .02); p(0, .72, .42, .1, .005);
  }},
  armchair: {r: .75, h: 1.15, c: 'red', draw(k, c) {
    k.shadow(0, 0, .72);
    for (const a of [-.4, .4]) for (const b of [-.32, .32]) box(k, a, b, 0, .1, .1, .12, 'dark', -9);
    box(k, 0, 0, .1, 1.04, .82, .28, shade(c, -.1), 0);
    const back = facing(k, 0, -1);
    taper(k, 0, -.3, .36, 1, .24, .74, .9, .18, c, .5 * back, {dy: -.04});
    box(k, 0, .08, .38, .66, .68, .17, shade(c, .12), .2);
    for (const a of [-.43, .43]) {
      const at = .2 + .6 * facing(k, a, .1);
      box(k, a, .06, .36, .22, .74, .34, c, at);
      tube(k, [[a, -.26, .72], [a, .42, .72]], .25, c, at + .01);
    }
  }},
  throne: {r: .95, h: 2.3, c: 'gold', draw(k, c) {
    k.shadow(0, 0, .95);
    box(k, 0, 0, 0, 1.5, 1.3, .16, 'stone', -9);
    box(k, 0, 0, .16, 1.15, .95, .14, 'stone', -8);
    const back = facing(k, 0, -1);
    box(k, 0, -.02, .3, .86, .7, .42, c, 0);
    box(k, 0, .04, .72, .7, .6, .13, 'red', .2);
    const at = .6 * back;
    box(k, 0, -.34, .3, .94, .16, 1.55, c, at);
    gable(k, 0, -.34, 1.85, .94, .16, .36, c, c, at + .01);
    pane(k, 'f', 0, -.255, .95, .58, .82, 'red', at + .02, {arch: true});
    ball(k, 0, -.34, 2.24, .11, c, at + .03);
    for (const a of [-.48, .48]) {
      ball(k, a, -.34, 1.94, .11, c, at + .04 * facing(k, a, 0));
      const arm = .2 + .6 * facing(k, a, .1);
      box(k, a, .06, .3, .15, .72, .68, c, arm);
      ball(k, a, .42, 1.03, .11, c, arm + .01);
    }
  }},
  bench: {r: 1, h: 1, c: 'wood', draw(k, c) {
    k.shadow(0, 0, .95);
    for (const a of [-.7, .7]) for (const b of [-.2, .2]) box(k, a, b, 0, .11, .11, .45, shade(c, -.25), D(k, a, b) - 2);
    box(k, 0, 0, .45, 1.75, .56, .11, c, 0);
    const at = .5 * facing(k, 0, -1);
    for (const a of [-.7, .7]) box(k, a, -.25, .5, .09, .09, .55, shade(c, -.2), at + .01 * facing(k, a, 0));
    for (const z of [.68, .92]) box(k, 0, -.25, z, 1.75, .07, .16, c, at + .05 + z * .01);
  }},
  bed: {r: 1.3, h: 1.1, c: 'red', draw(k, c) {
    k.shadow(0, 0, 1.25);
    box(k, 0, 0, .1, 1.3, 2.1, .25, 'wood', 0);
    box(k, 0, 0, .35, 1.22, 2.02, .22, 'white', .01);
    box(k, 0, .33, .42, 1.3, 1.4, .2, c, .02);
    box(k, 0, -.4, .55, 1.3, .18, .09, shade('white', -.03), .03);
    hull(k, rect(0, -.76, .57, .84, .42), rect(0, -.76, .72, .68, .28), 'white', .04);
    for (const [y, h] of [[-1.08, 1.05], [1.08, .62]]) {
      const at = .8 * facing(k, 0, y);
      box(k, 0, y, 0, 1.4, .12, h, 'wood', at);
      for (const a of [-.68, .68]) { box(k, a, y, 0, .14, .16, h + .06, 'wood', at + .01 * facing(k, a, 0)); ball(k, a, y, h + .12, .09, 'wood', at + .02 * facing(k, a, 0)); }
    }
  }},
  desk: {r: 1, h: 1.35, c: 'wood', draw(k, c) {
    k.shadow(0, 0, .95);
    for (const a of [-.55, .55]) {
      box(k, a, 0, 0, .46, .8, .7, c, .3 * facing(k, a, 0));
      for (const z of [.42, .16]) { pane(k, 'f', a, .4, z, .36, .2, shade(c, -.2), .31 * facing(k, a, 0) + .05); pane(k, 'f', a, .41, z + .08, .12, .045, 'gold', .31 * facing(k, a, 0) + .06); }
    }
    box(k, 0, 0, .7, 1.75, .95, .1, shade(c, .08), 1);
    const paper = (x, y, dx, dy, at) => {
      poly(k, [[x - dx, y - dy, .81], [x + dy, y - dx, .81], [x + dx, y + dy, .81], [x - dy, y + dx, .81]], 'white', at, .1);
      line(k, [[x - dx * .45, y - dy * .45, .815], [x + dx * .45, y + dy * .45, .815]], 'grey', .8, at + .001);
    };
    paper(-.25, .05, .26, .12, 1.01); paper(.14, .14, .2, -.14, 1.02); paper(.02, -.2, .22, .04, 1.015);
    cyl(k, .6, -.2, .8, .09, .13, 'black', 1.1);
    line(k, [[.6, -.2, .9], [.76, -.3, 1.3]], 'white', 2, 1.2);
    cyl(k, -.62, -.22, .8, .055, .24, 'bone', 1.1);
    flame(k, -.62, -.22, 1.06, .45, 1.2);
  }},
  shelf: {r: .9, h: 2.1, c: 'wood', draw(k, c) {
    k.shadow(0, 0, .85);
    const front = facing(k, 0, 1), spine = ['red', 'blue', 'green', 'gold', 'purple', 'bone', 'brick', 'cloth'];
    box(k, 0, front > 0 ? -.2 : 0, 0, 1.5, front > 0 ? .1 : .5, 2, shade(c, -.25), 0);
    for (const a of [-.79, .79]) box(k, a, 0, 0, .1, .52, 2.02, c, .5 * facing(k, a, 0));
    box(k, 0, 0, 2, 1.72, .58, .1, shade(c, .08), 1.5);
    for (let row = 0; row < 4; row++) {
      const z = .08 + row * .48;
      if (front < 0) continue;
      box(k, 0, 0, z - .08, 1.5, .5, .08, c, .1 + row * .01);
      for (let x = -.72; x < .66;) {
        const w = .1 + k.rnd() * .09, h = .27 + k.rnd() * .12;
        pane(k, 'f', x + w / 2, .14, z, w * .88, h, spine[k.rnd() * spine.length | 0], .2 + row * .01);
        x += w;
      }
    }
    if (front < 0) for (const z of [.55, 1.35]) pane(k, 'b', 0, -.25, z, 1.3, .08, shade(c, -.25), 1);
  }},
  wardrobe: {r: .85, h: 2.2, c: 'wood', draw(k, c) {
    k.shadow(0, 0, .85);
    for (const a of [-.55, .55]) for (const b of [-.22, .22]) ball(k, a, b, .08, .1, 'dark', -9);
    box(k, 0, 0, .12, 1.3, .65, 1.85, c, 0);
    box(k, 0, 0, 1.97, 1.45, .76, .1, shade(c, .1), 2);
    for (const a of [-.31, .31]) {
      pane(k, 'f', a, .33, .55, .5, 1.28, shade(c, -.16), .1, {arch: true});
      pane(k, 'f', a, .335, .61, .38, 1.15, shade(c, .04), .11, {arch: true});
      pane(k, 'f', a * .24, .34, 1.08, .07, .17, 'gold', .12);
    }
    pane(k, 'f', 0, .33, .2, 1.14, .26, shade(c, -.16), .1);
    pane(k, 'f', 0, .34, .3, .22, .06, 'gold', .12);
    pane(k, 'b', 0, -.33, .3, 1.05, 1.5, shade(c, -.14), .1);
    for (const a of [-1, 1]) pane(k, a > 0 ? 'r' : 'l', a * .65, 0, .35, .42, 1.45, shade(c, a > 0 ? -.34 : 0), .1);
  }},
  chest: {r: .7, h: .85, c: 'wood', draw(k, c) {
    k.shadow(0, 0, .65);
    box(k, 0, 0, 0, 1.1, .68, .45, c, 0);
    const lid = (x, w, col, g, at) => {
      const arc = s => Array.from({length: 7}, (_, i) => [x + s * w / 2, Math.cos(i / 6 * Math.PI) * (.34 + g), .45 + Math.sin(i / 6 * Math.PI) * (.3 + g)]);
      hull(k, arc(-1), arc(1), col, at);
    };
    lid(0, 1.1, c, 0, 1);
    for (const a of [-.34, .34]) {
      const at = 1.1 + .1 * facing(k, a, 0);
      lid(a, .11, 'iron', .015, at);
      for (const s of ['f', 'b']) pane(k, s, a, s === 'f' ? .35 : -.35, 0, .11, .46, 'iron', at + .01);
    }
    pane(k, 'f', 0, .36, .3, .18, .22, 'gold', 1.5);
    pane(k, 'f', 0, .37, .35, .045, .09, 'dark', 1.51);
  }},
  barrel: {r: .55, h: 1.15, c: 'wood', draw(k, c) {
    k.shadow(0, 0, .55);
    cyl(k, 0, 0, 0, .39, .54, c, 0, .49);
    cyl(k, 0, 0, .54, .49, .54, c, 1, .39);
    for (const [z, r] of [[.1, .41], [.36, .465], [.74, .465], [1, .41]]) band(k, 0, 0, z, r, 'iron', 1.2, 2);
    for (const x of [-.55, 0, .55]) art(k, 0, 0, 0, `<path d="M${x * 7} ${x ? 2.6 : 3.4}Q${x * 11.5} -4 ${x * 7} ${x ? -11 : -10.4}" fill="none" stroke="${shade(c, -.3)}" stroke-width=".7"/>`, 1.5);
    cyl(k, 0, 0, 1.08, .3, .02, shade(c, -.12), 3);
  }},
  crate: {r: .6, h: .95, c: 'wood', draw(k, c) {
    k.shadow(0, 0, .6);
    box(k, 0, 0, 0, .82, .82, .82, c, 0);
    const dark = shade(c, -.3);
    for (const s of ['f', 'r', 'b', 'l']) {
      const [nx, ny] = SIDES[s];
      if (facing(k, nx, ny) < 0) continue;
      const p = (u, z) => [nx * .415 - ny * u, ny * .415 + nx * u, z];
      line(k, [p(-.33, .08), p(.33, .08), p(.33, .74), p(-.33, .74), p(-.33, .08)], dark, 1.8, 2);
      line(k, [p(-.33, .08), p(.33, .74)], dark, 2.2, 2.01);
    }
    line(k, [[-.41, -.14, .82], [.41, -.14, .82]], dark, 1, 3);
    line(k, [[-.41, .14, .82], [.41, .14, .82]], dark, 1, 3);
  }},
  lamp: {r: .5, h: 2.05, c: 'gold', draw(k, c) {
    k.shadow(0, 0, .4);
    cyl(k, 0, 0, 0, .28, .07, 'dark', -1);
    cyl(k, 0, 0, .07, .045, 1.4, 'dark', 0);
    k.glow(0, 0, 1.72, .72, 'gold', .18);
    cyl(k, 0, 0, 1.45, .17, .07, 'iron', 1, .24);
    cyl(k, 0, 0, 1.52, .2, .34, c === 'gold' ? '#ffd66b' : shade(c, .45), 4, .27);
    for (const a of [-.22, 0, .22]) art(k, 0, 0, 1.52, `<path d="M${a * 13} ${a ? 1.4 : 2.1}L${a * 18} ${a ? -3.4 : -2.6}" stroke="${shade('dark', 0)}" stroke-width="1"/>`, 5);
    cyl(k, 0, 0, 1.86, .34, .17, c, 6, .08);
    ball(k, 0, 0, 2.06, .06, 'dark', 7);
  }},
  candle: {r: .4, h: 1.5, c: 'bone', draw(k, c) {
    k.shadow(0, 0, .32);
    cyl(k, 0, 0, 0, .25, .07, 'gold', -1, .19);
    cyl(k, 0, 0, .07, .05, .68, 'gold', 0);
    ball(k, 0, 0, .42, .09, 'gold', 1);
    cyl(k, 0, 0, .73, .09, .09, 'gold', 2, .22);
    cyl(k, 0, 0, .84, .09, .42, c, 3);
    k.glow(0, 0, 1.42, .42, 'gold', .2);
    flame(k, 0, 0, 1.31, .7, 6);
  }},
  fireplace: {r: 1.15, h: 2, c: 'brick', draw(k, c) {
    k.shadow(0, 0, 1.05);
    box(k, 0, 0, 0, 1.9, .8, .12, 'stone', -9);
    box(k, 0, -.14, .12, 1.65, .46, 1.05, c, 0);
    taper(k, 0, -.14, 1.3, 1.25, .46, .7, .9, .36, shade(c, -.05), 1);
    box(k, 0, -.08, 1.15, 1.9, .64, .15, 'stone', 1.5);
    pane(k, 'f', 0, .095, .14, 1.05, .9, 'black', 2, {arch: true});
    if (facing(k, 0, 1) > 0) {
      k.glow(0, .14, .42, .5, 'orange', .2);
      for (const [a, z] of [[-.3, .2], [.28, .22]]) tube(k, [[a, .16, .19], [-a * .3, .22, z + .04]], .11, 'wood', 2.6);
      flame(k, -.2, .16, .24, .6, 3); flame(k, .18, .16, .24, .7, 3); flame(k, 0, .2, .22, .95, 3.1);
      for (const [x, z] of [[-.65, .4], [.6, .62], [-.6, .86], [.66, .22]]) pane(k, 'f', x, .095, z, .28, .12, shade(c, -.18), 2);
    }
    for (const a of [-.6, .55]) cyl(k, a, -.05, 1.3, .06, a < 0 ? .26 : .18, a < 0 ? 'bone' : 'blue', 4);
  }},
  stove: {r: .75, h: 1.9, c: 'black', draw(k, c) {
    k.shadow(0, 0, .65);
    for (const a of [-.35, .35]) for (const b of [-.22, .22]) box(k, a, b, 0, .1, .1, .2, 'dark', -9);
    box(k, 0, 0, .18, .95, .68, .66, c, 0);
    box(k, 0, 0, .84, 1.05, .78, .09, shade(c, .12), 1);
    cyl(k, -.22, -.18, .93, .11, .95, 'iron', 2.2);
    cyl(k, -.22, -.18, 1.84, .15, .08, 'iron', 2.3);
    cyl(k, .2, .06, .93, .21, .23, 'grey', 2.5, .18);
    cyl(k, .2, .06, 1.16, .19, .05, 'iron', 2.6, .1);
    line(k, [[.34, .14, 1.06], [.5, .22, 1.22]], 'grey', 2.4, 2.7);
    pane(k, 'f', -.14, .345, .32, .44, .36, 'iron', .1);
    pane(k, 'f', -.14, .35, .37, .32, .24, 'orange', .11);
    for (const u of [-.21, -.07]) pane(k, 'f', u, .355, .37, .035, .24, 'black', .12);
    pane(k, 'f', .27, .35, .56, .2, .07, 'gold', .12);
  }},
  mirror: {r: .6, h: 1.95, c: 'gold', draw(k, c) {
    k.shadow(0, 0, .5);
    for (const a of [-.48, .48]) {
      const at = .3 * facing(k, a, 0);
      box(k, a, 0, 0, .1, .6, .09, shade(c, -.2), at - .5);
      cyl(k, a, 0, .07, .045, 1.15, shade(c, -.15), at);
    }
    const oval = (r, y) => ring(20, a => [Math.cos(a) * .42 * r, y, 1.18 + Math.sin(a) * .74 * r]);
    const front = facing(k, 0, 1);
    hull(k, oval(1, -.05), oval(1, .05), c, .1);
    poly(k, oval(.82, .06 * front), front > 0 ? '#bcdde8' : shade(c, -.3), .5);
    if (front > 0) for (const [a, b] of [[-.22, .16], [-.08, .06]]) line(k, [[a, .07, 1.25], [a + .24, .07, 1.25 + b + .24]], 'white', 1.8, .6);
    for (const a of [-.46, .46]) ball(k, a, 0, 1.24, .07, c, .3 * facing(k, a, 0) + .1);
  }},
  rug: {r: 1.35, h: .1, c: 'red', draw(k, c) {
    const q = (w, d, z, col, at) => poly(k, rect(0, 0, z, w, d), col, at);
    for (const y of [-.72, -.48, -.24, 0, .24, .48, .72]) for (const a of [-1, 1]) line(k, [[a * 1.08, y, .01], [a * 1.24, y, .01]], 'bone', 1.4, -9);
    q(2.2, 1.6, .01, c, -8); q(1.92, 1.32, .02, 'gold', -7); q(1.72, 1.12, .03, shade(c, -.15), -6);
    poly(k, [[-.72, 0, .04], [0, -.46, .04], [.72, 0, .04], [0, .46, .04]], 'bone', -5);
    poly(k, [[-.4, 0, .05], [0, -.25, .05], [.4, 0, .05], [0, .25, .05]], c, -4);
    poly(k, [[-.14, 0, .06], [0, -.09, .06], [.14, 0, .06], [0, .09, .06]], 'gold', -3);
  }},
  piano: {r: 1.25, h: 1.5, c: 'black', draw(k, c) {
    k.shadow(0, 0, 1.15);
    const out = [[-.75, .55], [.75, .55], [.75, -.2], [.55, -.5], [.25, -.6], [0, -.95], [-.35, -1.1], [-.75, -1]], at = z => out.map(([x, y]) => [x, y, z]);
    for (const [x, y] of [[-.62, .42], [.62, .42], [-.4, -.85]]) box(k, x, y, 0, .13, .13, .7, c, D(k, x, y) - 3);
    hull(k, at(.68), at(.98), c, 0, shade(c, .08));
    box(k, 0, .68, .72, 1.5, .28, .1, c, .6 * facing(k, 0, 1));
    const K = .6 * facing(k, 0, 1) + .1;
    poly(k, rect(0, .7, .83, 1.34, .2), 'white', K, .1);
    for (let x = -.55; x < .6; x += .17) line(k, [[x, .6, .84], [x, .7, .84]], 'black', 1.4, K + .01);
    const s = facing(k, 1, 0);
    poly(k, [[-.75, .25, 1], [-.75, -1, 1], [.3, -.85, 1.55], [.45, .25, 1.55]], c, 1.5, .16);
    line(k, [[.5, -.05, .98], [.4, -.1, 1.5]], 'gold', 1.4, 1.5 + s);
    poly(k, [[-.35, .38, 1], [.35, .38, 1], [.35, .3, 1.25], [-.35, .3, 1.25]], 'bone', 2, .05);
  }},
  clock: {r: .55, h: 2.4, c: 'wood', draw(k, c) {
    k.shadow(0, 0, .5);
    box(k, 0, 0, 0, .68, .46, .35, shade(c, -.1), 0);
    box(k, 0, 0, .35, .52, .36, 1.15, c, 1);
    box(k, 0, 0, 1.5, .72, .48, .62, c, 2);
    gable(k, 0, 0, 2.12, .84, .56, .28, shade(c, -.25), c, 3);
    ball(k, 0, 0, 2.46, .08, 'gold', 4);
    if (facing(k, 0, 1) > 0) {
      const face = (r, y) => ring(16, a => [Math.cos(a) * r, y, 1.82 + Math.sin(a) * r]);
      poly(k, face(.27, .25), 'gold', 5);
      poly(k, face(.22, .255), 'white', 5.1, .1);
      line(k, [[0, .26, 1.97], [0, .26, 1.82], [.12, .26, 1.78]], 'black', 1.3, 5.2);
      pane(k, 'f', 0, .185, .55, .28, .8, 'dark', 5, {arch: true});
      line(k, [[0, .19, 1.3], [.05, .19, .82]], 'gold', 1.1, 5.1);
      ball(k, .05, .2, .78, .09, 'gold', 5.2);
    }
  }},
  door: {r: .75, h: 2.4, c: 'wood', draw(k, c) {
    k.shadow(0, 0, .65);
    box(k, 0, .04, 0, 1.4, .5, .07, 'stone', -9);
    box(k, 0, 0, .05, 1.02, .12, 2.05, c, 0);
    for (const a of [-.61, .61]) box(k, a, 0, .05, .2, .28, 2.1, 'stone', .4 * facing(k, a, 0));
    box(k, 0, 0, 2.15, 1.55, .34, .2, shade('stone', .05), 2);
    for (const s of ['f', 'b']) {
      const y = s === 'f' ? .065 : -.065;
      for (const z of [.25, 1.15]) for (const u of [-.22, .22]) pane(k, s, u, y, z, .32, z < 1 ? .72 : .8, shade(c, -.16), .1);
      pane(k, s, s === 'f' ? .33 : -.33, y, 1.02, .11, .11, 'gold', .2);
    }
  }},
  stairs: {r: 1.35, h: 1.6, c: 'stone', draw(k, c) {
    k.shadow(0, 0, 1.2);
    for (let i = 0; i < 6; i++) box(k, 0, .75 - i * .3, 0, 1.3, .3, .24 * (i + 1), c, D(k, 0, .75 - i * .3));
  }},
  cage: {r: .85, h: 2, c: 'iron', draw(k, c) {
    k.shadow(0, 0, .9);
    box(k, 0, 0, 0, 1.4, 1.4, .14, c, -9);
    const bar = (x, y) => line(k, [[x, y, .14], [x, y, 1.65]], c, 1.6, D(k, x, y, .9));
    for (const u of [-.63, -.315, 0, .315, .63]) { bar(u, -.63); bar(u, .63); }
    for (const u of [-.315, 0, .315]) { bar(-.63, u); bar(.63, u); }
    box(k, 0, 0, 1.65, 1.4, 1.4, .13, c, 9);
    line(k, ring(8, a => [Math.cos(a) * .13, 0, 1.92 + Math.sin(a) * .13]).concat([[.13, 0, 1.92]]), c, 2, 12);
  }},
  bath: {r: 1.15, h: 1.1, c: 'white', draw(k, c) {
    k.shadow(0, 0, 1.05);
    const oval = (w, d, z) => ring(20, a => [Math.cos(a) * w, Math.sin(a) * d, z]);
    for (const a of [-.62, .62]) for (const b of [-.28, .28]) ball(k, a, b, .12, .13, 'gold', -9 + .1 * facing(k, a, b));
    hull(k, oval(.76, .4, .14), oval(.98, .54, .75), c, 0);
    poly(k, oval(1.04, .6, .77), shade(c, .2), 1);
    poly(k, oval(.9, .46, .78), 'water', 2, .1);
    for (const [x, y, r] of [[-.35, .05, .15], [-.15, -.1, .12], [-.1, .16, .1], [.45, .02, .08]]) ball(k, x, y, .84, r, 'white', 3 + D(k, x, y) * .1);
    const tap = .5 * facing(k, 1, 0);
    line(k, [[.98, 0, .7], [.98, 0, 1.05], [.76, 0, 1.08]], 'gold', 2.6, 3 + tap);
  }},
  statue: {r: .75, h: 2.9, c: 'stone', draw(k, c) {
    k.shadow(0, 0, .75);
    box(k, 0, 0, 0, 1.1, 1.1, .16, shade(c, -.1), -9);
    box(k, 0, 0, .16, .82, .82, .68, shade(c, -.05), -8);
    box(k, 0, 0, .84, 1, 1, .13, c, -7);
    const s = shade(c, .08), z = .95, at = D(k, 0, 0, 1.9), front = facing(k, 0, 1);
    cyl(k, 0, 0, z, .34, 1.1, s, at, .17);
    ball(k, 0, 0, z + 1.16, .23, s, at + .01, .65);
    const R = at + .3 * facing(k, 1, .1), L = at + .3 * facing(k, -1, .1);
    tube(k, [[.22, 0, z + 1.18], [.46, .06, z + 1.38], [.46, .1, z + 1.7]], .13, s, R);
    line(k, [[.46, .11, z + 1.5], [.46, .11, z + 2.1]], s, 2.2, R + .01);
    tube(k, [[-.22, 0, z + 1.18], [-.34, .14, z + .85], [-.14, .3, z + .84]], .13, s, L);
    ball(k, 0, 0, z + 1.45, .19, s, at + .4);
    band(k, 0, 0, z + .7, .23, shade(c, -.25), 1.4, at + .005);
  }},
  altar: {r: 1.1, h: 1.6, c: 'stone', draw(k, c) {
    k.shadow(0, 0, 1.05);
    box(k, 0, 0, 0, 2, 1.2, .14, shade(c, -.08), -9);
    box(k, 0, 0, .14, 1.4, .68, .7, c, 0);
    box(k, 0, 0, .84, 1.75, .9, .14, shade(c, .06), 1);
    poly(k, rect(0, 0, .99, .6, .92), 'red', 2);
    if (facing(k, 0, 1) > 0) poly(k, [[-.3, .46, .99], [.3, .46, .99], [.3, .46, .52], [0, .46, .4], [-.3, .46, .52]], 'red', 2.1, -.12);
    for (const a of [-.68, .68]) {
      const at = 3 + .2 * facing(k, a, 0);
      cyl(k, a, 0, .98, .1, .05, 'gold', at);
      cyl(k, a, 0, 1.03, .045, .34, 'bone', at + .01);
      flame(k, a, 0, 1.39, .5, at + .02);
    }
    cyl(k, 0, 0, .99, .07, .13, 'gold', 3.1);
    cyl(k, 0, 0, 1.12, .09, .14, 'gold', 3.2, .19);
  }},
  column: {r: .55, h: 3, c: 'white', draw(k, c) {
    k.shadow(0, 0, .55);
    box(k, 0, 0, 0, .9, .9, .15, shade(c, -.08), -9);
    cyl(k, 0, 0, .15, .38, .13, c, 0);
    cyl(k, 0, 0, .28, .29, 2.35, c, 1, .24);
    for (const x of [-.55, 0, .55]) art(k, 0, 0, .35, `<path d="M${x * 4.6} ${x ? 2 : 2.9}L${x * 4} ${x ? -29.5 : -28.6}" stroke="${shade(c, -.2)}" stroke-width="1"/>`, 1.5);
    cyl(k, 0, 0, 2.62, .25, .15, c, 2, .38);
    box(k, 0, 0, 2.77, .84, .84, .16, c, 3);
  }},

  // ---------- small things, shown large ----------
  book: {r: .75, h: .6, c: 'red', draw(k, c) {
    k.shadow(0, 0, .7);
    box(k, 0, 0, 0, 1.16, .86, .08, c, -3);
    for (const a of [-1, 1]) {
      const page = (z, d) => [[0, -d, z - .07], [a * .24, -d, z + .06], [a * .52, -d, z - .02], [a * .52, d, z - .02], [a * .24, d, z + .06], [0, d, z - .07]];
      hull(k, page(.1, .38).map(([x, y]) => [x, y, .08]), page(.28, .38), '#fffaf0', -2 + .1 * facing(k, a, 0));
      for (const y of [-.25, -.12, .01, .14, .26]) line(k, [[a * .09, y, .3], [a * .24, y, .35], [a * .44, y, .29]], 'grey', .7, 2);
    }
    line(k, [[0, -.38, .22], [0, .38, .22]], shade('bone', -.2), 1, 3);
    line(k, [[.02, .1, .23], [.06, .42, .12], [.06, .52, .02]], 'gold', 2, 4);
  }},
  letter: {r: .7, h: .4, c: 'white', draw(k, c) {
    k.shadow(0, 0, .65);
    box(k, 0, 0, 0, 1.15, .78, .08, c === 'white' ? '#efdfb2' : c, 0);
    const edge = shade(c === 'white' ? '#c7ae78' : c, -.15);
    line(k, [[-.575, -.39, .085], [0, .06, .085], [.575, -.39, .085]], edge, 1.3, 1);
    line(k, [[-.575, .39, .085], [-.17, -.07, .085]], edge, .9, 1.1);
    line(k, [[.575, .39, .085], [.17, -.07, .085]], edge, .9, 1.1);
    disc(k, 0, .07, .1, .13, .04, 'z', 'red', 2);
    disc(k, 0, .07, .13, .065, .01, 'z', shade('red', -.2), 3);
  }},
  sword: {r: .55, h: 1.6, c: 'grey', draw(k, c) {
    k.shadow(0, 0, .35);
    const q = ps => ps.map(([x, z]) => [x, 0, z]), blade = c === 'grey' ? '#c9d2da' : shade(c, .2);
    hull(k, ring(7, a => [Math.cos(a) * .36, Math.sin(a) * .36, 0]), ring(7, a => [Math.cos(a) * .17, Math.sin(a) * .17, .2]), 'stone', 0);
    poly(k, q([[-.105, 1.14], [-.105, .36], [0, .16], [0, 1.14]]), blade, 1, .2);
    poly(k, q([[0, 1.14], [0, .16], [.105, .36], [.105, 1.14]]), blade, 1.01, -.14);
    tube(k, [[-.3, 0, 1.15], [.3, 0, 1.15]], .11, 'gold', 2);
    tube(k, [[0, 0, 1.2], [0, 0, 1.46]], .11, 'brick', 2.1);
    ball(k, 0, 0, 1.54, .1, 'gold', 2.2);
  }},
  ring: {r: .6, h: 1.1, c: 'gold', draw(k, c) {
    k.shadow(0, 0, .45);
    cyl(k, 0, 0, 0, .34, .12, 'red', -2);
    const loop = (r, dz) => ring(24, a => [Math.cos(a) * r, 0, .5 + dz + Math.sin(a) * r]).concat([[r, 0, .5 + dz]]);
    line(k, loop(.36, 0), shade(c, -.25), 4.4, 0);
    line(k, loop(.36, .035), shade(c, .12), 2.2, .1);
    taper(k, 0, 0, .84, .16, .16, .09, .24, .24, c, 1);
    taper(k, 0, 0, .93, .24, .24, .16, .08, .08, 'water', 2);
    art(k, -.3, 0, 1.12, '<path d="M0 -3L.8 -.8L3 0L.8 .8L0 3L-.8 .8L-3 0L-.8 -.8Z" fill="#fff6c9"/>', 3);
  }},
  key: {r: .65, h: 1.25, c: 'gold', draw(k, c) {
    k.shadow(0, 0, .35);
    const loop = (r, cx, cz) => ring(14, a => [cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r]).concat([[cx + r, 0, cz]]);
    for (const [col, w, y] of [[shade(c, -.28), 4.4, 0], [shade(c, .08), 2.3, .025]]) {
      const L = ps => line(k, ps.map(([x, , z]) => [x, y, z + y]), col, w, y);
      L(loop(.31, 0, .94)); L([[0, 0, .63], [0, 0, .08]]);
      L([[0, 0, .12], [.28, 0, .12]]); L([[0, 0, .3], [.2, 0, .3]]); L([[-.12, 0, .52], [.12, 0, .52]]);
    }
  }},
  crown: {r: .65, h: 1, c: 'gold', draw(k, c) {
    k.shadow(0, 0, .6);
    cyl(k, 0, 0, 0, .58, .14, 'purple', -3);
    const at = (a, z, r = .45) => [Math.cos(a) * r, Math.sin(a) * r, z];
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2, b = (i + 1) / 24 * Math.PI * 2, mid = (a + b) / 2, near = facing(k, Math.cos(mid), Math.sin(mid));
      const top = j => [.74, .55, .44, .55][j % 4];
      poly(k, [at(a, .14), at(b, .14), at(b, top(i + 1)), at(a, top(i))], c, near > 0 ? 1 : -1, near > 0 ? (Math.cos(mid - turnOf(k) * -Math.PI / 2) > .5 ? -.18 : .08) : -.34);
    }
    for (let i = 0; i < 6; i++) {
      const [x, y] = at(i / 6 * Math.PI * 2, 0), near = facing(k, x, y);
      ball(k, x, y, .77, .07, c, 2 * near + .1);
      if (near > 0) ball(k, x * 1.04, y * 1.04, .29, .075, i % 2 ? 'blue' : 'red', 3);
    }
  }},
  cup: {r: .55, h: 1.05, c: 'gold', draw(k, c) {
    k.shadow(0, 0, .45);
    cyl(k, 0, 0, 0, .34, .09, c, 0, .24);
    cyl(k, 0, 0, .08, .075, .36, c, 1);
    ball(k, 0, 0, .27, .12, c, 2);
    cyl(k, 0, 0, .43, .14, .48, c, 3, .39);
    cyl(k, 0, 0, .91, .39, .05, shade(c, .15), 4);
    cyl(k, 0, 0, .95, .32, .01, '#7c2f3c', 5);
    band(k, 0, 0, .74, .31, shade(c, -.3), 1, 6);
  }},
  // A plain box with a lid. It must not look like a present.
  box: {r: .7, h: .75, c: 'wood', draw(k, c) {
    k.shadow(0, 0, .7);
    box(k, 0, 0, 0, .86, .86, .54, c, 0);
    box(k, 0, 0, .54, .94, .94, .15, shade(c, .12), 1);
    if (facing(k, 0, 1) > 0) pane(k, 'f', 0, .47, .5, .16, .2, 'gold', 1.5);
  }},
  egg: {r: .45, h: 1, c: 'white', draw(k, c) {
    k.shadow(0, 0, .42);
    k.flat(0, 0, 0, `<path d="M0 -14.500C5.500 -14.500 7.500 -6.500 7.500 -3C7.500 1.500 4 3.500 0 3.500S-7.500 1.500 -7.500 -3C-7.500 -6.500 -5.500 -14.500 0 -14.500Z" fill="${shade(c, -.16)}"/><path d="M-1 -13.700C3 -13.700 4.800 -6.800 4.800 -3.700C4.800 .2 2 2 -1.400 2S-6.900 .3 -6.900 -3.200C-6.900 -6.800 -4.800 -13.700 -1 -13.700Z" fill="${shade(c, .1)}"/>`);
  }},
  machine: {r: 1, h: 1.7, c: 'gold', draw(k, c) {
    k.shadow(0, 0, .95);
    box(k, 0, 0, 0, 1.5, .9, .18, 'wood', -9);
    box(k, 0, -.2, .18, 1.25, .36, .8, 'iron', -5);
    const front = facing(k, 0, 1);
    const gear = (x, z, r, col, n) => {
      const y = .08, at = (front > 0 ? 0 : -8) + x * .01;
      poly(k, ring(n * 4, (a, i) => { const q = i % 4 < 2 ? r : r * .8; return [x + Math.cos(a) * q, y, z + Math.sin(a) * q]; }), col, at, 0);
      poly(k, ring(14, a => [x + Math.cos(a) * r * .55, y + .01 * front, z + Math.sin(a) * r * .55]), col, at + .001, -.25);
      for (let i = 0; i < 3; i++) line(k, [[x + Math.cos(i) * r * .52, y + .02 * front, z + Math.sin(i) * r * .52], [x - Math.cos(i) * r * .52, y + .02 * front, z - Math.sin(i) * r * .52]], col, 1.5, at + .002);
      ball(k, x, y + .03 * front, z, r * .17, 'dark', at + .003);
    };
    gear(-.25, .72, .46, c, 10); gear(.36, .52, .3, 'brick', 8); gear(.4, 1.06, .24, c, 7);
    cyl(k, -.42, -.24, .98, .13, .42, c, 1);
    cyl(k, -.42, -.24, 1.38, .2, .09, 'brick', 1.1);
    for (const [x, t] of [[.25, .14], [.5, -.1]]) {
      line(k, [[x, -.2, .96], [x + t, -.2, 1.45]], 'dark', 2.2, 2);
      ball(k, x + t, -.2, 1.5, .09, 'red', 2.1);
    }
    for (const x of [-1, -.4, .2]) ball(k, x * .5, -.015, 1.1, .045, c, front > 0 ? .5 : -6);
  }},
  screen: {r: .9, h: 1.55, c: 'cloth', draw(k, c) {
    k.shadow(0, 0, .85);
    const front = facing(k, 0, 1);
    box(k, 0, -.08, 0, 1.3, .55, .62, c, 0);
    taper(k, 0, .08, .62, 1.42, .84, .16, 1.42, .6, shade(c, .08), 1, {dy: -.12});
    box(k, 0, -.26, .76, 1.3, .16, .8, c, 2 + front * -1.5);
    pane(k, 'f', 0, -.18, .85, 1.12, .62, '#16333d', 2.1);
    if (front > 0) {
      for (const [x, z, w, col] of [[-.24, 1.32, .5, '#7fe0c9'], [-.33, 1.22, .32, '#7fe0c9'], [-.2, 1.12, .56, '#4fb3a4']]) line(k, [[x - w / 2, -.17, z], [x + w / 2, -.17, z]], col, 1.3, 2.2);
      line(k, [[-.48, -.17, .96], [-.3, -.17, 1.02], [-.16, -.17, .93], [0, -.17, 1.04], [.14, -.17, .96]], '#ffd66b', 1, 2.2);
      art(k, .34, -.17, 1.16, '<circle r="3" fill="none" stroke="#7fe0c9" stroke-width="1"/><circle r=".9" fill="#ffd66b"/>', 2.3);
    }
    for (let i = 0; i < 10; i++) ball(k, -.5 + (i % 5) * .17, .14 + (i / 5 | 0) * .17, .78 - (i / 5 | 0) * .02, .045, ['bone', 'bone', 'gold', 'red', 'bone'][i * 3 % 5], 3 + (i / 5 | 0) * .1);
    ball(k, .45, .22, .82, .1, 'red', 4, .8);
  }},
  robot: {r: .55, h: 1.9, c: 'grey', draw(k, c) {
    k.shadow(0, 0, .5);
    const d = D(k, 0, 0, .9), dark = shade(c, -.3);
    for (const a of [-.19, .19]) {
      const at = d - .6 + .02 * facing(k, a, 0);
      box(k, a, .05, 0, .24, .38, .14, dark, at);
      cyl(k, a, 0, .14, .08, .52, c, at + .01);
    }
    box(k, 0, 0, .64, .64, .4, .14, dark, d - .3);
    box(k, 0, 0, .76, .72, .46, .66, c, d);
    pane(k, 'f', 0, .235, .92, .42, .34, shade(c, .3), d + .01);
    for (const [u, col] of [[-.11, 'red'], [0, 'gold'], [.11, 'green']]) pane(k, 'f', u, .24, 1.08, .075, .08, col, d + .02);
    for (const a of [-1, 1]) {
      const at = d + .6 * facing(k, a, .1);
      ball(k, a * .44, 0, 1.28, .12, dark, at);
      tube(k, [[a * .48, 0, 1.28], [a * .56, .08, .98], [a * .54, .2, .74]], .13, c, at + .01);
      ball(k, a * .54, .22, .7, .1, dark, at + .02);
    }
    cyl(k, 0, 0, 1.42, .1, .09, dark, d + .7);
    box(k, 0, 0, 1.49, .52, .4, .36, shade(c, .08), d + .8);
    pane(k, 'f', 0, .205, 1.58, .4, .17, 'black', d + .81);
    if (facing(k, 0, 1) > 0) for (const a of [-.09, .09]) ball(k, a, .22, 1.665, .045, 'water', d + .82);
    line(k, [[0, 0, 1.85], [0, 0, 2.03]], dark, 1.4, d + .9);
    ball(k, 0, 0, 2.06, .07, 'red', d + 1);
  }},

  // ---------- outside ----------
  tree: {r: .95, h: 3, c: 'leaf', draw(k, c) {
    k.shadow(0, 0, .9);
    const d = D(k, 0, 0, 1.5);
    cyl(k, 0, 0, 0, .19, 1.3, 'wood', d - 2, .12);
    ball(k, 0, 0, 1.9, .82, c, d);
    for (const [x, y, z, r, l] of [[-.38, .06, 1.55, .5, -.06], [.42, -.06, 1.66, .52, -.1], [.06, -.02, 2.5, .52, .08], [-.08, .36, 1.95, .46, .05]]) ball(k, x, y, z, r, shade(c, l), d + .4 * facing(k, x, y) + z * .01);
  }},
  pine: {r: .8, h: 3.2, c: 'leaf', draw(k, c) {
    k.shadow(0, 0, .75);
    cyl(k, 0, 0, 0, .14, .6, 'wood', -1);
    [[.45, .8, 1.15], [1.15, .66, 1.05], [1.8, .52, .95], [2.4, .36, .85]].forEach(([z, r, t], i) => k.cone(0, 0, z, r, t, shade(c, i * .035 - .08), {up: i}));
  }},
  palm: {r: 1.35, h: 3.3, c: 'green', draw(k, c) {
    k.shadow(0, 0, .6);
    const d = D(k, 0, 0, 1.5), trunk = [[.15, 0, 0], [-.08, 0, .7], [-.14, 0, 1.4], [-.02, 0, 2.1], [.14, 0, 2.65]];
    trunk.slice(1).forEach((p, i) => tube(k, [trunk[i], p], .27 - i * .025, 'wood', d + i * .01));
    for (const p of trunk.slice(1, 4)) band(k, p[0], 0, p[2], .11, 'dark', 1, d + .1);
    const leaves = ring(6, (a, i) => [Math.cos(a + .35), Math.sin(a + .35), i]).sort((a, b) => facing(k, a[0], a[1]) - facing(k, b[0], b[1]));
    leaves.forEach(([u, v, i]) => {
      const at = d + 1 + .5 * facing(k, u, v) + i * .001, p = (q, z, s = 0) => [.14 + u * q - v * s, v * q + u * s, z];
      const col = shade(c, i % 2 ? .1 : -.06);
      poly(k, [p(0, 2.7), p(.4, 3.05, .24), p(.95, 2.9, .22), p(1.4, 2.3), p(.95, 2.75, -.04), p(.4, 2.86, -.2)], col, at);
      line(k, [p(0, 2.7), p(.5, 2.98), p(1, 2.82), p(1.4, 2.3)], shade(col, -.25), 1, at + .0001);
    });
    for (const [x, y] of [[.02, .14], [.3, .06], [.12, -.14]]) ball(k, x, y, 2.55, .13, 'dark', d + .9 + .9 * facing(k, x - .14, y));
  }},
  bush: {r: .8, h: 1, c: 'leaf', draw(k, c) {
    k.shadow(0, 0, .8);
    for (const [x, y, z, r, l] of [[-.38, -.05, .32, .4, -.08], [.4, -.08, .34, .42, -.12], [0, -.18, .58, .48, .02], [-.12, .28, .34, .4, .08], [.24, .24, .3, .34, -.02]]) ball(k, x, y, z, r, shade(c, l));
    for (const [x, y, z] of [[-.3, .4, .5], [.2, .42, .42], [.05, .15, .92]]) ball(k, x, y, z, .055, shade(c, .35), D(k, x, y, z) + .6);
  }},
  deadtree: {r: 1.1, h: 3, c: 'dark', draw(k, c) {
    k.shadow(0, 0, .6);
    const col = c === 'dark' ? '#6e5a4b' : c, d = D(k, 0, 0, 1.4), limb = (ps, w) => tube(k, ps, w, col, d + .15 * facing(k, ps.at(-1)[0], ps.at(-1)[1]));
    cyl(k, 0, 0, 0, .25, .5, shade(col, -.1), d - 1, .16);
    tube(k, [[0, 0, .3], [.08, 0, 1.2], [-.02, 0, 1.9]], .26, col, d);
    limb([[.06, 0, 1.15], [.55, -.1, 1.7], [.95, -.1, 1.82], [1.1, -.1, 2.25]], .13);
    limb([[.04, 0, 1.55], [-.5, .1, 2.1], [-.62, .15, 2.75]], .14);
    limb([[-.02, 0, 1.9], [.2, 0, 2.45], [.12, 0, 3]], .13);
    limb([[-.5, .1, 2.1], [-.98, .1, 2.3]], .07);
    limb([[.55, -.1, 1.7], [.5, -.25, 2.3]], .07);
    limb([[.2, 0, 2.45], [.55, .1, 2.75]], .06);
    limb([[0, 0, .2], [.42, .2, .03]], .12);
    limb([[0, 0, .2], [-.4, .15, .03]], .12);
  }},
  grass: {r: .7, h: .5, c: 'green', draw(k, c) {
    for (const [x, y] of [[-.42, -.1], [0, -.38], [.4, -.12], [-.12, .16], [.26, .36], [-.38, .38]]) tuft(k, x + (k.rnd() - .5) * .15, y, c, .85 + k.rnd() * .35);
  }},
  flowers: {r: .75, h: .65, c: 'pink', draw(k, c) {
    patch(k, 0, 0, .7, .7, .01, 'green', -9, .15);
    for (const [x, y] of [[-.42, -.18], [0, -.42], [.42, -.15], [-.1, .06], [.28, .3], [-.38, .34], [.04, .48]]) {
      const h = .3 + k.rnd() * .18, at = D(k, x, y, h), col = k.rnd() > .7 ? shade(c, .45) : c;
      line(k, [[x, y, 0], [x, y, h]], shade('green', -.15), 1.4, at - .01);
      line(k, [[x, y, .02], [x + .11, y - .08, .18]], 'green', 2, at - .005);
      art(k, x, y, h, `<path d="${[0, 1, 2, 3, 4].map(i => { const a = i * 1.2566, X = Math.round(Math.sin(a) * 19) / 10, Y = Math.round(-Math.cos(a) * 15) / 10; return `M${X - 1.6} ${Y}a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0`; }).join('')}" fill="${shade(col, 0)}"/><circle r="1.2" fill="#ffd66b"/>`, at);
    }
  }},
  rock: {r: .9, h: 1.05, c: 'stone', draw(k, c) {
    k.shadow(0, 0, .9);
    mound(k, -.08, -.05, [[0, .7, .6], [.45, .68, .56], [.98, .3, .26, .08]], c, undefined, {n: 7, rough: .35});
    mound(k, .5, .36, [[0, .36, .32], [.24, .33, .3], [.45, .14, .14]], shade(c, -.08), D(k, .5, .36, .2) + .2, {n: 6, rough: .3});
    mound(k, -.56, .4, [[0, .22, .2], [.24, .09, .09]], shade(c, .05), D(k, -.56, .4, .1) + .2, {n: 6, rough: .3});
  }},
  hill: {r: 2.6, h: 1.4, c: 'green', draw(k, c) {
    k.shadow(0, 0, 2.6, .1);
    const at = mound(k, 0, 0, [[0, 2.55, 2.3], [.35, 2.3, 2.05], [.75, 1.8, 1.6], [1.08, 1.15, 1], [1.28, .45, .4]], c, undefined, {n: 18});
    for (const [x, y, z] of [[-1.3, .6, .86], [1.1, .9, .82], [.2, -.5, 1.26], [.3, 1.5, .68]]) art(k, x, y, z, `<path d="M-3 0L-2 -3M0 0L0 -4M3 0L2 -3" stroke="${shade(c, -.25)}" stroke-width="1.1" fill="none"/>`, at + 1);
  }},
  mountain: {r: 3.5, h: 5, c: 'stone', draw(k, c) {
    k.shadow(0, 0, 3.5, .12);
    const peak = (x, y, r, h, col, at) => {
      const n = 9, uneven = Array.from({length: n}, () => .84 + k.rnd() * .32);
      const level = f => ring(n, (a, i) => [x + Math.cos(a) * r * (1 - f) * uneven[i], y + Math.sin(a) * r * (1 - f) * uneven[i], h * f]);
      const line0 = level(.62).map(([a, b, z], i) => [a, b, z + (i % 2 ? .22 : -.22) * h / 5]);
      hull(k, level(0), line0, col, at);
      hull(k, line0, level(.985), 'snow', at + .001);
    };
    const side = facing(k, 1, -.4);
    peak(1.5, -.6, 1.9, 3.3, shade(c, -.1), side * 2);
    peak(-.35, .1, 2.85, 5, c, 0);
    peak(-1.7, 1.1, 1.4, 1.9, shade(c, -.05), D(k, -1.7, 1.1, .6) * 2);
  }},
  cliff: {r: 2.7, h: 2.4, c: 'stone', draw(k, c) {
    k.shadow(0, 0, 2.7, .12);
    // A wall of rock with a broken edge and grass on top, highest in the middle.
    [[-1.75, -.25, 1.15, 1.25, 1.7], [-.2, -.5, 1.35, 1.45, 2.4], [1.45, -.1, 1.2, 1.2, 1.95], [.6, .95, .6, .5, .7]].forEach(([x, y, rx, ry, h], n) => {
      const n0 = 8, out = Array.from({length: n0}, () => .84 + k.rnd() * .3), lev = (z, f) => ring(n0, (a, i) => [x + Math.cos(a) * rx * f * out[i], y + Math.sin(a) * ry * f * out[i], z]), at = D(k, x, y, 0) * 2;
      hull(k, lev(0, 1.08), lev(h, .9), shade(c, [-.04, .03, -.08, -.02][n]), at);
      poly(k, lev(h + .01, .9), n < 3 ? 'green' : shade(c, .12), at + .6);
    });
  }},
  volcano: {r: 3.3, h: 5, c: 'dark', draw(k, c) {
    k.shadow(0, 0, 3.3, .12);
    const col = c === 'dark' ? '#6f5b52' : c, rim = 3.1;
    mound(k, 0, 0, [[0, 3.2], [.8, 2.35], [1.9, 1.5], [rim, .85]], col, 0, {n: 16, rough: .1});
    poly(k, ring(14, a => [Math.cos(a) * .68, Math.sin(a) * .68, rim + .01]), '#d9532f', 1);
    poly(k, ring(12, a => [Math.cos(a) * .42, Math.sin(a) * .42, rim + .02]), '#f6a53c', 1.1);
    for (const [u, v, end] of [[.2, .98, .6], [.95, .3, 1.4], [-.9, .45, 1.8], [-.3, -.95, 1.2], [.7, -.7, 1.7]]) {
      if (facing(k, u, v) < 0) continue;
      const p = (r, z, s) => [u * r - v * s, v * r + u * s, z];
      line(k, [p(.84, rim, 0), p(1.2, 2.45, .12), p(1.53, 1.9, -.08), p(1.95, (1.9 + end) / 2, .06)], '#e8683a', 4, 2);
      line(k, [p(1.95, (1.9 + end) / 2, .06), p(2.25, end, 0)], '#e8683a', 2.4, 2);
    }
    for (const [x, z, r] of [[0, 3.55, .36], [.25, 4, .48], [-.1, 4.5, .6]]) ball(k, x, -x, z, r, '#cfc8bd', 3 + z * .1, .9);
  }},
  dune: {r: 2.4, h: 1.1, c: 'sand', draw(k, c) {
    k.shadow(0, 0, 2.3, .08);
    const crest = [[-2.4, .5, 0], [-1.3, .05, .6], [0, -.25, 1.05], [1.1, .1, .65], [2.3, .75, 0]];
    const back = [[-2.4, .5, 0], [-1.5, -1.05, 0], [0, -1.6, 0], [1.4, -1.05, 0], [2.3, .75, 0]];
    const front = [[-2.4, .5, 0], [-1, .95, 0], [.2, .95, 0], [1.2, 1.15, 0], [2.3, .75, 0]];
    const b = facing(k, 0, -1), lit = facing(k, 0, 1) > 0 ? -.14 : .04;
    for (let i = 0; i < 4; i++) {
      poly(k, [back[i], back[i + 1], crest[i + 1], crest[i]], c, b > 0 ? 1 + i * .01 : -1, turnOf(k) % 2 ? -.06 : .18);
      poly(k, [front[i], front[i + 1], crest[i + 1], crest[i]], c, b > 0 ? -1 : 1 + i * .01, lit);
    }
    line(k, crest, shade(c, .35), 1.2, 3);
    for (const y of [1.25, 1.55]) line(k, [[-1.2, y, 0], [-.4, y + .18, 0], [.5, y, 0]], shade(c, -.1), 1.2, -8);
  }},
  pond: {r: 2, h: .4, c: 'water', draw(k, c) {
    patch(k, 0, 0, 1.95, 1.65, .01, 'stone', -9);
    patch(k, 0, 0, 1.65, 1.38, .03, c, -8);
    patch(k, -.15, -.1, 1.05, .8, .04, shade(c, -.1), -7);
    for (const [x, y] of [[-.7, .45], [.75, -.3], [.4, .65]]) {
      poly(k, ring(10, a => [x + Math.cos(a * .9) * .25, y + Math.sin(a * .9) * .25, .06]).concat([[x, y, .06]]), 'green', -6 + D(k, x, y) * .01);
    }
    ball(k, -.7, .45, .13, .09, 'pink', 1);
    for (const [x, y] of [[-.3, -.5], [.35, .05]]) line(k, [[x, y, .06], [x + .35, y - .35, .06]], shade(c, .55), 1.3, -5);
    for (const [x, y] of [[-1.5, -.75], [-1.3, -1], [1.55, .55]]) tuft(k, x, y, 'green', 1.2);
  }},
  well: {r: 1, h: 2.25, c: 'stone', draw(k, c) {
    k.shadow(0, 0, 1);
    cyl(k, 0, 0, 0, .74, .72, c, 0);
    cyl(k, 0, 0, .72, .82, .14, shade(c, .08), .1);
    poly(k, ring(16, a => [Math.cos(a) * .58, Math.sin(a) * .58, .87]), '#2c4652', .2);
    for (const z of [.25, .5]) band(k, 0, 0, z, .74, shade(c, -.2), 1, .05);
    for (const a of [-.72, .72]) box(k, a, 0, .72, .13, .13, 1.05, 'wood', .3 + .8 * facing(k, a, 0));
    tube(k, [[-.72, 0, 1.55], [.72, 0, 1.55]], .09, 'dark', .4);
    line(k, [[0, 0, 1.55], [0, 0, 1.16]], 'dark', 1, .5);
    cyl(k, 0, 0, .9, .13, .27, 'wood', .6, .17);
    gable(k, 0, 0, 1.72, 1.85, 1.15, .55, 'brick', 'wood', 3);
  }},
  fountain: {r: 1.5, h: 2.1, c: 'stone', draw(k, c) {
    k.shadow(0, 0, 1.45);
    const pool = (r, z, at) => poly(k, ring(20, a => [Math.cos(a) * r, Math.sin(a) * r, z]), 'water', at);
    cyl(k, 0, 0, 0, 1.38, .42, c, 0);
    pool(1.18, .43, .1);
    cyl(k, 0, 0, .43, .2, .75, c, 1);
    cyl(k, 0, 0, 1.08, .24, .24, c, 1.1, .68);
    pool(.56, 1.33, 1.2);
    cyl(k, 0, 0, 1.33, .09, .35, c, 2);
    ball(k, 0, 0, 1.72, .14, c, 2.1);
    for (const [u, v] of [[1, .1], [-.2, 1], [-1, -.1], [.2, -1]]) {
      const at = 2 + 2 * facing(k, u, v);
      line(k, [[u * .6, v * .6, 1.34], [u * .82, v * .82, 1.24], [u * .93, v * .93, .9], [u * .97, v * .97, .45]], '#b5e0ee', 2, at);
      line(k, [[u * .06, v * .06, 1.86], [u * .22, v * .22, 2.08], [u * .38, v * .38, 1.9], [u * .44, v * .44, 1.4]], '#b5e0ee', 1.4, at + .1);
    }
  }},
  fire: {r: .85, h: 1.4, c: 'orange', draw(k, c) {
    k.shadow(0, 0, .8);
    k.glow(0, 0, .5, .95, c, .14);
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, x = Math.cos(a) * .66, y = Math.sin(a) * .66; ball(k, x, y, .09, .16, 'grey', D(k, x, y) * 2, .8); }
    for (const a of [.4, 1.7, 3, 4.3, 5.5]) tube(k, [[Math.cos(a) * .52, Math.sin(a) * .52, .1], [-Math.cos(a) * .08, -Math.sin(a) * .08, .4]], .15, 'wood', .1 * facing(k, Math.cos(a), Math.sin(a)));
    const f = (x, y, z, s, at) => art(k, x, y, z, `<path d="M0 ${-11 * s}C${2 * s} ${-6 * s} ${6 * s} ${-5 * s} ${5 * s} ${-1 * s}C${4 * s} ${3 * s} ${-4 * s} ${3 * s} ${-5 * s} ${-1 * s}C${-6 * s} ${-5 * s} ${-1 * s} ${-6 * s} 0 ${-11 * s}Z" fill="${shade(c, 0)}"/><path d="M0 ${-6 * s}C${1 * s} ${-3 * s} ${3 * s} ${-2.5 * s} ${2.5 * s} 0C${2 * s} ${1.6 * s} ${-2 * s} ${1.6 * s} ${-2.5 * s} 0C${-3 * s} ${-2.5 * s} ${-1 * s} ${-3 * s} 0 ${-6 * s}Z" fill="#ffd66b"/>`, at);
    f(-.2, .05, .3, 1.05, 1); f(.25, -.1, .3, 1.2, 1); f(0, 0, .28, 1.7, .9);
    f(.05, .18, .24, .9, 1.2);
  }},
  tent: {r: 1.4, h: 1.75, c: 'cloth', draw(k, c) {
    k.shadow(0, 0, 1.35);
    gable(k, 0, 0, 0, 1.9, 2, 1.55, c, shade(c, .08), 0, 'y');
    for (const s of [1, -1]) {
      if (facing(k, 0, s) < 0) continue;
      const p = (x, z) => [x, s * 1.01, z];
      poly(k, [p(-.45, 0), p(.45, 0), p(0, 1.1)], 'black', 1);
      poly(k, [p(-.5, 0), p(-.16, 0), p(0, 1.13)], shade(c, .25), 1.1);
    }
    line(k, [[0, -1.12, 1.57], [0, 1.12, 1.57]], 'dark', 1.6, 2);
    for (const y of [-1.06, 1.06]) {
      const at = .5 + 1.5 * facing(k, 0, y);
      line(k, [[0, y, 0], [0, y, 1.75]], 'wood', 1.6, at - .2);
      for (const a of [-1.22, 1.22]) line(k, [[0, y, 1.55], [a * .95, y * 1.3, .02]], 'dark', .7, at);
    }
  }},
  signpost: {r: .75, h: 2.2, c: 'wood', draw(k, c) {
    k.shadow(0, 0, .4);
    for (const [x, y, r] of [[-.16, .1, .13], [.18, .04, .1], [.04, .2, .09]]) ball(k, x, y, r * .6, r, 'stone', -1 + D(k, x, y), .75);
    box(k, 0, 0, 0, .14, .14, 2.1, shade(c, -.15), 0);
    pyramid(k, 0, 0, 2.1, .18, .18, .13, shade(c, -.2), .1);
    for (const [z, dir] of [[1.68, 1], [1.26, -1]]) {
      const s = facing(k, 0, 1), p = (x, dz, y) => [x * dir, y, z + dz];
      const face = y => [p(-.28, -.16, y), p(.5, -.16, y), p(.76, 0, y), p(.5, .16, y), p(-.28, .16, y)];
      hull(k, face(.05), face(.13), shade(c, .12), .5 * s + z * .01);
      if (s > 0) line(k, [p(-.14, .02, .14), p(.42, .02, .14)], 'dark', 1.2, 1);
    }
  }},
  grave: {r: .9, h: 1.15, c: 'stone', draw(k, c) {
    k.shadow(0, 0, .85);
    mound(k, 0, .28, [[0, .45, .68], [.14, .38, .58], [.22, .2, .34]], '#8a6a4c', D(k, 0, .3) - .5);
    const face = y => [[-.38, y, 0], [.38, y, 0], ...ring(12, a => a).slice(0, 7).map(a => [Math.cos(a) * .38, y, .68 + Math.sin(a) * .38])];
    const at = D(k, 0, -.42, .5);
    hull(k, face(-.52), face(-.34), c, at);
    if (facing(k, 0, 1) > 0) {
      line(k, [[0, -.33, .9], [0, -.33, .52]], shade(c, -.3), 2, at + .1);
      line(k, [[-.14, -.33, .76], [.14, -.33, .76]], shade(c, -.3), 2, at + .11);
    }
    for (const [x, y] of [[-.55, -.3], [.55, -.36], [.5, .5]]) tuft(k, x, y, 'green', .8);
    ball(k, .04, .34, .27, .07, 'white', 3);
    ball(k, -.06, .27, .27, .06, 'pink', 3.1);
  }},
  fence: {r: 1.3, h: 1.05, c: 'wood', draw(k, c) {
    k.shadow(0, 0, .7, .08);
    const posts = [-1.2, -.4, .4, 1.2];
    for (const x of posts) { box(k, x, 0, 0, .15, .15, .95, c, D(k, x, 0, .5)); pyramid(k, x, 0, .95, .19, .19, .13, shade(c, -.05), D(k, x, 0, .5) + .01); }
    for (let i = 0; i < 3; i++) for (const z of [.34, .68]) box(k, (posts[i] + posts[i + 1]) / 2, 0, z, .68, .08, .13, shade(c, .06), D(k, (posts[i] + posts[i + 1]) / 2, 0, .5));
  }},
  wall: {r: 1.4, h: 1.25, c: 'stone', draw(k, c) {
    k.shadow(0, 0, 1.2, .1);
    box(k, 0, 0, 0, 2.6, .46, .96, c, 0);
    for (let i = 0; i < 6; i++) box(k, -1.09 + i * .436, 0, .96, .4, .56, .2 + (i % 2) * .05, shade(c, i % 2 ? .02 : -.07), 2 + D(k, -1.09 + i * .436, 0) * .1);
    for (const s of ['f', 'b', 'r', 'l']) {
      const across = s === 'f' || s === 'b', side = s === 'f' || s === 'r' ? 1 : -1;
      for (let row = 0; row < 3; row++) for (let i = 0; i < (across ? 4 : 1); i++) {
        const u = across ? -1 + i * .62 + (row % 2) * .22 : 0, w = across ? .44 : .28;
        pane(k, s, across ? u : side * 1.3, across ? side * .23 : 0, .07 + row * .3, w, .22, shade(c, (i + row) % 3 ? -.13 : .1), .5);
      }
    }
  }},
  gate: {r: 1.6, h: 3, c: 'stone', draw(k, c) {
    k.shadow(0, 0, 1.5);
    for (const a of [-1.08, 1.08]) {
      const at = .6 * facing(k, a, 0);
      box(k, a, 0, 0, .64, .72, 2.1, c, at);
      box(k, a, 0, 0, .76, .84, .22, shade(c, -.1), at + .01);
      for (const z of [.7, 1.3]) band2(k, a, 0, z, .64, .72, shade(c, -.22), at + .02);
      box(k, a, 0, 2.1, .76, .84, .16, shade(c, .08), at + 1.5);
      pyramid(k, a, 0, 2.6, .5, .5, .36, 'brick', at + 2.5);
      box(k, a, 0, 2.26, .42, .42, .34, c, at + 2);
    }
    const arc = (i, r) => { const t = Math.PI - i / 8 * Math.PI; return [Math.cos(t) * r, Math.sin(t) * r * .82 + 1.6]; };
    for (let i = 0; i < 8; i++) {
      const face = y => [arc(i, .76), arc(i + 1, .76), arc(i + 1, 1.12), arc(i, 1.12)].map(([x, z]) => [x, y, z]);
      hull(k, face(-.24), face(.24), shade(c, i % 2 ? .06 : -.08), 1 + arc(i + .5, 1)[1] * .05 + .2 * facing(k, arc(i + .5, 1)[0], 0));
    }
    for (const x of [-.5, -.25, 0, .25, .5]) line(k, [[x, 0, 0], [x, 0, 1.6 + Math.sqrt(Math.max(0, .58 - x * x)) * .82]], 'dark', 1.8, -.2 + D(k, x, 0) * .1);
    for (const z of [.4, 1.35]) line(k, [[-.76, 0, z], [.76, 0, z]], 'dark', 1.8, .1);
  }},
};
// What hangs on a wall. Seen from the front side, with its back to the wall.
PROPS.window = {r: .62, h: 1.4, c: 'white', draw(k, c) {
  poly(k, [[-.56, 0, 0], [.56, 0, 0], [.56, 0, 1.36], [-.56, 0, 1.36]], c, 0);
  for (const [a, b] of [[-.46, -.04], [.04, .46]]) for (const [z, t] of [[.1, .62], [.72, 1.26]]) poly(k, [[a, .02, z], [b, .02, z], [b, .02, t], [a, .02, t]], '#a9d3e6', .1, z > .5 ? .12 : 0);
  box(k, 0, .07, -.08, 1.26, .18, .09, c, .2);
}};
PROPS.picture = {r: .6, h: 1, c: 'gold', draw(k, c) {
  poly(k, [[-.58, 0, 0], [.58, 0, 0], [.58, 0, .96], [-.58, 0, .96]], c, 0);
  poly(k, [[-.46, .02, .12], [.46, .02, .12], [.46, .02, .84], [-.46, .02, .84]], '#cfe0e6', .1);
  poly(k, [[-.46, .03, .12], [.46, .03, .12], [.46, .03, .34], [.1, .03, .56], [-.16, .03, .36], [-.46, .03, .48]], 'leaf', .2);
}};
// Buildings and things that travel.
Object.assign(PROPS, MORE);
