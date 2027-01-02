// A small drawing kit for pictures in the page. Everything is a solid seen from the same side, with the light from the left, and comes out as SVG text.
// A unit is about one metre. x goes to the right and down, y goes to the left and down, z goes up.
const U = 14, r1 = n => Math.round(n * 10) / 10;
export const pt = (x, y, z = 0) => [(x - y) * .866 * U, (x + y) * .5 * U - z * U];
const path = ps => 'M' + ps.map(p => r1(p[0]) + ' ' + r1(p[1])).join('L') + 'Z';

// Colours by name, so that a picture can only use these.
export const TONES = {wood: '#b58652', dark: '#4a3a30', stone: '#b9b3a8', grey: '#8d949c', white: '#f4efe6', black: '#33363b', red: '#b5453a', orange: '#d9813a', gold: '#d9a63c', green: '#5b8a5f', blue: '#4d78a6', purple: '#7b5b94', pink: '#d08a93', skin: '#d9a47e', sand: '#dfc389', snow: '#eef3f7', water: '#6fb3cf', leaf: '#4a7a58', iron: '#6b737c', brick: '#a9614a', straw: '#d3b064', cloth: '#7f8ca0', bone: '#e6dcc4'};
export const tone = (c, or = 'stone') => TONES[c] || (/^#[0-9a-f]{6}$/i.test(c) ? c : TONES[or] || TONES.stone);
// Lighter for more than 0, darker for less.
export function shade(c, k) { const n = parseInt(tone(c).slice(1), 16), to = k > 0 ? 255 : 20, a = Math.min(1, Math.abs(k)); return '#' + [16, 8, 0].map(s => { const v = n >> s & 255; return Math.round(v + (to - v) * a).toString(16).padStart(2, '0'); }).join(''); }

// A kit for one thing. `turn` is 0 to 3 quarter turns, and the light stays where it is. `seed` gives the same small differences every time.
export function kit({turn = 0, seed = 1} = {}) {
  const list = []; let h = seed * 2654435761 >>> 0 || 1, n = 0;
  const spin = (x, y) => turn === 1 ? [-y, x] : turn === 2 ? [-x, -y] : turn === 3 ? [y, -x] : [x, y];
  // What is nearer to the eye is drawn later. `up` moves one piece before or behind its neighbours.
  const add = (x, y, z, svg, up = 0) => list.push([x + y + z * .8 + up, n++, svg]);
  const k = {
    rnd() { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; },
    // A box: the middle of its foot, its width along x, its depth along y, its height.
    box(x, y, z, w, d, t, c, up) {
      const [a, b] = spin(x, y); if (turn % 2) [w, d] = [d, w];
      const X = a - w / 2, Y = b - d / 2, P = (i, j, l) => pt(X + i * w, Y + j * d, z + l * t);
      add(a, b, z + t / 2, `<path d="${path([P(0, 1, 0), P(1, 1, 0), P(1, 1, 1), P(0, 1, 1)])}" fill="${shade(c, -.04)}"/><path d="${path([P(1, 0, 0), P(1, 1, 0), P(1, 1, 1), P(1, 0, 1)])}" fill="${shade(c, -.28)}"/><path d="${path([P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1)])}" fill="${shade(c, .22)}"/>`, up);
    },
    // An upright round thing. With a smaller top it is a cone or a bucket.
    cyl(x, y, z, r, t, c, {top = r, up} = {}) {
      const [a, b] = spin(x, y), [cx, cy] = pt(a, b, z), ty = cy - t * U, W = r * U * 1.22, V = top * U * 1.22, id = `M${r1(cx - W)} ${r1(cy)}A${r1(W)} ${r1(W * .577)} 0 0 0 ${r1(cx + W)} ${r1(cy)}L${r1(cx + V)} ${r1(ty)}A${r1(V)} ${r1(V * .577)} 0 0 1 ${r1(cx - V)} ${r1(ty)}Z`;
      add(a, b, z + t / 2, `<path d="${id}" fill="${shade(c, -.03)}"/><path d="M${r1(cx + W * .15)} ${r1(cy + W * .57)}A${r1(W)} ${r1(W * .577)} 0 0 0 ${r1(cx + W)} ${r1(cy)}L${r1(cx + V)} ${r1(ty)}A${r1(V)} ${r1(V * .577)} 0 0 1 ${r1(cx + V * .15)} ${r1(ty + V * .57)}Z" fill="${shade(c, -.26)}"/>${top > .02 ? `<ellipse cx="${r1(cx)}" cy="${r1(ty)}" rx="${r1(V)}" ry="${r1(V * .577)}" fill="${shade(c, .2)}"/>` : ''}`, up);
    },
    cone(x, y, z, r, t, c, o = {}) { k.cyl(x, y, z, r, t, c, {...o, top: .01}); },
    ball(x, y, z, r, c, {flat = 1, up} = {}) { const [a, b] = spin(x, y), [cx, cy] = pt(a, b, z), R = r * U; add(a, b, z, `<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${r1(R)}" ry="${r1(R * flat)}" fill="${shade(c, -.14)}"/><ellipse cx="${r1(cx - R * .18)}" cy="${r1(cy - R * .2 * flat)}" rx="${r1(R * .76)}" ry="${r1(R * .74 * flat)}" fill="${shade(c, .08)}"/>`, up); },
    // A flat shape through points in space. `k` is how light it is.
    poly(ps, c, light = 0, up) { const q = ps.map(([x, y, z = 0]) => [...spin(x, y), z]), m = i => q.reduce((s, p) => s + p[i], 0) / q.length; add(m(0), m(1), m(2), `<path d="${path(q.map(p => pt(...p)))}" fill="${shade(c, light)}"/>`, up); },
    line(ps, c, w = 1.4, {up, dash} = {}) { const q = ps.map(([x, y, z = 0]) => [...spin(x, y), z]), m = i => q.reduce((s, p) => s + p[i], 0) / q.length; add(m(0), m(1), m(2), `<path d="${path(q.map(p => pt(...p))).slice(0, -1)}" fill="none" stroke="${tone(c)}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`, up); },
    // A roof with its ridge along x, over a box of the same size.
    roof(x, y, z, w, d, t, c, up = .3) { const a = x - w / 2, b = x + w / 2, e = y - d / 2, f = y + d / 2; k.poly([[a, f, z], [b, f, z], [b, y, z + t], [a, y, z + t]], c, turn % 2 ? -.24 : .04, up); k.poly([[a, e, z], [b, e, z], [b, y, z + t], [a, y, z + t]], c, turn % 2 ? .1 : .12, up - .3); k.poly([[b, e, z], [b, f, z], [b, y, z + t]], c, -.3, up + .01); k.poly([[a, e, z], [a, f, z], [a, y, z + t]], c, -.08, up - .2); },
    // Four slopes to one point.
    spire(x, y, z, w, t, c, up = .3) { const a = w / 2, q = [[x - a, y - a, z], [x + a, y - a, z], [x + a, y + a, z], [x - a, y + a, z]], p = [x, y, z + t]; for (let i = 0; i < 4; i++) { const s = [q[i], q[(i + 1) % 4], p], m = spin((s[0][0] + s[1][0]) / 2 - x, (s[0][1] + s[1][1]) / 2 - y); if (m[0] + m[1] > 0) k.poly(s, c, m[0] > m[1] ? -.26 : .06, up); } },
    shadow(x, y, r, o = .14) { const [a, b] = spin(x, y), [cx, cy] = pt(a, b); add(-99, 0, 0, `<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${r1(r * U * 1.22)}" ry="${r1(r * U * .7)}" fill="#2a1d12" opacity="${o}"/>`); },
    glow(x, y, z, r, c = 'gold', o = .22) { const [a, b] = spin(x, y), [cx, cy] = pt(a, b, z); add(a, b, z, `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * U)}" fill="${tone(c)}" opacity="${o}"/><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * U * .6)}" fill="${tone(c)}" opacity="${o}"/>`, .4); },
    // SVG drawn by hand, in points from the place on the screen where x, y, z is. Always seen from the front.
    flat(x, y, z, svg, up = 0) { const [a, b] = spin(x, y), [cx, cy] = pt(a, b, z); add(a, b, z, `<g transform="translate(${r1(cx)} ${r1(cy)})">${svg}</g>`, up); },
    svg: () => list.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]).join('')
  };
  return k;
}
